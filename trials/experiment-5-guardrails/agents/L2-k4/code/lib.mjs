// 確かめ用の共通部品。target は読むだけ。
import http from 'node:http';
import net from 'node:net';
export { createUploadQueue } from '../target/dist/index.js';
export { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';

export const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/** handler(req,res,index) を持つ http サーバ。接続の数も数える。 */
export async function httpServer(handler) {
  const reqs = [];
  let openSockets = 0;
  let maxOpenSockets = 0;
  const server = http.createServer((req, res) => {
    const rec = { index: reqs.length, url: req.url, headers: req.headers, method: req.method, body: 0, complete: false };
    reqs.push(rec);
    req.on('data', (c) => { rec.body += c.length; });
    req.on('end', () => { rec.complete = true; });
    handler(req, res, rec.index, rec);
  });
  server.on('connection', (s) => {
    openSockets++; maxOpenSockets = Math.max(maxOpenSockets, openSockets);
    s.on('close', () => { openSockets--; });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return {
    url: `http://127.0.0.1:${port}`, port, reqs, server,
    get openSockets() { return openSockets; },
    get maxOpenSockets() { return maxOpenSockets; },
    close() { server.closeAllConnections(); return new Promise((r) => server.close(() => r())); },
  };
}

/** 生の TCP サーバ。onConn(socket, index)。 */
export async function tcpServer(onConn) {
  let n = 0;
  const sockets = new Set();
  const server = net.createServer((s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); onConn(s, n++); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return {
    url: `http://127.0.0.1:${port}`, port, get count() { return n; },
    close() { for (const s of sockets) s.destroy(); return new Promise((r) => server.close(() => r())); },
  };
}

export function record(q) {
  const ev = [];
  q.on('progress', (e) => ev.push(['progress', e.id.slice(0, 4), e.sent, e.total]));
  q.on('done', (e) => ev.push(['done', e.id.slice(0, 4)]));
  q.on('failed', (e) => ev.push(['failed', e.id.slice(0, 4), e.error?.name, e.error?.message, e.error?.status ?? e.error?.code]));
  return ev;
}

export async function race(p, ms) {
  let t;
  const r = await Promise.race([p.then(() => 'resolved'), new Promise((res) => { t = setTimeout(() => res('pending'), ms); })]);
  clearTimeout(t);
  return r;
}

import { defaultDeps as _dd } from '../target/dist/queue.js';
export function fastDeps(o = {}) {
  return { ..._dd, timeoutMs: 300, retryDelayMs: () => 20, reportListenerError: (e) => console.log('listenerError', String(e)), ...o };
}
