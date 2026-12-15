// p11: アップロードの途中でクライアントが切断したとき、onError に誤りが届く(サーバーの失敗として記録される)か
// 12 章: 「Node アダプターに、切断後の応答を落とさせ、想定された中止をサーバーの失敗として記録しない」
// A: ハンドラーが parseFormData を直接呼ぶ
// B: fetch-router + formData() ミドルウェア
// C(対照): ハンドラーが request.arrayBuffer() を直接読む
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
import { parseFormData } from 'remix/form-data-parser'
import { formData } from 'remix/middleware/form-data'
import { createRouter } from 'remix/router'

let router = createRouter({ middleware: [formData()] })
router.post('/b', () => new Response('ok'))
const handlers = {
  '/a': async (request) => { await parseFormData(request); return new Response('ok') },
  '/b': (request) => router.fetch(request),
  '/c': async (request) => { await request.arrayBuffer(); return new Response('ok') },
}
let log = []
let server = http.createServer(createRequestListener((request) => handlers[new URL(request.url).pathname](request), {
  onError(e) { log.push(`onError: ${e?.name}: ${e?.message}${e?.cause ? ' (cause ' + e.cause.name + ')' : ''}`) },
}))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
for (let path of ['/a', '/b', '/c']) {
  log.push(`--- ${path}`)
  await new Promise((resolve) => {
    let s = net.connect(port, '127.0.0.1', () => {
      s.write(`POST ${path} HTTP/1.1\r\nHost: x\r\nContent-Type: multipart/form-data; boundary=B\r\nContent-Length: 100000\r\n\r\n--B\r\nContent-Disposition: form-data; name="f"; filename="x"\r\n\r\nAAAA`)
      setTimeout(() => { s.destroy(); resolve() }, 200)
    })
  })
  await new Promise((r) => setTimeout(r, 300))
}
console.log(log.join('\n'))
server.close()
