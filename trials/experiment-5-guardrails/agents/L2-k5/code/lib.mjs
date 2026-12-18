// 確かめ用の共通部品。target の dist を読み込む(target は読み取りだけ)。
import http from 'node:http';
export { createEventStream } from '../target/dist/index.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** handler(req, res, n) を持つ偽サーバー。n は要求の通し番号。 */
export async function startServer(handler) {
  let n = 0;
  const reqs = [];
  const server = http.createServer((req, res) => {
    n += 1;
    reqs.push({ url: req.url, headers: req.headers, closedAt: null, openedAt: Date.now() });
    const rec = reqs.at(-1);
    req.socket.on('close', () => { rec.closedAt = Date.now(); });
    handler(req, res, n);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    reqs,
    get count() { return n; },
    async close() {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
    },
  };
}

/** すべてのイベントを記録する。 */
export function record(stream) {
  const log = [];
  stream.on('open', () => log.push(`open@${stream.readyState}`));
  stream.on('message', (m) => log.push(`message:${JSON.stringify(m)}@${stream.readyState}`));
  stream.on('error', (e) => log.push(`error:${e.kind}${e.status ? ':' + e.status : ''}@${stream.readyState}`));
  stream.on('close', () => log.push(`close@${stream.readyState}`));
  return log;
}

export function sse(res) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
}
