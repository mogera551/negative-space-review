// p06: パートのヘッダーや本文に UTF-8 として不正なバイトがあるとき、どの型の誤りが出るか
// README(form-data-parser): 本文の解析の失敗は FormDataParseError に包む、と書いている
// README(form-data-middleware): suppressErrors は壊れた本文の解析誤りを抑える、と書いている
import { parseFormData, FormDataParseError } from 'remix/form-data-parser'
import { parseFormData as parseFormDataFuture } from 'remix/form-data-parser/future'
import { formData } from 'remix/middleware/form-data'
import { formData as formDataFuture } from 'remix/middleware/form-data/future'
import { createRouter } from 'remix/router'

const B = 'BOUNDARY'
function body(headerBytes, contentBytes) {
  let enc = new TextEncoder()
  return new Uint8Array([
    ...enc.encode(`--${B}\r\n`), ...headerBytes, ...enc.encode('\r\n\r\n'), ...contentBytes,
    ...enc.encode(`\r\n--${B}--\r\n`),
  ])
}
const enc = new TextEncoder()
const cases = {
  'header: filename に 0xFF': body([...enc.encode('Content-Disposition: form-data; name="f"; filename="a'), 0xff, ...enc.encode('.txt"')], enc.encode('data')),
  'header: name に 0xFF (Latin-1 の é = 0xE9)': body([...enc.encode('Content-Disposition: form-data; name="caf'), 0xe9, ...enc.encode('"')], enc.encode('v')),
  'text field 本文に 0xFF': body(enc.encode('Content-Disposition: form-data; name="t"'), [0x61, 0xff, 0x62]),
  '対照: 正しい UTF-8': body(enc.encode('Content-Disposition: form-data; name="t"'), enc.encode('ok')),
}
const req = (b) => new Request('http://x.test/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: b })

for (let [label, b] of Object.entries(cases)) {
  for (let [name, fn] of [['parseFormData', parseFormData], ['parseFormData(future)', parseFormDataFuture]]) {
    try {
      let fd = await fn(req(b))
      console.log(`[${label}] ${name}: OK`, [...fd.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : 'File:' + v.name]))
    } catch (e) {
      console.log(`[${label}] ${name}: threw ${e.constructor.name}: ${e.message} | FormDataParseError? ${e instanceof FormDataParseError}`)
    }
  }
  for (let [name, mw] of [['middleware', formData], ['middleware(future)', formDataFuture]]) {
    let router = createRouter({ middleware: [mw({ suppressErrors: true })] })
    router.post('/', (ctx) => Response.json([...ctx.formData.keys()]))
    try {
      let res = await router.fetch(req(b))
      console.log(`[${label}] ${name} suppressErrors:true -> ${res.status} ${await res.text()}`)
    } catch (e) {
      console.log(`[${label}] ${name} suppressErrors:true -> router.fetch rejected ${e.constructor.name}: ${e.message}`)
    }
  }
}
