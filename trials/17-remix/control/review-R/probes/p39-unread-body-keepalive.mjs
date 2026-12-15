// p39: ハンドラーが要求本文(1 MiB)を読まずに応答したあと、同じ keep-alive の接続で次の要求が処理されるか
// A: 本文に触れない B: getReader() で 1 回だけ読んで放す C: body.cancel()
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
let server = http.createServer(createRequestListener(async (request) => {
  let mode = new URL(request.url).searchParams.get('m')
  if (mode === 'B') { let r = request.body.getReader(); await r.read(); r.releaseLock() }
  if (mode === 'C') await request.body.cancel()
  return new Response('ok ' + (mode ?? 'next'))
}))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
for (let m of ['A', 'B', 'C']) {
  let agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  const req = (path, body) => new Promise((resolve) => {
    let r = http.request({ agent, port, host: '127.0.0.1', path, method: body ? 'POST' : 'GET', headers: body ? { 'content-length': body.length } : {} }, (res) => {
      let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve(`${res.statusCode} ${b} socket=${r.reusedSocket ? 'reused' : 'new'}`))
    })
    r.on('error', (e) => resolve('ERR ' + e.code)); setTimeout(() => resolve('TIMEOUT 3s'), 3000)
    r.end(body)
  })
  let first = await req(`/?m=${m}`, Buffer.alloc(1024 * 1024, 0x41))
  let second = await req('/')
  console.log(`${m}: 1st=${first} | 2nd=${second}`)
  agent.destroy()
}
server.close(); server.closeAllConnections(); process.exit(0)
