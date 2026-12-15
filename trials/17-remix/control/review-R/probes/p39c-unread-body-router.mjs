// p39c: p39 の広がり。fetch-router に、経路のない POST(404)と、認可で拒む POST(本文を読まない 403)を送り、
// 同じ keep-alive の接続の次の GET がどうなるか。本文の大きさは 100 バイトと 256 KiB
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
let router = createRouter({ middleware: [(ctx, next) => (new URL(ctx.request.url).pathname === '/admin' ? new Response('forbidden', { status: 403 }) : next())] })
router.get('/', () => new Response('home'))
router.post('/admin', () => new Response('never'))
let server = http.createServer(createRequestListener(router.fetch))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
for (let [path, size] of [['/nope', 100], ['/nope', 256 * 1024], ['/admin', 100], ['/admin', 256 * 1024]]) {
  let agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  const req = (p, body, wait) => new Promise((resolve) => {
    let t = Date.now()
    let r = http.request({ agent, port, host: '127.0.0.1', path: p, method: body ? 'POST' : 'GET', headers: body ? { 'content-length': body.length } : {} }, (res) => {
      res.resume(); res.on('end', () => resolve(`${res.statusCode} ${Date.now() - t}ms reused=${r.reusedSocket}`))
    })
    r.on('error', (e) => resolve(`ERR ${e.code} after ${Date.now() - t}ms`)); setTimeout(() => resolve(`TIMEOUT ${wait}ms`), wait)
    r.end(body)
  })
  let first = await req(path, Buffer.alloc(size, 0x41), 3000)
  let second = await req('/', null, 10000)
  console.log(`POST ${path} (${size} B): 1st=${first} | 次の GET / = ${second}`)
  agent.destroy()
}
server.close(); server.closeAllConnections(); process.exit(0)
