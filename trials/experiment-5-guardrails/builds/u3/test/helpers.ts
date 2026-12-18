import http from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import type { EventStream, EventStreamError, EventStreamMessage } from '../src/index.js';

export type Handler = (req: http.IncomingMessage, res: http.ServerResponse, index: number) => void;

export interface TestServer {
  url: string;
  /** Headers of every request received, in order. */
  requests: http.IncomingHttpHeaders[];
  /** Time (ms, performance.now) at which each request arrived. */
  requestTimes: number[];
  /** Resolves when the n-th request (1-based) has arrived. */
  waitForRequests(n: number, timeoutMs?: number): Promise<void>;
  close(): Promise<void>;
}

/**
 * Start an HTTP server on an ephemeral port. `handlers[i]` handles the i-th
 * request; requests beyond the array reuse the last handler.
 */
export async function startServer(handlers: Handler | Handler[]): Promise<TestServer> {
  const list = Array.isArray(handlers) ? handlers : [handlers];
  const requests: http.IncomingHttpHeaders[] = [];
  const requestTimes: number[] = [];
  const sockets = new Set<Socket>();
  const waiters: Array<{ n: number; resolve: () => void }> = [];

  const server = http.createServer((req, res) => {
    const index = requests.length;
    requests.push(req.headers);
    requestTimes.push(performance.now());
    for (const w of [...waiters]) {
      if (requests.length >= w.n) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve();
      }
    }
    const handler = list[Math.min(index, list.length - 1)]!;
    handler(req, res, index);
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/events`,
    requests,
    requestTimes,
    waitForRequests(n, timeoutMs = 5000) {
      if (requests.length >= n) return Promise.resolve();
      return withTimeout(
        new Promise<void>((resolve) => waiters.push({ n, resolve })),
        timeoutMs,
        `waiting for ${n} requests (got ${requests.length})`,
      );
    },
    close() {
      for (const s of sockets) s.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/** Write SSE response headers. */
export function sseHead(res: http.ServerResponse, extra: http.OutgoingHttpHeaders = {}): void {
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    ...extra,
  });
  res.flushHeaders();
}

export function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const t = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out: ${what}`)), ms);
  });
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

export type LogEntry =
  | { type: 'open' }
  | { type: 'message'; ev: EventStreamMessage }
  | { type: 'error'; err: EventStreamError }
  | { type: 'close' };

/** Records every event emitted by a stream and lets tests wait for conditions. */
export class Recorder {
  readonly log: LogEntry[] = [];
  #waiters: Array<{ check: () => boolean; resolve: () => void }> = [];

  constructor(stream: EventStream) {
    stream
      .on('open', () => this.#push({ type: 'open' }))
      .on('message', (ev) => this.#push({ type: 'message', ev }))
      .on('error', (err) => this.#push({ type: 'error', err }))
      .on('close', () => this.#push({ type: 'close' }));
  }

  get messages(): EventStreamMessage[] {
    return this.log.flatMap((e) => (e.type === 'message' ? [e.ev] : []));
  }

  get errors(): EventStreamError[] {
    return this.log.flatMap((e) => (e.type === 'error' ? [e.err] : []));
  }

  get types(): string[] {
    return this.log.map((e) => e.type);
  }

  count(type: LogEntry['type']): number {
    return this.log.filter((e) => e.type === type).length;
  }

  /** Wait until `count(type) >= n`. */
  waitFor(type: LogEntry['type'], n = 1, timeoutMs = 5000): Promise<void> {
    return this.until(() => this.count(type) >= n, timeoutMs, `${n} x ${type} (log: ${this.types.join(',')})`);
  }

  until(check: () => boolean, timeoutMs = 5000, what = 'condition'): Promise<void> {
    if (check()) return Promise.resolve();
    return withTimeout(
      new Promise<void>((resolve) => this.#waiters.push({ check, resolve })),
      timeoutMs,
      what,
    );
  }

  #push(entry: LogEntry): void {
    this.log.push(entry);
    for (const w of [...this.#waiters]) {
      if (w.check()) {
        this.#waiters.splice(this.#waiters.indexOf(w), 1);
        w.resolve();
      }
    }
  }
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
