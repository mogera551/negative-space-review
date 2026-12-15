// p35: filename* の文字コード名はクライアントが決める。未知の名前だと、@remix-run/headers が
// console.error にスタックトレースつきで書く。1 要求(20 ファイルのパート)で何回出るかを数える。
// 実行: node p35-filename-charset-log.mjs 2>&1 | grep -c "Failed to decode filename"
import { parseFormData } from 'remix/form-data-parser'
const B = 'B'
let many = Array.from({ length: 20 }, (_, i) => `--${B}\r\nContent-Disposition: form-data; name="f${i}"; filename*=X-UNKNOWN-${i}''abc.txt\r\n\r\nv\r\n`).join('') + `--${B}--\r\n`
let fd = await parseFormData(new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: many }))
console.log(`parsed entries=${[...fd].length}`)
