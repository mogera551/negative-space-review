import { randomUUID } from 'node:crypto';
import { UploadCancelledError, isRetryable } from './errors.js';
import { httpPut, type Transport } from './transport.js';

export interface UploadQueueOptions {
  /** 送信先の基点 URL(http: または https:)。各ファイルは `PUT {endpoint}/{name}` で送る。 */
  endpoint: string;
  /** 同時に送る最大本数。1 以上の整数。既定 2。 */
  concurrency?: number;
  /** 失敗したときに送り直す最大回数。0 以上の整数。既定 3(最大 4 回送る)。 */
  retries?: number;
}

export interface UploadFile {
  /** ファイル名。URL の最後の 1 区切りになる(encodeURIComponent で符号化)。 */
  name: string;
  /** 本文。add() 後、送信が終わるまで中身を書き換えないこと(複製はしない)。 */
  data: Uint8Array;
}

export interface ProgressEvent {
  id: string;
  sent: number;
  total: number;
}

export interface DoneEvent {
  id: string;
}

export interface FailedEvent {
  id: string;
  error: Error;
}

export interface UploadQueueEvents {
  progress: ProgressEvent;
  done: DoneEvent;
  failed: FailedEvent;
}

export type UploadQueueEventName = keyof UploadQueueEvents;

export interface UploadQueue {
  /** ファイルを待ち行列の末尾に加え、その id を返す。 */
  add(file: UploadFile): string;
  /** 待ち・送信中・再送待ちのファイルを取り消す。取り消したら true、該当なし(終了済み含む)なら false。 */
  cancel(id: string): boolean;
  /** 新しい送信(再送を含む)を始めないようにする。送信中のものはそのまま続く。 */
  pause(): void;
  /** pause() を解除し、送信を再開する。 */
  resume(): void;
  on<E extends UploadQueueEventName>(event: E, listener: (e: UploadQueueEvents[E]) => void): UploadQueue;
  off<E extends UploadQueueEventName>(event: E, listener: (e: UploadQueueEvents[E]) => void): UploadQueue;
  /** 待ち・送信中・再送待ちのファイルが 1 つもなくなったら解決する。 */
  onIdle(): Promise<void>;
}

/** 実装の差し替え口(テスト用。公開 API には含めない)。 */
export interface QueueInternals {
  transport: Transport;
  /** attempt 回目(1 始まり)の送信が失敗した後、次の送信までの待ち時間(ms)。 */
  retryDelay: (attempt: number) => number;
  /** 無通信タイムアウト(ms)。 */
  timeoutMs: number;
}

export const DEFAULT_CONCURRENCY = 2;
export const DEFAULT_RETRIES = 3;
export const DEFAULT_TIMEOUT_MS = 30_000;

/** 100ms, 200ms, 400ms, ... 上限 5 秒。 */
export function defaultRetryDelay(attempt: number): number {
  return Math.min(100 * 2 ** (attempt - 1), 5_000);
}

const DEFAULT_INTERNALS: QueueInternals = {
  transport: httpPut,
  retryDelay: defaultRetryDelay,
  timeoutMs: DEFAULT_TIMEOUT_MS,
};

const EVENT_NAMES: readonly UploadQueueEventName[] = ['progress', 'done', 'failed'];

type ItemState = 'queued' | 'active' | 'waiting';

interface Item {
  readonly id: string;
  readonly url: URL;
  readonly data: Uint8Array;
  state: ItemState;
  /** これまでに始めた送信の回数。 */
  attempts: number;
  controller?: AbortController;
  timer?: NodeJS.Timeout;
}

export function createUploadQueue(options: UploadQueueOptions): UploadQueue {
  return createUploadQueueWith(options, {});
}

export function createUploadQueueWith(
  options: UploadQueueOptions,
  overrides: Partial<QueueInternals>,
): UploadQueue {
  const internals: QueueInternals = { ...DEFAULT_INTERNALS, ...overrides };
  const { endpoint, concurrency, retries } = validateOptions(options);

  /** 終わっていない(待ち・送信中・再送待ち)ファイル。 */
  const items = new Map<string, Item>();
  /** 送信を待っている順。 */
  const pending: Item[] = [];
  let active = 0;
  let paused = false;
  let pumpScheduled = false;
  let idleWaiters: Array<() => void> = [];
  const listeners = new Map<UploadQueueEventName, Set<(e: never) => void>>(
    EVENT_NAMES.map((name) => [name, new Set()]),
  );

  function emit<E extends UploadQueueEventName>(event: E, payload: UploadQueueEvents[E]): void {
    for (const listener of [...listeners.get(event)!]) {
      try {
        (listener as (e: UploadQueueEvents[E]) => void)(payload);
      } catch (error) {
        // リスナーの例外で待ち行列の状態を壊さない。例外は握りつぶさず、非同期に投げ直す。
        queueMicrotask(() => {
          throw error;
        });
      }
    }
  }

  function checkIdle(): void {
    if (items.size > 0 || idleWaiters.length === 0) return;
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) resolve();
  }

  /** 送信開始はマイクロタスクで行う(add() が id を返す前にイベントが出ないように)。 */
  function schedulePump(): void {
    if (pumpScheduled) return;
    pumpScheduled = true;
    queueMicrotask(() => {
      pumpScheduled = false;
      pump();
    });
  }

  function pump(): void {
    while (!paused && active < concurrency) {
      const item = pending.shift();
      if (!item) break;
      start(item);
    }
  }

  function start(item: Item): void {
    item.state = 'active';
    item.attempts += 1;
    active += 1;
    const controller = new AbortController();
    item.controller = controller;
    const total = item.data.byteLength;

    const isCurrent = (): boolean => items.get(item.id) === item && item.controller === controller;

    emit('progress', { id: item.id, sent: 0, total });
    // リスナーの中で cancel() されたら送らない。
    if (!isCurrent()) return;

    let promise: Promise<void>;
    try {
      promise = internals.transport(item.url, item.data, {
        signal: controller.signal,
        timeoutMs: internals.timeoutMs,
        onProgress: (sent) => {
          if (isCurrent()) emit('progress', { id: item.id, sent, total });
        },
      });
    } catch (error) {
      promise = Promise.reject(error);
    }

    promise.then(
      () => {
        if (!isCurrent()) return;
        active -= 1;
        delete item.controller;
        items.delete(item.id);
        emit('done', { id: item.id });
        pump();
        checkIdle();
      },
      (reason: unknown) => {
        if (!isCurrent()) return;
        active -= 1;
        delete item.controller;
        const error = toError(reason);
        if (item.attempts <= retries && isRetryable(error)) {
          item.state = 'waiting';
          item.timer = setTimeout(() => {
            delete item.timer;
            if (items.get(item.id) !== item) return;
            item.state = 'queued';
            pending.unshift(item);
            pump();
          }, internals.retryDelay(item.attempts));
        } else {
          items.delete(item.id);
          emit('failed', { id: item.id, error });
        }
        pump();
        checkIdle();
      },
    );
  }

  const queue: UploadQueue = {
    add(file: UploadFile): string {
      const { name, data } = validateFile(file);
      const id = randomUUID();
      const item: Item = { id, url: buildUrl(endpoint, name), data, state: 'queued', attempts: 0 };
      items.set(id, item);
      pending.push(item);
      schedulePump();
      return id;
    },

    cancel(id: string): boolean {
      const item = items.get(id);
      if (!item) return false;
      items.delete(id);
      switch (item.state) {
        case 'queued': {
          const index = pending.indexOf(item);
          if (index !== -1) pending.splice(index, 1);
          break;
        }
        case 'active':
          active -= 1;
          item.controller?.abort();
          delete item.controller;
          break;
        case 'waiting':
          clearTimeout(item.timer);
          delete item.timer;
          break;
      }
      emit('failed', { id, error: new UploadCancelledError() });
      schedulePump();
      checkIdle();
      return true;
    },

    pause(): void {
      paused = true;
    },

    resume(): void {
      if (!paused) return;
      paused = false;
      schedulePump();
    },

    on(event, listener) {
      eventSet(event).add(listener as (e: never) => void);
      return queue;
    },

    off(event, listener) {
      eventSet(event).delete(listener as (e: never) => void);
      return queue;
    },

    onIdle(): Promise<void> {
      if (items.size === 0) return Promise.resolve();
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
  };

  function eventSet(event: string): Set<(e: never) => void> {
    const set = listeners.get(event as UploadQueueEventName);
    if (!set) {
      throw new TypeError(`Unknown event "${event}". Expected one of: ${EVENT_NAMES.join(', ')}`);
    }
    return set;
  }

  return queue;
}

function validateOptions(options: UploadQueueOptions): {
  endpoint: URL;
  concurrency: number;
  retries: number;
} {
  if (typeof options !== 'object' || options === null) {
    throw new TypeError('options must be an object');
  }
  const { endpoint, concurrency = DEFAULT_CONCURRENCY, retries = DEFAULT_RETRIES } = options;
  if (typeof endpoint !== 'string') {
    throw new TypeError('options.endpoint must be a string');
  }
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new TypeError(`options.endpoint is not a valid URL: ${endpoint}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TypeError(`options.endpoint must use http: or https: (got ${url.protocol})`);
  }
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(`options.concurrency must be an integer >= 1 (got ${String(concurrency)})`);
  }
  if (!Number.isInteger(retries) || retries < 0) {
    throw new RangeError(`options.retries must be an integer >= 0 (got ${String(retries)})`);
  }
  return { endpoint: url, concurrency, retries };
}

function validateFile(file: UploadFile): UploadFile {
  if (typeof file !== 'object' || file === null) {
    throw new TypeError('file must be an object');
  }
  const { name, data } = file;
  if (typeof name !== 'string' || name.length === 0) {
    throw new TypeError('file.name must be a non-empty string');
  }
  if (name === '.' || name === '..') {
    // URL の正規化で 1 つ上の階層を指してしまうため受け付けない。
    throw new TypeError(`file.name must not be "${name}"`);
  }
  if (!(data instanceof Uint8Array)) {
    throw new TypeError('file.data must be a Uint8Array');
  }
  return { name, data };
}

/** `{endpoint}/{name}`。endpoint の末尾の / は 1 つにまとめ、クエリは残し、# 以降は捨てる。 */
export function buildUrl(endpoint: URL, name: string): URL {
  const url = new URL(endpoint);
  url.hash = '';
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${encodeURIComponent(name)}`;
  return url;
}

function toError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error(String(reason));
}
