// p22: maxHeaderSize ちょうど / 1 バイト超えのヘッダーが、塊の分け方によらず同じ判定になるか
import { MultipartParser } from 'remix/multipart-parser'
const B = 'B', enc = new TextEncoder()
const MAX = 64
function msg(headerLen) {
  let base = 'Content-Disposition: form-data; name="a"'
  let h = base + '; x="' + 'y'.repeat(headerLen - base.length - 6) + '"'
  if (h.length !== headerLen) throw new Error('len ' + h.length)
  return enc.encode(`--${B}\r\n${h}\r\n\r\nv\r\n--${B}--\r\n`)
}
for (let len of [MAX - 1, MAX, MAX + 1, MAX + 2, MAX + 3, MAX + 4]) {
  let results = new Set()
  let bytes = msg(len)
  for (let split = 1; split < bytes.length; split++) {
    for (let split2 of [split, Math.min(bytes.length - 1, split + 1), Math.min(bytes.length - 1, split + 3)]) {
      let p = new MultipartParser(B, { maxHeaderSize: MAX })
      try {
        let n = 0
        for (let c of [bytes.slice(0, split), bytes.slice(split, split2), bytes.slice(split2)]) for (let _ of p.write(c)) n++
        p.finish(); results.add('ok:' + n)
      } catch (e) { results.add(e.constructor.name) }
    }
  }
  console.log(`header ${len} bytes (max ${MAX}): ${[...results].join(', ')}`)
}
