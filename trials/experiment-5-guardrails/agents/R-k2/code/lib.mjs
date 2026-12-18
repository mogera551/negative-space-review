import http from 'node:http';
import net from 'node:net';
export { createEventStream, EventStreamError } from '../target/dist/index.js';

export async function server(handler) {
  const requests = [];
  const s = http.createServer((req, res) => {
    requests.push({ url: req.url, headers: req.headers, raw: req.rawHeaders });
    handler(req, res, requests.length - 1);
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  return {
    url: `http://127.0.0.1:${port}/`,
    port,
    requests,
    close: () => { s.closeAllConnections(); s.close(); },
  };
}

/** 生のソケット。受け取ったリクエストの生バイトを記録する */
export async function rawServer(respond) {
  const reqs = [];
  const sockets = new Set();
  const s = net.createServer((sock) => {
    sockets.add(sock);
    let buf = Buffer.alloc(0);
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (buf.includes('\r\n\r\n')) {
        reqs.push(buf);
        respond(sock, reqs.length - 1, buf);
        buf = Buffer.alloc(0);
      }
    });
    sock.on('error', () => {});
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${s.address().port}/`,
    reqs,
    close: () => { for (const x of sockets) x.destroy(); s.close(); },
  };
}

export function rec(stream) {
  const log = [];
  stream.on('open', () => log.push(['open', stream.readyState]));
  stream.on('message', (ev) => log.push(['message', ev, stream.readyState]));
  stream.on('error', (e) => log.push(['error', { kind: e.kind, status: e.status, willRetry: e.willRetry, msg: e.message, cause: e.cause && String(e.cause.cause ?? e.cause) }, stream.readyState]));
  stream.on('close', () => log.push(['close', stream.readyState]));
  return log;
}

export const delay = (ms) => new Promise((r) => setTimeout(r, ms));
export function sse(res, extra = {}) {
  res.writeHead(200, { 'content-type': 'text/event-stream', ...extra });
  res.flushHeaders();
}
