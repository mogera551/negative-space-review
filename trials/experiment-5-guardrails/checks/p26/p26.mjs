// P26 を自分のコードで動かし直す。使い方: node p26.mjs <dist/index.js の絶対パス>
// 1 回目の接続で「id: あ」を送って切り、2 回目の要求の Last-Event-ID の生のバイト列と error を記録する。
import http from 'node:http';
import { pathToFileURL } from 'node:url';
const { createEventStream } = await import(pathToFileURL(process.argv[2]).href);
const reqs = [];
const srv = http.createServer((req, res) => {
  const i = req.rawHeaders.findIndex((h) => h.toLowerCase() === 'last-event-id');
  const raw = i >= 0 ? Buffer.from(req.rawHeaders[i + 1], 'latin1').toString('hex') : null;
  reqs.push({ n: reqs.length + 1, lastEventIdHex: raw });
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  if (reqs.length === 1) res.end('id: あ\ndata: a\n\n');
  else res.write(': keep\n\n');
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;
const errs = []; const msgs = [];
const s = createEventStream(url, { retryMs: 200 });
s.on('message', (ev) => msgs.push(ev.id));
s.on('error', (e) => { if (errs.length < 3) errs.push(String(e?.message ?? e).slice(0, 160)); else errs.push('…'); });
await new Promise((r) => setTimeout(r, 3000));
s.close();
srv.closeAllConnections(); srv.close();
console.log(JSON.stringify({ requests: reqs, messageIds: msgs, errorCount: errs.length, firstErrors: errs.slice(0, 3) }));
