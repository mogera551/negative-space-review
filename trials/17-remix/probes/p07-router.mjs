// fetch-router の否定側: 404/405、Response でない戻り値、next の二重呼び出し、中止
import { createRouter } from 'remix/router'
import { tryit } from './lib.mjs'
const st = async (p) => { let r = await p; return `${r?.status} ${r ? JSON.stringify(await r.text()).slice(0, 60) : ''} allow=${r?.headers?.get?.('Allow')}` }
let router = createRouter()
router.get('/only-get', () => new Response('g'))
router.get('/undef', () => undefined)
router.get('/str', async () => 'str')
await tryit('F-01 POST to GET-only route', () => st(router.fetch(new Request('http://x/only-get', { method: 'POST' }))))
await tryit('F-89 HEAD to GET route', () => st(router.fetch(new Request('http://x/only-get', { method: 'HEAD' }))))
await tryit('F-50 404 body', () => st(router.fetch('http://x/<script>secret-id-123')))
await tryit('F-04 handler returns undefined (sync)', async () => { let r = await router.fetch('http://x/undef'); return typeof r + ' ' + r })
await tryit('F-04 handler returns "str" (async)', async () => { let r = await router.fetch('http://x/str'); return typeof r + ' ' + r })
await tryit('F-05 router.fetch("not a url")', () => st(router.fetch('not a url')))
await tryit('F-05 router.fetch("/relative")', () => st(router.fetch('/relative')))
{ let r2 = createRouter(); let got; r2.get('/m', (c) => { got = [c.method, c.request.signal.aborted]; return new Response('') }); await r2.fetch(new URL('http://x/m')); console.log('F-06 URL input: method/aborted', got) }
// S-26 trailing slash, case, //
for (let p of ['/only-get/', '/ONLY-GET', '//only-get', '/only-get?x', '/only%2Dget']) await tryit(`S-26 ${p}`, () => st(router.fetch('http://x' + p)))
// S-27 params decode
{ let r3 = createRouter(); r3.get('/a/:id', ({ params }) => new Response(JSON.stringify(params.id))); for (let p of ['%2F', '%00', '%E3', 'a%20b']) await tryit(`S-27 /a/${p}`, () => st(r3.fetch('http://x/a/' + p))) }
// F-03 middleware returns non-Response
for (let v of [undefined, 'str', null]) { let r4 = createRouter({ middleware: [() => v] }); r4.get('/', () => new Response('h')); await tryit(`F-03 middleware returns ${v}`, () => st(r4.fetch('http://x/'))) }
// C-08 next twice
{ let n = 0; let r5 = createRouter({ middleware: [async (c, next) => { await next(); return next() }] }); r5.get('/', () => { n++; return new Response('h') }); await tryit('C-08 next() twice', () => st(r5.fetch('http://x/'))); console.log('   handler runs', n) }
// C-09 next() without await, return own response; downstream continues?
{ let done = false; let r6 = createRouter({ middleware: [(c, next) => { next(); return new Response('mine') }] }); r6.get('/', async () => { await new Promise(r => setTimeout(r, 30)); done = true; return new Response('h') }); await tryit('C-09 next() not awaited', () => st(r6.fetch('http://x/'))); await new Promise(r => setTimeout(r, 50)); console.log('   downstream finished later:', done) }
// F-07 next() then return different Response: downstream body cancelled?
{ let cancelled = false; let r7 = createRouter({ middleware: [async (c, next) => { await next(); return new Response('replaced') }] }); r7.get('/', () => new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1)) }, cancel() { cancelled = true } }))); await tryit('F-07 replace downstream response', () => st(r7.fetch('http://x/'))); await new Promise(r => setTimeout(r, 20)); console.log('   downstream body cancelled:', cancelled) }
// C-10 catch next() rejection, return own response
{ let r8 = createRouter({ middleware: [async (c, next) => { try { return await next() } catch { return new Response('recovered', { status: 503 }) } }] }); r8.get('/', () => { throw new Error('x') }); await tryit('C-10 catch and recover', () => st(r8.fetch('http://x/'))) }
// F-12 / F-13 context.get unset, set twice
{ let r9 = createRouter(); const K = Symbol('k'); class Key {} r9.get('/', (c) => { let a; try { a = c.get(Key) } catch (e) { a = 'THROW ' + e.message } c.set(Key, 1); c.set(Key, 2); return new Response(String(a) + ' / ' + c.get(Key)) }); await tryit('F-12/F-13 get unset; set twice', () => st(r9.fetch('http://x/'))) }
// F-14 same Request twice
{ let ctxs = []; let r10 = createRouter(); r10.get('/', (c) => { ctxs.push(c); return new Response('') }); let rq = new Request('http://x/'); await r10.fetch(rq); await r10.fetch(rq); console.log('F-14 same Request twice -> distinct contexts:', ctxs[0] !== ctxs[1]) }
// F-10 context.headers mutable copy
{ let r11 = createRouter({ middleware: [(c, next) => { c.headers.set('x-a', '1'); return next() }] }); r11.get('/', (c) => new Response(`ctx=${c.headers.get('x-a')} req=${c.request.headers.get('x-a')}`)); await tryit('F-10 context.headers write', () => st(r11.fetch('http://x/'))) }
// F-16 bodyUsed wrap, F-17 null-body status rewrap
{ let r12 = createRouter({ middleware: [async (c, next) => { let res = await next(); await res.text(); return new Response(res.body, res) }] }); r12.get('/', () => new Response('abc')); await tryit('F-16 rewrap used body', () => st(r12.fetch('http://x/'))) }
for (let code of [204, 304]) { let r13 = createRouter({ middleware: [async (c, next) => { let res = await next(); return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) }] }); r13.get('/', () => new Response(null, { status: code })); await tryit(`F-17 rewrap ${code}`, () => st(r13.fetch('http://x/'))) }
process.exit(0)
