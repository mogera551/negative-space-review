// (a) IPv6 の endpoint(http://[::1]:port/)と、64 KiB のちょうど 2 倍の data の progress
// (b) SPEC-27「同じ name」: NFC と NFD の 'é'、大文字・小文字違い。同時に送られるか(サーバ側の同時処理を記録)
import http from 'node:http';
import { createUploadQueue } from '../target/dist/index.js';

// (a)
{
  const server = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
  try {
    await new Promise((r, j) => { server.once('error', j); server.listen(0, '::1', r); });
    const q = createUploadQueue({ endpoint: `http://[::1]:${server.address().port}/v6/` });
    const ev = [];
    q.on('progress', (e) => ev.push(`${e.sent}/${e.total}`));
    q.on('done', () => ev.push('done'));
    q.on('failed', (e) => ev.push(`failed ${e.error.code ?? e.error.name}`));
    q.add({ name: 'x', data: new Uint8Array(131072) });
    await q.onIdle();
    console.log('(a) ipv6 + exact 2 chunks:', ev.join(', '));
    server.close();
  } catch (e) {
    console.log('(a) ipv6 not available:', e.code);
  }
}
// (b)
{
  let active = 0, max = 0;
  const seen = [];
  const server = http.createServer((req, res) => {
    active += 1; max = Math.max(max, active); seen.push(req.url);
    req.resume();
    req.on('end', () => setTimeout(() => { active -= 1; res.writeHead(200); res.end(); }, 150));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const q = createUploadQueue({ endpoint: `http://127.0.0.1:${server.address().port}`, concurrency: 4 });
  q.add({ name: 'caf\u00e9.txt', data: Buffer.from('NFC') });
  q.add({ name: 'cafe\u0301.txt', data: Buffer.from('NFD') });
  q.add({ name: 'Report.TXT', data: Buffer.from('upper') });
  q.add({ name: 'report.txt', data: Buffer.from('lower') });
  await q.onIdle();
  console.log('(b) urls:', seen.join(' | '), '; max concurrent at server:', max);
  server.closeAllConnections();
  server.close();
}
