// p02b: p02 の続き。absolute-form の要求を fetch-router に通すと、どの経路に当たるか
// 対照: 同じ経路を origin-form で
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
let router = createRouter()
router.get('/users', (c) => new Response(`users; url=${c.url.href}`))
let server = http.createServer(createRequestListener(router.fetch, { host: 'app.example' }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const send = (t) => new Promise((resolve) => {
  let s = net.connect(server.address().port, '127.0.0.1', () => s.write(`GET ${t} HTTP/1.1\r\nHost: app.example\r\nConnection: close\r\n\r\n`))
  let b = ''; s.on('data', (d) => (b += d)); s.on('end', () => resolve(b.split('\r\n')[0] + ' | ' + b.split('\r\n\r\n')[1]?.replace(/\r\n/g, ' ').slice(0, 120)))
})
console.log('/users                         ->', await send('/users'))
console.log('http://app.example/users       ->', await send('http://app.example/users'))
server.close()
