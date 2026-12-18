/**
 * SPEC.md の状態×イベントの表(ledger.md §2.3)を、fast-check のモデルベーステストにしたもの。
 *
 * - モデル: 抽象状態(C-REQ/C-WAIT/OPEN/CLOSED)、「最後のイベント ID」、再接続間隔、期待するイベント列。
 *   本文の解析は、実装とは独立に書いた参照用の解析器(test/helpers/reference.ts)で予測する。
 * - 実物: 偽の fetch と偽のタイマーの上で動く createEventStream。
 * - コマンド: 表のイベント E1〜E15。各コマンドの check() が、そのイベントが起こりうる状態を表す。
 *   CLOSED 列の「遅れて決着する操作」は、Close コマンドの race で作る
 *   (例: 応答を返した直後、クライアントが処理する前に close())。
 *   到達不能のマスは、起こせないので、毎ステップの不変条件(同時要求 1 以下、タイマーは C-WAIT だけ)で確かめる。
 *   E13(リスナーの例外)は uncaughtException を起こすため、子プロセスで確かめる(test/properties.test.ts の P-27)。
 *
 * 毎ステップのあとで確かめる性質: P-01, P-02, P-03, P-05, P-06, P-07, P-08, P-24, P-26
 * コマンドの中で確かめる性質: P-09(待ち時間)、P-10(Last-Event-ID)、P-11(retry)、P-18、P-21、P-24
 */
import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { createEventStream, type EventStream, type EventStreamMessage } from '../src/index.js';
import { sseText } from './helpers/arbitraries.js';
import { type FakeNetwork, installFakes, settle } from './helpers/fake-network.js';
import { latin1OfUtf8, referenceParse } from './helpers/reference.js';

type Phase = 'C-REQ' | 'C-WAIT' | 'OPEN' | 'CLOSED';
type Armable = 'open' | 'message' | 'error';

interface Model {
  phase: Phase;
  lastEventId: string;
  reconnectMs: number;
  requests: number;
  accepted: number;
  expected: string[];
  armed: Record<Armable, boolean>;
  connText: string;
  connStartId: string;
  consumed: number;
  signalAborted: boolean;
}

interface Real {
  net: FakeNetwork;
  stream: EventStream;
  log: string[];
  armed: Record<Armable, boolean>;
  abort: AbortController;
  listeners: { open: () => void; message: (m: EventStreamMessage) => void; error: (e: unknown) => void; close: () => void };
}

const READY: Record<Phase, string> = { 'C-REQ': 'connecting', 'C-WAIT': 'connecting', OPEN: 'open', CLOSED: 'closed' };
const TRANSIENT = new Set([408, 429, 500, 502, 503, 504, 599]);

/** SPEC-22: 期待する Last-Event-ID ヘッダー(Headers は前後のタブと空白を取り除く)。 */
function expectedHeader(id: string): string | null {
  return id === '' ? null : latin1OfUtf8(id).replace(/^[\t ]+|[\t ]+$/g, '');
}

function messageEntry(event: string, data: string, id: string): string {
  const m: EventStreamMessage = id === '' ? { event, data } : { event, data, id };
  return `message:${JSON.stringify(m)}@open`;
}

// --- モデルの遷移 ------------------------------------------------------------

function modelClose(m: Model): void {
  if (m.phase === 'CLOSED') return; // SPEC-64
  m.phase = 'CLOSED';
  m.expected.push('close@closed'); // SPEC-63
}

function modelOpen(m: Model): void {
  m.phase = 'OPEN';
  m.accepted++;
  m.connText = '';
  m.connStartId = m.lastEventId; // SPEC-56
  m.consumed = 0;
  m.expected.push('open@open');
  if (m.armed.open) {
    m.armed.open = false;
    modelClose(m);
  }
}

function modelReestablish(m: Model, label: string): void {
  m.phase = 'C-WAIT';
  m.expected.push(`error:${label}@connecting`);
  if (m.armed.error) {
    m.armed.error = false;
    modelClose(m);
  }
}

function modelFail(m: Model, label: string): void {
  m.phase = 'CLOSED';
  m.expected.push(`error:${label}@closed`);
  m.armed.error = false; // リスナーの中の close() は何もしない(SPEC-64)
  m.expected.push('close@closed');
}

// --- 通ったマスの記録 --------------------------------------------------------

/** 実行中に通った「状態/イベント」のマス。最後に、到達可能なマスをすべて通ったことを確かめる。 */
const visited = new Set<string>();
function visit(m: Readonly<Model>, event: string): void {
  visited.add(`${m.phase}/${event}`);
}

/** ledger §2.3 のうち、到達可能で、このモデルで起こせるマス(E13 は子プロセス、E15 は毎ステップ)。 */
const REACHABLE_CELLS = [
  'C-REQ/E1', 'C-REQ/E2a', 'C-REQ/E2b', 'C-REQ/E3', 'C-REQ/E4', 'C-REQ/E11', 'C-REQ/E12', 'C-REQ/E14',
  'C-WAIT/E10', 'C-WAIT/E11', 'C-WAIT/E12', 'C-WAIT/E14',
  'OPEN/E6', 'OPEN/E7', 'OPEN/E8', 'OPEN/E11', 'OPEN/E12', 'OPEN/E14',
  'CLOSED/E1', 'CLOSED/E4', 'CLOSED/E5', 'CLOSED/E6', 'CLOSED/E7', 'CLOSED/E8', 'CLOSED/E9',
  'CLOSED/E11', 'CLOSED/E12', 'CLOSED/E14',
];

// --- 不変条件 ----------------------------------------------------------------

const P07 = /^((om*)?e)*(om*)?(e?c)?$/;

function checkInvariants(m: Model, r: Real): void {
  expect(r.stream.readyState).toBe(READY[m.phase]); // P-01
  expect(r.log).toEqual(m.expected); // P-06, P-08, P-24, P-26 など(イベント列の完全一致)
  expect(r.net.requests).toHaveLength(m.requests); // P-02
  expect(r.net.maxActive).toBeLessThanOrEqual(1); // P-05
  expect(vi.getTimerCount()).toBe(m.phase === 'C-WAIT' ? 1 : 0); // B-52x: タイマーは C-WAIT の間だけ
  if (m.phase === 'CLOSED') expect(r.net.active).toBe(0); // P-03: 進行中の要求は中止済み
  const tokens = r.log.map((e) => e[0]).join(''); // P-07
  expect(tokens).toMatch(P07);
}

// --- コマンド ----------------------------------------------------------------

type Cmd = fc.AsyncCommand<Model, Real>;

/** E1: 200 + text/event-stream */
class RespondOk implements Cmd {
  check = (m: Readonly<Model>) => m.phase === 'C-REQ';
  async run(m: Model, r: Real) {
    visit(m, 'E1');
    r.net.last.respond(200, 'text/event-stream; charset=utf-8');
    await settle();
    modelOpen(m);
    checkInvariants(m, r);
  }
  toString = () => 'RespondOk';
}

/** E2a / E2b: 200 以外のステータス */
class RespondStatus implements Cmd {
  constructor(readonly status: number) {}
  check = (m: Readonly<Model>) => m.phase === 'C-REQ';
  async run(m: Model, r: Real) {
    visit(m, TRANSIENT.has(this.status) ? 'E2b' : 'E2a');
    r.net.last.respond(this.status, 'text/event-stream');
    await settle();
    if (TRANSIENT.has(this.status)) modelReestablish(m, `http-status:${this.status}`); // SPEC-24a
    else modelFail(m, `http-status:${this.status}`); // SPEC-24(a), P-21
    checkInvariants(m, r);
  }
  toString = () => `RespondStatus(${this.status})`;
}

/** E3: 200 だが Content-Type がない / 合わない */
class RespondBadContentType implements Cmd {
  constructor(readonly contentType: string | null) {}
  check = (m: Readonly<Model>) => m.phase === 'C-REQ';
  async run(m: Model, r: Real) {
    visit(m, 'E3');
    r.net.last.respond(200, this.contentType);
    await settle();
    modelFail(m, 'content-type'); // SPEC-24(b), P-21
    checkInvariants(m, r);
  }
  toString = () => `RespondBadContentType(${JSON.stringify(this.contentType)})`;
}

/** E4: ネットワークエラー */
class NetworkError implements Cmd {
  check = (m: Readonly<Model>) => m.phase === 'C-REQ';
  async run(m: Model, r: Real) {
    visit(m, 'E4');
    r.net.last.networkError();
    await settle();
    modelReestablish(m, 'network'); // SPEC-25
    checkInvariants(m, r);
  }
  toString = () => 'NetworkError';
}

/** E6: 本文のチャンク */
class SendChunk implements Cmd {
  constructor(readonly text: string) {}
  check = (m: Readonly<Model>) => m.phase === 'OPEN';
  async run(m: Model, r: Real) {
    visit(m, 'E6');
    r.net.last.send(this.text);
    await settle();
    m.connText += this.text;
    const items = referenceParse(m.connText, m.connStartId);
    for (const item of items.slice(m.consumed)) {
      if (m.phase !== 'OPEN') break; // SPEC-54
      if (item.kind === 'retry') {
        m.reconnectMs = item.ms; // SPEC-32
        continue;
      }
      m.lastEventId = item.lastEventId; // SPEC-51 の 1
      if (item.message === null) continue;
      m.expected.push(messageEntry(item.message.event, item.message.data, m.lastEventId));
      if (m.armed.message) {
        m.armed.message = false;
        modelClose(m); // P-17
      }
    }
    m.consumed = items.length;
    checkInvariants(m, r);
  }
  toString = () => `SendChunk(${JSON.stringify(this.text)})`;
}

/** E7: EOF */
class EndBody implements Cmd {
  check = (m: Readonly<Model>) => m.phase === 'OPEN';
  async run(m: Model, r: Real) {
    visit(m, 'E7');
    r.net.last.end();
    await settle();
    modelReestablish(m, 'stream-end'); // SPEC-26
    checkInvariants(m, r);
  }
  toString = () => 'EndBody';
}

/** E8: 本文の読み取りエラー */
class BodyError implements Cmd {
  check = (m: Readonly<Model>) => m.phase === 'OPEN';
  async run(m: Model, r: Real) {
    visit(m, 'E8');
    r.net.last.bodyError();
    await settle();
    modelReestablish(m, 'stream-error'); // SPEC-27
    checkInvariants(m, r);
  }
  toString = () => 'BodyError';
}

/** E10: 再接続のタイマー。P-09(間隔ちょうどで 1 回)と P-10(Last-Event-ID)を確かめる。 */
class AdvanceTimer implements Cmd {
  check = (m: Readonly<Model>) => m.phase === 'C-WAIT';
  async run(m: Model, r: Real) {
    visit(m, 'E10');
    if (m.reconnectMs >= 1) {
      vi.advanceTimersByTime(m.reconnectMs - 1);
      expect(r.net.requests).toHaveLength(m.requests); // まだ送らない
    }
    vi.advanceTimersByTime(1);
    m.requests++;
    m.phase = 'C-REQ';
    expect(r.net.requests).toHaveLength(m.requests);
    expect(r.net.last.headers.get('last-event-id')).toBe(expectedHeader(m.lastEventId)); // P-10
    expect(r.net.last.headers.get('accept')).toBe('text/event-stream');
    await settle();
    checkInvariants(m, r);
  }
  toString = () => 'AdvanceTimer';
}

type Race = 'none' | 'respond' | 'networkError' | 'chunk' | 'end' | 'bodyError';
const RACE_PHASE: Record<Race, Phase[]> = {
  none: ['C-REQ', 'C-WAIT', 'OPEN', 'CLOSED'],
  respond: ['C-REQ'],
  networkError: ['C-REQ'],
  chunk: ['OPEN'],
  end: ['OPEN'],
  bodyError: ['OPEN'],
};

/** 閉じたあとに遅れて決着する操作(CLOSED 列の E1, E4〜E9)を記録する。 */
function markLateSettlement(m: Readonly<Model>, race: Race): void {
  const late: Record<Race, string | null> = {
    none: m.phase === 'C-REQ' ? 'E5' : m.phase === 'OPEN' ? 'E9' : null,
    respond: 'E1',
    networkError: 'E4',
    chunk: 'E6',
    end: 'E7',
    bodyError: 'E8',
  };
  const event = late[race];
  if (event !== null) visited.add('CLOSED/' + event);
}

/** E11: close()。race で「決着した直後(処理前)に閉じる」= CLOSED 列の E1, E4, E6, E7, E8 を作る。 */
class Close implements Cmd {
  constructor(readonly race: Race) {}
  check = (m: Readonly<Model>) => RACE_PHASE[this.race].includes(m.phase);
  async run(m: Model, r: Real) {
    visit(m, 'E11');
    markLateSettlement(m, this.race);
    const req = r.net.requests.at(-1);
    if (this.race === 'respond') req?.respond();
    if (this.race === 'networkError') req?.networkError();
    if (this.race === 'chunk') req?.send('data: late\n\n');
    if (this.race === 'end') req?.end();
    if (this.race === 'bodyError') req?.bodyError();
    const logLength = r.log.length;
    r.stream.close();
    expect(r.stream.readyState).toBe('closed'); // P-03: 戻った直後に closed
    expect(r.log).toHaveLength(logLength); // P-24: close はまだ配信していない
    await settle();
    modelClose(m);
    checkInvariants(m, r);
  }
  toString = () => `Close(${this.race})`;
}

/** E12: signal の中止 */
class Abort implements Cmd {
  check = () => true;
  async run(m: Model, r: Real) {
    visit(m, 'E12');
    markLateSettlement(m, 'none');
    r.abort.abort();
    expect(r.stream.readyState).toBe('closed');
    await settle();
    m.signalAborted = true;
    modelClose(m); // SPEC-61: error は配信しない
    checkInvariants(m, r);
  }
  toString = () => 'Abort';
}

/** 次の open / message / error のリスナーの中で close() する(P-17, P-18)。 */
class ArmClose implements Cmd {
  constructor(readonly type: Armable) {}
  check = (m: Readonly<Model>) => m.phase !== 'CLOSED';
  async run(m: Model, r: Real) {
    m.armed[this.type] = true;
    r.armed[this.type] = true;
    checkInvariants(m, r);
  }
  toString = () => `ArmClose(${this.type})`;
}

/** E14: 同じリスナーの二重登録(SPEC-74a)。イベント列は変わらない。 */
class RegisterAgain implements Cmd {
  check = () => true;
  async run(m: Model, r: Real) {
    visit(m, 'E14');
    r.stream.on('open', r.listeners.open);
    r.stream.on('message', r.listeners.message);
    r.stream.on('error', r.listeners.error);
    r.stream.on('close', r.listeners.close);
    checkInvariants(m, r);
  }
  toString = () => 'RegisterAgain';
}

/** CLOSED のあと、時間が経っても何も起きない(P-02)。 */
class AdvanceWhileClosed implements Cmd {
  check = (m: Readonly<Model>) => m.phase === 'CLOSED';
  async run(m: Model, r: Real) {
    vi.advanceTimersByTime(Math.min(10 * Math.max(m.reconnectMs, 1), 2147483647));
    await settle();
    checkInvariants(m, r);
  }
  toString = () => 'AdvanceWhileClosed';
}

// --- 生成器 ------------------------------------------------------------------

const chunkText = sseText;

const commands = [
  fc.constant(new RespondOk()),
  fc.constant(new RespondOk()),
  fc.constantFrom(201, 204, 301, 304, 400, 404, 408, 429, 500, 503, 599).map((s) => new RespondStatus(s)),
  fc.constantFrom(null, 'text/plain', 'application/json', 'text/event-streamx', '').map((c) => new RespondBadContentType(c)),
  fc.constant(new NetworkError()),
  chunkText.map((t) => new SendChunk(t)),
  chunkText.map((t) => new SendChunk(t)),
  fc.constant(new EndBody()),
  fc.constant(new BodyError()),
  fc.constant(new AdvanceTimer()),
  fc.constant(new AdvanceTimer()),
  // 閉じる系(E11、E12、race)は 1 つの枠にまとめて、各実行がすぐに CLOSED で終わらないようにする。
  fc.oneof(
    fc.constantFrom<Race>('none', 'respond', 'networkError', 'chunk', 'end', 'bodyError').map((r): Cmd => new Close(r)),
    fc.constant<Cmd>(new Abort()),
  ),
  fc.constantFrom<Armable>('open', 'message', 'error').map((t) => new ArmClose(t)),
  fc.constant(new RegisterAgain()),
  fc.constant(new AdvanceWhileClosed()),
];

const initial = fc.record({
  retryMs: fc.option(fc.constantFrom(0, 1, 5, 1000, 2147483647), { nil: undefined }),
  userLastEventId: fc.option(fc.constantFrom('saved-1', 'é', ' x '), { nil: undefined }),
});

// --- 実行 --------------------------------------------------------------------

describe('モデルベーステスト: 状態×イベントの表(ledger §2.3)', () => {
  it('どの状態でどのイベントが来ても、モデルと実物が一致し、不変条件が成り立つ', async () => {
    await fc.assert(
      fc.asyncProperty(initial, fc.commands(commands, { maxCommands: 60, size: '+1' }), async (init, cmds) => {
        const { net, restore } = installFakes();
        try {
          const abort = new AbortController();
          const headers: Record<string, string> = { accept: 'application/json' };
          if (init.userLastEventId !== undefined) headers['last-event-id'] = init.userLastEventId;
          const stream = createEventStream('http://example.test/sse', {
            headers,
            signal: abort.signal,
            ...(init.retryMs === undefined ? {} : { retryMs: init.retryMs }),
          });
          const log: string[] = [];
          const armed: Record<Armable, boolean> = { open: false, message: false, error: false };
          const listeners: Real['listeners'] = {
            open: () => log.push(`open@${stream.readyState}`),
            message: (msgObj) => log.push(`message:${JSON.stringify(msgObj)}@${stream.readyState}`),
            error: (e) => {
              const err = e as { kind: string; status?: number };
              log.push(`error:${err.kind}${err.status === undefined ? '' : `:${err.status}`}@${stream.readyState}`);
            },
            close: () => log.push(`close@${stream.readyState}`),
          };
          stream.on('open', listeners.open);
          stream.on('message', listeners.message);
          stream.on('error', listeners.error);
          stream.on('close', listeners.close);
          for (const type of ['open', 'message', 'error'] as const) {
            stream.on(type, () => {
              if (armed[type]) {
                armed[type] = false;
                stream.close();
              }
            });
          }
          const model: Model = {
            phase: 'C-REQ',
            lastEventId: init.userLastEventId === undefined ? '' : new Headers({ x: init.userLastEventId }).get('x') ?? '',
            reconnectMs: init.retryMs ?? 3000,
            requests: 1,
            accepted: 0,
            expected: [],
            armed: { open: false, message: false, error: false },
            connText: '',
            connStartId: '',
            consumed: 0,
            signalAborted: false,
          };
          // 1 回目の要求: Accept は上書き、利用者の Last-Event-ID は初期値として送る(SPEC-21, SPEC-22)
          expect(net.last.headers.get('accept')).toBe('text/event-stream');
          expect(net.last.headers.get('last-event-id')).toBe(expectedHeader(model.lastEventId));
          const real: Real = { net, stream, log, armed, abort, listeners };
          await fc.asyncModelRun(() => ({ model, real }), cmds);
          // 後始末: 閉じて、何も残らないことを確かめる
          stream.close();
          await settle();
          modelClose(model);
          checkInvariants(model, real);
        } finally {
          restore();
        }
      }),
      { numRuns: 600 },
    );
    // 到達可能なマスをすべて通ったこと(テストが空回りしていないことの確認)
    expect([...visited].filter((c) => REACHABLE_CELLS.includes(c)).sort()).toEqual([...REACHABLE_CELLS].sort());
  });
});
