// p20: クライアントが要求を送り終えて書き込み側だけ閉じた(half-close, FIN)とき、request.signal は中止されるか、応答は届くか
// 対照: 閉じずに待つ
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
let log = []
let server = http.createServer(createRequestListener(async (request) => {
  request.signal.addEventListener('abort', () => log.push(`${new URL(request.url).pathname}: signal aborted`))
  await new Promise((r) => setTimeout(r, 300))
  return new Response('done')
}))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
for (let [path, halfClose] of [['/control', false], ['/halfclose', true]]) {
  let got = await new Promise((resolve) => {
    let s = net.connect({ port, host: '127.0.0.1', allowHalfOpen: true }, () => {
      s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)
      if (halfClose) s.end()
    })
    let buf = ''
    s.on('data', (d) => (buf += d)); s.on("close", () => resolve(buf)); s.on("error", (e) => resolve("ERR " + e.message)); setTimeout(() => { resolve("TIMEOUT(3s) received=" + JSON.stringify(buf)); s.destroy() }, 3000)
  })
  console.log(`${path}: response=${JSON.stringify(got.split('\r\n')[0])} body=${JSON.stringify(got.split('\r\n\r\n')[1] ?? '')}`)
}
console.log(log.join('\n') || '(no abort)')
server.close(); server.closeAllConnections(); process.exit(0)
