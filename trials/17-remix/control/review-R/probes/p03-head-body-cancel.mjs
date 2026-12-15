// p03: HEAD 要求でストリームの応答本文が取り消される(cancel が呼ばれる)か
// 対照: GET で同じ応答を返し、クライアントが途中で切ったとき
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'

let log = []
let server = http.createServer(createRequestListener((request) => {
  let id = request.method + ' ' + new URL(request.url).pathname
  let pulls = 0
  let stream = new ReadableStream({
    pull(c) { pulls++; c.enqueue(new TextEncoder().encode('x'.repeat(10))) ; if (pulls > 1e6) c.close() },
    cancel(reason) { log.push(`${id}: cancel called (pulls=${pulls})`) },
  })
  setTimeout(() => log.push(`${id}: after 500ms pulls=${pulls}`), 500)
  return new Response(stream, { headers: { 'content-type': 'text/plain' } })
}))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port

await new Promise((resolve) => {
  let req = http.request({ port, host: '127.0.0.1', method: 'HEAD', path: '/head' }, (res) => {
    log.push('HEAD status ' + res.statusCode); res.resume(); res.on('end', resolve)
  })
  req.end()
})
// GET を受けて少し読んでから切る
await new Promise((resolve) => {
  let req = http.request({ port, host: '127.0.0.1', method: 'GET', path: '/get' }, (res) => {
    res.once('data', () => { req.destroy(); resolve() })
  })
  req.end()
})
await new Promise((r) => setTimeout(r, 1000))
console.log(log.join('\n'))
server.close(); server.closeAllConnections()
