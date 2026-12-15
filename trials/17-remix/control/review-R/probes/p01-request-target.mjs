// p01: request-target の形と request.url の組み立て
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'

let server = http.createServer(createRequestListener((request) => {
  let u = new URL(request.url)
  return Response.json({ url: request.url, host: u.host, pathname: u.pathname, username: u.username })
}, { onError(e) { return new Response('onError: ' + e?.name + ': ' + e?.message, { status: 599 }) } }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port

function send(raw) {
  return new Promise((resolve) => {
    let s = net.connect(port, '127.0.0.1', () => s.write(raw))
    let buf = ''
    s.on('data', (d) => (buf += d))
    s.on('end', () => resolve(buf))
    s.on('error', (e) => resolve('ERR ' + e.message))
    setTimeout(() => { s.destroy(); resolve(buf || 'TIMEOUT') }, 1000)
  })
}
const targets = [
  '/normal',
  'http://evil.example/abs',
  '@evil.example/x',
  'evil.example/x',
  '*',
  '//evil.example/x',
  '?q=1',
  '.evil.example/x',
  ':8080/x',
]
for (let t of targets) {
  let res = await send(`GET ${t} HTTP/1.1\r\nHost: good.example\r\nConnection: close\r\n\r\n`)
  let body = res.split('\r\n\r\n').slice(1).join('\r\n\r\n')
  console.log(JSON.stringify(t), '=>', res.split('\r\n')[0], body.slice(0, 200))
}
server.close()
