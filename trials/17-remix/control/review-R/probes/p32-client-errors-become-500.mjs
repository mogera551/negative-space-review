// p32: formData() の既定の構成で、クライアント側の誤り(上限超過、壊れた本文)が HTTP では何番で返るか
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { formData } from 'remix/middleware/form-data'
import { createRouter } from 'remix/router'
let router = createRouter({ middleware: [formData({ maxFileSize: 10 })] })
router.post('/', () => new Response('ok'))
let logged = []
let server = http.createServer(createRequestListener(router.fetch, { onError(e) { logged.push(e.name) } }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let url = `http://127.0.0.1:${server.address().port}/`
const mp = (s) => ({ method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=B' }, body: s })
const cases = {
  'maxFileSize 超過': mp('--B\r\nContent-Disposition: form-data; name="f"; filename="a"\r\n\r\n' + 'x'.repeat(100) + '\r\n--B--\r\n'),
  '閉じ区切りなし': mp('--B\r\nContent-Disposition: form-data; name="a"\r\n\r\n1\r\n'),
  '境界の後ろが不正': mp('--B garbage\r\n'),
}
for (let [label, init] of Object.entries(cases)) { let r = await fetch(url, init); console.log(`${label}: ${r.status} ${await r.text()}`) }
console.log('onError(サーバーの失敗として記録):', logged)
server.close()
