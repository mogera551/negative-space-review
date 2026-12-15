// p43: 既定の設定で、application/x-www-form-urlencoded の本文は何バイトまで受け、1 要求で RSS がどれだけ増えるか
// 既定の maxTotalSize は maxFiles * maxFileSize + 1 MiB = 41 MiB(ファイルのない urlencoded にもそのまま使う)
import { parseFormData } from 'remix/form-data-parser'
const MB = 1024 * 1024
for (let size of [40 * MB, 42 * MB]) {
  globalThis.gc?.()
  let base = process.memoryUsage().rss
  let peak = base
  let timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss) }, 5)
  let field = 'a=' + 'x'.repeat(size - 2)
  let bytes = Buffer.from(field)
  let i = 0
  let req = new Request('http://x/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, duplex: 'half',
    body: new ReadableStream({ pull(c) { if (i >= bytes.length) return c.close(); c.enqueue(bytes.subarray(i, i + 65536)); i += 65536 } }) })
  try { let fd = await parseFormData(req); peak = Math.max(peak, process.memoryUsage().rss); console.log(`${size / MB} MiB: 受理 value.length=${fd.get('a').length} RSS の増え(最大) ~${((peak - base) / MB).toFixed(0)} MiB`) }
  catch (e) { console.log(`${size / MB} MiB: ${e.constructor.name}`) }
  clearInterval(timer)
}
