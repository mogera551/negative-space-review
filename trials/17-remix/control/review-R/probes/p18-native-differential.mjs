// p18: p17 の形を、Node の native request.formData()(undici)と parseFormData で比べる
// README は parseFormData を request.formData() の drop-in replacement と書いている
import { parseFormData } from 'remix/form-data-parser'

const B = 'B'
const enc = new TextEncoder()
const cases = {
  'name が 1 つのヘッダーに 2 つ': ['Content-Disposition: form-data; name="first"; name="second"', 'v'],
  'Content-Disposition が 2 つ': ['Content-Disposition: form-data; name="first"\r\nContent-Disposition: form-data; name="second"', 'v'],
  'Content-Type が 2 つ': ['Content-Disposition: form-data; name="f"; filename="a"\r\nContent-Type: image/png\r\nContent-Type: text/html', 'v'],
  'filename="" (空のファイル入力)': ['Content-Disposition: form-data; name="f"; filename=""\r\nContent-Type: application/octet-stream', ''],
  'テキスト欄に Content-Type: application/octet-stream': ['Content-Disposition: form-data; name="t"\r\nContent-Type: application/octet-stream', 'v'],
  'テキスト本文に不正な UTF-8': ['Content-Disposition: form-data; name="t"', '\xff'],
}
const show = (fd) => JSON.stringify([...fd].map(([k, v]) => [k, typeof v === 'string' ? v : `File(${JSON.stringify(v.name)}, ${JSON.stringify(v.type)}, ${v.size})`]))
for (let [label, [h, content]] of Object.entries(cases)) {
  let bytes = new Uint8Array([...enc.encode(`--${B}\r\n${h}\r\n\r\n`), ...[...content].map((c) => c.charCodeAt(0)), ...enc.encode(`\r\n--${B}--\r\n`)])
  let mk = () => new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: bytes })
  let a, b
  try { a = show(await mk().formData()) } catch (e) { a = 'threw ' + e.message }
  try { b = show(await parseFormData(mk())) } catch (e) { b = 'threw ' + e.constructor.name + ' ' + e.message }
  console.log(`${label}\n  native:        ${a}\n  parseFormData: ${b}`)
}
