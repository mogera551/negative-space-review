// W-22: future の parseMultipartRequest で、部分の body を途中まで読んで次へ進むと出口があるか
// 条件を 1 つずつ変えた対照: (a) 読まない (b) 全部読む (c) reader で 1 チャンク読み releaseLock (d) 同じだが cancel() (e) for await で 1 回 break
import * as MPF from 'remix/multipart-parser/future'
import { parseFormData } from 'remix/form-data-parser/future'
import { mp, req } from './lib.mjs'
const field = (n, v) => ({ headers: [`Content-Disposition: form-data; name="${n}"`], body: v })
const size = Number(process.argv[3] ?? 200000)
const mode = process.argv[2]
const body = () => req(mp([field('a', 'x'.repeat(size)), field('b', 'two')]))
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('TIMEOUT ' + ms + 'ms')), ms).unref())
async function run() {
  let o = []
  for await (let p of MPF.parseMultipartRequest(body())) {
    if (p.name !== 'a') { o.push('b:' + await p.text()); continue }
    if (mode === 'none') o.push('a:skip')
    if (mode === 'all') o.push('a:' + (await p.text()).length)
    if (mode === 'reader-release') { let r = p.body.getReader(); let c = await r.read(); o.push('a:' + c.value.length); r.releaseLock() }
    if (mode === 'reader-cancel') { let r = p.body.getReader(); let c = await r.read(); o.push('a:' + c.value.length); await r.cancel() }
    if (mode === 'forawait-break') { for await (let c of p) { o.push('a:' + c.length); break } }
    if (mode === 'body-no-read') { p.body; o.push('a:body-touched') }
  }
  return o
}
try { console.log(mode, size, await Promise.race([run(), timeout(3000)])) } catch (e) { console.log(mode, size, 'ERR', e.message) }
if (mode === 'handler-release') {
  // form-data-parser/future 経由(処理関数の中で途中まで読む)
  let r = await Promise.race([parseFormData(body(), async (f) => { let rd = f.stream().getReader(); await rd.read(); rd.releaseLock(); return 'k' }).then(fd => [...fd].map(x => x[0])), timeout(3000)]).catch(e => 'ERR ' + e.message)
  console.log('handler-release', r)
}
process.exit(0)
