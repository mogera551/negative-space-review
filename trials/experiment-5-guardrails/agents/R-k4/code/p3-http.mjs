// HTTP 要求の細部(SPEC-16, 25, 35, 39)と状態コード(SPEC-28)を確かめる。
import http from 'node:http';
import net from 'node:net';
import { createUploadQueueWith, defaultDeps } from '../target/dist/queue.js';
import { createUploadQueue } from '../target/dist/index.js';

const deps = { ...defaultDeps, retryDelayMs: () => 5, timeoutMs: 1500 };

let mode = 200;
const seen = [];
const server = http.createServer((req, res) => {
  let n = 0;
  req.on('data', (c) => (n += c.length));
  req.on('end', () => {
    seen.push({ method: req.method, url: req.url, headers: req.headers, bytes: n });
    res.writeHead(mode);
    res.end();
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

async function run(opts, files, label) {
  seen.length = 0;
  const q = createUploadQueueWith(opts, deps);
  const ev = [];
  q.on('progress', (e) => ev.push(`p ${e.sent}/${e.total}`));
  q.on('done', () => ev.push('done'));
  q.on('failed', (e) => ev.push(`failed ${e.error.name} ${e.error.status ?? ''} ${e.error.code ?? ''}`));
  for (const f of files) q.add(f);
  await q.onIdle();
  console.log(`--- ${label}`);
  console.log(' events:', ev.join(', '));
  for (const s of seen) console.log(' req:', s.method, s.url, JSON.stringify(s.headers), s.bytes);
}

await run({ endpoint: `http://127.0.0.1:${port}/up/?sig=1&x=a%20b`, retries: 0 }, [{ name: 'a b/c?#%', data: new Uint8Array(200 * 1024) }], 'URL/headers/progress');
await run({ endpoint: `http://user:pa%40ss@127.0.0.1:${port}/up`, retries: 0 }, [{ name: 'x', data: new Uint8Array(1) }], 'userinfo in endpoint');
await run({ endpoint: `http://127.0.0.1:${port}`, retries: 0 }, [{ name: 'z', data: new Uint8Array(0) }], 'zero bytes');
for (const s of [301, 404, 408, 429, 503, 600, 999]) {
  mode = s;
  await run({ endpoint: `http://127.0.0.1:${port}`, retries: 2 }, [{ name: 'z', data: new Uint8Array(3) }], `status ${s} (retries 2)`);
}

// 規格外の状態行を返す生の TCP サーバ
async function raw(statusLine, label, extra = '') {
  const srv = net.createServer((sock) => {
    let buf = '';
    sock.on('data', (d) => {
      buf += d.toString('latin1');
      if (buf.includes('\r\n\r\n')) {
        sock.write(`${statusLine}\r\n${extra}Content-Length: 0\r\n\r\n`);
        sock.end();
      }
    });
    sock.on('error', () => {});
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  let attempts = 0;
  srv.on('connection', () => (attempts += 1));
  const q = createUploadQueueWith({ endpoint: `http://127.0.0.1:${srv.address().port}`, retries: 2 }, deps);
  const ev = [];
  q.on('done', () => ev.push('done'));
  q.on('failed', (e) => ev.push(`failed ${e.error.name} status=${e.error.status} code=${e.error.code} msg=${e.error.message}`));
  q.add({ name: 'r', data: new Uint8Array(0) });
  await Promise.race([q.onIdle(), new Promise((r) => setTimeout(r, 8000))]);
  console.log(`--- raw ${label}: connections=${attempts}`, ev.join(', '));
  srv.close();
}
await raw('HTTP/1.1 099 Weird', 'status 099');
await raw('HTTP/1.1 101 Switching Protocols', 'status 101 + Upgrade', 'Connection: Upgrade\r\nUpgrade: foo\r\n');
await raw('HTTP/1.1 1000 Big', 'status 1000');

server.closeAllConnections();
server.close();
