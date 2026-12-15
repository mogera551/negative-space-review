// p02: absolute-form の request-target で request.url の host が固定した host から外れるか
// createRequestListener の host オプションを 'app.example' に固定して試す
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'

let server = http.createServer(createRequestListener((request) => {
  let u = new URL(request.url)
  return Response.json({ url: request.url, host: u.host, origin: u.origin, pathname: u.pathname })
}, { host: 'app.example', onError(e) { return new Response('onError: ' + e?.name + ': ' + e?.message, { status: 599 }) } }))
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
  'http://app.example/abs',
  'https://app.example/abs',
  'http://other.example/abs',
  'a.attacker.net://x/y',
  'x.attacker.net:/y',
  'http://user@evil/',
  'http:8080/x',
]
for (let t of targets) {
  let res = await send(`GET ${t} HTTP/1.1\r\nHost: app.example\r\nConnection: close\r\n\r\n`)
  let body = res.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n/g, ' ')
  console.log(JSON.stringify(t), '=>', res.split('\r\n')[0], body.slice(0, 220))
}
server.close()
