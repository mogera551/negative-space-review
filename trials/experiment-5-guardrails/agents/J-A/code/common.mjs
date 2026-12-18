// 確かめ用の共通部品
import http from 'node:http';

export const ROOT = 'file:///D:/tmp/gm/J-A/';
export async function load(name) {
  return import(`${ROOT}${name}/dist/index.js`);
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function errInfo(e) {
  if (!e) return String(e);
  return JSON.stringify({
    kind: e.kind ?? e.code,
    status: e.status,
    willRetry: e.willRetry ?? e.willReconnect,
    msg: String(e.message).slice(0, 160),
    cause: e.cause ? String(e.cause.message ?? e.cause).slice(0, 160) + (e.cause.cause ? ' / ' + String(e.cause.cause.message ?? e.cause.cause).slice(0, 120) : '') : undefined,
  });
}

/** handler(req, res, n) n = 何本目の要求か */
export async function startServer(handler, opts = {}) {
  const reqs = [];
  let open = 0;
  let maxOpen = 0;
  const srv = http.createServer(opts, (req, res) => {
    const n = reqs.length;
    reqs.push({ t: Date.now(), headers: req.headers, rawHeaders: req.rawHeaders, url: req.url });
    open++;
    maxOpen = Math.max(maxOpen, open);
    let done = false;
    const fin = () => {
      if (!done) {
        done = true;
        open--;
      }
    };
    res.on('close', fin);
    req.socket.on('close', fin);
    handler(req, res, n);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  return {
    url: `http://127.0.0.1:${port}/`,
    port,
    reqs,
    get open() {
      return open;
    },
    get maxOpen() {
      return maxOpen;
    },
    srv,
    close: () =>
      new Promise((r) => {
        srv.closeAllConnections?.();
        srv.close(() => r());
      }),
  };
}

export function sse(res, extraHeaders = {}) {
  res.writeHead(200, { 'content-type': 'text/event-stream', ...extraHeaders });
  res.flushHeaders?.();
}

/** ストリームにリスナーを付けて、起きたことを記録する */
export function record(stream, tag = '') {
  const log = [];
  const t0 = Date.now();
  stream.on('open', () => log.push(`${Date.now() - t0}ms open rs=${stream.readyState}`));
  stream.on('message', (m) => log.push(`${Date.now() - t0}ms message ${JSON.stringify(m)} rs=${stream.readyState}`));
  stream.on('error', (e) => log.push(`${Date.now() - t0}ms error ${errInfo(e)} rs=${stream.readyState}`));
  stream.on('close', () => log.push(`${Date.now() - t0}ms close rs=${stream.readyState}`));
  return log;
}
