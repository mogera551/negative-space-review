/**
 * Server-Sent Events の購読クライアント(Node 22、実行時の依存なし)。
 *
 * 仕様: SPEC.md。分岐のコメントの B-xx は ledger.md、QQ-xx は questions-2.md の番号。
 */
import { AssertionError, assert, assertNever } from './assert.js';
import { EventStreamParser, MAX_RETRY_MS, type ParserItem } from './parser.js';

// ---------------------------------------------------------------------------
// 公開の型(SPEC §2)
// ---------------------------------------------------------------------------

export type ReadyState = 'connecting' | 'open' | 'closed';

/** SPEC-04 */
export interface EventStreamMessage {
  event: string;
  data: string;
  id?: string;
}

/** SPEC-05(回答 Q-15) */
export type EventStreamErrorKind = 'http-status' | 'content-type' | 'network' | 'stream-end' | 'stream-error';

/** SPEC-05: 'error' リスナーが受け取る err。 */
export interface EventStreamError extends Error {
  readonly kind: EventStreamErrorKind;
  readonly status?: number;
  readonly cause?: unknown;
}

/** SPEC-02: HeadersInit(オブジェクト、[名前, 値] の配列、Headers)。 */
export type EventStreamHeadersInit = ConstructorParameters<typeof Headers>[0];

/** SPEC-02 */
export interface EventStreamOptions {
  headers?: EventStreamHeadersInit | undefined;
  retryMs?: number | undefined;
  signal?: AbortSignal | undefined;
}

export interface EventStreamEventMap {
  open: [];
  message: [message: EventStreamMessage];
  error: [err: EventStreamError];
  close: [];
}

export type EventStreamEventType = keyof EventStreamEventMap;

export interface EventStream {
  /** SPEC-03, SPEC-74a */
  on<K extends EventStreamEventType>(type: K, listener: (...args: EventStreamEventMap[K]) => void): void;
  /** SPEC-06, SPEC-60 */
  close(): void;
  /** SPEC-07, SPEC-10 */
  readonly readyState: ReadyState;
}

// ---------------------------------------------------------------------------
// 定数
// ---------------------------------------------------------------------------

/** SPEC-31(回答 Q-04) */
const DEFAULT_RETRY_MS = 3000;
const EVENT_TYPES: readonly EventStreamEventType[] = ['open', 'message', 'error', 'close'];

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** SPEC-01 */
export function createEventStream(url: string | URL, options?: EventStreamOptions): EventStream {
  // SPEC-09a(回答 QQ-02): url → options の順に検証する。
  const parsedUrl = parseUrl(url);
  const init = normalizeOptions(options);
  return new EventStreamImpl(parsedUrl, init);
}

// ---------------------------------------------------------------------------
// 生成時の検証(ledger §1.1)
// ---------------------------------------------------------------------------

function parseUrl(url: string | URL): URL {
  let parsed: URL;
  try {
    // B-01 [操作] URL の解析。
    parsed = new URL(url);
  } catch {
    // B-01 異常処理: 解析できない URL は SyntaxError を同期的に投げる(SPEC-09)。
    throw new DOMException(`Invalid URL: ${String(url)}`, 'SyntaxError');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    // B-02 異常処理: http/https 以外の scheme(data:, blob:, file:, ws:, ftp: など)は SyntaxError(SPEC-09、回答 Q-14)。
    throw new DOMException(`Unsupported URL scheme: ${parsed.protocol}`, 'SyntaxError');
  }
  // B-02 成立側: 続ける。
  return parsed;
}

interface NormalizedOptions {
  readonly headers: Headers;
  readonly initialLastEventId: string;
  readonly retryMs: number;
  readonly signal: AbortSignal | null;
}

function normalizeOptions(options: EventStreamOptions | undefined): NormalizedOptions {
  if (options === undefined) {
    // B-03 正常処理: options は省略できる(SPEC-02、回答 Q-13)。
    return finishOptions(new Headers(), DEFAULT_RETRY_MS, null);
  }
  if (typeof options !== 'object' || options === null) {
    // QQ-01 異常処理: undefined でもオブジェクトでもない options は TypeError(SPEC-02)。
    throw new TypeError('options must be an object or undefined');
  }
  // B-03 成立側: 各項目を読む。
  const headers = validateHeaders(options.headers);
  const retryMs = validateRetryMs(options.retryMs);
  const signal = validateSignal(options.signal);
  return finishOptions(headers, retryMs, signal);
}

function validateHeaders(headers: EventStreamHeadersInit | undefined): Headers {
  try {
    // B-04 [操作] Headers の構築。undefined なら空の Headers になる。
    return new Headers(headers);
  } catch (cause) {
    // B-04 異常処理: 不正なヘッダー名・値・型は TypeError を同期的に投げる(SPEC-02、回答 Q-13)。
    throw new TypeError('options.headers is not a valid HeadersInit', { cause });
  }
}

function validateRetryMs(retryMs: unknown): number {
  if (retryMs === undefined) {
    // B-05 正常処理: 省略したときは 3000 ms(SPEC-31、回答 Q-04)。
    return DEFAULT_RETRY_MS;
  }
  if (typeof retryMs !== 'number') {
    // B-06 異常処理: 数値以外の型は TypeError(SPEC-02、回答 Q-05)。
    throw new TypeError('options.retryMs must be a number');
  }
  if (!Number.isInteger(retryMs) || retryMs < 0 || retryMs > MAX_RETRY_MS) {
    // B-06 異常処理: NaN、±Infinity、非整数、負の数、2147483647 超は RangeError(SPEC-02、回答 Q-05)。
    throw new RangeError(`options.retryMs must be an integer between 0 and ${MAX_RETRY_MS}`);
  }
  // B-06 成立側: 採用する。
  return retryMs;
}

function validateSignal(signal: unknown): AbortSignal | null {
  if (signal === undefined) {
    // B-07 正常処理: 省略したら close() だけが終了の手段(SPEC-60)。
    return null;
  }
  if (!(signal instanceof AbortSignal)) {
    // B-09 異常処理: AbortSignal でない値(null を含む)は TypeError(SPEC-02、回答 Q-13)。
    throw new TypeError('options.signal must be an AbortSignal');
  }
  // B-07/B-09 成立側: 中止を監視する。
  return signal;
}

/** SPEC-21(回答 Q-12): Accept を上書きし、利用者の Last-Event-ID は「最後のイベント ID」の初期値にする。 */
function finishOptions(userHeaders: Headers, retryMs: number, signal: AbortSignal | null): NormalizedOptions {
  const headers = new Headers(userHeaders);
  // B-12: 利用者の Last-Event-ID があればそれを初期値に、なければ空(SPEC-21、回答 Q-12)。
  // QQ-06: 値は Headers が正規化した文字列のまま使い、送るときは受け取った id と同じく UTF-8 → latin1 にする。
  const initialLastEventId = headers.get('last-event-id') ?? '';
  headers.delete('last-event-id');
  // B-12: 利用者の Accept の有無にかかわらず上書きする(SPEC-21、回答 Q-12)。
  headers.set('accept', 'text/event-stream');
  return { headers, initialLastEventId, retryMs, signal };
}

// ---------------------------------------------------------------------------
// 補助関数
// ---------------------------------------------------------------------------

/** SPEC-22(回答 Q-11): UTF-8 のバイト列を 1 バイト 1 文字(latin1)の文字列にする。 */
function encodeHeaderValue(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let out = '';
  for (const byte of bytes) {
    out += String.fromCharCode(byte);
  }
  return out;
}

/** SPEC-24a(回答 Q-03) */
function isTransientStatus(status: number): boolean {
  return (status >= 500 && status <= 599) || status === 408 || status === 429;
}

/**
 * SPEC-23: Content-Type の essence(パラメータを除き、小文字にした type/subtype)。
 * QQ-08: カンマで並んだ値は分けずに 1 つの値として扱う(essence が一致しないので失敗になる)。
 */
function mimeEssence(contentType: string): string {
  const semicolon = contentType.indexOf(';');
  // B-17 [操作] indexOf: ';' がなければ全体、あれば ';' より前が essence の候補。
  const head = semicolon === -1 ? contentType : contentType.slice(0, semicolon);
  // MIME の解析と同じく、取り除くのは HTTP の空白(タブ、LF、CR、空白)だけ。NBSP などは残る(一致しなくなる)。
  return head.replace(HTTP_WHITESPACE_AT_ENDS, '').toLowerCase();
}

const HTTP_WHITESPACE_AT_ENDS = /^[\t\n\r ]+|[\t\n\r ]+$/g;

function makeError(
  kind: EventStreamErrorKind,
  message: string,
  extra: { readonly status?: number; readonly cause?: unknown },
): EventStreamError {
  const err = new Error(message, 'cause' in extra ? { cause: extra.cause } : undefined);
  err.name = 'EventStreamError';
  return Object.assign(err, 'status' in extra ? { kind, status: extra.status } : { kind });
}

/** SPEC-24b(回答 QQ-04): 本文を読まずに捨てる。cancel の失敗は無視する(B-62)。 */
function discardBody(response: Response): void {
  const body = response.body;
  if (body === null) {
    // QQ-04 正常処理: 204 などの null body には捨てるものがない。
    return;
  }
  // B-62 状態維持: cancel の reject は無視する(SPEC-62)。
  body.cancel().catch(() => undefined);
}

/** SPEC-74(回答 Q-16): リスナーの例外を、ストリームを止めずに uncaughtException として投げ直す。 */
function rethrowAsync(error: unknown): void {
  queueMicrotask(() => {
    throw error;
  });
}

// ---------------------------------------------------------------------------
// 本体
// ---------------------------------------------------------------------------

/** SPEC-10 の抽象状態。readyState はここから導く(作業の規約 5)。 */
type State =
  | { readonly kind: 'C-REQ'; readonly controller: AbortController }
  | { readonly kind: 'C-WAIT'; readonly timer: ReturnType<typeof setTimeout> | null }
  | { readonly kind: 'OPEN'; readonly controller: AbortController }
  | { readonly kind: 'CLOSED' };

type AnyListener = (arg?: never) => void;

class EventStreamImpl implements EventStream {
  readonly #url: URL;
  readonly #headers: Headers;
  readonly #signal: AbortSignal | null;
  readonly #listeners: Record<EventStreamEventType, AnyListener[]> = {
    open: [],
    message: [],
    error: [],
    close: [],
  };
  #state: State = { kind: 'CLOSED' };
  /** SPEC-31, SPEC-32 */
  #reconnectMs: number;
  /** SPEC-51 の「最後のイベント ID」。SPEC-21 の初期値で始める。 */
  #lastEventId: string;

  constructor(url: URL, init: NormalizedOptions) {
    this.#url = url;
    this.#headers = init.headers;
    this.#signal = init.signal;
    this.#reconnectMs = init.retryMs;
    this.#lastEventId = init.initialLastEventId;

    if (init.signal !== null && init.signal.aborted) {
      // B-08 異常処理: 生成時に中止済みなら要求を送らず CLOSED で返す。'close' は非同期に 1 回(SPEC-11、回答 Q-02)。
      this.#enterClosed();
      return;
    }
    // B-08 否定側(未中止、または signal なし): 中止を監視して接続を始める(SPEC-11)。
    init.signal?.addEventListener('abort', this.#onAbort, { once: true });
    this.#startRequest();
  }

  // --- 公開 API ------------------------------------------------------------

  get readyState(): ReadyState {
    const state = this.#current();
    switch (state.kind) {
      case 'C-REQ':
      case 'C-WAIT':
        return 'connecting';
      case 'OPEN':
        return 'open';
      case 'CLOSED':
        return 'closed';
      default:
        return assertNever(state, 'SPEC-10: unknown state');
    }
  }

  on<K extends EventStreamEventType>(type: K, listener: (...args: EventStreamEventMap[K]) => void): void {
    if (!EVENT_TYPES.includes(type)) {
      // B-72 異常処理: 4 つの名前以外の type は TypeError(SPEC-74a、回答 Q-17)。
      throw new TypeError(`Unknown event type: ${String(type)}`);
    }
    if (typeof listener !== 'function') {
      // B-73 異常処理: 関数でない listener は TypeError(SPEC-74a、回答 Q-17)。
      throw new TypeError('listener must be a function');
    }
    const list = this.#listeners[type];
    const fn = listener as AnyListener;
    if (list.includes(fn)) {
      // B-74 状態維持: 同じ関数の二重登録は無視する(SPEC-74a、回答 Q-17)。
      return;
    }
    // B-74 成立側: 登録する。B-75: 配信中の登録はその配信に入らない(#emit が一覧を写して使う)。
    list.push(fn);
  }

  close(): void {
    const state = this.#current();
    switch (state.kind) {
      case 'CLOSED':
        // B-60 状態維持: すでに CLOSED。'close' も再び配信しない(SPEC-64、回答 Q-01)。
        return;
      case 'C-REQ':
        // B-61 正常処理: fetch を中止する(SPEC-60)。
        this.#enterClosed();
        state.controller.abort();
        return;
      case 'OPEN':
        // B-61 正常処理: 本文の読み取りを中止する(SPEC-60)。fetch の signal の中止で本文のストリームもエラーになる。
        this.#enterClosed();
        state.controller.abort();
        return;
      case 'C-WAIT':
        this.#enterClosed();
        if (state.timer !== null) {
          // B-61 正常処理: タイマーを解除する(SPEC-60)。
          clearTimeout(state.timer);
        }
        // QQ-03 状態維持: 'error' の配信中でタイマーがまだないときは、解除するものがない(SPEC-60)。
        return;
      default:
        // B-61 到達不能: 状態は 4 つだけ(SPEC-10)。
        assertNever(state, 'B-61: unknown state');
    }
  }

  // --- 状態の遷移 ----------------------------------------------------------

  /** TS の絞り込みが、リスナー呼び出しをまたいで残らないように、状態は必ずここから読む。 */
  #current(): State {
    return this.#state;
  }

  readonly #onAbort = (): void => {
    // B-64: CLOSED でなければ close() と同じ。CLOSED なら close() 側で状態維持(SPEC-61, SPEC-64)。
    // 'error' は配信しない(SPEC-61、回答 Q-19)。
    this.close();
  };

  /** SPEC-63, SPEC-65: CLOSED に入る唯一の経路。'close' は非同期に 1 回だけ配信する。 */
  #enterClosed(): void {
    this.#state = { kind: 'CLOSED' };
    // SPEC-65(回答 QQ-05): signal の監視を外す。signal がなければ外すものはない。
    this.#signal?.removeEventListener('abort', this.#onAbort);
    queueMicrotask(() => {
      this.#emit('close');
    });
  }

  #startRequest(): void {
    const controller = new AbortController();
    this.#state = { kind: 'C-REQ', controller };
    this.#runConnection(controller).catch(rethrowAsync);
  }

  /** SPEC-30 */
  #reestablish(err: EventStreamError): void {
    if (this.#current().kind === 'CLOSED') {
      // B-50 状態維持: CLOSED なら何もしない(SPEC-30 の 1)。
      return;
    }
    // B-50 否定側: C-WAIT にして 'error' を配信する(SPEC-30 の 2、3)。
    const waiting: State = { kind: 'C-WAIT', timer: null };
    this.#state = waiting;
    this.#emit('error', err);
    const after = this.#current();
    if (after.kind === 'CLOSED') {
      // B-51 状態維持: 'error' リスナーの中で閉じられたので、タイマーを置かない(SPEC-30 の 4、SPEC-60)。
      return;
    }
    // B-51 否定側は C-WAIT のままであるはず(配信中に起こりうる遷移は close() による CLOSED だけ)。
    assert(after === waiting, 'B-51: only close() can change state during error dispatch');
    const timer: ReturnType<typeof setTimeout> = setTimeout(() => {
      this.#onRetryTimer(timer);
    }, this.#reconnectMs);
    this.#state = { kind: 'C-WAIT', timer };
  }

  #onRetryTimer(timer: ReturnType<typeof setTimeout>): void {
    const state = this.#current();
    // B-52 / B-52x 到達不能: close() でタイマーを解除しているので、発火するのは C-WAIT の自分のタイマーだけ(SPEC-60, SPEC-96)。
    assert(state.kind === 'C-WAIT' && state.timer === timer, 'B-52: retry timer fires only in its own C-WAIT');
    // B-53 正常処理: 再接続の回数に上限は置かない(SPEC-34、回答 Q-07)。
    this.#startRequest();
  }

  /** SPEC-24: 接続を失敗させる。CLOSED にして 'error' を配信する('close' はそのあと非同期)。 */
  #fail(err: EventStreamError): void {
    this.#enterClosed();
    this.#emit('error', err);
  }

  /** C-REQ の自分の接続がまだ有効か。CLOSED なら false。それ以外の状態は到達不能。 */
  #stillRequesting(controller: AbortController): boolean {
    const state = this.#current();
    if (state.kind === 'CLOSED') {
      return false;
    }
    // B-14x 到達不能: fetch が進むのは C-REQ の間だけで、接続は同時に 1 つ(SPEC-28, SPEC-30)。
    assert(state.kind === 'C-REQ' && state.controller === controller, 'B-14x: fetch settles only in its own C-REQ');
    return true;
  }

  /** OPEN の自分の接続がまだ有効か。CLOSED なら false。それ以外の状態は到達不能。 */
  #stillOpen(controller: AbortController): boolean {
    const state = this.#current();
    if (state.kind === 'CLOSED') {
      return false;
    }
    // B-21x / B-44x 到達不能: リーダーと解析が動くのは OPEN の間だけ(SPEC-28, SPEC-26, SPEC-27, SPEC-60)。
    assert(state.kind === 'OPEN' && state.controller === controller, 'B-21x: reader runs only in its own OPEN');
    return true;
  }

  // --- 接続 ----------------------------------------------------------------

  /** SPEC-20〜22 */
  #requestHeaders(): Headers {
    try {
      const headers = new Headers(this.#headers);
      if (this.#lastEventId !== '') {
        // B-10 正常処理: 空でなければ Last-Event-ID を付ける。B-11: UTF-8 → latin1 にする(SPEC-22、回答 Q-11)。
        // QQ-07: 空白だけの id も付ける(Headers が空白を取り除き、空の値になる)。
        headers.set('last-event-id', encodeHeaderValue(this.#lastEventId));
      }
      // B-10 否定側(空): 付けない(SPEC-22)。
      return headers;
    } catch (cause) {
      // B-13c 到達不能: headers は生成時に検証済み(回答 Q-13)、id は U+0000 を含まず(B-35)、
      // CR/LF は行の終わりなので含みえず、latin1 にしてある(回答 Q-11)。
      throw new AssertionError('B-13c: request headers are always constructible', { cause });
    }
  }

  async #runConnection(controller: AbortController): Promise<void> {
    const headers = this.#requestHeaders();
    let response: Response;
    try {
      // B-13 [操作][待ち] fetch。待ちの上限は実行環境の既定に任せる(SPEC-29、回答 Q-08)。
      // SPEC-21: cache は Node の型定義(RequestInit)にないが、fetch は受け付ける(test/platform.test.ts で確認)。
      const init: RequestInit & { cache: 'no-store' } = {
        method: 'GET',
        headers,
        cache: 'no-store',
        redirect: 'follow',
        signal: controller.signal,
      };
      response = await fetch(this.#url, init);
    } catch (cause) {
      if (!this.#stillRequesting(controller)) {
        // B-13a 状態維持: 部品自身の中止(CLOSED)。何も配信しない(SPEC-62)。
        return;
      }
      // B-13b 異常処理: ネットワークエラーは再接続する(SPEC-25)。
      this.#reestablish(makeError('network', 'Network error while connecting', { cause }));
      return;
    }

    if (!this.#stillRequesting(controller)) {
      // B-14 状態維持: 待っている間に閉じられた。応答を捨てる(SPEC-62)。
      discardBody(response);
      return;
    }

    const status = response.status;
    if (status !== 200) {
      discardBody(response);
      const err = makeError('http-status', `Unexpected HTTP status ${status}`, { status });
      if (isTransientStatus(status)) {
        // B-15b 異常処理: 5xx、408、429 は再接続する(SPEC-24a、回答 Q-03)。
        this.#reestablish(err);
        return;
      }
      // B-15a 異常処理: そのほかの 200 以外は接続の失敗(SPEC-24(a))。
      this.#fail(err);
      return;
    }

    const contentType = response.headers.get('content-type');
    if (contentType === null) {
      // B-16 異常処理: Content-Type がない(SPEC-24(b))。
      discardBody(response);
      this.#fail(makeError('content-type', 'Missing Content-Type', {}));
      return;
    }
    if (mimeEssence(contentType) !== 'text/event-stream') {
      // B-17 異常処理: 解析できない、または別の型(SPEC-24(b))。
      discardBody(response);
      this.#fail(makeError('content-type', `Unexpected Content-Type: ${contentType}`, {}));
      return;
    }

    const body = response.body;
    // B-18 到達不能: 200 の応答の本文は null にならない(SPEC-90)。
    assert(body !== null, 'B-18: a 200 response has a body');

    // B-17 成立側: OPEN にして 'open' を配信する(SPEC-23, SPEC-72)。
    this.#state = { kind: 'OPEN', controller };
    this.#emit('open');
    if (!this.#stillOpen(controller)) {
      // B-19 状態維持: 'open' リスナーの中で閉じられた。読み取りを始めない(SPEC-60, SPEC-62)。
      body.cancel().catch(() => undefined); // B-62 状態維持: cancel の reject は無視する。
      return;
    }
    await this.#readBody(body, controller);
  }

  async #readBody(body: ReadableStream<Uint8Array>, controller: AbortController): Promise<void> {
    const reader = body.getReader();
    // SPEC-56(回答 Q-10): ID バッファは「最後のイベント ID」を引き継いで始める。
    const parser = new EventStreamParser(this.#lastEventId);
    for (;;) {
      let result: Awaited<ReturnType<typeof reader.read>>;
      try {
        // B-20 [操作][待ち] 本文の読み取り。待ちの上限は実行環境の既定に任せる(SPEC-29、回答 Q-08)。
        result = await reader.read();
      } catch (cause) {
        if (!this.#stillOpen(controller)) {
          // B-20b 状態維持: 部品自身の中止(CLOSED)。何も配信しない(SPEC-62)。
          return;
        }
        // B-20c 異常処理: 読み取りエラーは再接続する(SPEC-27)。
        this.#reestablish(makeError('stream-error', 'Error while reading the event stream', { cause }));
        return;
      }

      if (!this.#stillOpen(controller)) {
        // B-21 状態維持: 閉じたあとに届いた値は捨てる(SPEC-62)。
        return;
      }

      if (result.done) {
        // B-20a 正常処理: EOF。終わっていない行とバッファを捨てて(B-27, B-28)再接続する(SPEC-26, SPEC-52)。
        parser.end();
        this.#reestablish(makeError('stream-end', 'The event stream ended', {}));
        return;
      }

      const chunk: unknown = result.value;
      // B-22 到達不能: 本文のストリームは Uint8Array を返す(SPEC-92)。
      assert(chunk instanceof Uint8Array, 'B-22: body chunks are Uint8Array');
      for (const item of parser.feed(chunk)) {
        if (!this.#stillOpen(controller)) {
          // B-44 状態維持: 前のリスナーの中で閉じられた。残りを配信せず、解析をやめる(SPEC-54, SPEC-62)。
          return;
        }
        this.#apply(item);
      }
    }
  }

  #apply(item: ParserItem): void {
    switch (item.kind) {
      case 'retry':
        // SPEC-32: 解析した時点で反映する。
        this.#reconnectMs = item.ms;
        return;
      case 'dispatch': {
        // SPEC-51 の 1
        this.#lastEventId = item.lastEventId;
        if (item.message === null) {
          // B-40 状態維持: data がないブロックは 'message' を配信しない(SPEC-51 の 2)。
          return;
        }
        // B-43: 空でなければ id を入れ、空ならプロパティを持たない(SPEC-53、回答 Q-09)。
        const message: EventStreamMessage =
          this.#lastEventId === ''
            ? { event: item.message.event, data: item.message.data }
            : { event: item.message.event, data: item.message.data, id: this.#lastEventId };
        this.#emit('message', message);
        return;
      }
      default:
        assertNever(item, 'parser item');
    }
  }

  // --- 配信 ----------------------------------------------------------------

  #emit<K extends EventStreamEventType>(type: K, ...args: EventStreamEventMap[K]): void {
    const list = this.#listeners[type];
    if (list.length === 0) {
      // B-70 状態維持: リスナーがなければ何もしない。'error' も例外を投げない(SPEC-71)。
      return;
    }
    // B-75: 配信を始めた時点の一覧を使う(SPEC-74a)。B-70 成立側: 登録順に呼ぶ(SPEC-70)。
    for (const listener of [...list]) {
      try {
        // B-71 [操作: 外部呼び出し]
        (listener as (...a: EventStreamEventMap[K]) => void)(...args);
      } catch (error) {
        // B-71 異常処理: 例外を捕まえて続け、非同期に投げ直す(SPEC-74、回答 Q-16)。
        rethrowAsync(error);
      }
    }
  }
}
