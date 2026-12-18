import { assert, assertNever, unreachable } from './assert.js';
import { EventStreamError } from './errors.js';
import {
  type EventName,
  type EventStreamListeners,
  type EventStreamMessage,
  invokeListener,
  isEventName,
  ListenerRegistry,
} from './listeners.js';
import { EventStreamParser, MAX_TIMER_MS, type ParsedEvent, type ParserSink } from './parser.js';
import { buildRequestHeaders, classifyStatus, isEventStreamContentType } from './policy.js';

/** SPEC-16 */
export type ReadyState = 'connecting' | 'open' | 'closed';

/** SPEC-10: fetch の HeadersInit と同じ(Record、Headers、[名前, 値] の配列) */
export type EventStreamHeadersInit = NonNullable<ConstructorParameters<typeof Headers>[0]>;

type ReadResult = Awaited<ReturnType<ReadableStreamDefaultReader<Uint8Array>['read']>>;

/** SPEC-10 */
export interface EventStreamOptions {
  headers?: EventStreamHeadersInit | undefined;
  retryMs?: number | undefined;
  signal?: AbortSignal | undefined;
}

/** SPEC-10〜SPEC-16 */
export interface EventStream {
  readonly readyState: ReadyState;
  on<K extends EventName>(name: K, listener: EventStreamListeners[K]): void;
  close(): void;
}

/** SPEC-31 */
export const DEFAULT_RETRY_MS = 3000;

/** 1 回の接続。オブジェクトの同一性で「今の接続か」を判定する(SPEC-23) */
interface Connection {
  readonly controller: AbortController;
}

/**
 * 内部の状態(ledger.md「状態の名前」)。
 * C 接続中 = connecting、O 受信中 = open、W 再接続待ち = waiting、X 終了 = closed
 */
type State =
  | { readonly kind: 'connecting'; readonly conn: Connection }
  | { readonly kind: 'open'; readonly conn: Connection; readonly reader: ReadableStreamDefaultReader<Uint8Array> }
  | { readonly kind: 'waiting'; readonly timer: NodeJS.Timeout }
  | { readonly kind: 'closed' };

interface Config {
  readonly url: URL;
  readonly headers: Headers;
  readonly retryMs: number;
  readonly signal: AbortSignal | undefined;
}

function ignore(): void {
  // SPEC-47: 後始末の失敗は捨てる
}

/** SPEC-29、SPEC-47 */
function discardBody(response: Response): void {
  const body = response.body;
  if (body === null) {
    // B-19 状態維持: 本文がない(204 など)。捨てるものがない
    return;
  }
  // B-19 状態維持: cancel の reject は捨てる(SPEC-47、Q-27)
  body.cancel().catch(ignore);
}

/** SPEC-18: 生成時の引数の検査 */
function parseArguments(url: unknown, options: unknown): Config {
  if (typeof url !== 'string' && !(url instanceof URL)) {
    // B-01c 異常処理: string でも URL でもない(SPEC-18)
    throw new TypeError('createEventStream: url must be a string or a URL');
  }
  let parsed: URL;
  try {
    // B-94 正常処理: URL オブジェクトでも写しを取る(SPEC-10、Q2-10)
    parsed = new URL(url instanceof URL ? url.href : url);
  } catch (cause) {
    // B-01a 異常処理: URL として解釈できない(SPEC-18)
    throw new TypeError(`createEventStream: invalid URL: ${String(url)}`, { cause });
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    // B-01b 異常処理: http: と https: 以外(SPEC-18)
    throw new TypeError(`createEventStream: unsupported URL scheme: ${parsed.protocol}`);
  }

  let opts: EventStreamOptions;
  if (options === undefined) {
    // B-02a 正常処理: 省略は {} と同じ(SPEC-10)
    opts = {};
  } else if (typeof options !== 'object' || options === null) {
    // B-02b 異常処理: object でない(SPEC-18)
    throw new TypeError('createEventStream: options must be an object');
  } else {
    opts = options as EventStreamOptions;
  }

  let headers: Headers;
  if (opts.headers === undefined) {
    // B-03 正常処理: 利用者のヘッダーなし(SPEC-10)
    headers = new Headers();
  } else {
    // B-04a 異常処理: 受け付けられなければ Headers が TypeError を投げる(SPEC-18)
    // B-04b 正常処理: HeadersInit(Record、Headers、配列)を受け付け、写しを取る(SPEC-26)
    headers = new Headers(opts.headers);
  }

  let retryMs: number;
  const rawRetry: unknown = opts.retryMs;
  if (rawRetry === undefined) {
    // B-07 正常処理: 既定値(SPEC-31)
    retryMs = DEFAULT_RETRY_MS;
  } else if (typeof rawRetry !== 'number') {
    // B-08e 異常処理: number でない(SPEC-18)
    throw new TypeError('createEventStream: retryMs must be a number');
  } else if (!Number.isInteger(rawRetry)) {
    // B-08b 異常処理: NaN、±Infinity / B-08c 異常処理: 小数(SPEC-18)
    throw new RangeError(`createEventStream: retryMs must be an integer: ${rawRetry}`);
  } else if (rawRetry < 0) {
    // B-08a 異常処理: 負の数(SPEC-18)
    throw new RangeError(`createEventStream: retryMs must not be negative: ${rawRetry}`);
  } else if (rawRetry > MAX_TIMER_MS) {
    // B-08d 異常処理: 2147483647 を超える(SPEC-18)
    throw new RangeError(`createEventStream: retryMs must not exceed ${MAX_TIMER_MS}: ${rawRetry}`);
  } else {
    retryMs = rawRetry;
  }

  const rawSignal: unknown = opts.signal;
  let signal: AbortSignal | undefined;
  if (rawSignal === undefined) {
    // B-09 正常処理: 終わらせる手段は close() だけ(SPEC-10、SPEC-40)
    signal = undefined;
  } else if (!(rawSignal instanceof AbortSignal)) {
    // B-11 異常処理: AbortSignal でない(SPEC-18)
    throw new TypeError('createEventStream: signal must be an AbortSignal');
  } else {
    signal = rawSignal;
  }

  return { url: parsed, headers, retryMs, signal };
}

class EventStreamImpl implements EventStream {
  readonly #url: URL;
  readonly #headers: Headers;
  readonly #signal: AbortSignal | undefined;
  readonly #listeners = new ListenerRegistry();
  #state: State;
  /** SPEC-31、SPEC-32: 再接続間隔。サーバーの retry で置き換わり、持ち越す */
  #reconnectMs: number;
  /** SPEC-55、SPEC-57: last event ID。一度も id を受け取っていなければ null */
  #lastEventId: string | null = null;

  constructor(config: Config) {
    this.#url = config.url;
    this.#headers = config.headers;
    this.#reconnectMs = config.retryMs;
    this.#signal = config.signal;

    const signal = this.#signal;
    if (signal !== undefined && signal.aborted) {
      // B-10 正常処理: 中止済み。接続せず 'closed'。'close' は次のマイクロタスク(SPEC-44、Q-15)
      this.#state = { kind: 'closed' };
      queueMicrotask(() => {
        this.#emit('close');
      });
      return;
    }
    if (signal !== undefined) {
      // B-10 成り立つ側: 中止されていない signal を見張る(SPEC-41)
      signal.addEventListener('abort', this.#onAbort, { once: true });
    }
    // B-09: signal がなければ見張らない

    // B-13: 生成のあと、最初の接続を始める(SPEC-17)
    assert(this.#lastEventId === null, 'B-69 到達不能: 最初の接続の前に id は受け取れない');
    const conn: Connection = { controller: new AbortController() };
    this.#state = { kind: 'connecting', conn };
    void this.#run(conn);
  }

  /** SPEC-16、SPEC-34: 内部状態から導く */
  get readyState(): ReadyState {
    const state = this.#state;
    switch (state.kind) {
      case 'connecting':
        return 'connecting';
      case 'waiting':
        // B-64 正常処理: 再接続待ちは 'connecting'(SPEC-34、Q-04)
        return 'connecting';
      case 'open':
        return 'open';
      case 'closed':
        return 'closed';
      default:
        return assertNever(state, 'readyState: 未知の状態');
    }
  }

  on<K extends EventName>(name: K, listener: EventStreamListeners[K]): void {
    if (!isEventName(name)) {
      // B-58 異常処理: 4 つ以外の名前(SPEC-11、Q-21)
      throw new TypeError(`EventStream.on: unknown event name: ${String(name)}`);
    }
    if (typeof listener !== 'function') {
      // B-93 異常処理: 関数でない(SPEC-11、Q2-09)
      throw new TypeError('EventStream.on: listener must be a function');
    }
    // B-59 状態維持: 'closed' の後も登録はする。'close' を出し終えた後は何も出さないので呼ばれない(SPEC-45)
    this.#listeners.add(name, listener);
  }

  close(): void {
    if (this.#toClosed()) {
      // B-73/B-74/B-75 正常処理: 'close' を同期に出す(SPEC-40、Q-06)
      this.#emit('close');
    }
    // B-76 状態維持: 既に 'closed'。何もしない(SPEC-43、Q-16)
  }

  /** B-78: signal の中止は close() と同じ(SPEC-41) */
  readonly #onAbort = (): void => {
    if (this.#toClosed()) {
      this.#emit('close');
    }
    // B-77 状態維持: 既に 'closed'。何もしない(SPEC-43、Q-16)。通常はリスナーを外しているので来ない
  };

  /** B-84: 今の接続か。違えば、その結果は捨てる(SPEC-23、SPEC-40) */
  #isCurrent(conn: Connection): boolean {
    const state = this.#state;
    switch (state.kind) {
      case 'connecting':
      case 'open':
        return state.conn === conn;
      case 'waiting':
      case 'closed':
        return false;
      default:
        return assertNever(state, '#isCurrent: 未知の状態');
    }
  }

  /**
   * 'closed' へ移る。移ったら true、既に 'closed' なら false。
   * 'close' の発火は呼び出し側が行う(SPEC-43: 全体で 1 回)。
   */
  #toClosed(): boolean {
    const state = this.#state;
    switch (state.kind) {
      case 'connecting':
        // B-73 正常処理: fetch を中止する(SPEC-40)
        state.conn.controller.abort();
        break;
      case 'open':
        // B-74 正常処理: 読み取りを止める(SPEC-40)
        state.conn.controller.abort();
        // B-81 状態維持: cancel の reject は捨てる(SPEC-47、Q-27)
        state.reader.cancel().catch(ignore);
        break;
      case 'waiting':
        // B-75 正常処理: タイマーを止める(SPEC-40)
        clearTimeout(state.timer);
        break;
      case 'closed':
        // B-76/B-77 状態維持(SPEC-43)
        return false;
      default:
        return assertNever(state, '#toClosed: 未知の状態');
    }
    this.#state = { kind: 'closed' };
    if (this.#signal !== undefined) {
      // A-12: 見張りを外す
      this.#signal.removeEventListener('abort', this.#onAbort);
    }
    // B-09: signal がなければ外すものがない
    return true;
  }

  /**
   * 再接続する失敗(SPEC-30)。再接続待ちに移り、タイマーを掛けてから 'error' を出す(SPEC-46、Q2-07)。
   */
  #failAndRetry(conn: Connection, error: EventStreamError): void {
    assert(error.willRetry, '#failAndRetry: willRetry が true のエラーだけ');
    const state = this.#state;
    switch (state.kind) {
      case 'connecting':
      case 'open':
        assert(state.conn === conn, 'B-84 到達不能: 呼び出し側で今の接続か確かめている');
        break;
      case 'waiting':
        // B-83 到達不能: 1 回の切断で予約する再接続は 1 つ(SPEC-23)
        return unreachable('B-83 到達不能: 既に再接続待ち');
      case 'closed':
        return unreachable('B-84 到達不能: 閉じた後の結果は呼び出し側で捨てている');
      default:
        assertNever(state, '#failAndRetry: 未知の状態');
    }
    // 接続の資源を確実に手放す(A-12)。終わった接続への abort は何も起こさない
    conn.controller.abort();
    // B-61 正常処理: 上限なし / B-62 正常処理: 間隔は固定(SPEC-35、Q-11)
    // B-63: サーバーの retry を受け取っていればその値、なければ retryMs(SPEC-31、SPEC-32)
    // B-92 正常処理: タイマーはプロセスを生かす(unref しない)(SPEC-35、Q2-08)
    const timer = setTimeout(this.#onReconnectTimer, this.#reconnectMs);
    this.#state = { kind: 'waiting', timer };
    this.#emit('error', error);
  }

  /** 閉じる失敗(SPEC-24、SPEC-25)。'closed' にしてから 'error'、'close' の順に出す(SPEC-46) */
  #failAndClose(error: EventStreamError): void {
    assert(!error.willRetry, '#failAndClose: willRetry が false のエラーだけ');
    const moved = this.#toClosed();
    assert(moved, 'B-84 到達不能: 閉じた後の結果は呼び出し側で捨てている');
    // B-91 正常処理: 'closed' にしてから出すので、リスナーの中の close() は何もしない(SPEC-46、Q2-07)
    for (const listener of this.#listeners.snapshot('error')) {
      invokeListener(listener, [error]);
    }
    this.#emit('close');
  }

  readonly #onReconnectTimer = (): void => {
    const state = this.#state;
    switch (state.kind) {
      case 'waiting':
        break;
      case 'closed':
        // B-65 状態維持: 閉じた後に発火した。何もしない(SPEC-40、SPEC-42)
        return;
      case 'connecting':
      case 'open':
        // B-82 到達不能: 同時に存在する接続は 1 本(SPEC-23)
        return unreachable('B-82 到達不能: 再接続待ちでないのにタイマーが発火した');
      default:
        assertNever(state, '#onReconnectTimer: 未知の状態');
    }
    // 表 W×E10 正常処理: 新しく接続する(SPEC-30、SPEC-33)
    const conn: Connection = { controller: new AbortController() };
    this.#state = { kind: 'connecting', conn };
    void this.#run(conn);
  };

  /** 1 回の接続(SPEC-20〜SPEC-30) */
  async #run(conn: Connection): Promise<void> {
    // SPEC-26: 受け取った last event ID から決める。fetch の前に作るので、ここでの例外は接続の失敗にはならない
    const headers = buildRequestHeaders(this.#headers, this.#lastEventId);

    let response: Response;
    try {
      // B-12 到達不能の検査は createEventStream で済ませている
      // B-70 正常処理: 接続先は常に生成時の url(SPEC-20、Q-24)
      response = await fetch(this.#url, { method: 'GET', headers, signal: conn.controller.signal });
    } catch (cause) {
      if (!this.#isCurrent(conn)) {
        // B-14c 状態維持: 自分の close() か signal の中止。'error' は出さない(SPEC-41、Q-17)
        return;
      }
      // B-14a 異常処理: ネットワークの失敗 / B-14b 異常処理: リダイレクトの失敗。再接続する(SPEC-30、Q-07)
      this.#failAndRetry(conn, new EventStreamError(`fetch failed: ${describe(cause)}`, { kind: 'network', willRetry: true, cause }));
      return;
    }
    // B-15 正常処理: 応答を待つ時間に上限はない(SPEC-28、Q-10)

    if (!this.#isCurrent(conn)) {
      // B-20 状態維持: close() が間に合わなかった。本文を捨て、何も出さない(SPEC-40、SPEC-42)
      discardBody(response);
      return;
    }

    const status = response.status;
    const verdict = classifyStatus(status);
    switch (verdict) {
      case 'accept':
        break;
      case 'retry':
        // B-16d(408、429)/B-16e(5xx) 異常処理: 再接続する(SPEC-24)
        // B-86: ステータスを先に見るので、Content-Type が違っても再接続する(SPEC-21、Q2-02)
        discardBody(response);
        this.#failAndRetry(conn, new EventStreamError(`HTTP ${status}`, { kind: 'http', status, willRetry: true }));
        return;
      case 'close':
        // B-16a/B-16b/B-16c/B-16d/B-85 異常処理: 閉じる(SPEC-24)
        discardBody(response);
        this.#failAndClose(new EventStreamError(`HTTP ${status}`, { kind: 'http', status, willRetry: false }));
        return;
      default:
        assertNever(verdict, '#run: 未知のステータスの扱い');
    }

    const contentType = response.headers.get('content-type');
    if (!isEventStreamContentType(contentType)) {
      // B-17a/B-17b 異常処理: ヘッダーがない、別の MIME 型。閉じる(SPEC-25、Q-09)
      discardBody(response);
      this.#failAndClose(
        new EventStreamError(`unexpected Content-Type: ${contentType ?? '(none)'}`, {
          kind: 'content-type',
          status,
          willRetry: false,
        }),
      );
      return;
    }

    const body = response.body;
    assert(body !== null, 'B-18 到達不能: 200 の応答の body は null にならない(SPEC-24)');
    const reader = body.getReader();
    this.#state = { kind: 'open', conn, reader };
    // B-21 正常処理: 再接続でも毎回 'open' を出す(SPEC-22、Q-03)
    this.#emit('open');
    if (!this.#isCurrent(conn)) {
      // B-22 状態維持: 'open' のリスナーが close() した。読み始めない(SPEC-40)
      return;
    }

    const parser = new EventStreamParser(this.#createSink(conn), this.#lastEventId);
    for (;;) {
      let result: ReadResult;
      try {
        // B-25 正常処理: 無通信の時間に上限はない(SPEC-28、Q-10)
        result = await reader.read();
      } catch (cause) {
        if (!this.#isCurrent(conn)) {
          // B-23b 状態維持: 自分の close() か signal の中止(SPEC-40、SPEC-41)
          return;
        }
        // B-23a 異常処理: 読み取りの失敗。切断として再接続する。kind は 'network'(SPEC-30、Q2-06)
        parser.end();
        this.#failAndRetry(conn, new EventStreamError(`read failed: ${describe(cause)}`, { kind: 'network', willRetry: true, cause }));
        return;
      }
      if (!this.#isCurrent(conn)) {
        // B-84 状態維持: 閉じた後に届いた読み取りの結果は捨てる(SPEC-40)
        return;
      }
      if (result.done) {
        // B-24 正常処理: サーバーが本文を終えた。切断として再接続する(SPEC-30、SPEC-60)
        parser.end();
        this.#failAndRetry(conn, new EventStreamError('stream ended', { kind: 'end', willRetry: true }));
        return;
      }
      assert(result.value instanceof Uint8Array, 'B-26 到達不能: fetch の本文は Uint8Array を返す');
      parser.push(result.value);
      if (!this.#isCurrent(conn)) {
        // B-53 状態維持: リスナーが close() した(SPEC-45)
        return;
      }
    }
  }

  #createSink(conn: Connection): ParserSink {
    return {
      isActive: () => this.#isCurrent(conn),
      retry: (ms: number) => {
        // B-46/B-47 正常処理: サーバーの retry に従い、後の再接続にも持ち越す(SPEC-32)
        this.#reconnectMs = ms;
      },
      dispatch: (lastEventId: string | null, event: ParsedEvent | null) => {
        // SPEC-55-1: data が空でも last event ID は更新する
        this.#lastEventId = lastEventId;
        if (event === null) {
          // B-48 状態維持: 配信しない(SPEC-55-2)
          return;
        }
        this.#emit('message', createMessage(event, lastEventId));
      },
    };
  }

  /**
   * SPEC-19、SPEC-45: リスナーを順に呼ぶ。'closed' になったら、'close' のほかは残りを呼ばない。
   */
  #emit<K extends EventName>(name: K, ...args: Parameters<EventStreamListeners[K]>): void {
    for (const listener of this.#listeners.snapshot(name)) {
      if (name !== 'close' && this.#state.kind === 'closed') {
        // B-96 状態維持: リスナーの中で close() された。残りのリスナーは呼ばない(SPEC-19、Q2-18)
        return;
      }
      invokeListener(listener, args);
    }
    // B-54a/B-54b 状態維持: リスナーがなければ何もしない。'error' も同じ(SPEC-19、Q-20)
  }
}

/** SPEC-12 */
function createMessage(event: ParsedEvent, lastEventId: string | null): EventStreamMessage {
  // B-51 正常処理: 名前付きイベントも届け、type を event に入れる(SPEC-12、Q-01)
  // B-95 正常処理: 凍結して全リスナーで共有する(SPEC-12、Q2-17)
  if (lastEventId === null || lastEventId === '') {
    // B-52 正常処理: 一度も受け取っていない(null)、空でリセットされた('')なら id を持たない(SPEC-12、Q-02)
    return Object.freeze({ event: event.type, data: event.data });
  }
  // B-52 成り立つ側: 前のイベントから引き継いだ値も含めて、last event ID を載せる
  return Object.freeze({ event: event.type, data: event.data, id: lastEventId });
}

function describe(cause: unknown): string {
  if (cause instanceof Error) {
    const inner = cause.cause instanceof Error ? ` (${cause.cause.message})` : '';
    return `${cause.message}${inner}`;
  }
  return String(cause);
}

/** SPEC-10 */
export function createEventStream(url: string | URL, options?: EventStreamOptions): EventStream {
  assert(typeof globalThis.fetch === 'function', 'B-12 到達不能: Node 22 は fetch を持つ(SPEC-01)');
  return new EventStreamImpl(parseArguments(url, options));
}
