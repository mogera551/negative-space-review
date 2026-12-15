// J-22/J-38: future で本文に触れる・途中まで読んで放すと止まる / J-30: uploadHandler が終わらない
import * as mpf from 'remix/multipart-parser/future'
import { parseFormData } from 'remix/form-data-parser/future'
const B = 'XB'
const msg = () => `--${B}\r\nContent-Disposition: form-data; name="f"; filename="a.bin"\r\n\r\n${'x'.repeat(200000)}\r\n--${B}\r\nContent-Disposition: form-data; name="t"\r\n\r\nT\r\n--${B}--\r\n`
const req = () => new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: new Blob([msg()]).stream(), duplex: 'half' })
const timeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(`<<${ms}ms で決着せず>>`), ms))])
async function parser(label, onFirst) {
  const r = await timeout((async () => { let names = []; for await (const p of mpf.parseMultipartRequest(req())) { names.push(p.name); if (names.length === 1) await onFirst(p) } return names })().catch(e => 'throw ' + e.message), 1500)
  console.log('J22', label, '=>', JSON.stringify(r))
}
await parser('読まずに次へ (対照)', async () => { })
await parser('part.body を取り出しただけ', async (p) => { p.body })
await parser('reader で 1 塊読んで releaseLock', async (p) => { const rd = p.body.getReader(); await rd.read(); rd.releaseLock() })
await parser('reader で 1 塊読んで cancel (対照)', async (p) => { const rd = p.body.getReader(); await rd.read(); await rd.cancel() })
async function fd(label, handler) {
  const r = await timeout(parseFormData(req(), handler).then(f => JSON.stringify([...f.keys()])).catch(e => 'throw ' + e.constructor.name + ' ' + e.message), 3000)
  console.log('J38', label, '=>', r)
}
await fd('読まずに戻る (対照)', async () => 'k')
await fd('1 塊読んで取り消さずに戻る', async (u) => { const rd = u.stream().getReader(); await rd.read(); return 'k' })
await fd('1 塊読んで releaseLock して戻る', async (u) => { const rd = u.stream().getReader(); await rd.read(); rd.releaseLock(); return 'k' })
await fd('1 塊読んで cancel して戻る (対照)', async (u) => { const rd = u.stream().getReader(); await rd.read(); await rd.cancel(); return 'k' })
// J-30: uploadHandler が終わらない。request.signal を中止しても決着するか
{
  const ac = new AbortController()
  const r = new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: new Blob([msg()]).stream(), duplex: 'half', signal: ac.signal })
  let handlerArgs
  const p = parseFormData(r, (...args) => { handlerArgs = args.length; return new Promise(() => { }) }).then(() => 'resolved', e => 'reject ' + e.name)
  setTimeout(() => ac.abort(), 200)
  console.log('J30 終わらない uploadHandler、200ms で signal を中止 =>', await timeout(p, 2000), '| handler の引数の数', handlerArgs)
}
process.exit(0)
