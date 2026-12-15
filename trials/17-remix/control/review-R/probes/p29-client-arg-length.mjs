// p29: ハンドラーの 2 つ目の引数 client が渡されるかは、関数の length(仮引数の数)で決まる
// README / 03 章: 「ハンドラーは 2 つ目の引数で client を受け取れる」とだけ書いている
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'

const variants = {
  '(request, client) =>': (request, client) => Response.json({ client: client ?? null }),
  '(request, client = undefined) =>': (request, client = undefined) => Response.json({ client: client ?? null }),
  '(request, { address } = {}) =>': (request, { address } = {}) => Response.json({ client: address ?? null }),
  '(...args) =>': (...args) => Response.json({ client: args[1] ?? null }),
  'function () { arguments[1] }': function () { return Response.json({ client: arguments[1] ?? null }) },
}
for (let [label, h] of Object.entries(variants)) {
  let server = http.createServer(createRequestListener(h))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  let res = await fetch(`http://127.0.0.1:${server.address().port}/`)
  console.log(`${label.padEnd(36)} length=${h.length} -> ${await res.text()}`)
  server.close()
}
