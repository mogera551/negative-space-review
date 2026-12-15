// J-01, J-20, J-28: trustProxy の項目ごとの補完、ポート、左端
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
const srv = http.createServer(createRequestListener((req, client) => Response.json({ url: req.url, client }), { trustProxy: true }))
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const port = srv.address().port
async function go(label, headers) {
  const r = await fetch(`http://127.0.0.1:${port}/p`, { headers })
  console.log(label, JSON.stringify(headers), '=>', await r.text())
}
await go('J01 host補完', { forwarded: 'for=198.51.100.1;proto=https', 'x-forwarded-host': 'evil.example' })
await go('J01 for=_hidden', { forwarded: 'for=_hidden;proto=https', 'x-forwarded-for': '10.0.0.1' })
await go('J01 for=unknown', { forwarded: 'for=unknown', 'x-forwarded-for': '10.0.0.1' })
await go('J20 XFF portなし', { 'x-forwarded-for': '203.0.113.5' })
await go('J20 Forwarded portなし', { forwarded: 'for=203.0.113.5' })
await go('J20 Forwarded port', { forwarded: 'for="203.0.113.5:4711"' })
await go('J28 XFF 付け足し', { 'x-forwarded-for': '6.6.6.6, 203.0.113.5' })
await go('J28 Forwarded 付け足し', { forwarded: 'for=6.6.6.6, for=203.0.113.5' })
await go('J28 XFH 付け足し', { 'x-forwarded-host': 'evil.example, good.example' })
srv.close()
