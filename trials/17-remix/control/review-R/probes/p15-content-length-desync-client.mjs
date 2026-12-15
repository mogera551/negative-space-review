// p15: p14 の続き。keep-alive のクライアント(node:http の Agent)から見て、
// 宣言より長い本文(1 つの塊)のあとに、同じ接続の次の応答がどう読まれるか
// 対照: Content-Length を正しく付けた場合
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'

const enc = new TextEncoder()
let server = http.createServer(createRequestListener((request) => {
  let p = new URL(request.url).pathname
  if (p === '/mismatch' || p === '/control') {
    let text = 'hello' + 'HTTP/1.1 200 OK\r\nContent-Length: 8\r\nX-Injected: 1\r\n\r\nINJECTED'
    let body = new ReadableStream({ start(c) { c.enqueue(enc.encode(text)); c.close() } })
    return new Response(body, { headers: { 'content-length': p === '/mismatch' ? '5' : String(text.length) } })
  }
  return new Response('real second response')
}))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
for (let first of ['/control', '/mismatch']) {
  let agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  const get = (path) => new Promise((resolve) => {
    http.get({ agent, port, host: '127.0.0.1', path }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve({ status: res.statusCode, injected: res.headers['x-injected'], body: b.slice(0, 60) })) })
      .on('error', (e) => resolve({ error: e.message }))
  })
  let r1 = await get(first)
  let r2 = await get('/second')
  console.log(first, '\n  1st:', JSON.stringify(r1), '\n  2nd (/second を要求):', JSON.stringify(r2))
  agent.destroy()
}
server.close()
