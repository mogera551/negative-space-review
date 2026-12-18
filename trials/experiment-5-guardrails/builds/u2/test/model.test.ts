// SPEC.md の状態とイベントの表(ledger.md T-1 / T-2)のモデルベーステスト。
// 仕様をそのまま書き下したモデルと、偽の送り手・偽の時計で動かした本物を、コマンドごとに突き合わせる。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import { HttpStatusError, TimeoutError } from '../src/errors.ts';
import { bytes, type Harness, makeHarness, must, sameBytes, settle, track, type Tracked } from './helpers/fake.ts';

type MPhase = 'queued' | 'sending' | 'retryWait' | 'retryDue' | 'done' | 'failed' | 'cancelled';

interface MItem {
  readonly id: string;
  readonly name: string;
  readonly data: Uint8Array;
  readonly seq: number;
  phase: MPhase;
  resends: number;
  lastSent: number;
  timerIndex: number;
}

type MEvent = { type: 'progress'; sent: number; total: number } | { type: 'done' } | { type: 'failed'; error: string };

interface Model {
  readonly concurrency: number;
  readonly retries: number;
  paused: boolean;
  readonly items: MItem[];
  timerCount: number;
  readonly events: Map<string, MEvent[]>;
  /** onIdle の呼び出しごとに、解決しているべきか。 */
  readonly idle: boolean[];
  extraListeners: number;
  extraCalls: number;
}

interface Real {
  readonly h: Harness;
  readonly idle: Tracked[];
  extraCalls: number;
}

const coverage = new Set<string>();

// ---- 仕様のモデル ----

const isActive = (item: MItem): boolean => item.phase === 'sending' || item.phase === 'retryWait' || item.phase === 'retryDue';
const isLive = (item: MItem): boolean => item.phase === 'queued' || isActive(item);
const isIdle = (m: Model): boolean => !m.items.some(isLive);
const sending = (m: Model): MItem[] => m.items.filter((i) => i.phase === 'sending');

function t1State(m: Model): string {
  if (!m.paused) {
    return isIdle(m) ? 'S1' : 'S2';
  } else if (sending(m).length > 0) {
    return 'S3';
  } else {
    return isIdle(m) ? 'S5' : 'S4';
  }
}

const J: Record<MPhase, string> = {
  queued: 'J1',
  sending: 'J2',
  retryWait: 'J3',
  retryDue: 'J3',
  done: 'J4',
  failed: 'J5',
  cancelled: 'J6',
};

function cover1(m: Model, event: string): void {
  coverage.add(`T1:${t1State(m)}:${event}`);
}

function cover2(item: MItem, event: string): void {
  coverage.add(`T2:${J[item.phase]}:${event}`);
}

function emit(m: Model, item: MItem, event: MEvent): void {
  must(m.events.get(item.id)).push(event);
  m.extraCalls += m.extraListeners;
}

function start(m: Model, item: MItem): void {
  cover2(item, 'F3');
  item.phase = 'sending';
  item.lastSent = 0;
  emit(m, item, { type: 'progress', sent: 0, total: item.data.byteLength });
}

/** SPEC-21, SPEC-23, SPEC-44, SPEC-51 */
function pump(m: Model): void {
  while (!m.paused) {
    const active = m.items.filter(isActive);
    if (active.length >= m.concurrency) {
      return;
    }
    const busy = new Set(active.map((i) => i.name));
    const next = m.items.find((i) => i.phase === 'queued' && !busy.has(i.name));
    if (next === undefined) {
      return;
    }
    start(m, next);
  }
}

function finishIdle(m: Model): void {
  if (isIdle(m)) {
    m.idle.fill(true);
  }
}

const delayFor = (resend: number): number => Math.min(250 * 2 ** (resend - 1), 10_000);

type Outcome = { kind: 'status'; status: number } | { kind: 'net' } | { kind: 'timeout' };

/** SPEC-30 */
function classify(outcome: Outcome): 'success' | 'retryable' | 'fatal' {
  if (outcome.kind !== 'status') {
    return 'retryable';
  }
  const s = outcome.status;
  if (s >= 200 && s < 300) {
    return 'success';
  }
  if (s === 408 || s === 425 || s === 429 || (s >= 500 && s < 600)) {
    return 'retryable';
  }
  return 'fatal';
}

function errorKey(outcome: Outcome): string {
  switch (outcome.kind) {
    case 'status':
      return `http:${String(outcome.status)}`;
    case 'net':
      return 'Error:network down';
    case 'timeout':
      return 'TimeoutError:timed out';
  }
}

function realErrorKey(error: Error): string {
  if (error instanceof HttpStatusError) {
    return `http:${String((error.cause as { status: number }).status)}`;
  }
  return `${error.name}:${error.message}`;
}

// ---- 突き合わせ ----

async function compare(m: Model, r: Real): Promise<void> {
  await settle();
  finishIdle(m);
  const h = r.h;
  // 送信中(INV-01, INV-04, INV-09)
  const modelSending = sending(m).map((i) => i.name).sort();
  const realSending = h.transport.pending().map((a) => a.name).sort();
  assert.deepEqual(realSending, modelSending, 'sending');
  assert.ok(realSending.length + h.timers.pending().length <= m.concurrency, 'INV-01');
  for (const item of sending(m)) {
    const attempt = h.transport.pendingFor(item.name);
    assert.ok(sameBytes(attempt.body, item.data), 'INV-04 body');
    assert.equal(attempt.request.url.pathname, `/up/${item.name}`, 'INV-04 path');
  }
  // 再送待ちの時計(SPEC-33)
  const waiting = m.items.filter((i) => i.phase === 'retryWait');
  assert.equal(h.timers.pending().length, waiting.length, 'retry timers');
  for (const item of waiting) {
    const entry = must(h.timers.entries[item.timerIndex]);
    assert.ok(!entry.cleared && !entry.fired, 'timer state');
    assert.equal(entry.ms, delayFor(item.resends), 'retry delay');
  }
  // イベント
  for (const item of m.items) {
    const actual = h.eventsFor(item.id).map((e): MEvent => {
      switch (e.type) {
        case 'progress':
          return { type: 'progress', sent: e.sent, total: e.total };
        case 'done':
          return { type: 'done' };
        case 'failed':
          return { type: 'failed', error: realErrorKey(e.error) };
      }
    });
    assert.deepEqual(actual, m.events.get(item.id), `events of ${item.name}`);
  }
  // onIdle
  assert.deepEqual(r.idle.map((t) => t.resolved), m.idle, 'onIdle');
  assert.ok(r.idle.every((t) => !t.rejected), 'INV-07');
  assert.equal(r.extraCalls, m.extraCalls, 'extra listeners');
  assert.deepEqual(h.listenerErrors, []);
}

// ---- コマンド ----

type Cmd = fc.AsyncCommand<Model, Real>;

class AddCmd implements Cmd {
  readonly nameIndex: number;
  readonly size: number;
  constructor(nameIndex: number, size: number) {
    this.nameIndex = nameIndex;
    this.size = size;
  }
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    const name = `n${String(this.nameIndex)}`;
    cover1(m, 'E1');
    for (const item of m.items.filter((i) => i.name === name)) {
      cover2(item, 'F2');
    }
    coverage.add('T2:J0:F1');
    const data = bytes(this.size, m.items.length);
    const id = r.h.queue.add({ name, data });
    const item: MItem = { id, name, data, seq: m.items.length, phase: 'queued', resends: 0, lastSent: 0, timerIndex: -1 };
    m.items.push(item);
    m.events.set(id, []);
    pump(m);
    await compare(m, r);
  }
  toString(): string {
    return `add(n${String(this.nameIndex)}, ${String(this.size)})`;
  }
}

class CancelCmd implements Cmd {
  readonly pick: number;
  constructor(pick: number) {
    this.pick = pick;
  }
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    const target = m.items[this.pick % (m.items.length + 1)];
    if (target === undefined) {
      cover1(m, 'E3');
      coverage.add('T2:J0:F10');
      r.h.queue.cancel('unknown-id');
    } else {
      cover1(m, isLive(target) ? 'E2' : 'E3');
      cover2(target, 'F10');
      r.h.queue.cancel(target.id);
      if (isLive(target)) {
        target.phase = 'cancelled';
        pump(m);
      }
    }
    await compare(m, r);
  }
  toString(): string {
    return `cancel(${String(this.pick)})`;
  }
}

/** add して、静まる前(同じ同期区間)に cancel する。積まれた progress は配られない(SPEC-61)。 */
class AddCancelCmd implements Cmd {
  readonly nameIndex: number;
  constructor(nameIndex: number) {
    this.nameIndex = nameIndex;
  }
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    const name = `n${String(this.nameIndex)}`;
    cover1(m, 'E1');
    const data = bytes(2, m.items.length);
    const id = r.h.queue.add({ name, data });
    const item: MItem = { id, name, data, seq: m.items.length, phase: 'queued', resends: 0, lastSent: 0, timerIndex: -1 };
    m.items.push(item);
    m.events.set(id, []);
    pump(m);
    cover1(m, 'E2');
    cover2(item, 'F10');
    r.h.queue.cancel(id);
    const undelivered = must(m.events.get(id)).length;
    m.extraCalls -= undelivered * m.extraListeners;
    m.events.set(id, []);
    item.phase = 'cancelled';
    pump(m);
    await compare(m, r);
  }
  toString(): string {
    return `addCancel(n${String(this.nameIndex)})`;
  }
}

class PauseCmd implements Cmd {
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    cover1(m, 'E4');
    m.items.forEach((i) => cover2(i, 'F11'));
    r.h.queue.pause();
    m.paused = true;
    await compare(m, r);
  }
  toString(): string {
    return 'pause';
  }
}

class ResumeCmd implements Cmd {
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    cover1(m, 'E5');
    m.items.forEach((i) => cover2(i, 'F12'));
    r.h.queue.resume();
    if (m.paused) {
      m.paused = false;
      for (const item of m.items.filter((i) => i.phase === 'retryDue')) {
        start(m, item);
      }
      pump(m);
    }
    await compare(m, r);
  }
  toString(): string {
    return 'resume';
  }
}

class FinishCmd implements Cmd {
  readonly pick: number;
  readonly outcome: Outcome;
  constructor(pick: number, outcome: Outcome) {
    this.pick = pick;
    this.outcome = outcome;
  }
  check(m: Model): boolean {
    return sending(m).length > 0;
  }
  async run(m: Model, r: Real): Promise<void> {
    const list = sending(m);
    const item = must(list[this.pick % list.length]);
    const attempt = r.h.transport.pendingFor(item.name);
    const kind = classify(this.outcome);
    const retryLeft = kind === 'retryable' && item.resends < m.retries;
    cover1(m, retryLeft ? 'E7' : 'E6');
    cover2(item, this.outcome.kind === 'timeout' ? 'F8' : kind === 'success' ? 'F5' : retryLeft ? 'F6' : 'F7');
    switch (this.outcome.kind) {
      case 'status':
        attempt.respond(this.outcome.status, 'X');
        break;
      case 'net':
        attempt.fail(new Error('network down'));
        break;
      case 'timeout':
        attempt.fail(new TimeoutError('timed out'));
        break;
    }
    if (kind === 'success') {
      if (item.lastSent < item.data.byteLength) {
        emit(m, item, { type: 'progress', sent: item.data.byteLength, total: item.data.byteLength });
      }
      item.phase = 'done';
      emit(m, item, { type: 'done' });
    } else if (retryLeft) {
      item.resends += 1;
      item.phase = 'retryWait';
      item.timerIndex = m.timerCount++;
    } else {
      item.phase = 'failed';
      emit(m, item, { type: 'failed', error: errorKey(this.outcome) });
    }
    pump(m);
    await compare(m, r);
  }
  toString(): string {
    return `finish(${String(this.pick)}, ${JSON.stringify(this.outcome)})`;
  }
}

class ProgressCmd implements Cmd {
  readonly pick: number;
  readonly fraction: number;
  constructor(pick: number, fraction: number) {
    this.pick = pick;
    this.fraction = fraction;
  }
  check(m: Model): boolean {
    return sending(m).length > 0;
  }
  async run(m: Model, r: Real): Promise<void> {
    const list = sending(m);
    const item = must(list[this.pick % list.length]);
    cover2(item, 'F4');
    const sent = Math.floor(item.data.byteLength * this.fraction);
    r.h.transport.pendingFor(item.name).progress(sent);
    if (sent > item.lastSent) {
      item.lastSent = sent;
      emit(m, item, { type: 'progress', sent, total: item.data.byteLength });
    }
    await compare(m, r);
  }
  toString(): string {
    return `progress(${String(this.pick)}, ${String(this.fraction)})`;
  }
}

class FireCmd implements Cmd {
  readonly pick: number;
  constructor(pick: number) {
    this.pick = pick;
  }
  check(m: Model): boolean {
    return m.items.some((i) => i.phase === 'retryWait');
  }
  async run(m: Model, r: Real): Promise<void> {
    const list = m.items.filter((i) => i.phase === 'retryWait');
    const item = must(list[this.pick % list.length]);
    cover1(m, 'E8');
    cover2(item, 'F9');
    r.h.timers.fire(must(r.h.timers.entries[item.timerIndex]));
    if (m.paused) {
      item.phase = 'retryDue';
    } else {
      start(m, item);
    }
    await compare(m, r);
  }
  toString(): string {
    return `fire(${String(this.pick)})`;
  }
}

class OnIdleCmd implements Cmd {
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    cover1(m, 'E9');
    r.idle.push(track(r.h.queue.onIdle()));
    m.idle.push(isIdle(m));
    await compare(m, r);
  }
  toString(): string {
    return 'onIdle';
  }
}

class OnCmd implements Cmd {
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    cover1(m, 'E10');
    const count = (): void => {
      r.extraCalls += 1;
    };
    r.h.queue.on('progress', count);
    r.h.queue.on('done', count);
    r.h.queue.on('failed', count);
    m.extraListeners += 1;
    await compare(m, r);
  }
  toString(): string {
    return 'on';
  }
}

const outcomeArb: fc.Arbitrary<Outcome> = fc.oneof(
  fc.constantFrom(200, 204).map((status): Outcome => ({ kind: 'status', status })),
  fc.constantFrom(200, 201, 204, 301, 400, 404, 408, 425, 429, 500, 503, 700).map((status): Outcome => ({ kind: 'status', status })),
  fc.constant<Outcome>({ kind: 'net' }),
  fc.constant<Outcome>({ kind: 'timeout' }),
);

const pickArb = fc.nat({ max: 10 });

const commandArbs: Array<fc.Arbitrary<Cmd>> = [
    fc.tuple(fc.nat({ max: 3 }), fc.nat({ max: 6 })).map(([n, s]) => new AddCmd(n, s)),
    pickArb.map((p) => new CancelCmd(p)),
    fc.nat({ max: 3 }).map((n) => new AddCancelCmd(n)),
    fc.constant(new PauseCmd()),
    fc.constant(new ResumeCmd()),
    fc.tuple(pickArb, outcomeArb).map(([p, o]) => new FinishCmd(p, o)),
    fc.tuple(pickArb, fc.double({ min: 0, max: 1, noNaN: true })).map(([p, f]) => new ProgressCmd(p, f)),
    pickArb.map((p) => new FireCmd(p)),
    fc.constant(new OnIdleCmd()),
    fc.constant(new OnCmd()),
];

const commandsArb = fc.commands(commandArbs, { maxCommands: 80, size: 'large' });

test('T-1 / T-2: 状態とイベントの表どおりに動く(モデルベーステスト)', async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 0, max: 3 }), commandsArb, async (concurrency, retries, cmds) => {
      const setup = (): { model: Model; real: Real } => ({
        model: {
          concurrency,
          retries,
          paused: false,
          items: [],
          timerCount: 0,
          events: new Map(),
          idle: [],
          extraListeners: 0,
          extraCalls: 0,
        },
        real: { h: makeHarness({ concurrency, retries }), idle: [], extraCalls: 0 },
      });
      await fc.asyncModelRun(setup, cmds);
    }),
    { numRuns: 400 },
  );

  // 到達できるセルはすべて通り、到達不能のセルには一度も入っていない
  const t1 = (state: string, events: string[]): string[] => events.map((e) => `T1:${state}:${e}`);
  const all = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9', 'E10'];
  const t2 = (state: string, events: string[]): string[] => events.map((e) => `T2:${state}:${e}`);
  const expected = new Set([
    ...t1('S1', ['E1', 'E3', 'E4', 'E5', 'E9', 'E10']),
    ...t1('S2', all),
    ...t1('S3', all),
    ...t1('S4', ['E1', 'E2', 'E3', 'E4', 'E5', 'E8', 'E9', 'E10']),
    ...t1('S5', ['E1', 'E3', 'E4', 'E5', 'E9', 'E10']),
    ...t2('J0', ['F1', 'F10']),
    ...t2('J1', ['F2', 'F3', 'F10', 'F11', 'F12']),
    ...t2('J2', ['F2', 'F4', 'F5', 'F6', 'F7', 'F8', 'F10', 'F11', 'F12']),
    ...t2('J3', ['F2', 'F3', 'F9', 'F10', 'F11', 'F12']),
    ...t2('J4', ['F2', 'F10', 'F11', 'F12']),
    ...t2('J5', ['F2', 'F10', 'F11', 'F12']),
    ...t2('J6', ['F2', 'F10', 'F11', 'F12']),
  ]);
  const missing = [...expected].filter((cell) => !coverage.has(cell));
  const unexpected = [...coverage].filter((cell) => !expected.has(cell));
  assert.deepEqual(missing, [], '通っていないセル');
  assert.deepEqual(unexpected, [], '到達不能のはずのセル');
});
