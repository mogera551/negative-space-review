// 確かめの共通部品。target/dist を読み込む(target は読み取りのみ)。
import http from 'node:http';
import { createQueueWith, defaultInternals, createUploadQueue } from '../target/dist/queue.js';
import { createHttpTransport } from '../target/dist/transport.js';

export { createUploadQueue, createQueueWith, defaultInternals, createHttpTransport };

/** 偽のサーバー(node:http)。handler(req, res, n) を要求ごとに呼ぶ。 */
export async function server(handler) {
  const log = [];
  let n = 0;
  let open = 0;
  let maxOpen = 0;
  const srv = http.createServer((req, res) => {
    const i = n++;
    open++;
    maxOpen = Math.max(maxOpen, open);
    const rec = { i, method: req.method, url: req.url, headers: req.headers, bytes: 0, t: Date.now(), closed: false };
    log.push(rec);
    req.on('data', (c) => (rec.bytes += c.length));
    req.socket.on('close', () => {
      open--;
      rec.closed = true;
      rec.tClose = Date.now();
    });
    handler(req, res, i, rec);
  });
  srv.on('clientError', () => {});
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    log,
    get open() {
      return open;
    },
    get maxOpen() {
      return maxOpen;
    },
    close: () => {
      srv.closeAllConnections?.();
      srv.close();
    },
  };
}

/** 本物の送り手で、時間切れと待ち時間だけ短くした待ち行列。 */
export function queue(options, { idle = 300, chunk = 64 * 1024, delay = () => 20 } = {}) {
  const d = defaultInternals();
  return createQueueWith(options, {
    ...d,
    transport: createHttpTransport({ idleTimeoutMs: idle, chunkSize: chunk }),
    retryDelayMs: delay,
  });
}

export function record(q) {
  const ev = [];
  q.on('progress', (e) => ev.push(['progress', e.id.slice(0, 4), e.sent, e.total]));
  q.on('done', (e) => ev.push(['done', e.id.slice(0, 4)]));
  q.on('failed', (e) => ev.push(['failed', e.id.slice(0, 4), e.error?.name, e.error?.message, e.error?.code]));
  return ev;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function withTimeout(p, ms) {
  return Promise.race([p.then(() => 'resolved'), sleep(ms).then(() => 'pending')]);
}

process.on('unhandledRejection', (e) => {
  console.log('UNHANDLED_REJECTION:', e?.name, e?.message);
  process.exitCode = 99;
});
