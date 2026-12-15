// J-10/J-17 不正な UTF-8 / J-50/J-59 filename* の未知の charset / J-45/J-57 NaN の上限 / J-55 既定値
import { parseFormData, FormDataParseError } from 'remix/form-data-parser'
import { parseFormData as parseFut } from 'remix/form-data-parser/future'
import * as mp from 'remix/multipart-parser'
const B = 'XB'
const bytes = (...xs) => Buffer.concat(xs.map(x => typeof x === 'string' ? Buffer.from(x, 'latin1') : x))
const req = (b, ct = `multipart/form-data; boundary=${B}`) => new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: b })
const desc = e => `${e.constructor.name}${e instanceof FormDataParseError ? '(FormDataParseError)' : ''}: ${e.message}${e.cause ? ' / cause ' + e.cause.constructor.name : ''}`
async function t(label, fn) { try { console.log(label, '=>', await fn()) } catch (e) { console.log(label, '=> throw', desc(e)) } }
const fdStr = fd => JSON.stringify([...fd].map(([k, v]) => [k, typeof v === 'string' ? v : `File(${v.name})`]))
// J-10/J-17
const badName = bytes(`--${B}\r\nContent-Disposition: form-data; name="f"; filename="caf\xe9.txt"\r\n\r\nx\r\n--${B}--\r\n`)
const badField = bytes(`--${B}\r\nContent-Disposition: form-data; name="n\xe9"\r\n\r\nx\r\n--${B}--\r\n`)
const badText = bytes(`--${B}\r\nContent-Disposition: form-data; name="t"\r\n\r\nab\xffcd\r\n--${B}--\r\n`)
for (const [k, b] of Object.entries({ 'ファイル名 0xE9': badName, '欄の名前 0xE9': badField, 'テキスト欄の本文 0xFF': badText })) {
  await t(`J10/17 stable ${k}`, async () => fdStr(await parseFormData(req(b))))
  await t(`J10/17 future ${k}`, async () => fdStr(await parseFut(req(b))))
  await t(`J10/17 native ${k}`, async () => fdStr(await req(b).formData()))
}
await t('J17 urlencoded 0xFF', async () => fdStr(await parseFormData(req(bytes('a=b\xffc'), 'application/x-www-form-urlencoded'))))
// J-50/J-59
{
  let errs = 0, lines = 0; const oe = console.error; console.error = (...a) => { errs++; lines += a.map(String).join(' ').split('\n').length + (a[1]?.stack?.split('\n').length ?? 0) }
  const parts = []; for (let i = 0; i < 20; i++) parts.push(`--${B}\r\nContent-Disposition: form-data; name="f${i}"; filename*=X-UNKNOWN''%zz%C3%A3abc.txt\r\n\r\nx\r\n`)
  const b = bytes(parts.join('') + `--${B}--\r\n`)
  let names
  try { const fd = await parseFormData(req(b), u => u.name); names = [...fd.values()].slice(0, 2) } catch (e) { names = 'throw ' + desc(e) }
  console.error = oe
  console.log('J50/59 stable 20 ファイル: console.error 回数', errs, '名前の例', JSON.stringify(names))
  errs = 0; console.error = (...a) => { errs++ }
  try { await parseFut(req(b), u => u.name) } catch (e) { }
  console.error = oe; console.log('J50/59 future 20 ファイル: console.error 回数', errs)
  errs = 0; console.error = (...a) => { errs++; console.log('   見本:', String(a[0]).slice(0, 90), '| 2 つ目の引数:', a[1]?.constructor?.name) }
  for await (const p of mp.parseMultipartRequest(req(bytes(`--${B}\r\nContent-Disposition: form-data; name="f"; filename="fallback.txt"; filename*=X-UNKNOWN''abc.txt\r\n\r\nx\r\n--${B}--\r\n`)))) { p.filename; p.filename; console.log('J50 filename と filename* が両方あるとき part.filename =', p.filename) }
  console.error = oe; console.log('J50 part.filename を 3 回読んで console.error', errs, '回')
}
// J-45/J-57
const big = bytes(`--${B}\r\nContent-Disposition: form-data; name="f"; filename="a.bin"\r\n\r\n`, Buffer.alloc(5 * 1024 * 1024, 97), `\r\n--${B}--\r\n`)
for (const [k, o] of Object.entries({ 'maxFileSize:1000': { maxFileSize: 1000 }, 'maxFileSize:NaN': { maxFileSize: NaN }, "maxFileSize:'abc'": { maxFileSize: 'abc' }, "maxFileSize:'1000'": { maxFileSize: '1000' }, 'maxFileSize:NaN,maxTotalSize:1000': { maxFileSize: NaN, maxTotalSize: 1000 }, 'maxFiles:NaN,maxFileSize:2MiB 既定': { maxFiles: NaN }, 'maxFilesize(綴り違い):1000': { maxFilesize: 1000 }, 'maxFileSize:-1': { maxFileSize: -1 } }))
  await t(`J45/57 stable 5MiB ファイル ${k}`, async () => { const fd = await parseFormData(req(big), o); return 'accepted size=' + fd.get('f').size })
await t('J45/57 future 5MiB maxFileSize:NaN', async () => { const fd = await parseFut(req(big), { maxFileSize: NaN }); return 'accepted size=' + fd.get('f').size })
const many = bytes(Array.from({ length: 30 }, (_, i) => `--${B}\r\nContent-Disposition: form-data; name="f${i}"; filename="a${i}"\r\n\r\nx\r\n`).join('') + `--${B}--\r\n`)
await t('J45/57 30 ファイル maxFiles:NaN', async () => [...(await parseFormData(req(many), { maxFiles: NaN })).keys()].length + ' files accepted')
await t('J45/57 30 ファイル maxParts:NaN maxFiles:100', async () => [...(await parseFormData(req(many), { maxParts: NaN, maxFiles: 100 })).keys()].length + ' parts accepted')
await t('J45/57 30 ファイル maxParts:10 maxFiles:100 (対照)', async () => [...(await parseFormData(req(many), { maxParts: 10, maxFiles: 100 })).keys()].length)
// J-55
const p = new mp.MultipartParser(B); console.log('J55 MultipartParser の既定 maxTotalSize =', p.maxTotalSize, '(', p.maxTotalSize / 1048576, 'MiB )')
