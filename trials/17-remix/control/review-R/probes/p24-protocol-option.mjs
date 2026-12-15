// p24: protocol オプションの書き方("https" と "https:")で、serve と createRequestListener の結果が違うか
// README: serve() の protocol は 'https' でも 'https:' でもよい。03 章の表: createRequestListener の protocol は "https:" のような値
import * as http from 'node:http'
import { createRequestListener, serve } from 'remix/node-fetch-server'

const handler = (request) => new Response(request.url)
async function get(port) { let r = await fetch(`http://127.0.0.1:${port}/x`); return `${r.status} ${await r.text()}` }
for (let protocol of ['https:', 'https', 'HTTPS', 'ftp', 'javascript']) {
  let errs = []
  let s1 = http.createServer(createRequestListener(handler, { protocol, onError(e) { errs.push(e.message) } }))
  await new Promise((r) => s1.listen(0, '127.0.0.1', r))
  let a = await get(s1.address().port)
  s1.close()
  let s2 = await serve({ port: 0, hostname: '127.0.0.1', protocol, fetch: handler })
  let b = await get(s2.port)
  await s2.stop(true)
  console.log(`protocol=${JSON.stringify(protocol)}\n  createRequestListener: ${a}${errs.length ? ' onError=' + errs[0] : ''}\n  serve:                 ${b}`)
}
