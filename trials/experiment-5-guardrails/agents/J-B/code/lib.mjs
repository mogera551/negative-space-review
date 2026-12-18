// 確かめ用の共通部品。部品の dist を読み込み、短い時間で動く待ち行列を作る。
import http from 'node:http';
import net from 'node:net';

import dc from 'node:diagnostics_channel';

const base = new URL('../', import.meta.url);

/** 部品側(クライアント)が作ったソケットを数える。 */
export const clientSockets = new Set();
let clientMax = 0;
dc.subscribe('net.client.socket', ({ socket }) => {
  clientSockets.add(socket);
  clientMax = Math.max(clientMax, clientSockets.size);
  socket.on('close', () => clientSockets.delete(socket));
});
export const clientOpen = () => [...clientSockets].filter((s) => !s.destroyed).length;
export const clientMaxOpen = () => clientMax;

export async function makeQueue(part, options, { timeoutMs = 1000, retryDelay = 20 } = {}) {
  if (part === 'X') {
    const m = await import(new URL('X/dist/queue.js', base));
    return m.createUploadQueueWith(options, { ...m.defaultDeps, timeoutMs, retryDelayMs: () => retryDelay });
  }
  if (part === 'Y') {
    const m = await import(new URL('Y/dist/queue.js', base));
    const t = await import(new URL('Y/dist/transport.js', base));
    return m.createQueueWith(options, {
      ...m.defaultInternals(),
      transport: t.createHttpTransport({ idleTimeoutMs: timeoutMs, chunkSize: 64 * 1024 }),
      retryDelayMs: () => retryDelay,
    });
  }
  if (part === 'Z') {
    const m = await import(new URL('Z/dist/queue.js', base));
    return m.createUploadQueueWith(options, { timeoutMs, retryDelay: () => retryDelay });
  }
  throw new Error('part?');
}

export async function makePublic(part, options) {
  const m = await import(new URL(`${part}/dist/index.js`, base));
  return m.createUploadQueue(options);
}

/** 生の TCP サーバー。handler(socket, state) で好きに応答する。開いている接続数を数える。 */
export function rawServer(handler) {
  const sockets = new Set();
  let max = 0;
  const server = net.createServer((socket) => {
    sockets.add(socket);
    max = Math.max(max, sockets.size);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    handler(socket);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        server,
        port,
        url: `http://127.0.0.1:${port}/up`,
        open: () => sockets.size,
        max: () => max,
        close: () => {
          for (const s of sockets) s.destroy();
          server.close();
        },
      });
    });
  });
}

export function httpServer(handler) {
  const sockets = new Set();
  let max = 0;
  const reqs = [];
  const server = http.createServer((req, res) => {
    reqs.push({ method: req.method, url: req.url, headers: req.headers });
    handler(req, res);
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    max = Math.max(max, sockets.size);
    socket.on('close', () => sockets.delete(socket));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        server,
        port,
        reqs,
        url: `http://127.0.0.1:${port}/up`,
        open: () => sockets.size,
        max: () => max,
        close: () => {
          for (const s of sockets) s.destroy();
          server.close();
        },
      });
    });
  });
}

export function record(q) {
  const log = [];
  q.on('progress', (e) => log.push(['progress', e.id.slice(0, 4), e.sent, e.total]));
  q.on('done', (e) => log.push(['done', e.id.slice(0, 4)]));
  q.on('failed', (e) => log.push(['failed', e.id.slice(0, 4), e.error?.name, e.error?.message, e.error?.code]));
  return log;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function idleOr(q, ms) {
  let resolved = false;
  await Promise.race([q.onIdle().then(() => (resolved = true)), sleep(ms)]);
  return resolved;
}

export function summarize(log) {
  const out = [];
  for (const e of log) {
    if (e[0] === 'progress') {
      const last = out[out.length - 1];
      if (last && last[0] === 'progress' && last[1] === e[1]) {
        out[out.length - 1] = e;
        continue;
      }
    }
    out.push(e);
  }
  return out.map((e) => e.join(' ')).join(' | ');
}
