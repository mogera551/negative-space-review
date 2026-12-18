// 二巡目: 読んだだけだった行のうち、すぐ動かせるものを動かす。
// F-07 / S-13 / S-11 / S-12 / S-56 / S-63(要求ヘッダー)、F-61 / S-44 / S-45 / S-58 / S-59 / S-61 / S-62 / V-13 / N-22 / S-55 / S-57(解析)、
// C-28(close リスナーの例外)、F-14 / F-16(err の形)、W-10(本文の途中で切れる)、F-26(gzip)
import zlib from 'node:zlib';
import { createEventStream, startServer, sse, sleep } from './lib.mjs';
import { EventStreamParser } from '../target/dist/parser.js';

let lastHeaders = null;
const srv = await startServer((req, res) => {
  lastHeaders = req.headers;
  if (req.url === '/gzip') { res.writeHead(200, { 'content-type': 'text/event-stream', 'content-encoding': 'gzip' }); res.end(zlib.gzipSync('data: zipped\n\n')); return; }
  if (req.url === '/cut') { sse(res); res.write('data: a\n\ndata: b'); setTimeout(() => res.socket.destroy(), 20); return; }
  if (req.url === '/eof') { sse(res); res.end(); return; }
  if (req.url === '/ct-semi') { res.writeHead(200, { 'content-type': 'text/event-stream;' }); res.write('data: s\n\n'); return; }
  sse(res); res.write('data: a\n\n');
});
async function headersFor(headers) {
  const s = createEventStream(`${srv.base}/`, { headers });
  await new Promise((r) => s.on('open', r)); s.close(); await sleep(5);
  return lastHeaders;
}
let h = await headersFor({ 'Cache-Control': 'max-age=60', Pragma: 'x' });
console.log('F-07 利用者の Cache-Control/Pragma:', h['cache-control'], '/', h.pragma);
h = await headersFor({ ACCEPT: 'text/html' });
console.log('S-13 ACCEPT: text/html →', h.accept);
h = await headersFor([['x-a', '1'], ['x-a', '2'], ['Last-Event-ID', 'p'], ['Last-Event-ID', 'q']]);
console.log('S-11/S-12 配列で 2 回:', h['x-a'], '/ Last-Event-ID=', h['last-event-id']);
h = await headersFor({ 'Last-Event-ID': 'A', 'last-event-id': 'B' });
console.log('S-56 両方の綴り: Last-Event-ID=', h['last-event-id']);
h = await headersFor({ 'x-empty': '' });
console.log('S-63 空の値:', JSON.stringify(h['x-empty']));

const parse = (chunks, init = '') => {
  const p = new EventStreamParser(init); const enc = new TextEncoder();
  return chunks.flatMap((c) => p.feed(typeof c === 'string' ? enc.encode(c) : c));
};
console.log('F-61 「data」だけ:', JSON.stringify(parse(['data\n\n'])));
console.log('S-44 「event:」:', JSON.stringify(parse(['event:\ndata: x\n\n'])));
console.log('S-45 event 2 回:', JSON.stringify(parse(['event: a\nevent: b\ndata: x\n\n'])));
console.log('S-58 BOM 2 つ:', JSON.stringify(parse(['\uFEFF\uFEFFdata: x\n\ndata: y\n\n'])));
console.log('S-59 data:a:b:', JSON.stringify(parse(['data:a:b\n\n'])));
console.log('S-61 タブ:', JSON.stringify(parse(['data:\tx\n\n'])));
console.log('S-62 「:」だけの行:', JSON.stringify(parse(['data: x\n:\ndata: y\n\n'])));
console.log('V-13 先頭が LF(前の接続が CR で終わった):', JSON.stringify(parse(['\n'], 'prev')));
console.log('N-22 CR で終わる:', JSON.stringify(parse(['data: x\r\r'])));
console.log('S-55 長さ 0 のチャンク:', JSON.stringify(parse([new Uint8Array(0), 'data: x\n', new Uint8Array(0), '\n'])));
console.log('V-27 data に U+0000:', JSON.stringify(parse(['data: a\u0000b\n\n'])));

{ // S-57、F-26、W-10/P-05、F-14/F-16、C-28
  const s = createEventStream(`${srv.base}/ct-semi`);
  const m = await Promise.race([new Promise((r) => s.on('message', r)), sleep(500).then(() => null)]); s.close();
  console.log('S-57 「text/event-stream;」:', m ? `受理 data=${m.data}` : '受理せず');
  const g = createEventStream(`${srv.base}/gzip`);
  const gm = await Promise.race([new Promise((r) => g.on('message', r)), sleep(500).then(() => null)]); g.close();
  console.log('F-26 gzip:', gm ? `展開して data=${gm.data}` : 'message なし');
  const c = createEventStream(`${srv.base}/cut`, { retryMs: 100000 });
  const got = []; c.on('message', (x) => got.push(x.data));
  const e = await new Promise((r) => c.on('error', r)); c.close();
  console.log('W-10/P-05 途中で切断:', `messages=${got} kind=${e.kind} hasCause=${'cause' in e} hasStatus=${'status' in e}`);
  const z = createEventStream(`${srv.base}/eof`, { retryMs: 100000 });
  const ze = await new Promise((r) => z.on('error', r)); z.close();
  console.log('F-14/F-16 stream-end の err:', `name=${ze.name} kind=${ze.kind} hasCause=${'cause' in ze} hasStatus=${'status' in ze} instanceof Error=${ze instanceof Error}`);
}
{ // C-28
  const caught = [];
  process.on('uncaughtException', (err) => caught.push(err.message));
  const s = createEventStream(`${srv.base}/`);
  const order = [];
  s.on('close', () => { order.push('L1'); throw new Error('from close L1'); });
  s.on('close', () => order.push('L2'));
  s.close(); await sleep(20);
  console.log('C-28 close リスナーの例外:', `呼ばれた=${order} uncaught=${caught}`);
}
await srv.close();
