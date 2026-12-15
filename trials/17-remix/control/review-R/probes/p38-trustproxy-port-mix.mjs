// p38: trustProxy で、X-Forwarded-For(ポートなし)から address を取ったとき、port はどこから来るか
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
let server = http.createServer(createRequestListener((request, client) => Response.json(client), { trustProxy: true }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const get = (headers) => new Promise((resolve) => {
  let req = http.get({ port: server.address().port, host: '127.0.0.1', path: '/', headers }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve(`${b}  (プロキシ役の接続のポート=${req.socket.localPort})`)) })
})
console.log('X-Forwarded-For: 203.0.113.5          ->', await get({ 'x-forwarded-for': '203.0.113.5' }))
console.log('Forwarded: for=203.0.113.5           ->', await get({ forwarded: 'for=203.0.113.5' }))
console.log('Forwarded: for="203.0.113.5:4711"    ->', await get({ forwarded: 'for="203.0.113.5:4711"' }))
console.log('X-Forwarded-For: 2001:db8::1 (IPv6)  ->', await get({ 'x-forwarded-for': '2001:db8::1' }))
server.close()
