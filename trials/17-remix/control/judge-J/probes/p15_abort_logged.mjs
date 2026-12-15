// J-41: ルーターを通さずに parseFormData を呼び、アップロードの途中で切断すると onError に届く
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
import { parseFormData } from 'remix/form-data-parser'
import { createRouter } from 'remix/router'
import { formData } from 'remix/middleware/form-data'
const B = 'XB'
const router = createRouter({ middleware: [formData()] }); router.post('/router', () => new Response('ok'))
const handlers = {
  '/direct': async (r) => { const fd = await parseFormData(r); return new Response('ok') },
  '/arraybuffer': async (r) => { await r.arrayBuffer(); return new Response('ok') },
  '/router': (r) => router.fetch(r),
}
let onErrorCalls = []
const s = http.createServer(createRequestListener((r) => handlers[new URL(r.url).pathname](r), { onError: (e) => { onErrorCalls.push(`${e.constructor.name}(${e.message}) cause=${e.cause?.name}`) } }))
await new Promise(r => s.listen(0, '127.0.0.1', r)); const port = s.address().port
for (const p of Object.keys(handlers)) {
  onErrorCalls = []
  await new Promise(res => {
    const c = net.connect(port, '127.0.0.1', () => {
      c.write(`POST ${p} HTTP/1.1\r\nHost: h\r\nContent-Type: multipart/form-data; boundary=${B}\r\nContent-Length: 100000\r\n\r\n--${B}\r\nContent-Disposition: form-data; name="f"; filename="a"\r\n\r\nxxxx`)
      setTimeout(() => { c.destroy(); setTimeout(res, 200) }, 100)
    })
  })
  console.log(`J41 ${p} 途中で切断: onError 呼び出し ${onErrorCalls.length} 回`, onErrorCalls.join(' / '))
}
s.close()
