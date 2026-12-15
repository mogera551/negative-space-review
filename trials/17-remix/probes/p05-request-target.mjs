// F-22 追加: 要求のターゲットが / で始まらないとき、request.url のホストが Host 検査を通らずに変わるか
// 対照: 同じ Host で、ターゲットだけを /x にしたもの
import http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { raw, first } from './netlib.mjs'
console.error = () => {}
let seen
let s = http.createServer(createRequestListener((request) => { let u = new URL(request.url); seen = `href=${u.href} host=${u.host} user=${u.username}`; return new Response('ok') }, { host: 'fixed.example' }))
await new Promise(r => s.listen(0, '127.0.0.1', r)); let P = s.address().port
for (let t of ['/x', '@evil.example/x', ':9999/x', '.evil.example/x', 'evil/x', '?q', '#frag']) {
  seen = undefined
  let r = await raw(P, `GET ${t} HTTP/1.1\r\nHost: h.example\r\nConnection: close\r\n\r\n`)
  console.log(`[host option fixed.example] target ${JSON.stringify(t)}:`, first(r).slice(0, 30), '->', seen)
}
s.close()
s = http.createServer(createRequestListener((request) => { let u = new URL(request.url); seen = `href=${u.href} host=${u.host}`; return new Response('ok') }))
await new Promise(r => s.listen(0, '127.0.0.1', r)); P = s.address().port
for (let t of ['/x', '@evil.example/x', ':9999/x']) {
  seen = undefined
  let r = await raw(P, `GET ${t} HTTP/1.1\r\nHost: h.example\r\nConnection: close\r\n\r\n`)
  console.log(`[no host option] target ${JSON.stringify(t)}:`, first(r).slice(0, 30), '->', seen)
}
s.close()
// ルーターを通したとき: パスの照合とリダイレクト
let router = createRouter()
router.get('/x', ({ url }) => new Response(`route /x matched; origin=${url.origin}`))
s = http.createServer(createRequestListener(router.fetch))
await new Promise(r => s.listen(0, '127.0.0.1', r)); P = s.address().port
for (let t of ['/x', '@evil.example/x']) {
  let r = await raw(P, `GET ${t} HTTP/1.1\r\nHost: h.example\r\nConnection: close\r\n\r\n`)
  console.log(`[router] target ${JSON.stringify(t)}:`, first(r))
}
process.exit(0)
