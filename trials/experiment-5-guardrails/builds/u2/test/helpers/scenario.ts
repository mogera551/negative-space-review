import fc from 'fast-check';
import { TimeoutError } from '../../src/errors.ts';
import type { UploadQueueOptions } from '../../src/types.ts';
import { bytes, type FakeAttempt, type Harness, makeHarness, settle, track, type Tracked } from './fake.ts';

export type Op =
  | { readonly t: 'add'; readonly name: number; readonly size: number }
  | { readonly t: 'cancel'; readonly pick: number }
  /** add して、静まる前(同じ同期区間)に cancel する。 */
  | { readonly t: 'addCancel'; readonly name: number; readonly size: number }
  | { readonly t: 'pause' }
  | { readonly t: 'resume' }
  | { readonly t: 'status'; readonly pick: number; readonly status: number }
  | { readonly t: 'net'; readonly pick: number }
  | { readonly t: 'timeout'; readonly pick: number }
  | { readonly t: 'progress'; readonly pick: number; readonly frac: number }
  | { readonly t: 'fire'; readonly pick: number }
  | { readonly t: 'idle' };

export const STATUSES = [200, 201, 204, 301, 302, 400, 404, 408, 413, 425, 429, 500, 503, 700];

export function opArb(nameCount = 4): fc.Arbitrary<Op> {
  const pick = fc.nat({ max: 20 });
  return fc.oneof(
    { arbitrary: fc.record({ t: fc.constant('add' as const), name: fc.nat({ max: nameCount - 1 }), size: fc.nat({ max: 6 }) }), weight: 4 },
    { arbitrary: fc.record({ t: fc.constant('cancel' as const), pick }), weight: 1 },
    { arbitrary: fc.record({ t: fc.constant('addCancel' as const), name: fc.nat({ max: nameCount - 1 }), size: fc.nat({ max: 6 }) }), weight: 1 },
    { arbitrary: fc.record({ t: fc.constant('pause' as const) }), weight: 1 },
    { arbitrary: fc.record({ t: fc.constant('resume' as const) }), weight: 1 },
    { arbitrary: fc.record({ t: fc.constant('status' as const), pick, status: fc.constantFrom(...STATUSES) }), weight: 4 },
    { arbitrary: fc.record({ t: fc.constant('net' as const), pick }), weight: 2 },
    { arbitrary: fc.record({ t: fc.constant('timeout' as const), pick }), weight: 1 },
    { arbitrary: fc.record({ t: fc.constant('progress' as const), pick, frac: fc.double({ min: 0, max: 1, noNaN: true }) }), weight: 2 },
    { arbitrary: fc.record({ t: fc.constant('fire' as const), pick }), weight: 3 },
    { arbitrary: fc.record({ t: fc.constant('idle' as const) }), weight: 1 },
  );
}

export const configArb = fc.record({
  concurrency: fc.integer({ min: 1, max: 3 }),
  retries: fc.integer({ min: 0, max: 3 }),
});

export interface Added {
  readonly id: string;
  readonly name: string;
  readonly data: Uint8Array;
  readonly step: number;
}

export interface IdleCall {
  readonly tracked: Tracked;
  readonly step: number;
  /** 解決した時点の観測。 */
  atResolve?: { pendingAttempts: number; pendingTimers: number; attempts: number; step: number };
}

export interface ScenarioContext {
  readonly h: Harness;
  readonly concurrency: number;
  readonly retries: number;
  paused: boolean;
  step: number;
  readonly added: Added[];
  readonly idle: IdleCall[];
  /** 試行が始まった時点の情報。 */
  readonly starts: Array<{ attempt: FakeAttempt; paused: boolean; step: number; firstForItem: boolean }>;
  /** add か resume を最後に呼んだ手順。 */
  lastAddOrResume: number;
  readonly startedNames: Set<string>;
  readonly resumeSteps: number[];
  /** 終わる前に取り消した項目: 取消の時点のイベント数・試行数・送信中の試行。 */
  readonly cancelled: Map<string, { step: number; events: number; attempts: number; pending: FakeAttempt | undefined }>;
}

export interface ScenarioOptions {
  readonly concurrency: number;
  readonly retries: number;
  /** true なら add のたびに新しい name を使う。 */
  readonly uniqueNames?: boolean;
  readonly afterStep?: (ctx: ScenarioContext, op: Op) => void;
  readonly onStart?: (ctx: ScenarioContext, attempt: FakeAttempt) => void;
}

/** 偽の送り手で操作列を流す。操作が当てはまらないときは飛ばす。 */
export async function runScenario(options: ScenarioOptions, ops: readonly Op[]): Promise<ScenarioContext> {
  const queueOptions: Partial<UploadQueueOptions> = { concurrency: options.concurrency, retries: options.retries };
  const h = makeHarness(queueOptions);
  const ctx: ScenarioContext = {
    h,
    concurrency: options.concurrency,
    retries: options.retries,
    paused: false,
    step: 0,
    added: [],
    idle: [],
    starts: [],
    lastAddOrResume: -1,
    startedNames: new Set(),
    resumeSteps: [],
    cancelled: new Map(),
  };
  h.transport.onStart = (attempt) => {
    // firstForItem は name ごとに数える。項目ごとに確かめる性質では uniqueNames を使う
    const firstForItem = !ctx.startedNames.has(attempt.name);
    ctx.startedNames.add(attempt.name);
    ctx.starts.push({ attempt, paused: ctx.paused, step: ctx.step, firstForItem });
    options.onStart?.(ctx, attempt);
  };
  let addCount = 0;
  for (const op of ops) {
    ctx.step += 1;
    switch (op.t) {
      case 'add': {
        const name = options.uniqueNames === true ? `f${String(addCount)}` : `n${String(op.name)}`;
        addCount += 1;
        const data = bytes(op.size, addCount);
        ctx.lastAddOrResume = ctx.step;
        const id = h.queue.add({ name, data });
        ctx.added.push({ id, name, data, step: ctx.step });
        break;
      }
      case 'addCancel': {
        const name = options.uniqueNames === true ? `f${String(addCount)}` : `n${String(op.name)}`;
        addCount += 1;
        const data = bytes(op.size, addCount);
        ctx.lastAddOrResume = ctx.step;
        const id = h.queue.add({ name, data });
        ctx.added.push({ id, name, data, step: ctx.step });
        const pending = h.transport.pending().find((a) => a.name === name);
        ctx.cancelled.set(id, { step: ctx.step, events: h.eventsFor(id).length, attempts: h.transport.countFor(name), pending });
        h.queue.cancel(id);
        break;
      }
      case 'cancel': {
        const ids = [...ctx.added.map((a) => a.id), 'unknown-id'];
        const id = ids[op.pick % ids.length] ?? 'unknown-id';
        const added = ctx.added.find((a) => a.id === id);
        const pending = added === undefined ? undefined : h.transport.pending().find((a) => a.name === added.name);
        const live = added !== undefined && !ctx.cancelled.has(id) && !h.events.some((e) => e.id === id && e.type !== 'progress');
        h.queue.cancel(id);
        if (live) {
          ctx.cancelled.set(id, { step: ctx.step, events: h.eventsFor(id).length, attempts: added === undefined ? 0 : h.transport.countFor(added.name), pending });
        }
        break;
      }
      case 'pause':
        h.queue.pause();
        ctx.paused = true;
        break;
      case 'resume':
        ctx.lastAddOrResume = ctx.step;
        ctx.resumeSteps.push(ctx.step);
        ctx.paused = false;
        h.queue.resume();
        break;
      case 'status':
      case 'net':
      case 'timeout':
      case 'progress': {
        const pending = h.transport.pending();
        const attempt = pending[op.pick % Math.max(pending.length, 1)];
        if (attempt === undefined) {
          break;
        }
        if (op.t === 'status') {
          attempt.respond(op.status, `S${String(op.status)}`);
        } else if (op.t === 'net') {
          attempt.fail(new Error('network down'));
        } else if (op.t === 'timeout') {
          attempt.fail(new TimeoutError('timed out'));
        } else {
          attempt.progress(Math.floor(attempt.request.body.byteLength * op.frac));
        }
        break;
      }
      case 'fire': {
        const timers = h.timers.pending();
        const timer = timers[op.pick % Math.max(timers.length, 1)];
        if (timer !== undefined) {
          h.timers.fire(timer);
        }
        break;
      }
      case 'idle': {
        const call: IdleCall = { tracked: { resolved: false, rejected: false }, step: ctx.step };
        const promise = h.queue.onIdle();
        const tracked = track(promise);
        Object.assign(call, { tracked });
        promise.then(() => {
          call.atResolve = {
            pendingAttempts: h.transport.pending().length,
            pendingTimers: h.timers.pending().length,
            attempts: h.transport.attempts.length,
            step: ctx.step,
          };
        }, () => {});
        ctx.idle.push(call);
        break;
      }
    }
    await settle();
    options.afterStep?.(ctx, op);
  }
  return ctx;
}

export const opsArb = (nameCount = 4, maxLength = 40): fc.Arbitrary<Op[]> => fc.array(opArb(nameCount), { maxLength });
