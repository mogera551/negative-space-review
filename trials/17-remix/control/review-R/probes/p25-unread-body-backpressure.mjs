// p25: ハンドラーが本文を読まずに待つとき、要求本文がメモリにたまらないか(背圧)
// 対照: 400 MiB を送りつつ、サーバー側の RSS を見る
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
const MB = 1024 * 1024
let server = http.createServer(createRequestListener(async (request) => {
  await new Promise((r) => setTimeout(r, 3000))
  return new Response('done')
}))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let base = process.memoryUsage().rss
let sent = 0
let s = net.connect(server.address().port, '127.0.0.1', () => {
  s.write(`POST / HTTP/1.1\r\nHost: x\r\nContent-Length: ${400 * MB}\r\n\r\n`)
  let chunk = Buffer.alloc(MB, 0x41)
  const pump = () => { while (sent < 400 * MB) { sent += MB; if (!s.write(chunk)) { s.once('drain', pump); return } } }
  pump()
})
s.on('error', () => {})
await new Promise((r) => setTimeout(r, 2500))
console.log(`after 2.5s: client wrote ~${(sent / MB).toFixed(0)}MiB (accepted by kernel buffers), server rss grew ${((process.memoryUsage().rss - base) / MB).toFixed(0)}MiB`)
s.destroy(); server.close(); server.closeAllConnections(); process.exit(0)
