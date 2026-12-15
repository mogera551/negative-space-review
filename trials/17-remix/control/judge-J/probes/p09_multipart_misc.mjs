// J-04/J-14 multipart/* / J-06/J-16 node 版に Request / J-13/J-32 空 / J-18 write() の部分を読まない / J-51 部分のヘッダー
import * as mp from 'remix/multipart-parser'
import * as mpNode from 'remix/multipart-parser/node'
import * as mpFut from 'remix/multipart-parser/future'
import { parseFormData } from 'remix/form-data-parser'
const enc = s => new TextEncoder().encode(s)
const B = 'XB'
const body = (parts) => parts.map(p => `--${B}\r\n${p}`).join('\r\n') + `\r\n--${B}--\r\n`
const req = (ct, b) => new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: b })
const tryIt = async (label, fn) => { try { console.log(label, '=>', await fn()) } catch (e) { console.log(label, '=> throw', e.constructor.name + ':', e.message) } }
const two = body(['Content-Disposition: form-data; name="a"\r\n\r\nA', 'Content-Type: text/plain\r\n\r\nplain'])
for (const ct of ['multipart/mixed', 'multipart/x-anything']) {
  await tryIt(`J04/14 parseMultipartRequest ${ct}`, async () => { let n = []; for await (const p of mp.parseMultipartRequest(req(`${ct}; boundary=${B}`, two))) n.push(p.name ?? '(nameなし)'); return n })
  await tryIt(`J04/14 parseFormData ${ct}`, async () => [...(await parseFormData(req(`${ct}; boundary=${B}`, two)))])
}
const one = body(['Content-Disposition: form-data; name="a"\r\n\r\nA'])
await tryIt('J06/16 node 版に Web Request', async () => { let n = []; for await (const p of mpNode.parseMultipartRequest(req(`multipart/form-data; boundary=${B}`, one), { maxFileSize: 10 })) n.push(p.name); return n })
await tryIt('J06/16 対照 Web 版', async () => { let n = []; for await (const p of mp.parseMultipartRequest(req(`multipart/form-data; boundary=${B}`, one))) n.push(p.name); return n })
// J-13/J-32
const count = async (it) => { let n = 0; for await (const _ of it) n++; return `${n} parts` }
await tryIt('J13/32 parseMultipart(空の Uint8Array)', () => count(mp.parseMultipart(new Uint8Array(), { boundary: B })))
await tryIt('J13/32 parseMultipart([])', () => count(mp.parseMultipart([], { boundary: B })))
await tryIt('J13/32 parseMultipartStream(空)', () => count(mp.parseMultipartStream(new ReadableStream({ start(c) { c.close() } }), { boundary: B })))
await tryIt('J13/32 future parseMultipartStream(空)', () => count(mpFut.parseMultipartStream(new ReadableStream({ start(c) { c.close() } }), { boundary: B })))
await tryIt('J13/32 new MultipartParser().finish()', () => { const p = new mp.MultipartParser(B); p.finish(); return 'ok' })
await tryIt('J13/32 0 バイトの要求 (parseMultipartRequest)', () => count(mp.parseMultipartRequest(req(`multipart/form-data; boundary=${B}`, new Uint8Array()))))
await tryIt('J13/32 閉じ区切りだけ parseMultipart', () => count(mp.parseMultipart(enc(`--${B}--\r\n`), { boundary: B })))
await tryIt('J13/32 閉じ区切りだけ future', () => count(mpFut.parseMultipartStream(new Blob([`--${B}--\r\n`]).stream(), { boundary: B })))
// J-18
{
  const p = new mp.MultipartParser(B)
  const msg = enc(body(['Content-Disposition: form-data; name="a"\r\n\r\nA', 'Content-Disposition: form-data; name="b"\r\n\r\nB']))
  const half = Math.floor(msg.length / 2)
  const g1 = p.write(msg.subarray(0, half)) // 読まない
  let got = []
  await tryIt('J18 2 つ目の write の部分', () => { for (const x of p.write(msg.subarray(half))) got.push(x.name); return got })
  await tryIt('J18 finish()', () => { p.finish(); return 'finish ok' })
  await tryIt('J18 1 つ目の generator を後から読む', () => [...g1].map(x => x.name))
  const p2 = new mp.MultipartParser(B); let all = []
  for (const x of p2.write(msg.subarray(0, half))) all.push(x.name); for (const x of p2.write(msg.subarray(half))) all.push(x.name); p2.finish()
  console.log('J18 対照 毎回読む =>', all)
}
// J-51
{
  const b = body(['Content-Disposition: form-data; name="f"; filename="a.png"\r\nContent-Type: image/png\r\nContent-Type: text/html\r\n\r\nX', 'Content-Disposition: form-data; name="t"\r\nContent-Type: application/octet-stream\r\n\r\nhello'])
  let calls = []
  const fd = await parseFormData(req(`multipart/form-data; boundary=${B}`, b), (u) => { calls.push(u.fieldName) })
  console.log('J51 uploadHandler 呼び出し:', calls)
  const fd2 = await parseFormData(req(`multipart/form-data; boundary=${B}`, b))
  for (const [k, v] of fd2) console.log('J51 parseFormData', k, typeof v === 'string' ? `string ${v}` : `File name=${v.name} type=${JSON.stringify(v.type)}`)
  const nat = await req(`multipart/form-data; boundary=${B}`, b).formData()
  for (const [k, v] of nat) console.log('J51 native', k, typeof v === 'string' ? `string ${v}` : `File name=${v.name} type=${JSON.stringify(v.type)}`)
  await tryIt('J51 maxFiles:0 でテキスト欄だけ(octet-stream)', async () => [...(await parseFormData(req(`multipart/form-data; boundary=${B}`, body(['Content-Disposition: form-data; name="t"\r\nContent-Type: application/octet-stream\r\n\r\nhello'])), { maxFiles: 0 }))])
}
