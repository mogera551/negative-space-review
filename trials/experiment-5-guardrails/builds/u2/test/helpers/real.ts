import { randomUUID } from 'node:crypto';
import { createQueueWith, type QueueInternals } from '../../src/queue.ts';
import { createHttpTransport } from '../../src/transport.ts';
import type { UploadQueue, UploadQueueOptions } from '../../src/types.ts';
import type { RecordedEvent } from './fake.ts';

export interface RealHarness {
  readonly queue: UploadQueue;
  readonly events: RecordedEvent[];
  readonly listenerErrors: unknown[];
  eventsFor(id: string): RecordedEvent[];
}

/** 本物の HTTP の送り手と本物のタイマーで待ち行列を作る。待ち時間だけを短くする。 */
export function makeRealQueue(
  options: UploadQueueOptions,
  settings: { idleTimeoutMs?: number; chunkSize?: number; retryDelayMs?: number } = {},
  overrides: Partial<QueueInternals> = {},
): RealHarness {
  const listenerErrors: unknown[] = [];
  const queue = createQueueWith(options, {
    transport: createHttpTransport({
      idleTimeoutMs: settings.idleTimeoutMs ?? 2000,
      chunkSize: settings.chunkSize ?? 64 * 1024,
    }),
    timers: {
      setTimeout: (callback, ms) => setTimeout(callback, ms),
      clearTimeout: (handle) => {
        clearTimeout(handle as NodeJS.Timeout);
      },
    },
    retryDelayMs: () => settings.retryDelayMs ?? 5,
    newId: () => randomUUID(),
    reportListenerError: (error) => {
      listenerErrors.push(error);
    },
    ...overrides,
  });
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
  return { queue, events, listenerErrors, eventsFor: (id) => events.filter((event) => event.id === id) };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
