// p14: 応答の Content-Length と実際の本文の長さが違うとき、何がソケットに書かれるか
// (keep-alive の接続で余った分が次の応答として読まれるかを見る)
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'

const enc = new TextEncoder()
let server = http.createServer(createRequestListener((request) => {
  let p = new URL(request.url).pathname
  if (p === '/long2') {
    // 2 つの塊で、宣言(5)より長い本文
    let body = new ReadableStream({ start(c) { c.enqueue(enc.encode('hello')); c.enqueue(enc.encode('HTTP/1.1 200 OK\r\nContent-Length: 4\r\n\r\nEVIL')); c.close() } })
    return new Response(body, { headers: { 'content-length': '5' } })
  }
  if (p === '/long1') {
    // 1 つの塊で、宣言より長い本文
    let body = new ReadableStream({ start(c) { c.enqueue(enc.encode('helloEXTRA')); c.close() } })
    return new Response(body, { headers: { 'content-length': '5' } })
  }
  if (p === '/short') {
    let body = new ReadableStream({ start(c) { c.enqueue(enc.encode('hi')); c.close() } })
    return new Response(body, { headers: { 'content-length': '5' } })
  }
  return new Response('second')
}, { onError(e) { console.log('  onError:', e?.code ?? '', e?.message) } }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
for (let path of ['/long2', '/long1', '/short']) {
  let raw = await new Promise((resolve) => {
    let s = net.connect(port, '127.0.0.1', () => s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\n\r\nGET /next HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`))
    let buf = ''
    s.on('data', (d) => (buf += d))
    s.on('close', () => resolve(buf))
    setTimeout(() => { s.destroy() }, 1000)
  })
  console.log(`=== ${path}\n` + raw.replace(/\r\n/g, '\\r\\n\n').split('\n').filter((l) => !/^(Date|Keep-Alive|Connection)/i.test(l)).join('\n'))
}
server.close()
