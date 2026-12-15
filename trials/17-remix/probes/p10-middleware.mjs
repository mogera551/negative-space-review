// form-data-middleware と method-override の否定側(ルーター経由)
import { createRouter } from 'remix/router'
import { formData } from 'remix/middleware/form-data'
import { formData as formDataFuture } from 'remix/middleware/form-data/future'
import { methodOverride } from 'remix/middleware/method-override'
import { B, mp, tryit } from './lib.mjs'
const U = 'application/x-www-form-urlencoded'
const post = (body, ct = U, method = 'POST', url = 'http://x/') => new Request(url, { method, body, headers: ct ? { 'Content-Type': ct } : {}, duplex: 'half' })
const st = async (p) => { let r = await p; return `${r.status} ${await r.text()}` }
function app(mw, extra) { let r = createRouter({ middleware: mw }); for (let m of ['get', 'post', 'put', 'patch', 'delete', 'head']) r[m]?.('/', (c) => new Response(`${m.toUpperCase()} ctx.method=${c.method} req.method=${c.request.method} fd=${JSON.stringify([...(c.get(FormData) ?? [])].map(([k, v]) => [k, typeof v === 'string' ? v : 'File']))}`)); extra?.(r); return r }
const field = (n, v) => ({ headers: [`Content-Disposition: form-data; name="${n}"`], body: v })
// F-09 順序が逆
await tryit('F-09 methodOverride before formData', () => st(app([methodOverride(), formData()]).fetch(post('_method=DELETE'))))
await tryit('F-09b methodOverride without formData', () => st(app([methodOverride()]).fetch(post('_method=DELETE'))))
// F-47
for (let v of ['GET', 'HEAD', 'FOO', 'patch', 'PATCH ', 'options', 'CONNECT']) await tryit(`F-47 _method=${JSON.stringify(v)}`, () => st(app([formData(), methodOverride()]).fetch(post('_method=' + encodeURIComponent(v)))))
// F-48 GET query
await tryit('F-48 GET ?_method=DELETE', () => st(app([formData(), methodOverride()]).fetch(new Request('http://x/?_method=DELETE'))))
// S-24 two values
await tryit('S-24 _method twice', () => st(app([formData(), methodOverride()]).fetch(post('_method=PUT&_method=DELETE'))))
// S-25 file part
await tryit('S-25 _method as file', () => st(app([formData(), methodOverride()]).fetch(post(mp([{ headers: ['Content-Disposition: form-data; name="_method"; filename="m"'], body: 'DELETE' }]), `multipart/form-data; boundary=${B}`))))
// N-02 / N-03 / F-72 text/plain, JSON, no content-type
for (let ct of ['text/plain', 'application/json', null]) await tryit(`N-03 POST ${ct}`, () => st(app([formData()]).fetch(post('{"a":1}', ct))))
// V-06 body consumed after formData? JSON POST body still readable? urlencoded consumed?
{ let r = createRouter({ middleware: [formData()] }); r.post('/', async (c) => { let t; try { t = await c.request.text() } catch (e) { t = 'THROW ' + e.message } return new Response('text=' + t + ' used=' + c.request.bodyUsed) }); await tryit('V-06 urlencoded then request.text()', () => st(r.fetch(post('a=1')))); await tryit('V-06 json then request.text()', () => st(r.fetch(post('{"a":1}', 'application/json')))) }
// V-05 formData twice (router + action)
{ let calls = 0; let r = createRouter({ middleware: [formData({ uploadHandler: () => { calls++; return 'x' } })] }); r.post('/', { middleware: [formData({ uploadHandler: () => { calls += 100; return 'y' } })], handler: (c) => new Response(JSON.stringify([...c.formData])) }); await tryit('V-05 formData twice', () => st(r.fetch(post(mp([{ headers: ['Content-Disposition: form-data; name="f"; filename="a"'], body: '1' }]), `multipart/form-data; boundary=${B}`)))); console.log('   upload handler calls', calls) }
// V-17 context.set(FormData) replaced: context.formData?
{ let r = createRouter({ middleware: [formData(), (c, n) => { let fd = new FormData(); fd.set('replaced', '1'); c.set(FormData, fd); return n() }] }); r.post('/', (c) => new Response(`get=${[...c.get(FormData)].join()} prop=${[...c.formData].join()}`)); await tryit('V-17 replace FormData', () => st(r.fetch(post('a=1')))) }
// N-01 / C-24 suppressErrors and uploadHandler throws
for (let sup of [false, true]) {
  let r = createRouter({ middleware: [formData({ suppressErrors: sup, uploadHandler: () => { throw new Error('storage down') } })] }); r.post('/', (c) => new Response('action ran; fields=' + JSON.stringify([...c.formData].map(x => x[0]))))
  await tryit(`N-01 uploadHandler throws suppressErrors=${sup}`, () => st(r.fetch(post(mp([field('title', 't'), { headers: ['Content-Disposition: form-data; name="f"; filename="a"'], body: '1' }]), `multipart/form-data; boundary=${B}`))))
}
// N-01 control: malformed body with suppressErrors
await tryit('N-01 control malformed suppressErrors=true', () => st(createRouter({ middleware: [formData({ suppressErrors: true })] }).post('/', (c) => new Response('action ran')) ?? null))
{ let r = createRouter({ middleware: [formData({ suppressErrors: true })] }); r.post('/', (c) => new Response('action ran, fields=' + [...c.formData].length)); await tryit('N-01 control: malformed (no closing) suppressErrors=true', () => st(r.fetch(post(mp([field('a', '1')], { close: false }), `multipart/form-data; boundary=${B}`)))) }
// N-04 limit error: router.fetch rejects?
{ let r = createRouter({ middleware: [formData({ maxFileSize: 5, suppressErrors: true })] }); r.post('/', () => new Response('ran')); await tryit('N-04 limit exceeded with suppressErrors', () => st(r.fetch(post(mp([field('a', '1234567890')]), `multipart/form-data; boundary=${B}`)))) }
// F-86 via middleware: non-utf8 header (TypeError) is suppressed? reaches as 500?
{ let body = Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="a\xff"\r\n\r\nv\r\n--${B}--\r\n`, 'latin1'); for (let sup of [false, true]) { let r = createRouter({ middleware: [formData({ suppressErrors: sup })] }); r.post('/', (c) => new Response('ran fields=' + [...c.formData].length)); await tryit(`F-86 non-utf8 header via middleware suppress=${sup}`, () => st(r.fetch(post(body, `multipart/form-data; boundary=${B}`)))) } }
// S-08 via middleware: maxFileSize from env (Number(undefined) = NaN)
{ let r = createRouter({ middleware: [formData({ maxFileSize: Number(process.env.NOT_SET_MAX_UPLOAD), maxFiles: 1 })] }); r.post('/', (c) => new Response('ran size=' + c.formData.get('f').size)); await tryit('S-08 middleware maxFileSize=NaN, 30MiB file', () => st(r.fetch(post(mp([{ headers: ['Content-Disposition: form-data; name="f"; filename="big"'], body: 'x'.repeat(30 * 1024 * 1024) }]), `multipart/form-data; boundary=${B}`)))) }
{ let r = createRouter({ middleware: [formData({ maxFileSize: 10 * 1024 * 1024, maxFiles: 1 })] }); r.post('/', (c) => new Response('ran size=' + c.formData.get('f').size)); await tryit('S-08 control maxFileSize=10MiB, 30MiB file', () => st(r.fetch(post(mp([{ headers: ['Content-Disposition: form-data; name="f"; filename="big"'], body: 'x'.repeat(30 * 1024 * 1024) }]), `multipart/form-data; boundary=${B}`)))) }
// V-12 future middleware passes limits
{ let r = createRouter({ middleware: [formDataFuture({ maxFileSize: 5 })] }); r.post('/', () => new Response('ran')); await tryit('V-12 future formData maxFileSize=5', () => st(r.fetch(post(mp([{ headers: ['Content-Disposition: form-data; name="f"; filename="a"'], body: '1234567890' }]), `multipart/form-data; boundary=${B}`)))) }
// N-13 future w/o uploadHandler: File
{ let r = createRouter({ middleware: [formDataFuture()] }); r.post('/', (c) => { let f = c.formData.get('f'); return new Response(`${f?.constructor?.name} ${f?.size}`) }); await tryit('N-13 future no handler', () => st(r.fetch(post(mp([{ headers: ['Content-Disposition: form-data; name="f"; filename="a"'], body: 'abc' }]), `multipart/form-data; boundary=${B}`)))) }
// C-25 / F-77 / P-06 uploadHandler args
{ let args; let r = createRouter({ middleware: [formData({ uploadHandler: (...a) => { args = a.length; return 'k' } })] }); r.post('/', () => new Response('ok')); await r.fetch(post(mp([{ headers: ['Content-Disposition: form-data; name="f"; filename="a"'], body: '1' }]), `multipart/form-data; boundary=${B}`)); console.log('C-25 uploadHandler arg count:', args) }
// V-04 GET with body _method? GET -> empty FormData even with urlencoded body
await tryit('V-04 GET + urlencoded body', () => st(app([formData(), methodOverride()]).fetch(new Request('http://x/?_method=DELETE', { method: 'GET' }))))
// F-11 ctx.method vs request.method shown above
process.exit(0)
