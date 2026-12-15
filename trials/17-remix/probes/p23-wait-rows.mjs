// W-07(送り終えた後の切断)、W-12(背圧)、P-01(処理関数の前の切断)
import http from 'node:http'
import net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
// W-07
{ let ev = []; let s = http.createServer(createRequestListener((rq) => { rq.signal.addEventListener('abort', () => ev.push('ABORT after response')); return new Response('done') })); await new Promise(r => s.listen(0, '127.0.0.1', r))
  let c = net.connect(s.address().port, '127.0.0.1'); c.on('data', () => {}); await new Promise(r => c.on('connect', r)); c.write('GET / HTTP/1.1\r\nHost: h\r\n\r\n'); await sleep(100); c.destroy(); await sleep(100); console.log('W-07 disconnect after full response:', ev.join(';') || 'signal not aborted'); s.close() }
// W-12: クライアントが読まないとき、本文のストリームの読み取りは止まるか
{ let pulled = 0; let s = http.createServer(createRequestListener(() => new Response(new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(64 * 1024)) } }, { highWaterMark: 1 })))); await new Promise(r => s.listen(0, '127.0.0.1', r))
  let c = net.connect(s.address().port, '127.0.0.1'); await new Promise(r => c.on('connect', r)); c.pause(); c.write('GET / HTTP/1.1\r\nHost: h\r\n\r\n'); await sleep(500); let a = pulled; await sleep(500); console.log(`W-12 client not reading: pulled ${a} chunks at 0.5s, ${pulled} at 1.0s (64 KiB each)`); c.destroy(); s.close() }
// P-01: 本文が届き終える前に切断 → 処理関数は呼ばれるか
{ let ev = []; let s = http.createServer(createRequestListener(async (rq) => { ev.push('handler called aborted=' + rq.signal.aborted); return new Response('x') })); await new Promise(r => s.listen(0, '127.0.0.1', r))
  let c = net.connect(s.address().port, '127.0.0.1'); await new Promise(r => c.on('connect', r)); c.write('POST / HTTP/1.1\r\nHost: h\r\nContent-Length: 10\r\n\r\nab'); c.destroy(); await sleep(200); console.log('P-01 disconnect right after headers:', ev.join(';') || 'handler not called'); s.close() }
process.exit(0)
