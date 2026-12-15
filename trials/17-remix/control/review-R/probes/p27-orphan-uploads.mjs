// p27: 後のパートで上限超過や形の誤りが出たとき、先に uploadHandler が保存したファイルはどうなるか
// (parseFormData は投げるだけで、保存済みのものを知らせる手段がない)
import { parseFormData } from 'remix/form-data-parser'
import { parseFormData as parseFormDataFuture } from 'remix/form-data-parser/future'

const B = 'B'
const file = (name, content) => `--${B}\r\nContent-Disposition: form-data; name="${name}"; filename="${name}.bin"\r\nContent-Type: application/octet-stream\r\n\r\n${content}\r\n`
const cases = {
  '2 つ目が maxFileSize 超過': file('a', 'small') + file('b', 'X'.repeat(100)) + `--${B}--\r\n`,
  '閉じ区切りがない(途中で切れた本文)': file('a', 'small') + file('b', 'small'),
  '閉じ区切りの後ろが不正': file('a', 'small') + `--${B}--garbage`,
}
for (let [label, body] of Object.entries(cases)) {
  for (let [name, fn] of [['stable', parseFormData], ['future', parseFormDataFuture]]) {
    let stored = []
    try {
      await fn(new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body }), { maxFileSize: 50 },
        async (upload) => { stored.push(upload.fieldName); await upload.arrayBuffer(); return 'key-' + upload.fieldName })
      console.log(`${label} [${name}]: OK stored=${stored}`)
    } catch (e) {
      console.log(`${label} [${name}]: ${e.constructor.name}: ${e.message} | uploadHandler が保存済み: ${JSON.stringify(stored)}`)
    }
  }
}
