// テストの補助。外のネットワークには送らない(A-14)。待ちには必ず上限を置く(規約 7)。

import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { createUploadQueueWith, defaultDeps, type QueueDeps } from '../src/queue.js';
import type { UploadQueue, UploadQueueOptions } from '../src/types.js';

export interface RecordedRequest {
  readonly index: number;
  readonly method: string;
  readonly url: string;
  readonly headers: http.IncomingHttpHeaders;
  readonly remotePort: number;
  body: Buffer;
  /** 本文を最後まで受け取ったか。 */
  complete: boolean;
  /** 接続が閉じたか。 */
  closed: boolean;
  readonly startedAt: number;
}

export interface ResponderContext {
  readonly req: http.IncomingMessage;
  readonly res: http.ServerResponse;
  readonly index: number;
  readonly record: RecordedRequest;
  /** 本文を最後まで(または接続が閉じるまで)読む。 */
  readBody(): Promise<Buffer>;
}

export type Responder = (ctx: ResponderContext) => void | Promise<void>;

export interface TestServer {
  readonly url: string;
  readonly port: number;
  readonly requests: RecordedRequest[];
  /** 同時に処理中だった要求の数の最大。 */
  readonly maxActive: number;
  readonly active: number;
  close(): Promise<void>;
}

export async function startServer(responder: Responder = respondStatus(200)): Promise<TestServer> {
  const requests: RecordedRequest[] = [];
  let active = 0;
  let maxActive = 0;
  const server = http.createServer((req, res) => {
    const record: RecordedRequest = {
      index: requests.length,
      method: req.method ?? '',
      url: req.url ?? '',
      headers: req.headers,
      remotePort: req.socket.remotePort ?? -1,
      body: Buffer.alloc(0),
      complete: false,
      closed: false,
      startedAt: Date.now(),
    };
    requests.push(record);
    active += 1;
    maxActive = Math.max(maxActive, active);
    let finished = false;
    const finish = (): void => {
      if (!finished) {
        finished = true;
        active -= 1;
      }
    };
    res.on('close', finish);
    req.socket.on('close', () => {
      record.closed = true;
      finish();
    });
    const chunks: Buffer[] = [];
    let bodyPromise: Promise<Buffer> | undefined;
    const readBody = (): Promise<Buffer> => {
      bodyPromise ??= new Promise<Buffer>((resolve) => {
        req.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          record.body = Buffer.concat(chunks);
        });
        req.on('end', () => {
          record.complete = true;
          resolve(record.body);
        });
        req.on('close', () => resolve(record.body));
        req.on('error', () => resolve(record.body));
      });
      return bodyPromise;
    };
    void Promise.resolve(responder({ req, res, index: record.index, record, readBody })).catch(() => {
      res.destroy();
    });
  });
  server.keepAliveTimeout = 60_000;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    requests,
    get maxActive() {
      return maxActive;
    },
    get active() {
      return active;
    },
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/** 本文を読んでから status を返す。 */
export function respondStatus(status: number): Responder {
  return async ({ res, readBody }) => {
    await readBody();
    res.writeHead(status);
    res.end();
  };
}

/** n 番目の要求に statuses[n] を返す(足りなければ最後の値)。 */
export function respondSequence(statuses: readonly number[]): Responder {
  return async ({ res, readBody, index }) => {
    await readBody();
    res.writeHead(statuses[Math.min(index, statuses.length - 1)] ?? 200);
    res.end();
  };
}

export interface Gate {
  readonly promise: Promise<void>;
  open(): void;
}

export function createGate(): Gate {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

/** 本文を読んだ後、release(index) されるまで応答を返さない。 */
export function controlledResponder(): { responder: Responder; release(index: number, status?: number): void; releaseAll(status?: number): void } {
  const gates = new Map<number, { gate: Gate; status: number }>();
  const entry = (index: number): { gate: Gate; status: number } => {
    let value = gates.get(index);
    if (value === undefined) {
      value = { gate: createGate(), status: 200 };
      gates.set(index, value);
    }
    return value;
  };
  let releasedAll: number | undefined;
  return {
    responder: async ({ res, readBody, index }) => {
      await readBody();
      const e = entry(index);
      if (releasedAll !== undefined) {
        e.status = releasedAll;
        e.gate.open();
      }
      await e.gate.promise;
      res.writeHead(e.status);
      res.end();
    },
    release(index, status = 200) {
      const e = entry(index);
      e.status = status;
      e.gate.open();
    },
    releaseAll(status = 200) {
      releasedAll = status;
      for (const e of gates.values()) {
        e.status = status;
        e.gate.open();
      }
    },
  };
}

export type RecordedEvent =
  | { type: 'progress'; id: string; sent: number; total: number }
  | { type: 'done'; id: string }
  | { type: 'failed'; id: string; error: Error }
  | { type: 'idle' };

/** 待ち行列のイベントを順に記録する。 */
export function recordEvents(queue: UploadQueue): RecordedEvent[] {
  const events: RecordedEvent[] = [];
  queue.on('progress', (e) => events.push({ type: 'progress', ...e }));
  queue.on('done', (e) => events.push({ type: 'done', ...e }));
  queue.on('failed', (e) => events.push({ type: 'failed', ...e }));
  return events;
}

export function terminalEvents(events: readonly RecordedEvent[], id?: string): Array<Extract<RecordedEvent, { type: 'done' | 'failed' }>> {
  return events.filter(
    (e): e is Extract<RecordedEvent, { type: 'done' | 'failed' }> => (e.type === 'done' || e.type === 'failed') && (id === undefined || e.id === id),
  );
}

export function failedError(events: readonly RecordedEvent[], id: string): Error {
  const found = events.find((e): e is Extract<RecordedEvent, { type: 'failed' }> => e.type === 'failed' && e.id === id);
  if (found === undefined) {
    throw new Error(`no failed event for ${id}`);
  }
  return found.error;
}

export function progressOf(events: readonly RecordedEvent[], id: string): Array<{ sent: number; total: number }> {
  return events
    .filter((e): e is Extract<RecordedEvent, { type: 'progress' }> => e.type === 'progress' && e.id === id)
    .map(({ sent, total }) => ({ sent, total }));
}

/** テスト用の差し替え: 再送の待ちを短くする。 */
export function testDeps(overrides: Partial<QueueDeps> = {}): QueueDeps {
  return { ...defaultDeps, retryDelayMs: () => 5, ...overrides };
}

export function makeQueue(options: UploadQueueOptions, overrides: Partial<QueueDeps> = {}): UploadQueue {
  return createUploadQueueWith(options, testDeps(overrides));
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** cond が真になるまで待つ。上限を超えたら失敗。 */
export async function waitFor(cond: () => boolean, timeoutMs = 5_000, label = 'condition'): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > deadline) {
      throw new Error(`waitFor timed out: ${label}`);
    }
    await delay(5);
  }
}

/** Promise が ms の間に決着しないことを確かめる。 */
export async function isPendingAfter(promise: Promise<unknown>, ms: number): Promise<boolean> {
  let settled = false;
  promise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );
  await delay(ms);
  return !settled;
}

/** 上限つきで Promise を待つ。 */
export async function within<T>(promise: Promise<T>, ms = 10_000, label = 'promise'): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out waiting for ${label}`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function bytes(length: number, seed = 1): Uint8Array {
  const data = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    data[i] = (i * 31 + seed) & 0xff;
  }
  return data;
}

/** 使われていないポート(一度開いて閉じる)。接続拒否のテスト用。 */
export async function closedPort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

export function microtask(): Promise<void> {
  return new Promise((resolve) => queueMicrotask(resolve));
}
