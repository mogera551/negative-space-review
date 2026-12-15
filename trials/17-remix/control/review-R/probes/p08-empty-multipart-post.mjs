// p08: 本文のない POST(Content-Type は multipart/form-data)を formData() に通すとどうなるか
// README(form-data-middleware): フォームの本文を含まない要求は空の FormData を受け取る、と書いている
// 対照: 同じく本文なしで Content-Type が application/x-www-form-urlencoded
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { formData } from 'remix/middleware/form-data'
import { createRouter } from 'remix/router'

let router = createRouter({ middleware: [formData()] })
router.post('/', (ctx) => Response.json({ entries: [...ctx.formData.keys()] }))
let errors = []
let server = http.createServer(createRequestListener(router.fetch, { onError(e) { errors.push(`${e.name}: ${e.message} (cause: ${e.cause?.message})`) } }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
const cases = [
  ['multipart, Content-Length: 0', { 'content-type': 'multipart/form-data; boundary=X', 'content-length': '0' }, ''],
  ['multipart, 本文なし(Content-Length なし)', { 'content-type': 'multipart/form-data; boundary=X' }, null],
  ['multipart, boundary なし, 本文なし', { 'content-type': 'multipart/form-data', 'content-length': '0' }, ''],
  ['対照: urlencoded, Content-Length: 0', { 'content-type': 'application/x-www-form-urlencoded', 'content-length': '0' }, ''],
  ['対照: text/plain, Content-Length: 0', { 'content-type': 'text/plain', 'content-length': '0' }, ''],
]
for (let [label, headers, b] of cases) {
  let res = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', headers, body: b })
  console.log(`${label}: ${res.status} ${await res.text()}`)
}
console.log('onError に届いた誤り:\n  ' + errors.join('\n  '))
server.close()
