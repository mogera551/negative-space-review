// 確かめ用の共通部品
import http from 'node:http';

export const dist = '../target/dist/index.js';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** handler(req, res) を受ける偽サーバー。本文は自動では読まない。 */
export async function serve(handler) {
  const conns = new Set();
  const server = http.createServer(handler);
  server.on('connection', (s) => {
    conns.add(s);
    s.on('close', () => conns.delete(s));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return {
    server,
    port,
    endpoint: `http://127.0.0.1:${port}/upload`,
    openConns: () => conns.size,
    close: () =>
      new Promise((r) => {
        server.closeAllConnections();
        server.close(() => r());
      }),
  };
}

/** 本文を読み切ってから呼ぶ */
export function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(Buffer.concat(chunks)));
  });
}

export function record(queue) {
  const ev = [];
  const t0 = Date.now();
  queue.on('progress', (e) => ev.push({ t: Date.now() - t0, type: 'progress', ...e }));
  queue.on('done', (e) => ev.push({ t: Date.now() - t0, type: 'done', ...e }));
  queue.on('failed', (e) => ev.push({ t: Date.now() - t0, type: 'failed', id: e.id, error: `${e.error?.name}:${e.error?.code ?? ''}:${e.error?.status ?? ''}:${e.error?.message}` }));
  return ev;
}
