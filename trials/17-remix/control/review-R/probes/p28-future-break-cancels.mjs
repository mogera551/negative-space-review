// p28: README(future): 「ループを抜けると要求本文を取り消す」。安定版ではどうなるか(README は書いていない)
import { parseMultipartRequest } from 'remix/multipart-parser'
import { parseMultipartRequest as parseFuture } from 'remix/multipart-parser/future'
const B = 'B', enc = new TextEncoder()
for (let [label, fn] of [['stable', parseMultipartRequest], ['future', parseFuture]]) {
  let cancelled = null, pulls = 0
  let body = new ReadableStream({
    pull(c) { pulls++; c.enqueue(enc.encode(`--${B}\r\nContent-Disposition: form-data; name="p${pulls}"\r\n\r\nv\r\n`)) },
    cancel(r) { cancelled = String(r?.message ?? r) },
  }, { highWaterMark: 0 })
  let req = new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body, duplex: 'half' })
  for await (let part of fn(req)) { break }
  await new Promise((r) => setTimeout(r, 50))
  console.log(`${label}: break 後 cancel=${cancelled} bodyUsed=${req.bodyUsed} locked=${req.body.locked} pulls=${pulls}`)
}
