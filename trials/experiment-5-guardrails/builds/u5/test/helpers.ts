import http from 'node:http';
import net from 'node:net';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { TestContext } from 'node:test';
import {
  createEventStream,
  type EventStream,
  type EventStreamError,
  type EventStreamMessage,
  type EventStreamOptions,
  type ReadyState,
} from '../src/index.js';

export interface RequestInfo {
  readonly path: string;
  readonly headers: http.IncomingHttpHeaders;
  readonly method: string;
  readonly receivedAt: number;
}

export type Handler = (req: http.IncomingMessage, res: http.ServerResponse, index: number) => void;

export interface TestServer {
  readonly origin: string;
  readonly url: string;
  readonly requests: RequestInfo[];
  /** 今開いている(応答が終わっていない)リクエストの数の最大値 */
  readonly maxConcurrent: () => number;
}

/** テスト用の HTTP サーバー。テストの終わりに閉じる */
export async function startServer(t: TestContext, handler: Handler): Promise<TestServer> {
  const requests: RequestInfo[] = [];
  let active = 0;
  let maxActive = 0;
  const server = http.createServer((req, res) => {
    const index = requests.length;
    requests.push({ path: req.url ?? '', headers: req.headers, method: req.method ?? '', receivedAt: Date.now() });
    active += 1;
    maxActive = Math.max(maxActive, active);
    let done = false;
    const finish = (): void => {
      if (!done) {
        done = true;
        active -= 1;
      }
    };
    res.on('close', finish);
    handler(req, res, index);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as net.AddressInfo;
  const origin = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  return { origin, url: `${origin}/`, requests, maxConcurrent: () => maxActive };
}

/** SSE の応答のヘッダーを送る */
export function sseHead(res: http.ServerResponse, extra: http.OutgoingHttpHeaders = {}): void {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', ...extra });
  res.flushHeaders();
}

/** 生のバイト列を返すサーバー(ステータス 600 など、Node の http で書けない応答のため) */
export async function startRawServer(t: TestContext, response: string): Promise<{ url: string; count: () => number }> {
  let count = 0;
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.once('data', () => {
      count += 1;
      socket.end(response);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as net.AddressInfo;
  t.after(async () => {
    for (const s of sockets) s.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  return { url: `http://127.0.0.1:${address.port}/`, count: () => count };
}

/** 誰も待ち受けていないポート(接続を拒否される) */
export async function closedPortUrl(): Promise<string> {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as net.AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return `http://127.0.0.1:${address.port}/`;
}

export type Entry =
  | { readonly type: 'open'; readonly state: ReadyState }
  | { readonly type: 'message'; readonly ev: EventStreamMessage; readonly state: ReadyState }
  | { readonly type: 'error'; readonly err: EventStreamError; readonly state: ReadyState }
  | { readonly type: 'close'; readonly state: ReadyState };

/** 4 種のイベントを順に記録する */
export function record(stream: EventStream): Entry[] {
  const log: Entry[] = [];
  stream.on('open', () => log.push({ type: 'open', state: stream.readyState }));
  stream.on('message', (ev) => log.push({ type: 'message', ev, state: stream.readyState }));
  stream.on('error', (err) => log.push({ type: 'error', err, state: stream.readyState }));
  stream.on('close', () => log.push({ type: 'close', state: stream.readyState }));
  return log;
}

export function ofType<T extends Entry['type']>(log: readonly Entry[], type: T): Extract<Entry, { type: T }>[] {
  return log.filter((e): e is Extract<Entry, { type: T }> => e.type === type);
}

/** ストリームを作り、記録を付け、テストの終わりに閉じる */
export function open(
  t: TestContext,
  url: string | URL,
  options?: EventStreamOptions,
): { stream: EventStream; log: Entry[] } {
  const stream = createEventStream(url, options);
  const log = record(stream);
  t.after(() => stream.close());
  return { stream, log };
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 条件が成り立つまで待つ。上限を超えたら失敗する */
export async function waitFor<T>(
  check: () => T | undefined | null | false,
  label: string,
  timeoutMs = 4000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = check();
    if (value !== undefined && value !== null && value !== false) {
      return value;
    }
    if (Date.now() > deadline) {
      throw new Error(`waitFor timed out: ${label}`);
    }
    await delay(5);
  }
}

/** 子プロセスで fixture を動かし、標準出力の最後の行を JSON として返す */
export function runFixture(name: string, args: readonly string[] = []): Promise<unknown> {
  const file = new URL(`./fixtures/${name}.js`, import.meta.url);
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [fileURLToPath(file), ...args], { timeout: 15000 }, (error, stdout, stderr) => {
      const lines = stdout.trim().split('\n');
      const last = lines[lines.length - 1];
      if (last === undefined || last === '') {
        reject(new Error(`fixture ${name} printed nothing: ${String(error)} ${stderr}`));
        return;
      }
      try {
        resolve(JSON.parse(last));
      } catch {
        reject(new Error(`fixture ${name} printed non-JSON: ${stdout} ${stderr}`));
      }
    });
  });
}
