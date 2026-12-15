// p31: 応答本文のストリームが最初の塊を出す前に失敗したとき、500 が返るか、接続が切られるか
// 12 章: onError を渡すと「応答のバイトが出る前なら」例外を報告して 500 を返す
// 対照: ハンドラー自体が投げる
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
let errs = []
let server = http.createServer(createRequestListener((request) => {
  let p = new URL(request.url).pathname
  if (p === '/throw') throw new Error('handler threw')
  return new Response(new ReadableStream({ pull(c) { c.error(new Error('render failed before first byte')) } }), { status: 200, headers: { 'content-type': 'text/html' } })
}, { onError(e) { errs.push(e.message); return new Response('custom error page', { status: 500 }) } }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
for (let p of ['/throw', '/stream']) {
  try { let r = await fetch(`http://127.0.0.1:${port}${p}`); console.log(`${p}: ${r.status} ${JSON.stringify(await r.text())}`) }
  catch (e) { console.log(`${p}: client error ${e.message} / ${e.cause?.code ?? e.cause?.message}`) }
}
console.log('onError called with:', errs)
server.close()
