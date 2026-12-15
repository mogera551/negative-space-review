// p26: HTTP/2(平文)で :authority と Host の組み合わせ、host オプションとの関係を確かめる
import * as http2 from 'node:http2'
import { createRequestListener } from 'remix/node-fetch-server'

async function trial(label, opts, headers) {
  let server = http2.createServer(createRequestListener((request) => new Response(request.url), { ...opts, onError(e) { return new Response('onError ' + e.message, { status: 400 }) } }))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  let client = http2.connect(`http://127.0.0.1:${server.address().port}`)
  let out = await new Promise((resolve) => {
    let req = client.request({ ':path': '/x', ...headers })
    let status, body = ''
    req.on('response', (h) => (status = h[':status']))
    req.on('data', (d) => (body += d)); req.on('end', () => resolve(`${status} ${body}`)); req.on('error', (e) => resolve('ERR ' + e.message))
    req.end()
  })
  console.log(`${label}: ${out}`)
  client.close(); server.close()
}
await trial(':authority のみ', {}, { ':authority': 'a.example' })
await trial(':authority と Host が同じ', {}, { ':authority': 'a.example', host: 'a.example' })
await trial(':authority と Host が違う', {}, { ':authority': 'a.example', host: 'b.example' })
await trial(':authority と Host が既定ポートの有無だけ違う', {}, { ':authority': 'a.example:80', host: 'a.example' })
await trial(':authority と Host が違う + host オプション', { host: 'fixed.example' }, { ':authority': 'a.example', host: 'b.example' })
await trial(':authority と Host が大文字小文字だけ違う', {}, { ':authority': 'A.example', host: 'a.EXAMPLE' })
