// p13: trustProxy で、Forwarded にない項目が X-Forwarded-* から補われるか(項目ごとの補い)
// 想定: 信頼するプロキシは標準の Forwarded だけを上書きして付ける(for と proto)。
// クライアントは X-Forwarded-Host / X-Forwarded-For を自分で付けて送る。
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'

let server = http.createServer(createRequestListener((request, client) =>
  Response.json({ url: request.url, client: client.address }), { trustProxy: true }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
const get = (headers) => new Promise((resolve) => {
  http.get({ port, host: '127.0.0.1', path: '/x', headers }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve(b)) })
})
const cases = [
  ['プロキシの Forwarded(for, proto)だけ', { host: 'app.example', forwarded: 'for=203.0.113.5;proto=https' }],
  ['+ クライアントの X-Forwarded-Host', { host: 'app.example', forwarded: 'for=203.0.113.5;proto=https', 'x-forwarded-host': 'evil.example' }],
  ['Forwarded の for が難読化名(_hidden) + クライアントの X-Forwarded-For', { host: 'app.example', forwarded: 'for=_hidden;proto=https', 'x-forwarded-for': '10.0.0.1' }],
  ['Forwarded に host なし、proto なし + クライアントの X-Forwarded-Proto', { host: 'app.example', forwarded: 'for=203.0.113.5', 'x-forwarded-proto': 'http' }],
]
for (let [label, h] of cases) console.log(`${label}: ${await get(h)}`)
server.close()
