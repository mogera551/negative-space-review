// J-09/J-60 suppressErrors / J-34 0 バイトの multipart / J-54 誤りが 500 / J-08 保存先の偽装 / J-07 methodOverride / J-23/J-44 他の型
// J-29 処理関数の戻り値 / J-46 捨てた応答の本文 / J-33 logger / J-53 中止後のエラー
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { formData } from 'remix/middleware/form-data'
import { methodOverride } from 'remix/middleware/method-override'
import { logger } from 'remix/middleware/logger'
import { parseFormData } from 'remix/form-data-parser'
const B = 'XB'
const mp = (parts, close = true) => parts.map(p => `--${B}\r\n${p}`).join('\r\n') + (close ? `\r\n--${B}--\r\n` : '\r\n')
let logs = []; const oe = console.error; console.error = (...a) => logs.push('error:' + String(a[0]?.message ?? a[0]).slice(0, 80))
async function serveRouter(router) { const s = http.createServer(createRequestListener(router.fetch)); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s }
async function post(s, body, ct = `multipart/form-data; boundary=${B}`, extra = {}) {
  const r = await fetch(`http://127.0.0.1:${s.address().port}/`, { method: 'POST', headers: { 'content-type': ct, ...extra }, body }); return `${r.status} ${await r.text()}`
}
const dump = fd => JSON.stringify([...fd].map(([k, v]) => [k, typeof v === 'string' ? v : `File(${v.name})`]))
// J-09/J-60
{
  const router = createRouter({ middleware: [formData({ suppressErrors: true, async uploadHandler() { throw new Error('ENOSPC: disk full') } })] })
  router.post('/', (c) => new Response('action ran, formData=' + dump(c.formData)))
  const s = await serveRouter(router)
  console.log('J09/60 uploadHandler が投げる + suppressErrors:', await post(s, mp(['Content-Disposition: form-data; name="title"\r\n\r\nHello', 'Content-Disposition: form-data; name="f"; filename="a.txt"\r\n\r\nX'])), '| logs:', logs.splice(0).join(' / '))
  console.log('J09 不正な UTF-8 + suppressErrors:', await post(s, Buffer.from(mp(['Content-Disposition: form-data; name="t\xe9"\r\n\r\nX']), 'latin1')), '| logs:', logs.splice(0).join(' / '))
  s.close()
}
// J-34 / J-54
{
  const router = createRouter({ middleware: [formData({ maxFileSize: 10 })] })
  router.post('/', (c) => new Response('ok ' + dump(c.formData)))
  const s = await serveRouter(router)
  for (const [k, ct] of [['multipart', `multipart/form-data; boundary=${B}`], ['urlencoded', 'application/x-www-form-urlencoded'], ['text/plain', 'text/plain']])
    console.log(`J34 0 バイトの POST ${k}:`, await post(s, '', ct), '| logs:', logs.splice(0).join(' / '))
  console.log('J54 maxFileSize 超過:', await post(s, mp(['Content-Disposition: form-data; name="f"; filename="a"\r\n\r\n' + 'x'.repeat(100)])), '| logs:', logs.splice(0).join(' / '))
  console.log('J54 閉じ区切りなし:', await post(s, mp(['Content-Disposition: form-data; name="a"\r\n\r\nA'], false)), '| logs:', logs.splice(0).join(' / '))
  console.log('J54 境界の後ろが不正:', await post(s, `--${B}XYZ\r\nContent-Disposition: form-data; name="a"\r\n\r\nA\r\n--${B}--\r\n`), '| logs:', logs.splice(0).join(' / '))
  s.close()
}
// J-08
{
  const fd = await parseFormData(new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body: mp(['Content-Disposition: form-data; name="user-avatar"\r\n\r\n/uploads/someone-elses-file']) }), async (u) => { if (u.fieldName === 'user-avatar') return '/uploads/' + crypto.randomUUID() })
  console.log('J08 ファイルを送らずに同じ名前のテキスト欄: formData.get("user-avatar") =', fd.get('user-avatar'))
}
// J-07
{
  for (const order of ['after', 'before']) {
    const router = createRouter({ middleware: order === 'after' ? [formData(), methodOverride()] : [methodOverride(), formData()] })
    router.get('/', () => new Response('GET route')); router.post('/', () => new Response('POST route')); router.delete('/', () => new Response('DELETE route'))
    const s = await serveRouter(router)
    for (const m of ['GET', 'HEAD', 'OPTIONS', 'DELETE']) console.log(`J07 methodOverride ${order} formData, _method=${m}:`, await post(s, `_method=${m}`, 'application/x-www-form-urlencoded'))
    s.close()
  }
}
// J-23/J-44
for (const ct of ['text/plain', 'application/json']) {
  let pulled = false
  const body = new ReadableStream({ pull(c) { pulled = true; c.enqueue(new TextEncoder().encode('a=b')); c.close() } })
  try { await parseFormData(new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body, duplex: 'half' })); console.log('J23/44', ct, 'parsed') } catch (e) { console.log('J23/44', ct, '=> throw', e.constructor.name, '本文を読んだか', pulled) }
}
// J-29
{
  const router = createRouter(); router.get('/u', () => undefined); router.get('/s', () => 'str')
  for (const p of ['/u', '/s']) { try { const r = await router.fetch('http://x' + p); console.log('J29 router.fetch', p, 'resolve:', typeof r, r) } catch (e) { console.log('J29 router.fetch', p, 'reject:', e.message) } }
  const r2 = createRouter({ middleware: [() => 'mw-str'] }); r2.get('/', () => new Response('x'))
  try { const r = await r2.fetch('http://x/'); console.log('J29 middleware が文字列 resolve:', r) } catch (e) { console.log('J29 middleware が文字列 reject:', e.message) }
  const r3 = createRouter({ middleware: [async (c, next) => { await next(); return undefined }] }); r3.get('/', () => new Response('x'))
  try { const r = await r3.fetch('http://x/'); console.log('J29 middleware が undefined を返す resolve:', r?.status) } catch (e) { console.log('J29 middleware が undefined を返す reject:', e.message) }
}
// J-46
{
  let cancelled = 0
  const router = createRouter({ middleware: [async (c, next) => { await next(); return new Response('replaced') }] })
  router.get('/', () => new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(10)) }, cancel() { cancelled++ } })))
  const r = await router.fetch('http://x/'); await r.text(); await new Promise(r => setTimeout(r, 50))
  console.log('J46 ミドルウェアが下流の応答を捨てる: 下流の本文の cancel 回数', cancelled)
}
// J-33
{
  const out = []; const ol = console.log; console.log = (...a) => out.push(a.join(' '))
  const router = createRouter({ middleware: [logger()] }); router.get('/ok', () => new Response('ok')); router.get('/boom', () => { throw new Error('boom') })
  await router.fetch('http://x/ok'); try { await router.fetch('http://x/boom') } catch { }
  console.log = ol; console.log('J33 logger 出力:', JSON.stringify(out))
}
// J-53
{
  const ac = new AbortController()
  const router = createRouter(); router.get('/', async () => { ac.abort(new DOMException('client gone', 'AbortError')); await new Promise(r => setTimeout(r, 10)); throw new Error('DB constraint violated') })
  try { await router.fetch(new Request('http://x/', { signal: ac.signal })) } catch (e) { console.log('J53 reject の理由:', e.name, e.message, '| cause:', e.cause, '| 元のエラーに触れるか:', JSON.stringify(e).includes('DB') || String(e.cause).includes('DB')) }
}
console.error = oe
console.log('残りのログ:', logs.join(' / '))
