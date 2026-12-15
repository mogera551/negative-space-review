// p41: HTTP/2 で、応答に接続ごとのヘッダー(Connection、Keep-Alive、Transfer-Encoding、Upgrade、Connection が名指すもの)があるとき
import * as http2 from 'node:http2'
import { createRequestListener } from 'remix/node-fetch-server'
let errs = []
let server = http2.createServer(createRequestListener(() => new Response('ok', { headers: {
  connection: 'keep-alive, x-hop', 'keep-alive': 'timeout=5', 'transfer-encoding': 'chunked', upgrade: 'h2c', 'x-hop': '1', 'x-keep': '1', 'proxy-connection': 'x', te: 'trailers' } }),
  { onError(e) { errs.push(e.code ?? e.message) } }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let client = http2.connect(`http://127.0.0.1:${server.address().port}`)
let out = await new Promise((resolve) => {
  let req = client.request({ ':path': '/' }); let h
  req.on('response', (hh) => (h = hh)); req.resume(); req.on('end', () => resolve(h)); req.on('error', (e) => resolve('ERR ' + e.message)); req.end()
})
console.log('response headers:', JSON.stringify(out), 'onError:', errs)
client.close(); server.close()
