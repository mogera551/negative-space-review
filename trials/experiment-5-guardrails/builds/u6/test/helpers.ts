import http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface RecordedRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

export type Handler = (
  req: RecordedRequest,
  res: http.ServerResponse,
  raw: http.IncomingMessage,
) => void | Promise<void>;

export interface TestServer {
  endpoint: string;
  /** 本文を読み終えたリクエスト(到着順)。 */
  requests: RecordedRequest[];
  /** いま処理中(応答を返していない)のリクエスト数。 */
  inFlight: () => number;
  /** これまでの最大同時処理数。 */
  maxInFlight: () => number;
  /** 本文の受信を始めたリクエスト数(読み終える前も含む)。 */
  started: () => number;
  close: () => Promise<void>;
}

/** 既定では本文を読み切って 200 を返すサーバーを立てる。 */
export async function startServer(handler?: Handler, path = '/upload'): Promise<TestServer> {
  const requests: RecordedRequest[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  let started = 0;

  const server = http.createServer((raw, res) => {
    started += 1;
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    let counted = true;
    const done = (): void => {
      if (counted) {
        counted = false;
        inFlight -= 1;
      }
    };
    // 応答を返し終えたとき、または接続が切れたときに出る。
    res.on('close', done);

    const chunks: Buffer[] = [];
    raw.on('data', (c: Buffer) => chunks.push(c));
    raw.on('error', () => {});
    raw.on('end', () => {
      const rec: RecordedRequest = {
        method: raw.method ?? '',
        url: raw.url ?? '',
        headers: raw.headers,
        body: Buffer.concat(chunks),
      };
      requests.push(rec);
      if (handler) {
        Promise.resolve(handler(rec, res, raw)).catch((err) => {
          res.statusCode = 599;
          res.end(String(err));
        });
      } else {
        res.statusCode = 200;
        res.end('ok');
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    endpoint: `http://127.0.0.1:${port}${path}`,
    requests,
    inFlight: () => inFlight,
    maxInFlight: () => maxInFlight,
    started: () => started,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

export interface Gate {
  wait: () => Promise<void>;
  open: () => void;
}

/** open() されるまで wait() が止まる門。 */
export function gate(): Gate {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait: () => promise, open };
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** 条件が満たされるまで待つ(上限 timeoutMs)。 */
export async function waitFor(cond: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor: timed out');
    await sleep(5);
  }
}

export function bytes(n: number, seed = 1): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (i * 31 + seed) & 0xff;
  return out;
}
