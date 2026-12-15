// J-02: urlencoded の既定上限とメモリ / J-36: 前文・後文・境界の後ろの空白は上限に数えない
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { parseFormData } from 'remix/form-data-parser'
const mode = process.argv[2]
let peak = 0
const s = http.createServer(createRequestListener(async (r) => {
  try { const fd = await parseFormData(r, { maxTotalSize: mode === 'j36' ? 1048576 : undefined }); return new Response('ok ' + [...fd.keys()].length) } catch (e) { return new Response(e.constructor.name, { status: 400 }) }
}))
await new Promise(r => s.listen(0, '127.0.0.1', r)); const port = s.address().port
const iv = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss) }, 5)
function send(headers, gen) {
  return new Promise(res => {
    const q = http.request({ port, host: '127.0.0.1', method: 'POST', path: '/', headers }, r => { let d = ''; r.on('data', x => d += x); r.on('end', () => res(`${r.statusCode} ${d}`)) })
    q.on('error', e => res('ERR ' + e.code)); gen(q)
  })
}
const MiB = 1048576
if (mode === 'j02') {
  global.gc?.(); await new Promise(r => setTimeout(r, 200)); const base = process.memoryUsage().rss; peak = base
  // 送る側は 1 MiB の塊を 40 回書く(送る側の大きなバッファーを持たない)
  const chunk = Buffer.alloc(MiB, 'a'.charCodeAt(0)); chunk[0] = 'x'.charCodeAt(0); chunk[1] = '='.charCodeAt(0)
  const n = Number(process.argv[3] ?? 40)
  const out = await send({ 'content-type': 'application/x-www-form-urlencoded', 'content-length': n * MiB }, async q => { for (let i = 0; i < n; i++) { if (!q.write(chunk)) await new Promise(r => q.once('drain', r)) } q.end() })
  console.log(`J02 urlencoded ${n} MiB (既定の上限):`, out, `RSS の増加のピーク ${((peak - base) / MiB).toFixed(0)} MiB`)
} else {
  const B = 'XB'; const pad = Buffer.alloc(MiB, 'p'.charCodeAt(0)); const sp = Buffer.alloc(MiB, ' '.charCodeAt(0))
  const t0 = Date.now()
  for (const [label, pre, mid, post] of [['前文 64MiB', 64, 0, 0], ['境界の後ろの空白 64MiB', 0, 64, 0], ['後文 64MiB', 0, 0, 64]]) {
    const t = Date.now()
    const out = await send({ 'content-type': `multipart/form-data; boundary=${B}`, 'transfer-encoding': 'chunked' }, async q => {
      const w = async b => { if (!q.write(b)) await new Promise(r => q.once('drain', r)) }
      for (let i = 0; i < pre; i++) await w(pad)
      await w(Buffer.from(`\r\n--${B}`)); for (let i = 0; i < mid; i++) await w(sp)
      await w(Buffer.from(`\r\nContent-Disposition: form-data; name="a"\r\n\r\nA\r\n--${B}--\r\n`))
      for (let i = 0; i < post; i++) await w(pad)
      q.end()
    })
    console.log(`J36 maxTotalSize=1MiB ${label}:`, out, `${Date.now() - t}ms`)
  }
}
clearInterval(iv); s.close()
