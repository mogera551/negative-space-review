import http from 'node:http';
export { createEventStream } from '../target/dist/index.js';

export async function serve(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push({ url: req.url, headers: req.headers, rawHeaders: req.rawHeaders, at: Date.now() });
    handler(req, res, requests.length);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    requests,
    server,
    stop: () => new Promise((r) => { server.closeAllConnections(); server.close(() => r()); }),
  };
}

export function record(stream) {
  const log = [];
  stream.on('open', () => log.push(`open@${stream.readyState}`));
  stream.on('message', (m) => log.push(`message:${JSON.stringify(m)}@${stream.readyState}`));
  stream.on('error', (e) => log.push(`error:${e.kind}${e.status ? ':' + e.status : ''}${e.cause ? '(' + (e.cause.cause?.message ?? e.cause.message) + ')' : ''}@${stream.readyState}`));
  stream.on('close', () => log.push(`close@${stream.readyState}`));
  return log;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
