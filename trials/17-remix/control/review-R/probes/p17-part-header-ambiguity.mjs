// p17: パートのヘッダーが重複・不正な形のとき、name / filename / isFile がどう決まるか
// README: 重複したヘッダーは ", " でつなぐ。どの name を採るかは書いていない
import { parseMultipart } from 'remix/multipart-parser'
import { parseFormData } from 'remix/form-data-parser'

const B = 'B'
const cases = {
  'Content-Disposition が 2 つ': 'Content-Disposition: form-data; name="first"\r\nContent-Disposition: form-data; name="second"',
  'name が 1 つのヘッダーに 2 つ': 'Content-Disposition: form-data; name="first"; name="second"',
  'filename と filename* が違う': 'Content-Disposition: form-data; name="f"; filename="safe.txt"; filename*=UTF-8\'\'..%2F..%2Fevil.sh',
  'Content-Type が 2 つ': 'Content-Disposition: form-data; name="f"; filename="a"\r\nContent-Type: image/png\r\nContent-Type: text/html',
  'コロンのない行(折り返し)': 'Content-Disposition: form-data;\r\n name="folded"',
  'disposition が attachment': 'Content-Disposition: attachment; name="att"',
  'disposition なし、name なし': 'Content-Type: text/plain',
}
const enc = new TextEncoder()
for (let [label, h] of Object.entries(cases)) {
  let msg = enc.encode(`--${B}\r\n${h}\r\n\r\nv\r\n--${B}--\r\n`)
  try {
    for (let part of parseMultipart(msg, { boundary: B })) {
      console.log(`${label}: headers=${JSON.stringify(part.headers)} name=${part.name} filename=${part.filename} mediaType=${part.mediaType} isFile=${part.isFile}`)
    }
    let fd = await parseFormData(new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: msg }))
    console.log(`   formData: ${JSON.stringify([...fd].map(([k, v]) => [k, typeof v === 'string' ? v : `File(${v.name}, ${v.type})`]))}`)
  } catch (e) {
    console.log(`${label}: threw ${e.constructor.name}: ${e.message}`)
  }
}
