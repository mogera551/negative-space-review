// p19c: p19 の対照。node:http だけで、要求行だけ送った接続があるときに
// server.close() + closeIdleConnections() が終わるか(headersTimeout 4000ms、最大 10 秒待つ)
import * as http from 'node:http'
import * as net from 'node:net'
let server = http.createServer({ headersTimeout: 4000, requestTimeout: 6000 }, (req, res) => res.end('ok'))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let s = net.connect(server.address().port, '127.0.0.1', () => s.write('GET / HTTP/1.1\r\n'))
s.on('error', () => {}); let t0 = Date.now(); s.on('close', () => console.log(`client socket closed at ${Date.now() - t0}ms`))
await new Promise((r) => setTimeout(r, 100))
let t = Date.now()
let done = await Promise.race([new Promise((r) => server.close(() => r('closed'))), new Promise((r) => setTimeout(() => r('still waiting at 10s'), 10000))])
server.closeIdleConnections()
console.log(`plain node: ${done} after ${Date.now() - t}ms`)
process.exit(0)
