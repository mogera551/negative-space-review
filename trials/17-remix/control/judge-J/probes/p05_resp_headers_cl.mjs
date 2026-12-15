// J-27: HTTP/1.1 の接続固有ヘッダー / J-47, J-52: Content-Length と本文の長さの食い違い
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
const enc = s => new TextEncoder().encode(s)
const routes = {
  '/te-cl': () => new Response('hello', { headers: { 'transfer-encoding': 'chunked', 'content-length': '5' } }),
  '/conn-keep': () => new Response('hi', { headers: { connection: 'keep-alive', 'keep-alive': 'timeout=99' } }),
  '/long1': () => new Response(enc('0123456789'), { headers: { 'content-length': '5' } }),
  '/long2': () => new Response(new ReadableStream({ start(c) { c.enqueue(enc('01234')); c.enqueue(enc('56789')); c.close() } }), { headers: { 'content-length': '5' } }),
  '/long-stream1': () => new Response(new ReadableStream({ start(c) { c.enqueue(enc('0123456789')); c.close() } }), { headers: { 'content-length': '5' } }),
  '/short': () => new Response(enc('ab'), { headers: { 'content-length': '5' } }),
  '/next': () => new Response('NEXT'),
}
const s = http.createServer(createRequestListener(r => routes[new URL(r.url).pathname]()))
await new Promise(r => s.listen(0, '127.0.0.1', r))
const port = s.address().port
function raw(txt, wait = 800) {
  return new Promise(res => { const c = net.connect(port, '127.0.0.1', () => c.write(txt)); let d = ''; c.on('data', x => d += x); const t = setTimeout(() => { c.destroy(); res(d + '\n<<timeout, 接続は開いたまま>>') }, wait); c.on('close', () => { clearTimeout(t); res(d + '\n<<closed>>') }) })
}
const show = (label, out) => console.log(`---- ${label}\n` + out.replace(/\r\n/g, '\\r\\n\n').replace(/Date: [^\\]*\\r\\n\n/g, ''))
show('J27 TE+CL', await raw('GET /te-cl HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n'))
show('J27 client Connection: close, response connection: keep-alive', await raw('GET /conn-keep HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n'))
for (const p of ['/long1', '/long-stream1', '/long2', '/short'])
  show(`J47/J52 ${p} then /next on same connection`, await raw(`GET ${p} HTTP/1.1\r\nHost: h\r\n\r\nGET /next HTTP/1.1\r\nHost: h\r\n\r\n`))
s.close(); s.closeAllConnections()
