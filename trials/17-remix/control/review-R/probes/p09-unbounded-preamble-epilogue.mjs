// p09: 前文(preamble)、後文(epilogue)、境界の後の空白は、どの上限にも数えられずに読み続けられるか
// maxTotalSize = 1 MiB, maxFileSize = 64 KiB にして、各 64 MiB を送る。
// 対照: 同じ量をパートの中身として送る(上限で止まるはず)
import { parseFormData } from 'remix/form-data-parser'
import { parseFormData as parseFormDataFuture } from 'remix/form-data-parser/future'

const B = 'BOUNDARY'
const enc = new TextEncoder()
const MB = 1024 * 1024
const TOTAL = 64 * MB
function streamOf(head, fillerByte, fillerBytes, tail) {
  let sent = 0, phase = 0
  let chunk = new Uint8Array(64 * 1024).fill(fillerByte)
  return new ReadableStream({
    pull(c) {
      if (phase === 0) { c.enqueue(enc.encode(head)); phase = 1; return }
      if (phase === 1) {
        if (sent < fillerBytes) { c.enqueue(chunk); sent += chunk.length; return }
        phase = 2
      }
      if (phase === 2) { c.enqueue(enc.encode(tail)); phase = 3; return }
      c.close()
    },
  })
}
const field = `--${B}\r\nContent-Disposition: form-data; name="a"\r\n\r\nv\r\n`
const cases = {
  'preamble 64MiB': () => streamOf('', 0x41, TOTAL, `\r\n${field}--${B}--\r\n`),
  'epilogue 64MiB': () => streamOf(`${field}--${B}--\r\n`, 0x41, TOTAL, ''),
  'boundary の後の空白 64MiB': () => streamOf(`--${B}`, 0x20, TOTAL, `\r\nContent-Disposition: form-data; name="a"\r\n\r\nv\r\n--${B}--\r\n`),
  '対照: 中身 64MiB': () => streamOf(`--${B}\r\nContent-Disposition: form-data; name="a"\r\n\r\n`, 0x41, TOTAL, `\r\n--${B}--\r\n`),
}
for (let [label, mk] of Object.entries(cases)) {
  for (let [name, fn] of [['stable', parseFormData], ['future', parseFormDataFuture]]) {
    let req = new Request('http://x.test/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: mk(), duplex: 'half' })
    let t = performance.now()
    try {
      let fd = await fn(req, { maxFileSize: 64 * 1024, maxTotalSize: MB })
      console.log(`${label} [${name}]: 受理 keys=${[...fd.keys()]} ${(performance.now() - t).toFixed(0)}ms rss=${(process.memoryUsage().rss / MB).toFixed(0)}MiB`)
    } catch (e) {
      console.log(`${label} [${name}]: ${e.constructor.name}: ${e.message} ${(performance.now() - t).toFixed(0)}ms`)
    }
  }
}
