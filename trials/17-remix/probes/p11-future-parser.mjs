// form-data-parser/future の否定側
import { parseFormData } from 'remix/form-data-parser/future'
import { B, mp, req, tryit, fd2obj } from './lib.mjs'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
const race = (p, ms = 1500) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('PENDING ' + ms + 'ms')), ms))])
const file = (n, v, fn = 'a.bin') => ({ headers: [`Content-Disposition: form-data; name="${n}"; filename="${fn}"`], body: v })
const field = (n, v) => ({ headers: [`Content-Disposition: form-data; name="${n}"`], body: v })
let keep = setInterval(() => {}, 1000)
// W-19 処理関数の後で読む
let saved
await tryit('W-19 read FileUpload after handler', async () => { await parseFormData(req(mp([file('f', 'abc')])), (u) => { saved = u; return 'k' }); try { return 'text=' + await race(saved.text(), 500) } catch (e) { return 'THROW ' + e.name + ' ' + e.message } })
// F-87 size before read
await tryit('F-87 size in handler before read', async () => fd2obj(await parseFormData(req(mp([file('f', 'abc')])), (u) => { try { return 'size=' + u.size } catch (e) { return 'size THROW ' + e.message } })))
// N-12 handler returns unread FileUpload with maxFileSize
await tryit('N-12 return unread, maxFileSize=5, 10B', async () => fd2obj(await parseFormData(req(mp([file('f', '1234567890')])), { maxFileSize: 5 }, (u) => u)))
// W-29 maxParts exceeded after earlier handlers saved
let savedNames = []
await tryit('W-29 maxParts=2, 3 files', async () => fd2obj(await parseFormData(req(mp([file('a', '1'), file('b', '2'), file('c', '3')])), { maxParts: 2 }, async (u) => { await u.text(); savedNames.push(u.fieldName); return 'k' })))
console.log('   handlers that already saved:', savedNames)
// W-20 handler never finishes
await tryit('W-20 handler never settles', () => race(parseFormData(req(mp([file('f', 'abc')])), () => new Promise(() => {}))))
// 処理関数が stream() を取り出して読まずに返す / 一部だけ読む
await tryit('W-22b handler touches stream() but does not read', () => race(parseFormData(req(mp([file('f', 'x'.repeat(100000)), field('b', 'two')])), (u) => { u.stream(); return 'k' }).then(fd2obj)))
await tryit('W-22b control: handler does not touch', () => race(parseFormData(req(mp([file('f', 'x'.repeat(100000)), field('b', 'two')])), (u) => 'k').then(fd2obj)))
await tryit('W-22c handler reads 1 chunk then releaseLock', () => race(parseFormData(req(mp([file('f', 'x'.repeat(100000)), field('b', 'two')])), async (u) => { let r = u.stream().getReader(); await r.read(); r.releaseLock(); return 'k' }).then(fd2obj)))
await tryit('W-22d handler returns FileUpload after touching stream()', () => race(parseFormData(req(mp([file('f', 'abc')])), (u) => { u.stream(); return u }).then(fd2obj)))
// C-16 future handler throws: body cancelled?
{ let cancelled = false; let s = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(mp([file('f', 'a'), file('g', 'b')], { close: false }))) }, cancel() { cancelled = true } })
  await tryit('C-16 future handler throws', () => race(parseFormData(req(s), () => { throw new Error('h') }))); await sleep(10); console.log('   body cancelled:', cancelled) }
{ let cancelled = false; let s = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(mp([file('f', 'a'), file('g', 'b')], { close: false }))) }, cancel() { cancelled = true } })
  const { parseFormData: stable } = await import('remix/form-data-parser')
  await tryit('C-16 stable handler throws (open body)', () => race(stable(req(s), () => { throw new Error('h') }))); await sleep(10); console.log('   stable body cancelled:', cancelled) }
{ let cancelled = false; let s = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(mp([file('f', 'a'), file('g', 'b')], { close: false }))) }, cancel() { cancelled = true } })
  const { parseFormData: stable } = await import('remix/form-data-parser')
  await tryit('N-07 stable maxFiles exceeded (open body)', () => race(stable(req(s), { maxFiles: 1 }))); await sleep(10); console.log('   stable body cancelled:', cancelled) }
clearInterval(keep)
process.exit(0)
