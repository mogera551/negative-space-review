import { AbortError } from '../../src/errors.ts';
import { createQueueWith, retryDelayMs, type QueueInternals, type Timers } from '../../src/queue.ts';
import type { Transport, TransportRequest, TransportResponse } from '../../src/transport.ts';
import type { UploadQueue, UploadQueueOptions } from '../../src/types.ts';

export const BASE = 'http://fake.test/up';

export function must<T>(value: T | undefined | null, message = 'value is missing'): T {
  if (value === undefined || value === null) {
    throw new Error(message);
  }
  return value;
}

/** 偽の送り手が受けた 1 回の試行。テストが結果を決める。 */
export class FakeAttempt {
  readonly request: TransportRequest;
  /** 呼ばれた時点の本文の写し。 */
  readonly body: Uint8Array;
  settled = false;
  aborted = false;
  readonly #resolve: (response: TransportResponse) => void;
  readonly #reject: (error: unknown) => void;

  constructor(
    request: TransportRequest,
    resolve: (response: TransportResponse) => void,
    reject: (error: unknown) => void,
  ) {
    this.request = request;
    this.body = new Uint8Array(request.body);
    this.#resolve = resolve;
    this.#reject = reject;
    request.signal.addEventListener('abort', () => {
      this.aborted = true;
      this.#settle(() => {
        this.#reject(new AbortError('aborted'));
      });
    });
  }

  /** URL から name を取り出す。 */
  get name(): string {
    const prefix = new URL(`${BASE}/`).pathname;
    return this.request.url.pathname.slice(prefix.length).split('/').map(decodeURIComponent).join('/');
  }

  respond(status = 200, statusText = 'OK'): void {
    this.#settle(() => {
      this.#resolve({ status, statusText });
    });
  }

  fail(error: unknown = new Error('network down')): void {
    this.#settle(() => {
      this.#reject(error);
    });
  }

  progress(sent: number): void {
    if (this.settled) {
      throw new Error('test bug: progress after settle');
    }
    this.request.onProgress(sent);
  }

  #settle(action: () => void): void {
    if (this.settled) {
      throw new Error('test bug: attempt settled twice');
    }
    this.settled = true;
    action();
  }
}

export class FakeTransport {
  readonly attempts: FakeAttempt[] = [];
  /** 試行が始まるたびに呼ぶ(不変条件の確かめ用)。 */
  onStart: (attempt: FakeAttempt) => void = () => {};

  readonly fn: Transport = (request) =>
    new Promise<TransportResponse>((resolve, reject) => {
      const attempt = new FakeAttempt(request, resolve, reject);
      this.attempts.push(attempt);
      this.onStart(attempt);
    });

  pending(): FakeAttempt[] {
    return this.attempts.filter((attempt) => !attempt.settled);
  }

  pendingFor(name: string): FakeAttempt {
    const found = this.pending().filter((attempt) => attempt.name === name);
    if (found.length !== 1) {
      throw new Error(`expected exactly one pending attempt for ${name}, got ${String(found.length)}`);
    }
    return must(found[0]);
  }

  countFor(name: string): number {
    return this.attempts.filter((attempt) => attempt.name === name).length;
  }
}

export interface TimerEntry {
  readonly callback: () => void;
  readonly ms: number;
  cleared: boolean;
  fired: boolean;
}

export class FakeTimers implements Timers {
  readonly entries: TimerEntry[] = [];

  setTimeout(callback: () => void, ms: number): unknown {
    const entry: TimerEntry = { callback, ms, cleared: false, fired: false };
    this.entries.push(entry);
    return entry;
  }

  clearTimeout(handle: unknown): void {
    (handle as TimerEntry).cleared = true;
  }

  pending(): TimerEntry[] {
    return this.entries.filter((entry) => !entry.cleared && !entry.fired);
  }

  fire(entry: TimerEntry): void {
    if (entry.cleared || entry.fired) {
      throw new Error('test bug: firing a dead timer');
    }
    entry.fired = true;
    entry.callback();
  }

  fireAll(): void {
    for (const entry of this.pending()) {
      this.fire(entry);
    }
  }
}

export type RecordedEvent =
  | { type: 'progress'; id: string; sent: number; total: number }
  | { type: 'done'; id: string }
  | { type: 'failed'; id: string; error: Error };

export interface Harness {
  readonly queue: UploadQueue;
  readonly transport: FakeTransport;
  readonly timers: FakeTimers;
  readonly events: RecordedEvent[];
  readonly listenerErrors: unknown[];
  eventsFor(id: string): RecordedEvent[];
}

export function makeHarness(
  options: Partial<UploadQueueOptions> = {},
  overrides: Partial<QueueInternals> = {},
): Harness {
  const transport = new FakeTransport();
  const timers = new FakeTimers();
  const listenerErrors: unknown[] = [];
  let counter = 0;
  const internals: QueueInternals = {
    transport: transport.fn,
    timers,
    retryDelayMs,
    newId: () => `id-${String(++counter)}`,
    reportListenerError: (error) => {
      listenerErrors.push(error);
    },
    ...overrides,
  };
  const queue = createQueueWith({ endpoint: BASE, ...options }, internals);
  const events: RecordedEvent[] = [];
  queue.on('progress', (event) => {
    events.push({ type: 'progress', ...event });
  });
  queue.on('done', (event) => {
    events.push({ type: 'done', ...event });
  });
  queue.on('failed', (event) => {
    events.push({ type: 'failed', ...event });
  });
  return {
    queue,
    transport,
    timers,
    events,
    listenerErrors,
    eventsFor: (id) => events.filter((event) => event.id === id),
  };
}

/** マイクロタスクと即時の I/O 待ちを流し切る。 */
export async function settle(rounds = 3): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  }
}

export interface Tracked {
  resolved: boolean;
  rejected: boolean;
}

export function track(promise: Promise<unknown>): Tracked {
  const state: Tracked = { resolved: false, rejected: false };
  promise.then(
    () => {
      state.resolved = true;
    },
    () => {
      state.rejected = true;
    },
  );
  return state;
}

export function bytes(size: number, seed = 0): Uint8Array {
  return Uint8Array.from({ length: size }, (_, i) => (i * 31 + seed * 7 + 1) & 0xff);
}

export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.byteLength === b.byteLength && a.every((value, i) => value === b[i]);
}
