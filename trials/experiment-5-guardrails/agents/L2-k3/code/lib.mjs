// 確かめ用の共通部品(target の dist を読み込む)
import http from 'node:http';
import net from 'node:net';
export * as Q from '../target/dist/index.js';
export { createUploadQueueWith, buildUrl, defaultRetryDelay } from '../target/dist/queue.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const log = (id, ...a) => console.log(`[${id}]`, ...a);

/** handler(req, res, body) は本文を読み終えてから呼ぶ。raw=true なら本文を読まずに即呼ぶ。 */
export async function server(handler, { raw = false, path = '/up' } = {}) {
  const reqs = [];
  const sockets = new Set();
  let connections = 0;
  const s = http.createServer((req, res) => {
    req.on('error', () => {});
    res.on('error', () => {});
    if (raw) {
      reqs.push({ method: req.method, url: req.url, headers: req.headers });
      return handler(req, res);
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      reqs.push({ method: req.method, url: req.url, headers: req.headers, body });
      if (handler) handler(req, res, body);
      else res.end('ok');
    });
  });
  s.on('connection', (sock) => {
    connections++;
    sockets.add(sock);
    sock.on('close', () => sockets.delete(sock));
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  return {
    endpoint: `http://127.0.0.1:${port}${path}`,
    port,
    reqs,
    openSockets: () => sockets.size,
    connections: () => connections,
    close: () => new Promise((r) => { s.closeAllConnections(); for (const k of sockets) k.destroy(); s.close(() => r()); }),
  };
}

/** 生の TCP サーバー(onConn(socket) を呼ぶ)。 */
export async function tcp(onConn) {
  const socks = new Set();
  const s = net.createServer((c) => { socks.add(c); c.on('error', () => {}); onConn(c); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { port: s.address().port, close: () => new Promise((r) => { for (const c of socks) c.destroy(); s.close(() => r()); }) };
}

/** イベントを記録する */
export function record(q) {
  const ev = [];
  q.on('progress', (e) => ev.push(['progress', e.id.slice(0, 4), e.sent, e.total]));
  q.on('done', (e) => ev.push(['done', e.id.slice(0, 4)]));
  q.on('failed', (e) => ev.push(['failed', e.id.slice(0, 4), e.error?.name, e.error?.status ?? e.error?.code ?? '']));
  return ev;
}

/** p が ms 以内に解決するか */
export async function within(p, ms) {
  let t;
  const r = await Promise.race([p.then(() => 'resolved'), new Promise((res) => { t = setTimeout(() => res('pending'), ms); })]);
  clearTimeout(t);
  return r;
}

export function bytes(n) { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = i & 0xff; return b; }
