/**
 * SPEC.md §10「性質」を、fast-check の性質テスト(fc.property / fc.asyncProperty)にしたもの。
 * テスト名の先頭の P-xx が SPEC の性質に対応する。
 *
 * モデルを使わない検証として、ランダムな操作列(シナリオ)をそのまま偽のネットワークに流し、
 * 観測した結果だけから性質を確かめるものも含む(P-01〜P-08、P-24)。
 */
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventStream, type EventStream, type EventStreamOptions } from '../src/index.js';
import { EventStreamParser, MAX_RETRY_MS, type ParserItem } from '../src/parser.js';
import { sseText, splitAt, word } from './helpers/arbitraries.js';
import { type FakeNetwork, installFakes, settle } from './helpers/fake-network.js';
import { record } from './helpers/record.js';
import { essenceOf, expectedLastEventIdHeader, referenceParse } from './helpers/reference.js';

const URL_OK = 'http://example.test/sse';
const enc = new TextEncoder();
const TRANSIENT = (s: number) => (s >= 500 && s <= 599) || s === 408 || s === 429;

function parseChunks(chunks: Uint8Array[], initialId = ''): ParserItem[] {
  const p = new EventStreamParser(initialId);
  return chunks.flatMap((c) => p.feed(c));
}

// ---------------------------------------------------------------------------
// 偽のネットワークと偽のタイマーを、各テスト(各実行)ごとに入れ直す
// ---------------------------------------------------------------------------

let net: FakeNetwork;
let restore: () => void;
beforeEach(() => {
  ({ net, restore } = installFakes());
});
afterEach(() => restore());

/** asyncProperty の 1 回の実行ごとに、新しい偽物で fn を動かす。 */
async function fresh<T>(fn: () => Promise<T>): Promise<T> {
  restore();
  ({ net, restore } = installFakes());
  return fn();
}

async function openStream(options?: EventStreamOptions) {
  const stream = createEventStream(URL_OK, options);
  const rec = record(stream);
  net.last.respond();
  await settle();
  return { stream, ...rec };
}

// ---------------------------------------------------------------------------
// ランダムなシナリオ(モデルなし)
// ---------------------------------------------------------------------------

type Action =
  | { t: 'respond' }
  | { t: 'status'; status: number }
  | { t: 'badct' }
  | { t: 'neterr' }
  | { t: 'chunk'; text: string }
  | { t: 'end' }
  | { t: 'bodyerr' }
  | { t: 'tick'; ms: number }
  | { t: 'close' }
  | { t: 'abort' };

const action: fc.Arbitrary<Action> = fc.oneof(
  { arbitrary: fc.constant<Action>({ t: 'respond' }), weight: 4 },
  { arbitrary: fc.integer({ min: 201, max: 599 }).map<Action>((status) => ({ t: 'status', status })), weight: 1 },
  { arbitrary: fc.constant<Action>({ t: 'badct' }), weight: 1 },
  { arbitrary: fc.constant<Action>({ t: 'neterr' }), weight: 2 },
  { arbitrary: sseText.map<Action>((text) => ({ t: 'chunk', text })), weight: 4 },
  { arbitrary: fc.constant<Action>({ t: 'end' }), weight: 2 },
  { arbitrary: fc.constant<Action>({ t: 'bodyerr' }), weight: 1 },
  { arbitrary: fc.integer({ min: 0, max: 200 }).map<Action>((ms) => ({ t: 'tick', ms })), weight: 4 },
  { arbitrary: fc.constant<Action>({ t: 'close' }), weight: 1 },
  { arbitrary: fc.constant<Action>({ t: 'abort' }), weight: 1 },
);

interface Outcome {
  log: string[];
  /** 各操作のあとと、各リスナーの中で読んだ readyState。 */
  states: string[];
  /** CLOSED を初めて観測した時点の要求数と、最後の要求数。 */
  requestsAtClose: number | null;
  requestsAtEnd: number;
  acceptedResponses: number;
  closeObservedImmediately: boolean[];
  closeEventsRightAfterClose: number[];
  activeAfterClosed: number[];
}

async function runScenario(actions: Action[], retryMs: number): Promise<Outcome> {
  const abort = new AbortController();
  const stream = createEventStream(URL_OK, { retryMs, signal: abort.signal });
  const { log } = record(stream);
  const states: string[] = [];
  for (const type of ['open', 'message', 'error', 'close'] as const) stream.on(type, () => states.push(stream.readyState));
  const out: Outcome = {
    log,
    states,
    requestsAtClose: null,
    requestsAtEnd: 0,
    acceptedResponses: 0,
    closeObservedImmediately: [],
    closeEventsRightAfterClose: [],
    activeAfterClosed: [],
  };
  for (const a of actions) {
    const req = net.last;
    const wasClosed = stream.readyState === 'closed';
    switch (a.t) {
      case 'respond':
        if (req.phase === 'pending') {
          req.respond();
          if (!wasClosed) out.acceptedResponses++;
        }
        break;
      case 'status':
        if (req.phase === 'pending') req.respond(a.status === 200 ? 201 : a.status);
        break;
      case 'badct':
        if (req.phase === 'pending') req.respond(200, 'text/plain');
        break;
      case 'neterr':
        if (req.phase === 'pending') req.networkError();
        break;
      case 'chunk':
        if (req.phase === 'streaming') req.send(a.text);
        break;
      case 'end':
        if (req.phase === 'streaming') req.end();
        break;
      case 'bodyerr':
        if (req.phase === 'streaming') req.bodyError();
        break;
      case 'tick':
        vi.advanceTimersByTime(a.ms);
        break;
      case 'close':
      case 'abort': {
        const closesBefore = log.filter((e) => e.startsWith('close')).length;
        if (a.t === 'close') stream.close();
        else abort.abort();
        out.closeObservedImmediately.push(stream.readyState === 'closed');
        out.closeEventsRightAfterClose.push(log.filter((e) => e.startsWith('close')).length - closesBefore);
        break;
      }
    }
    await settle();
    states.push(stream.readyState);
    if (stream.readyState === 'closed') {
      out.requestsAtClose ??= net.requests.length;
      out.activeAfterClosed.push(net.active);
    }
  }
  stream.close();
  await settle();
  vi.advanceTimersByTime(10 * Math.max(retryMs, 1));
  await settle();
  out.requestsAtClose ??= net.requests.length;
  out.requestsAtEnd = net.requests.length;
  return out;
}

const scenario = fc.tuple(fc.array(action, { maxLength: 40 }), fc.constantFrom(0, 1, 10, 100));

describe('性質: ランダムなシナリオで常に成り立つこと', () => {
  it('P-01: readyState はいつ読んでも 3 つの値のどれか', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario(actions, retry);
          for (const s of out.states) expect(['connecting', 'open', 'closed']).toContain(s);
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-02: closed は吸収状態。closed のあとは open/message/error が来ず、要求も増えない', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario(actions, retry);
          const firstClosed = out.states.indexOf('closed');
          expect(out.states.slice(firstClosed).every((s) => s === 'closed')).toBe(true);
          const firstClosedLog = out.log.findIndex((e) => e.endsWith('@closed'));
          const tail = out.log.slice(firstClosedLog);
          // 接続の失敗の error(@closed)を除き、closed のあとは close だけ
          expect(tail.filter((e) => !e.startsWith('close') && !/^error:.*@closed$/.test(e))).toEqual([]);
          expect(out.requestsAtEnd).toBe(out.requestsAtClose);
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-03: どの状態で close() しても、戻った直後に closed で、進行中の要求は中止される', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario([...actions, { t: 'close' }], retry);
          expect(out.closeObservedImmediately.every(Boolean)).toBe(true);
          expect(out.activeAfterClosed.every((n) => n === 0)).toBe(true);
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-04: どの状態で signal を中止しても closed になり、error を配信しない', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario([...actions, { t: 'abort' }], retry);
          expect(out.closeObservedImmediately.every(Boolean)).toBe(true);
          expect(out.activeAfterClosed.every((n) => n === 0)).toBe(true);
          // abort の直前の状態が closed でなかったなら、最後の 2 件は「error 以外」+ close
          const last = out.log.at(-1);
          expect(last).toBe('close@closed');
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-05: 同時に進行中の要求は常に 1 つ以下', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          await runScenario(actions, retry);
          expect(net.maxActive).toBeLessThanOrEqual(1);
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-06: リスナーの中の readyState(open: open、message: open、error: connecting か closed)', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario(actions, retry);
          for (const e of out.log) {
            if (e.startsWith('open')) expect(e).toBe('open@open');
            if (e.startsWith('message')) expect(e.endsWith('@open')).toBe(true);
            if (e.startsWith('error')) expect(/@(connecting|closed)$/.test(e)).toBe(true);
            if (e.startsWith('close')) expect(e).toBe('close@closed');
          }
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-07: イベント列は ((open message*)? error)* (open message*)? (error? close)? に属する', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario(actions, retry);
          expect(out.log.map((e) => e[0]).join('')).toMatch(/^((om*)?e)*(om*)?(e?c)?$/);
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-08: open の回数は、閉じる前に受理された応答の数と等しい', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario(actions, retry);
          expect(out.log.filter((e) => e.startsWith('open'))).toHaveLength(out.acceptedResponses);
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-24: close はどの経路でもちょうど 1 回で、close()/abort から戻った時点ではまだ届いていない', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, ([actions, retry]) =>
        fresh(async () => {
          const out = await runScenario(actions, retry);
          expect(out.log.filter((e) => e.startsWith('close'))).toHaveLength(1);
          expect(out.closeEventsRightAfterClose.every((n) => n === 0)).toBe(true);
        }),
      ),
      { numRuns: 150 },
    );
  });
});

// ---------------------------------------------------------------------------
describe('性質: 再接続', () => {
  const ending = fc.constantFrom('end', 'neterr', 'bodyerr', 'status');

  it('P-09: 接続が終わると error を 1 回配信し、再接続間隔ちょうどで 1 回だけ要求する', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 100_000 }), ending, fc.constantFrom(500, 503, 408, 429), (retryMs, how, status) =>
        fresh(async () => {
          const stream = createEventStream(URL_OK, { retryMs });
          const { log } = record(stream);
          if (how === 'neterr') net.last.networkError();
          else if (how === 'status') net.last.respond(status);
          else {
            net.last.respond();
            await settle();
            if (how === 'end') net.last.end();
            else net.last.bodyError();
          }
          await settle();
          expect(log.filter((e) => e.startsWith('error'))).toHaveLength(1);
          expect(stream.readyState).toBe('connecting');
          if (retryMs >= 1) {
            vi.advanceTimersByTime(retryMs - 1);
            expect(net.requests).toHaveLength(1);
          }
          vi.advanceTimersByTime(1);
          expect(net.requests).toHaveLength(2);
          vi.advanceTimersByTime(retryMs * 3 + 10);
          expect(net.requests).toHaveLength(2);
          stream.close();
        }),
      ),
      { numRuns: 100 },
    );
  });

  it('P-10: 次の要求の Last-Event-ID は、最後のイベント ID を UTF-8 → latin1 にしたもの(空なら付けない)', async () => {
    const anyId = fc.string({ unit: 'binary', maxLength: 12 }).filter((s) => !/[\r\n\0]/.test(s));
    await fc.assert(
      fc.asyncProperty(fc.array(anyId, { minLength: 1, maxLength: 4 }), (ids) =>
        fresh(async () => {
          const { stream } = await openStream({ retryMs: 1 });
          for (const id of ids) {
            net.last.send(`id: ${id}\n\n`);
            net.last.end();
            await settle();
            vi.advanceTimersByTime(1);
            // 送信時に孤立サロゲートは U+FFFD になる(UTF-8 の符号化)ので、それを含めた期待値
            const wellFormed = Buffer.from(id, 'utf8').toString('utf8');
            expect(net.last.headers.get('last-event-id')).toBe(expectedLastEventIdHeader(wellFormed));
            net.last.respond();
            await settle();
          }
          stream.close();
        }),
      ),
      { numRuns: 100 },
    );
  });

  it('P-11: retry が ASCII 数字だけなら以後の間隔は min(N, 2147483647)、そうでなければ変わらない', async () => {
    const retryValue = fc.oneof(
      fc.integer({ min: 0, max: 1_000_000 }).map(String),
      fc.constantFrom('2147483647', '2147483648', '99999999999999999999'),
      fc.string({ maxLength: 6 }).filter((s) => !/[\r\n]/.test(s)),
    );
    await fc.assert(
      fc.asyncProperty(retryValue, (value) =>
        fresh(async () => {
          const { stream } = await openStream({ retryMs: 77 });
          net.last.send(`retry:${value}\n`);
          net.last.end();
          await settle();
          const expected = /^[0-9]+$/.test(value) ? Math.min(Number(value), MAX_RETRY_MS) : 77;
          if (expected >= 1) {
            vi.advanceTimersByTime(expected - 1);
            expect(net.requests).toHaveLength(1);
          }
          vi.advanceTimersByTime(1);
          expect(net.requests).toHaveLength(2);
          stream.close();
        }),
      ),
      { numRuns: 150 },
    );
  });

  it('P-14: 空行が来ないまま終わったブロックは配信せず、その id は Last-Event-ID を変えない', async () => {
    const safeId = fc.string({ unit: 'grapheme-ascii', minLength: 1, maxLength: 6 }).filter((s) => /^[!-~]+$/.test(s));
    await fc.assert(
      fc.asyncProperty(safeId, safeId, word, (committed, pending, data) =>
        fresh(async () => {
          const { stream, messages } = await openStream({ retryMs: 1 });
          net.last.send(`id: ${committed}\n\n`);
          net.last.send(`id: ${pending}\ndata: ${data}\n`); // 空行なしで EOF
          net.last.end();
          await settle();
          expect(messages).toEqual([]);
          vi.advanceTimersByTime(1);
          expect(net.last.headers.get('last-event-id')).toBe(committed);
          stream.close();
        }),
      ),
      { numRuns: 100 },
    );
  });

  it('P-26: message.id は「最後のイベント ID」が空でなければその値、空ならプロパティなし(再接続後も引き継ぐ)', async () => {
    const idOrNone = fc.option(fc.constantFrom('', '1', 'x y', '日本'), { nil: undefined });
    await fc.assert(
      fc.asyncProperty(fc.array(fc.array(idOrNone, { maxLength: 4 }), { minLength: 1, maxLength: 4 }), (connections) =>
        fresh(async () => {
          const { stream, messages } = await openStream({ retryMs: 1 });
          let last = '';
          const expected: Array<string | undefined> = [];
          for (const [i, blocks] of connections.entries()) {
            if (i > 0) {
              vi.advanceTimersByTime(1);
              net.last.respond();
              await settle();
            }
            for (const id of blocks) {
              net.last.send(`${id === undefined ? '' : `id: ${id}\n`}data: d\n\n`);
              if (id !== undefined) last = id;
              expected.push(last === '' ? undefined : last);
            }
            net.last.end();
            await settle();
          }
          expect(messages.map((m) => ('id' in m ? m.id : undefined))).toEqual(expected);
          expect(messages.every((m) => m.id !== '')).toBe(true);
          stream.close();
        }),
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
describe('性質: 解析', () => {
  const bytesArb = fc.oneof(
    sseText.map((t) => enc.encode(t)),
    fc.uint8Array({ maxLength: 120 }),
    fc.array(fc.constantFrom(0x0d, 0x0a, 0x3a, 0x20, 0x64, 0x61, 0x74, 0xef, 0xbb, 0xbf, 0xe6, 0x97), { maxLength: 80 }).map((a) => new Uint8Array(a)),
  );

  it('P-12: どう分割して送っても、解析結果は同じで、参照用の解析器とも一致する', () => {
    fc.assert(
      fc.property(bytesArb, fc.array(fc.nat(), { maxLength: 20 }), fc.constantFrom('', 'init'), (bytes, cuts, initialId) => {
        const whole = parseChunks([bytes], initialId);
        const split = parseChunks(splitAt(bytes, cuts), initialId);
        const byteByByte = parseChunks([...bytes].map((b) => new Uint8Array([b])), initialId);
        expect(split).toEqual(whole);
        expect(byteByByte).toEqual(whole);
        const decoded = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
        expect(whole).toEqual(referenceParse(decoded, initialId));
      }),
      { numRuns: 1000 },
    );
  });

  const ev = fc.record({
    event: fc.option(fc.string({ unit: 'grapheme', minLength: 1, maxLength: 5 }).filter((s) => !/[\r\n]/.test(s)), { nil: undefined }),
    data: fc.array(fc.string({ unit: 'grapheme', maxLength: 6 }).filter((s) => !/[\r\n]/.test(s)), { minLength: 1, maxLength: 3 }),
    id: fc.option(fc.string({ unit: 'grapheme', maxLength: 5 }).filter((s) => !/[\r\n\0]/.test(s)), { nil: undefined }),
    comment: fc.option(fc.string({ maxLength: 5 }).filter((s) => !/[\r\n]/.test(s)), { nil: undefined }),
  });

  it('P-13: 往復: 行末・空白・コメントの選び方によらず、直列化して解析すると元のイベント列に戻る', () => {
    fc.assert(
      fc.property(fc.array(ev, { maxLength: 6 }), fc.infiniteStream(fc.constantFrom('\n', '\r', '\r\n')), fc.infiniteStream(fc.boolean()), (events, eols, spaces) => {
        const eolIt = eols[Symbol.iterator]();
        const spIt = spaces[Symbol.iterator]();
        let text = '';
        // CR の直後に LF を置くと CRLF(行の終わり 1 つ)になる(SPEC-41)。行の終わりを別々に保つため、その場合は CRLF にする。
        const nextEol = (before: string) => {
          const e = eolIt.next().value as string;
          return before.endsWith('\r') && e === '\n' ? '\r\n' : e;
        };
        const field = (name: string, value: string) => {
          const space = value.startsWith(' ') || (spIt.next().value as boolean) ? ' ' : '';
          const body = `${name}:${space}${value}`;
          return body + nextEol(body);
        };
        let lastId = '';
        const expected: Array<{ event: string; data: string; id: string }> = [];
        for (const e of events) {
          if (e.comment !== undefined) text += `:${e.comment}` + nextEol(`:${e.comment}`);
          if (e.event !== undefined) text += field('event', e.event);
          for (const d of e.data) text += field('data', d);
          if (e.id !== undefined) {
            text += field('id', e.id);
            lastId = e.id;
          }
          text += nextEol(text);
          expected.push({ event: e.event ?? 'message', data: e.data.join('\n'), id: lastId });
        }
        const items = parseChunks([enc.encode(text)]);
        const got = items.flatMap((i) => (i.kind === 'dispatch' && i.message !== null ? [{ ...i.message, id: i.lastEventId }] : []));
        expect(got).toEqual(expected);
      }),
      { numRuns: 500 },
    );
  });

  it('P-15: U+0000 を含む id フィールドは無視する', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 4 }), fc.string({ maxLength: 4 }), word, (a, b, before) => {
        const safeBefore = before.includes('\0') ? '' : before;
        const items = parseChunks([enc.encode(`id: ${safeBefore}\n\nid: ${a}\u0000${b}\n\n`.replace(/[\r]/g, ''))]);
        const ids = items.flatMap((i) => (i.kind === 'dispatch' ? [i.lastEventId] : []));
        expect(ids.at(-1)).toBe(ids.at(0));
      }),
      { numRuns: 300 },
    );
  });

  it('P-16: BOM は各接続の先頭の 1 つだけを取り除く', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3 }), fc.array(fc.nat(), { maxLength: 5 }), (k, cuts) => {
        const bytes = enc.encode(`${'\uFEFF'.repeat(k)}data: x\n\n`);
        const msgs = parseChunks(splitAt(bytes, cuts)).filter((i) => i.kind === 'dispatch' && i.message !== null);
        // BOM が 0 か 1 個なら 'data' フィールドとして読める。2 個以上なら 2 個目が名前に残り、無視される。
        expect(msgs).toHaveLength(k <= 1 ? 1 : 0);
      }),
    );
  });

  it('P-23: data のないブロックは message を作らないが、ID は更新する', () => {
    const noDataLine = fc.oneof(
      word.map((w) => `event: ${w}`),
      fc.integer({ min: 0, max: 9 }).map((n) => `retry: ${n}`),
      word.map((w) => `:${w}`),
      fc.constantFrom('Data: x', 'foo: y'),
    );
    fc.assert(
      fc.property(fc.array(noDataLine, { maxLength: 4 }), fc.string({ unit: 'grapheme', maxLength: 5 }).filter((s) => !/[\r\n\0]/.test(s)), (lines, id) => {
        const text = [...lines, `id: ${id}`].join('\n') + '\n\n';
        const items = parseChunks([enc.encode(text)]);
        const dispatches = items.filter((i) => i.kind === 'dispatch');
        expect(dispatches).toEqual([{ kind: 'dispatch', lastEventId: id, message: null }]);
      }),
    );
  });
});

// ---------------------------------------------------------------------------
describe('性質: 本体経由の配信', () => {
  it('P-17: message リスナーの中で close() すると、同じチャンクの残りは配信しない', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 8 }).chain((n) => fc.tuple(fc.constant(n), fc.integer({ min: 1, max: n }))), ([n, k]) =>
        fresh(async () => {
          const stream = createEventStream(URL_OK);
          const got: string[] = [];
          stream.on('message', (m) => {
            got.push(m.data);
            if (got.length === k) stream.close();
          });
          net.last.respond();
          await settle();
          net.last.send(Array.from({ length: n }, (_, i) => `data: ${i}\n\n`).join(''));
          await settle();
          expect(got).toEqual(Array.from({ length: k }, (_, i) => String(i)));
        }),
      ),
      { numRuns: 100 },
    );
  });

  it('P-18: open や error のリスナーの中で close() すると、それ以降は要求も配信もない', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('open', 'error'), fc.integer({ min: 0, max: 3 }), (type, cycles) =>
        fresh(async () => {
          const stream = createEventStream(URL_OK, { retryMs: 1 });
          const { log } = record(stream);
          let seen = 0;
          stream.on(type, () => {
            if (seen++ === cycles) stream.close();
          });
          for (let i = 0; i <= cycles && stream.readyState !== 'closed'; i++) {
            net.last.respond();
            await settle();
            if (stream.readyState === 'open') net.last.end();
            await settle();
            vi.advanceTimersByTime(1);
          }
          const requests = net.requests.length;
          const logLength = log.length;
          vi.advanceTimersByTime(1000);
          await settle();
          expect(stream.readyState).toBe('closed');
          expect(net.requests).toHaveLength(requests);
          expect(log).toHaveLength(logLength);
          expect(log.at(-1)).toBe('close@closed');
        }),
      ),
      { numRuns: 50 },
    );
  });

  it('P-20: サーバーのイベント型(open/error/close を含む)は message として ev.event で届く', async () => {
    const eventName = fc.oneof(fc.constantFrom('open', 'error', 'close', 'message'), fc.string({ unit: 'grapheme', minLength: 1, maxLength: 5 }).filter((s) => !/[\r\n]/.test(s)));
    await fc.assert(
      fc.asyncProperty(eventName, (name) =>
        fresh(async () => {
          const { stream, log } = await openStream();
          net.last.send(`event: ${name}\ndata: x\n\n`);
          await settle();
          expect(log).toEqual(['open@open', `message:${JSON.stringify({ event: name, data: 'x' })}@open`]);
          stream.close();
        }),
      ),
      { numRuns: 100 },
    );
  });

  it('P-21: 200 以外(5xx/408/429 を除く)か Content-Type 違いでは、error → close を 1 回ずつで、要求は 1 回だけ', async () => {
    const failing = fc.oneof(
      fc.integer({ min: 201, max: 599 }).filter((s) => !TRANSIENT(s)).map((status) => ({ status, ct: 'text/event-stream' as string | null })),
      fc.string({ unit: 'grapheme-ascii', maxLength: 30 })
        .filter((s) => /^[\x20-\x7e]*$/.test(s) && essenceOf(s) !== 'text/event-stream')
        .map((ct) => ({ status: 200, ct: ct as string | null })),
      fc.constant({ status: 200, ct: null as string | null }),
      // HTTP の空白でない空白(NBSP、U+0085)を前後に付けた値は、essence が一致しない(SPEC §11 D-4)
      fc.constantFrom('\u00a0text/event-stream', 'text/event-stream\u00a0', '\u0085text/event-stream').map((ct) => ({ status: 200, ct: ct as string | null })),
    );
    await fc.assert(
      fc.asyncProperty(failing, ({ status, ct }) =>
        fresh(async () => {
          const stream = createEventStream(URL_OK, { retryMs: 1 });
          const { log } = record(stream);
          net.last.respond(status, ct);
          await settle();
          vi.advanceTimersByTime(100);
          await settle();
          expect(stream.readyState).toBe('closed');
          expect(log).toEqual([status === 200 ? 'error:content-type@closed' : `error:http-status:${status}@closed`, 'close@closed']);
          expect(net.requests).toHaveLength(1);
        }),
      ),
      { numRuns: 200 },
    );
  });

  it('P-30: 同じ関数を何度登録しても 1 回だけ呼ばれ、配信中に登録したリスナーはその配信では呼ばれない', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 1, max: 4 }), (times, n) =>
        fresh(async () => {
          const stream = createEventStream(URL_OK);
          let calls = 0;
          const fn = () => {
            calls++;
          };
          for (let i = 0; i < times; i++) stream.on('message', fn);
          const late: string[] = [];
          stream.on('message', (m) => {
            stream.on('message', () => late.push(m.data)); // 毎回新しい関数を登録する
          });
          net.last.respond();
          await settle();
          net.last.send(Array.from({ length: n }, (_, i) => `data: ${i}\n\n`).join(''));
          await settle();
          expect(calls).toBe(n);
          // i 番目の配信で登録したリスナーは、i+1 番目以降の配信で呼ばれる
          expect(late).toHaveLength((n * (n - 1)) / 2);
          stream.close();
        }),
      ),
      { numRuns: 50 },
    );
  });
});

// ---------------------------------------------------------------------------
describe('性質: 生成時', () => {
  it('P-19: 不正な URL や http/https 以外の scheme では SyntaxError を同期的に投げ、要求を送らない', () => {
    const bad = fc.oneof(
      fc.string({ maxLength: 10 }).filter((s) => !URL.canParse(s)),
      fc.constantFrom('data:', 'file:', 'ws:', 'wss:', 'ftp:', 'blob:', 'javascript:', 'mailto:', 'about:').chain((scheme) =>
        fc.webSegment().map((seg) => `${scheme}//example.test/${seg}`),
      ),
    );
    fc.assert(
      fc.property(bad, (url) => {
        const before = net.requests.length;
        let thrown: unknown;
        try {
          createEventStream(url);
        } catch (e) {
          thrown = e;
        }
        expect(thrown).toBeInstanceOf(DOMException);
        expect((thrown as DOMException).name).toBe('SyntaxError');
        expect(net.requests).toHaveLength(before);
      }),
      { numRuns: 300 },
    );
  });

  it('P-22: どんな options(中止済みの signal を含む)でも、createEventStream の中ではイベントを配信しない', async () => {
    const opts = fc.record(
      {
        retryMs: fc.integer({ min: 0, max: 5000 }),
        headers: fc.constantFrom({}, { 'last-event-id': 'x' }, { accept: 'text/html' }),
        aborted: fc.boolean(),
      },
      { requiredKeys: ['aborted'] },
    );
    await fc.assert(
      fc.asyncProperty(opts, ({ aborted, ...rest }) =>
        fresh(async () => {
          const ac = new AbortController();
          if (aborted) ac.abort();
          const calls: string[] = [];
          const stream = createEventStream(URL_OK, { ...rest, signal: ac.signal });
          // 生成から戻った時点で、まだ何も配信されていない(登録する前に配信されていたら取りこぼす)
          for (const type of ['open', 'message', 'error', 'close'] as const) stream.on(type, () => calls.push(type));
          expect(calls).toEqual([]);
          if (!aborted) {
            net.last.respond();
          }
          await settle();
          expect(calls).toEqual([aborted ? 'close' : 'open']);
          stream.close();
        }),
      ),
      { numRuns: 100 },
    );
  });

  it('P-25: 中止済みの signal で生成すると、要求を送らず、すぐに closed で、close だけを 1 回配信する', async () => {
    await fc.assert(
      fc.asyncProperty(fc.option(fc.integer({ min: 0, max: 5000 }), { nil: undefined }), fc.anything(), (retryMs, reason) =>
        fresh(async () => {
          const ac = new AbortController();
          ac.abort(reason);
          const stream = createEventStream(URL_OK, retryMs === undefined ? { signal: ac.signal } : { signal: ac.signal, retryMs });
          const { log } = record(stream);
          expect(stream.readyState).toBe('closed');
          await settle();
          vi.advanceTimersByTime(10_000);
          await settle();
          expect(log).toEqual(['close@closed']);
          expect(net.requests).toHaveLength(0);
        }),
      ),
      { numRuns: 50 },
    );
  });

  it('P-28: 不正な options/retryMs/headers/signal では同期的に TypeError か RangeError を投げ、要求を送らない', () => {
    const badRetryRange = fc.oneof(
      fc.double({ noNaN: false }).filter((d) => !(Number.isInteger(d) && d >= 0 && d <= MAX_RETRY_MS)),
      fc.integer({ max: -1 }),
      fc.maxSafeNat().map((n) => n + MAX_RETRY_MS + 1),
    );
    const badRetryType = fc.oneof(fc.string(), fc.boolean(), fc.constant(null), fc.object(), fc.bigInt());
    const badSignal = fc.oneof(fc.constant(null), fc.object(), fc.string(), fc.integer());
    const badHeaderName = fc.string({ minLength: 1, maxLength: 5 }).filter((s) => !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(s));
    const badOptions = fc.oneof(fc.constant(null), fc.integer(), fc.string(), fc.boolean());
    const bad = fc.oneof(
      badRetryRange.map((retryMs) => ({ options: { retryMs } as unknown, error: RangeError as ErrorConstructor })),
      badRetryType.map((retryMs) => ({ options: { retryMs } as unknown, error: TypeError as ErrorConstructor })),
      badSignal.map((signal) => ({ options: { signal } as unknown, error: TypeError as ErrorConstructor })),
      badHeaderName.map((name) => ({ options: { headers: { [name]: 'v' } } as unknown, error: TypeError as ErrorConstructor })),
      badOptions.map((options) => ({ options: options as unknown, error: TypeError as ErrorConstructor })),
    );
    fc.assert(
      fc.property(bad, ({ options, error }) => {
        const before = net.requests.length;
        expect(() => createEventStream(URL_OK, options as EventStreamOptions)).toThrow(error);
        expect(net.requests).toHaveLength(before);
      }),
      { numRuns: 500 },
    );
  });

  it('P-29: 利用者の Accept は上書きされ、利用者の Last-Event-ID は最初から送られ、受け取った id で置き換わる', async () => {
    const token = fc.string({ unit: 'grapheme-ascii', minLength: 1, maxLength: 8 }).filter((s) => /^[!-~]+$/.test(s));
    await fc.assert(
      fc.asyncProperty(token, token, token, (accept, saved, received) =>
        fresh(async () => {
          const stream = createEventStream(URL_OK, { retryMs: 1, headers: { Accept: accept, 'Last-Event-ID': saved } });
          expect(net.last.headers.get('accept')).toBe('text/event-stream');
          expect(net.last.headers.get('last-event-id')).toBe(saved);
          net.last.respond();
          await settle();
          net.last.send(`id: ${received}\n\n`);
          net.last.end();
          await settle();
          vi.advanceTimersByTime(1);
          expect(net.last.headers.get('last-event-id')).toBe(received);
          expect(net.last.headers.get('accept')).toBe('text/event-stream');
          stream.close();
        }),
      ),
      { numRuns: 100 },
    );
  });
});

// ---------------------------------------------------------------------------
describe('性質: リスナーの例外(子プロセス)', () => {
  const run = promisify(execFile);
  const fixture = fileURLToPath(new URL('./fixtures/listener-throws.mjs', import.meta.url));
  const dist = pathToFileURL(fileURLToPath(new URL('../dist/index.js', import.meta.url))).href;

  it('P-27 / B-71: リスナーが投げても、ほかのリスナーとストリームは続き、例外は uncaughtException になる', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('open', 'message', 'error', 'close'), async (type) => {
        const { stdout } = await run(process.execPath, [fixture, dist, type], { timeout: 10_000 });
        const result = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}') as {
          uncaught: string[];
          calls: string[];
          states: string[];
          requests: number;
        };
        // ほかのリスナー(記録用)は、例外があっても同じ順に呼ばれる
        expect(result.calls).toEqual(['open', 'message:one', 'message:two', 'error', 'open', 'message:three', 'close']);
        expect(result.states).toEqual(['open', 'open', 'open', 'connecting', 'open', 'open', 'closed']);
        expect(result.requests).toBe(2);
        // 投げた例外は、投げた回数だけ uncaughtException として現れる
        const times = { open: 2, message: 3, error: 1, close: 1 }[type];
        expect(result.uncaught).toEqual(Array.from({ length: times }, () => `boom-${type}`));
      }),
      { numRuns: 4, examples: [['open'], ['message'], ['error'], ['close']] },
    );
  });
});
