import http from 'node:http';
export { createEventStream, EventStreamError } from '../target/dist/index.js';
import { createEventStream } from '../target/dist/index.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** handler(req, res, index) */
export async function server(handler) {
  const reqs = [];
  let active = 0, maxActive = 0;
  const s = http.createServer((req, res) => {
    const i = reqs.length;
    reqs.push({ url: req.url, headers: req.headers, rawHeaders: req.rawHeaders, at: Date.now() });
    active++; maxActive = Math.max(maxActive, active);
    res.on('close', () => { active--; });
    handler(req, res, i);
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  return {
    port, origin: `http://127.0.0.1:${port}`, url: `http://127.0.0.1:${port}/`, reqs,
    maxActive: () => maxActive, active: () => active,
    close: () => { s.closeAllConnections(); return new Promise((r) => s.close(() => r())); },
  };
}

export function sse(res, body, end = true) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  if (body) res.write(body);
  if (end) res.end(); else res.flushHeaders();
}

/** すべてのイベントを記録する */
export function rec(stream) {
  const log = [];
  const t0 = Date.now();
  for (const n of ['open', 'message', 'error', 'close']) {
    stream.on(n, (a) => {
      const e = { n, rs: stream.readyState, t: Date.now() - t0 };
      if (n === 'message') Object.assign(e, { ev: a.event, data: a.data, id: a.id, hasId: 'id' in a });
      if (n === 'error') Object.assign(e, { kind: a.kind, status: a.status, willRetry: a.willRetry, msg: a.message });
      log.push(e);
    });
  }
  return log;
}

export function short(log) {
  return log.map((e) => e.n === 'error' ? `error(${e.kind},${e.status ?? '-'},${e.willRetry})` : e.n === 'message' ? `msg(${JSON.stringify(e.data)}${e.hasId ? ',id=' + JSON.stringify(e.id) : ''})` : e.n).join(' ');
}

export function out(id, ...a) { console.log(`${id}:`, ...a); }
