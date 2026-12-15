// J-31/J-58: ループを途中で抜けたとき要求本文を取り消すか(stable / future)
import * as mp from 'remix/multipart-parser'
import * as mpf from 'remix/multipart-parser/future'
import { parseFormData } from 'remix/form-data-parser'
import { parseFormData as parseFut } from 'remix/form-data-parser/future'
const B = 'XB'
function mk() {
  let cancelled = false, i = 0
  const parts = [`--${B}\r\nContent-Disposition: form-data; name="a"\r\n\r\nA\r\n`, `--${B}\r\nContent-Disposition: form-data; name="f"; filename="x"\r\n\r\n`, ...Array(50).fill('x'.repeat(1000)), `\r\n--${B}--\r\n`]
  const body = new ReadableStream({ pull(c) { i < parts.length ? c.enqueue(new TextEncoder().encode(parts[i++])) : c.close() }, cancel() { cancelled = true } }, { highWaterMark: 0 })
  const req = new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body, duplex: 'half' })
  return { req, state: () => `cancel 呼び出し=${cancelled} locked=${req.body.locked}` }
}
for (const [label, lib] of [['stable', mp], ['future', mpf]]) {
  const { req, state } = mk()
  for await (const p of lib.parseMultipartRequest(req)) { if (p.name === 'a') break }
  await new Promise(r => setTimeout(r, 20)); console.log(`J58 ${label} parseMultipartRequest で break:`, state())
}
for (const [label, parse] of [['stable', parseFormData], ['future', parseFut]]) {
  const { req, state } = mk()
  try { await parse(req, { maxFileSize: 100 }) } catch (e) { }
  await new Promise(r => setTimeout(r, 20)); console.log(`J31 ${label} parseFormData が上限超過で止まる:`, state())
}
