// multipart-parser (stable / future / node) と urlencoded の否定側
import * as MP from 'remix/multipart-parser'
import * as MPF from 'remix/multipart-parser/future'
import * as MPN from 'remix/multipart-parser/node'
import { parseFormData } from 'remix/form-data-parser'
import { B, mp, req, tryit, fd2obj } from './lib.mjs'
const enc = (s) => new TextEncoder().encode(s)
const field = (n, v) => ({ headers: [`Content-Disposition: form-data; name="${n}"`], body: v })
const names = async (gen) => { let o = []; for await (let p of gen) o.push(p.name + '=' + (p.text ?? '')); return o }
const streamOf = (...chunks) => new ReadableStream({ start(c) { for (let x of chunks) c.enqueue(typeof x === 'string' ? enc(x) : x); c.close() } })

// F-57: 空の本文
await tryit('F-57 parseMultipart(empty Uint8Array)', async () => [...MP.parseMultipart(new Uint8Array(), { boundary: B })].length)
await tryit('F-57 parseMultipartStream(empty stream)', async () => names(MP.parseMultipartStream(streamOf(), { boundary: B })))
await tryit('F-57 parseMultipartRequest(0-byte body)', async () => names(MP.parseMultipartRequest(req(''))))
await tryit('F-57 parseFormData(0-byte multipart body)', async () => fd2obj(await parseFormData(req(''))))
await tryit('F-57 parseMultipart(iterable of [])', async () => [...MP.parseMultipart([], { boundary: B })].length)
// F-58: 閉じの区切りなし
await tryit('F-58 no closing, low-level write without finish', async () => { let p = new MP.MultipartParser(B); return [...p.write(enc(mp([field('a', '1')], { close: false })))].length })
await tryit('F-58 no closing, parseFormData', async () => fd2obj(await parseFormData(req(mp([field('a', '1')], { close: false })))))
// F-59: epilogue
await tryit('F-59 epilogue garbage', async () => fd2obj(await parseFormData(req(mp([field('a', '1')], { epilogue: 'garbage'.repeat(1000) })))))
await tryit('F-59 epilogue contains another part', async () => fd2obj(await parseFormData(req(mp([field('a', '1')], { epilogue: `--${B}\r\nContent-Disposition: form-data; name="smuggled"\r\n\r\nx\r\n--${B}--\r\n` })))))
await tryit('F-59 epilogue counts toward maxTotalSize? (5MB epilogue, maxTotalSize 100)', async () => fd2obj(await parseFormData(req(mp([field('a', '1')], { epilogue: 'g'.repeat(5_000_000) })), { maxTotalSize: 100 })))
await tryit('F-59 preamble 5MB, maxTotalSize 100', async () => fd2obj(await parseFormData(req('p'.repeat(5_000_000) + '\r\n' + mp([field('a', '1')])), { maxTotalSize: 100 })))
// F-55: boundary
await tryit('F-55 no boundary', async () => fd2obj(await parseFormData(req(mp([field('a', '1')]), 'multipart/form-data'))))
await tryit('F-55 empty boundary', async () => fd2obj(await parseFormData(req(mp([field('a', '1')], { boundary: '' }), 'multipart/form-data; boundary='))))
await tryit('F-55 quoted boundary', async () => fd2obj(await parseFormData(req(mp([field('a', '1')], { boundary: 'q b' }), 'multipart/form-data; boundary="q b"'))))
await tryit('F-55 71-char boundary', async () => fd2obj(await parseFormData(req(mp([field('a', '1')], { boundary: 'b'.repeat(71) }), 'multipart/form-data; boundary=' + 'b'.repeat(71)))))
// S-07: 中身に boundary と同じ並び
await tryit('S-07 boundary inside content', async () => fd2obj(await parseFormData(req(mp([field('a', `x\r\n--${B}\r\nContent-Disposition: form-data; name="inj"\r\n\r\ny`)])))))
// S-10 / N-09: maxHeaderSize は全体か 1 行か、ヘッダーの数
let manyHeaders = Array.from({ length: 300 }, (_, i) => `X-H${i}: v`)
await tryit('S-10 300 header lines (~3KB) maxHeaderSize default', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="a"', ...manyHeaders], body: '1' }])))))
await tryit('S-10 300 header lines maxHeaderSize=1000', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="a"', ...manyHeaders], body: '1' }])), { maxHeaderSize: 1000 })))
await tryit('S-10 maxHeaderSize=NaN, 100KB header', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="a"', 'X: ' + 'h'.repeat(100_000)], body: '1' }])), { maxHeaderSize: NaN })))
await tryit('S-10 control maxHeaderSize default, 100KB header', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="a"', 'X: ' + 'h'.repeat(100_000)], body: '1' }])))))
// N-08: 低水準にも既定の上限
await tryit('N-08 parseMultipart default maxFileSize (3MiB part)', async () => [...MP.parseMultipart(enc(mp([field('a', 'x'.repeat(3 * 1024 * 1024))])), { boundary: B })].length)
await tryit('N-08 MultipartParser defaults', async () => { let p = new MP.MultipartParser(B); return [p.maxHeaderSize, p.maxFileSize, p.maxParts, p.maxTotalSize] })
// F-82 / F-83
console.log('F-82 MaxFileSizeExceededError extends MultipartParseError:', new MP.MaxFileSizeExceededError(1) instanceof MP.MultipartParseError)
import * as FDP from 'remix/form-data-parser'
console.log('F-83 MaxFileSizeExceededError instanceof FormDataParseError:', new FDP.MaxFileSizeExceededError(1) instanceof FDP.FormDataParseError, ' MaxFiles:', new FDP.MaxFilesExceededError(1) instanceof FDP.FormDataParseError)
console.log('     same class from both pkgs:', FDP.MaxFileSizeExceededError === MP.MaxFileSizeExceededError)
// F-84: write の部分を消費せず次の write
await tryit('F-84 unconsumed write then next write', async () => { let p = new MP.MultipartParser(B); let s = mp([field('a', '1'), field('b', '2')]); let g1 = p.write(enc(s.slice(0, 60))); let g2 = [...p.write(enc(s.slice(60)))]; let g1r = [...g1]; p.finish(); return { second: g2.map(x => x.name), firstLate: g1r.map(x => x.name) } })
// F-85: README の Size Limits の例 (node 版を Fetch の Request で呼ぶ)
await tryit('F-85 README example: node parseMultipartRequest(fetchRequest)', async () => names(MPN.parseMultipartRequest(req(mp([field('a', '1')])), { maxFileSize: 10 })))
// N-23: multipart でない要求
await tryit('N-23 parseMultipartRequest(text/plain)', async () => names(MP.parseMultipartRequest(req('x', 'text/plain'))))
// future
await tryit('W-23 future part.text() twice', async () => { let o = []; for await (let p of MPF.parseMultipartRequest(req(mp([field('a', 'hello')])))) { o.push(await p.text()); o.push(await p.text()) } return o })
await tryit('W-22 future partial read then next', async () => { let o = []; for await (let p of MPF.parseMultipartRequest(req(mp([field('a', 'x'.repeat(200000)), field('b', 'two')])))) { if (p.name === 'a') { let r = p.body.getReader(); let c = await r.read(); o.push('a:' + c.value.length); r.releaseLock() } else o.push('b:' + await p.text()) } return o })
{
  let cancelled = false
  let src = new ReadableStream({ start(c) { c.enqueue(enc(mp([field('a', '1')], { close: false }))) }, cancel() { cancelled = true } })
  await tryit('W-21 future throw inside loop', async () => { for await (let p of MPF.parseMultipartRequest(req(src))) throw new Error('user') })
  await new Promise(r => setTimeout(r, 10)); console.log('   body cancelled:', cancelled)
  let cancelled2 = false
  let src2 = new ReadableStream({ start(c) { c.enqueue(enc(mp([field('a', '1')], { close: false }))) }, cancel() { cancelled2 = true } })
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
