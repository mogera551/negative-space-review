// p39d: README の上限の例のように、上限超過で 413 を返したあと、同じ keep-alive の接続の次の要求がどうなるか
// stable の parseFormData と future の parseFormData を比べる。本文は 3 MiB のファイル(maxFileSize 64 KiB)
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { parseFormData, MaxFileSizeExceededError } from 'remix/form-data-parser'
import { parseFormData as parseFuture } from 'remix/form-data-parser/future'
let server = http.createServer(createRequestListener(async (request) => {
  let p = new URL(request.url).pathname
  if (request.method === 'GET') return new Response('home')
  try { await (p === '/future' ? parseFuture : parseFormData)(request, { maxFileSize: 64 * 1024 }); return new Response('ok') }
  catch (e) { if (e instanceof MaxFileSizeExceededError) return new Response('too large', { status: 413 }); throw e }
}))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
const body = Buffer.concat([Buffer.from('--B\r\nContent-Disposition: form-data; name="f"; filename="a"\r\n\r\n'), Buffer.alloc(3 * 1024 * 1024, 0x41), Buffer.from('\r\n--B--\r\n')])
for (let path of ['/stable', '/future']) {
  let agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  const req = (p, b, wait) => new Promise((resolve) => {
    let t = Date.now()
    let r = http.request({ agent, port, host: '127.0.0.1', path: p, method: b ? 'POST' : 'GET', headers: b ? { 'content-length': b.length, 'content-type': 'multipart/form-data; boundary=B' } : {} }, (res) => {
      res.resume(); res.on('end', () => resolve(`${res.statusCode} ${Date.now() - t}ms`))
    })
    r.on('error', (e) => resolve(`ERR ${e.code} after ${Date.now() - t}ms`)); setTimeout(() => resolve(`TIMEOUT ${wait}ms`), wait)
    r.end(b)
  })
  let first = await req(path, body, 3000)
  let second = await req('/', null, 10000)
  console.log(`${path}: 1st=${first} | 次の GET = ${second}`)
  agent.destroy()
}
server.close(); server.closeAllConnections(); process.exit(0)
