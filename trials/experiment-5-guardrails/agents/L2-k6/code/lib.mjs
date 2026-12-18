// 共通の道具: 偽の SSE サーバー(node:http)と記録
import http from 'node:http';
export * from '../target/build-test/src/index.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function server(handler) {
  const reqs = [];
  const s = http.createServer((req, res) => {
    reqs.push({ url: req.url, headers: req.headers, t: Date.now() });
    handler(req, res, reqs.length);
  });
  s.keepAliveTimeout = 1;
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  return {
    url: `http://127.0.0.1:${port}/`,
    port,
    reqs,
    close: () => { s.closeAllConnections(); s.close(); },
    raw: s,
  };
}

export function sse(res, extra = {}) {
  res.writeHead(200, { 'content-type': 'text/event-stream', ...extra });
  res.flushHeaders();
}

export function rec(stream) {
  const log = [];
  for (const n of ['open', 'message', 'error', 'close']) {
    stream.on(n, (x) => {
      if (n === 'message') log.push(['message', x]);
      else if (n === 'error') log.push(['error', { code: x.code, status: x.status, will: x.willReconnect, state: stream.readyState, cause: x.cause?.cause?.code ?? x.cause?.cause?.message ?? x.cause?.message }]);
      else log.push([n, stream.readyState]);
    });
  }
  return log;
}

export function show(id, obj) {
  console.log(`[${id}]`, typeof obj === 'string' ? obj : JSON.stringify(obj));
}
