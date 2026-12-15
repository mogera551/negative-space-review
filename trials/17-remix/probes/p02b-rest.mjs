// p02 は W-22 の行で止まり、後ろの行が実行されなかったため、W-21 と urlencoded の行をここで動かす
import * as MP from 'remix/multipart-parser'
import * as MPF from 'remix/multipart-parser/future'
import * as MPN from 'remix/multipart-parser/node'
import { parseFormData } from 'remix/form-data-parser'
import { B, mp, req, tryit, fd2obj } from './lib.mjs'
const enc = (s) => new TextEncoder().encode(s)
const field = (n, v) => ({ headers: [`Content-Disposition: form-data; name="${n}"`], body: v })
const names = async (gen) => { let o = []; for await (let p of gen) o.push(p.name + '=' + (p.text ?? '')); return o }
const streamOf = (...chunks) => new ReadableStream({ start(c) { for (let x of chunks) c.enqueue(typeof x === 'string' ? enc(x) : x); c.close() } })

{
  let cancelled = false
  let src = new ReadableStream({ start(c) { c.enqueue(enc(mp([field('a', '1'), field('b', '2')], { close: false }))) }, cancel() { cancelled = true } })
  await tryit('W-21 future throw inside loop', async () => { for await (let p of MPF.parseMultipartRequest(req(src))) throw new Error('user') })
  await new Promise(r => setTimeout(r, 10)); console.log('   body cancelled:', cancelled)
  let cancelled2 = false
  let src2 = new ReadableStream({ start(c) { c.enqueue(enc(mp([field('a', '1'), field('b', '2')], { close: false }))) }, cancel() { cancelled2 = true } })
  await tryit('W-21 stable throw inside loop', async () => { for await (let p of MP.parseMultipartRequest(req(src2))) throw new Error('user') })
  await new Promise(r => setTimeout(r, 10)); console.log('   stable body cancelled:', cancelled2)
}
// urlencoded
const U = 'application/x-www-form-urlencoded'
await tryit('S-11 empty pairs a=1&&&&b=2 maxParts=2', async () => fd2obj(await parseFormData(req('a=1&&&&b=2', U), { maxParts: 2 })))
await tryit('S-11 "&=&=&=" maxParts=2', async () => fd2obj(await parseFormData(req('=&=&=&=', U), { maxParts: 2 })))
await tryit('S-12 broken %', async () => fd2obj(await parseFormData(req('a=%zz&b=%E3%81&c=%', U))))
await tryit('S-13 charset=Shift_JIS', async () => fd2obj(await parseFormData(req(new Uint8Array([0x61, 0x3d, 0x82, 0xa0]), U + '; charset=Shift_JIS'))))
await tryit('S-23 urlencoded maxTotalSize=10, 11 bytes', async () => fd2obj(await parseFormData(req('a=123456789', U), { maxTotalSize: 10 })))
await tryit('S-23 control 10 bytes', async () => fd2obj(await parseFormData(req('a=12345678', U), { maxTotalSize: 10 })))
await tryit('urlencoded maxFileSize=1 applies?', async () => fd2obj(await parseFormData(req('a=12345678', U), { maxFileSize: 1 })))
await tryit('urlencoded maxTotalSize NaN', async () => (await parseFormData(req('a=' + 'x'.repeat(5_000_000), U), { maxTotalSize: NaN })).get('a').length)
await tryit('urlencoded default maxTotalSize (20*2MiB+1MiB) 42MiB body', async () => (await parseFormData(req('a=' + 'x'.repeat(42 * 1024 * 1024), U))).get('a').length)
