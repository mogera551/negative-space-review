// form-data-parser (stable) を直接呼んで、範囲の README の条項と否定側を確かめる
import { parseFormData, FormDataParseError, MaxFileSizeExceededError } from 'remix/form-data-parser'
import { B, mp, req, tryit, fd2obj } from './lib.mjs'
const field = (n, v) => ({ headers: [`Content-Disposition: form-data; name="${n}"`], body: v })
const file = (n, fn, v, ct) => ({ headers: [`Content-Disposition: form-data; name="${n}"; filename="${fn}"`, ...(ct ? [`Content-Type: ${ct}`] : [])], body: v })

// F-52/F-53/N-02/N-05: ほかのメディア型。本文を読む前に投げるか
for (let ct of ['text/plain', 'application/json', null, 'MULTIPART/FORM-DATA; boundary=' + B]) {
  let r = req(ct?.startsWith('MULTIPART') ? mp([field('a', '1')]) : 'a=1', ct)
  await tryit(`F-52/53 ct=${ct}`, async () => fd2obj(await parseFormData(r)))
  console.log('   bodyUsed after:', r.bodyUsed)
}
// F-51/F-54: multipart/mixed
await tryit('F-51 multipart/mixed', async () => fd2obj(await parseFormData(req(mp([field('a', '1')]), `multipart/mixed; boundary=${B}`))))
// F-86 / F-83: 部分のヘッダーに UTF-8 でないバイト
{
  let head = Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="a\xff"\r\n\r\nv\r\n--${B}--\r\n`, 'latin1')
  await tryit('F-86 non-utf8 header', async () => fd2obj(await parseFormData(req(head))))
  try { await parseFormData(req(head)) } catch (e) { console.log('   instanceof FormDataParseError:', e instanceof FormDataParseError) }
}
// N-11 / N-10: maxFileSize はテキスト項目にも効くか
await tryit('N-11 text field > maxFileSize', async () => fd2obj(await parseFormData(req(mp([field('t', 'x'.repeat(100))])), { maxFileSize: 10 })))
// S-08: 上限に NaN / 文字列 / 0 / 負
for (let v of [NaN, '10', 'abc', 0, -1, Infinity]) {
  await tryit(`S-08 maxFileSize=${JSON.stringify(v)} (file 100B)`, async () => fd2obj(await parseFormData(req(mp([file('f', 'a.txt', 'x'.repeat(100))])), { maxFileSize: v })))
}
for (let v of [NaN, 'abc', 0]) {
  await tryit(`S-08 maxFiles=${JSON.stringify(v)} (3 files)`, async () => fd2obj(await parseFormData(req(mp([file('f', 'a', '1'), file('f', 'b', '2'), file('f', 'c', '3')])), { maxFiles: v })))
}
for (let v of [NaN, 'abc']) {
  await tryit(`S-08 maxParts=${JSON.stringify(v)} (3 fields)`, async () => fd2obj(await parseFormData(req(mp([field('a', '1'), field('b', '2'), field('c', '3')])), { maxParts: v })))
  await tryit(`S-08 maxTotalSize=${JSON.stringify(v)} (field 100B)`, async () => fd2obj(await parseFormData(req(mp([field('a', 'x'.repeat(100))])), { maxTotalSize: v })).length)
}
// 対照: 数値 10 なら止まる
await tryit('S-08 control maxFileSize=10', async () => fd2obj(await parseFormData(req(mp([file('f', 'a.txt', 'x'.repeat(100))])), { maxFileSize: 10 })))
// 名前の書き間違い
await tryit('S-08 typo maxFilesize=10', async () => fd2obj(await parseFormData(req(mp([file('f', 'a.txt', 'x'.repeat(100))])), { maxFilesize: 10 })))
// V-13: maxFileSize だけ指定 → maxTotalSize 既定は再計算されるか (maxFiles 20 * 10 + 1MiB)
await tryit('V-13 maxFileSize=10, 1 field of 2MiB-ish', async () => fd2obj(await parseFormData(req(mp([field('a', 'x'.repeat(9))])), { maxFileSize: 10 })))
// S-31/S-05/S-06: name のない部分、Content-Disposition のない部分
let calls = []
await tryit('S-31 file w/o name', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; filename="a.txt"'], body: 'zz' }, field('b', '1')])), (f) => { calls.push(f.fieldName); return 'saved' })))
console.log('   handler calls', calls)
await tryit('S-06 no content-disposition', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Type: text/plain'], body: 'zz' }, field('b', '1')])))))
await tryit('S-31b no-name parts count toward maxParts', async () => fd2obj(await parseFormData(req(mp([{ headers: ['X: 1'], body: 'a' }, { headers: ['X: 1'], body: 'b' }, field('b', '1')])), { maxParts: 2 })))
// F-60: filename="" 
await tryit('F-60 filename=""', async () => fd2obj(await parseFormData(req(mp([file('f', '', 'abc')])))))
// S-30 / F-61: Content-Type なしのファイル
await tryit('S-30 file no content-type', async () => fd2obj(await parseFormData(req(mp([file('f', 'a.bin', 'abc')])))))
// 型が octet-stream で filename なし
await tryit('F-60b text part with octet-stream', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="t"', 'Content-Type: application/octet-stream'], body: 'hello' }])))))
// F-62: 処理関数が undefined を返す / C-13: 数値・オブジェクト
await tryit('F-62 handler returns undefined', async () => fd2obj(await parseFormData(req(mp([file('f', 'a', '1'), field('x', 'y')])), () => undefined)))
await tryit('C-13 handler returns 42', async () => fd2obj(await parseFormData(req(mp([file('f', 'a', '1')])), () => 42)))
await tryit('C-13 handler returns {}', async () => fd2obj(await parseFormData(req(mp([file('f', 'a', '1')])), () => ({ a: 1 }))))
// F-63: 処理関数なし → File
await tryit('F-63 no handler', async () => fd2obj(await parseFormData(req(mp([file('f', 'a.txt', 'abc', 'text/plain')])))))
// C-16 / N-01: 処理関数が throw → 包まれるか、後の処理関数は呼ばれるか
calls = []
await tryit('C-16 handler throws', async () => fd2obj(await parseFormData(req(mp([file('f', 'a', '1'), file('g', 'b', '2')])), (f) => { calls.push(f.fieldName); throw new Error('disk full') })))
console.log('   calls', calls)
// C-14: 順番に呼ばれるか
let log = []
await parseFormData(req(mp([file('f', 'a', '1'), file('g', 'b', '2')])), async (f) => { log.push('start ' + f.fieldName); await new Promise(r => setTimeout(r, 20)); log.push('end ' + f.fieldName); return 'k' })
console.log('C-14 order', log)
// F-56: Content-Disposition が 2 回
await tryit('F-56 dup content-disposition', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="a"', 'Content-Disposition: form-data; name="b"; filename="evil.txt"'], body: 'v' }])))))
// S-04: __proto__ ヘッダー
import { parseMultipartRequest } from 'remix/multipart-parser'
await tryit('S-04 __proto__ header', async () => { let out = []; for await (let p of parseMultipartRequest(req(mp([{ headers: ['Content-Disposition: form-data; name="a"', '__proto__: x', 'constructor: y'], body: 'v' }])))) out.push([p.headers['__proto__'], p.headers.constructor, Object.getPrototypeOf(p.headers)]); return out })
// S-02/S-03: filename*
await tryit('S-03 filename vs filename*', async () => fd2obj(await parseFormData(req(mp([{ headers: [`Content-Disposition: form-data; name="f"; filename="a.txt"; filename*=UTF-8''b%2E%2E%2Fevil`], body: 'v' }])))))
await tryit('S-02 broken filename*', async () => fd2obj(await parseFormData(req(mp([{ headers: [`Content-Disposition: form-data; name="f"; filename="a.txt"; filename*=X-UNKNOWN''%zz%E3`], body: 'v' }])))))
// S-01: 危ないファイル名
await tryit('S-01 ../ name', async () => fd2obj(await parseFormData(req(mp([file('f', '../../etc/passwd', 'v')])))))
// F-40: 同名 2 つ
await tryit('F-40 dup names', async () => fd2obj(await parseFormData(req(mp([field('a', '1'), field('a', '2')])))))
