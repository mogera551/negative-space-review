// F-22: 絶対形式の要求ターゲット (RFC 9112 3.2.2) を node が受け付けたとき、request.url はどうなるか
import http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { raw, first } from './netlib.mjs'
let errs = []; console.error = (...a) => errs.push(String(a[0]).slice(0, 80))
let seen
let s = http.createServer(createRequestListener((request) => { let u = new URL(request.url); seen = `host=${u.host} path=${u.pathname}`; return new Response('ok') }))
await new Promise(r => s.listen(0, '127.0.0.1', r)); let P = s.address().port
for (let [h, t] of [['h.example', 'http://h.example/x'], ['h.example', 'http://other.example/x'], ['h.example:8080', 'http://h.example:8080/x'], ['h.example', 'https://a@evil.example/x'], ['h.example', 'x:@evil.example/'], ['h.example', 'mailto:a@evil.example/'], ['h.example', '*']]) {
  seen = undefined; errs = []
  let r = await raw(P, `OPTIONS ${t} HTTP/1.1\r\nHost: ${h}\r\nConnection: close\r\n\r\n`)
  console.log(`Host ${h} target ${t}:`, first(r).slice(0, 26), '->', seen, errs.join('|'))
}
process.exit(0)
