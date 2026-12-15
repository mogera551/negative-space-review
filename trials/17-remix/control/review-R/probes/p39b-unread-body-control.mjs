// p39b: p39 の対照と切り分け。
// P1: node:http だけ。本文に触れずに応答
// P2: node:http だけ。req.on('data') を付けて、最初の塊で req.pause() してから応答(RequestBodySource と同じ形)
// R: remix の createRequestListener。本文に触れずに応答(p39 の A)。2 つ目は 15 秒まで待つ
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
const handlers = {
  P1: (req, res) => res.end('ok'),
  P2: (req, res) => { let paused = false; req.on('data', () => { if (!paused) { paused = true; req.pause(); res.end('ok') } }) },
  R: createRequestListener(() => new Response('ok')),
}
for (let [label, h] of Object.entries(handlers)) {
  let server = http.createServer(h)
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  let port = server.address().port
  let agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  const req = (body, wait) => new Promise((resolve) => {
    let t = Date.now()
    let r = http.request({ agent, port, host: '127.0.0.1', path: '/', method: body ? 'POST' : 'GET', headers: body ? { 'content-length': body.length } : {} }, (res) => {
      res.resume(); res.on('end', () => resolve(`${res.statusCode} after ${Date.now() - t}ms reused=${r.reusedSocket}`))
    })
    r.on('error', (e) => resolve(`ERR ${e.code} after ${Date.now() - t}ms`)); setTimeout(() => resolve(`TIMEOUT ${wait}ms`), wait)
    r.end(body)
  })
  let first = await req(Buffer.alloc(1024 * 1024, 0x41), 3000)
  let second = await req(null, 15000)
  console.log(`${label}: 1st=${first} | 2nd=${second}`)
  agent.destroy(); server.close(); server.closeAllConnections()
}
process.exit(0)
