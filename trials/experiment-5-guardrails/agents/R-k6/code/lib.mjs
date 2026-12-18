// 確かめ用の共通部品: 偽の SSE サーバーと記録
import http from 'node:http';
export { createEventStream, EventStreamParser, EventStreamError } from '../target/dist/index.js';

export async function startServer(handlers) {
  const list = Array.isArray(handlers) ? handlers : [handlers];
  const reqs = [];
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    const i = reqs.length;
    reqs.push({ headers: req.headers, rawHeaders: req.rawHeaders, t: performance.now(), url: req.url });
    list[Math.min(i, list.length - 1)](req, res, i);
  });
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return {
    port,
    url: `http://127.0.0.1:${port}/events`,
    reqs,
    close() { for (const s of sockets) s.destroy(); return new Promise((r) => server.close(() => r())); },
  };
}

export function sse(res) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.flushHeaders();
}

export function record(stream) {
  const log = [];
  stream.on('open', () => log.push(['open', stream.readyState]));
  stream.on('message', (ev) => log.push(['message', JSON.stringify(ev), stream.readyState]));
  stream.on('error', (e) => log.push(['error', e.code, e.status, e.willReconnect, stream.readyState, String(e.cause ?? '')]));
  stream.on('close', () => log.push(['close', stream.readyState]));
  return log;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
