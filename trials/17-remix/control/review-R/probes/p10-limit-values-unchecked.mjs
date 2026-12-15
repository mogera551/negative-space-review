// p10: 上限の値に NaN や文字列を渡したとき、上限が黙って外れるか
// 例: maxFileSize: Number(process.env.MAX_FILE_SIZE) で環境変数が無いと NaN になる
import { parseFormData } from 'remix/form-data-parser'

const B = 'BOUNDARY'
const MB = 1024 * 1024
function body(nFiles, fileBytes) {
  let s = ''
  let content = 'A'.repeat(fileBytes)
  for (let i = 0; i < nFiles; i++) s += `--${B}\r\nContent-Disposition: form-data; name="f${i}"; filename="f${i}.bin"\r\nContent-Type: application/octet-stream\r\n\r\n${content}\r\n`
  return s + `--${B}--\r\n`
}
const req = (b) => new Request('http://x.test/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: b })
const cases = [
  ['既定(対照), 1 ファイル 200 MiB', {}, [1, 200 * MB]],
  ['maxFileSize: NaN, 1 ファイル 200 MiB', { maxFileSize: NaN }, [1, 200 * MB]],
  ['既定(対照), 60 ファイル x 1 MiB(既定の合計上限 41 MiB を超える)', {}, [60, MB]],
  ['maxFiles: NaN, 60 ファイル x 1 MiB', { maxFiles: NaN }, [60, MB]],
  ['maxTotalSize: NaN, maxFiles: 100, 60 ファイル x 1 MiB', { maxTotalSize: NaN, maxFiles: 100 }, [60, MB]],
  ['maxParts: NaN, 3000 の空でないテキスト欄', { maxParts: NaN }, 'parts'],
  ['既定(対照), 3000 の空でないテキスト欄', {}, 'parts'],
]
for (let [label, opts, shape] of cases) {
  let b = shape === 'parts'
    ? Array.from({ length: 3000 }, (_, i) => `--${B}\r\nContent-Disposition: form-data; name="t${i}"\r\n\r\nv\r\n`).join('') + `--${B}--\r\n`
    : body(...shape)
  try {
    let fd = await parseFormData(req(b), opts)
    let vals = [...fd.values()]
    let files = vals.filter((v) => typeof v !== 'string')
    console.log(`${label}: 受理 entries=${vals.length} fileTotal=${(files.reduce((a, f) => a + f.size, 0) / MB).toFixed(0)}MiB`)
  } catch (e) {
    console.log(`${label}: ${e.constructor.name}: ${e.message}`)
  }
}
