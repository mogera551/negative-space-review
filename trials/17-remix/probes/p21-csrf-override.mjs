// V-02 / V-03: methodOverride と csrf の組。CSRF の要否は元のメソッドで決まるか。suppressErrors で空になったとき拒むか
import { createCookie } from 'remix/cookie'
import { createRouter } from 'remix/router'
import { createCookieSessionStorage } from 'remix/session-storage/cookie'
import { session } from 'remix/middleware/session'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { methodOverride } from 'remix/middleware/method-override'
import { tryit } from './lib.mjs'
const mk = (fdOpts) => { let r = createRouter({ middleware: [session(createCookie('__session', { secrets: ['s'] }), createCookieSessionStorage()), formData(fdOpts), methodOverride(), csrf()] }); r.get('/', () => new Response('GET handler ran')); r.delete('/', () => new Response('DELETE handler ran')); r.post('/', () => new Response('POST handler ran')); return r }
const st = async (p) => { let r = await p; return `${r.status} ${(await r.text()).slice(0, 40)}` }
const U = { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'http://x' }
await tryit('V-02 POST _method=GET without token', () => st(mk().fetch(new Request('http://x/', { method: 'POST', headers: U, body: '_method=GET' }))))
await tryit('V-02 POST _method=DELETE without token', () => st(mk().fetch(new Request('http://x/', { method: 'POST', headers: U, body: '_method=DELETE' }))))
await tryit('V-02 control: real GET', () => st(mk().fetch(new Request('http://x/'))))
await tryit('V-03 malformed multipart + suppressErrors, no token header', () => st(mk({ suppressErrors: true }).fetch(new Request('http://x/', { method: 'POST', headers: { 'Content-Type': 'multipart/form-data; boundary=B', Origin: 'http://x' }, body: '--B\r\nContent-Disposition: form-data; name="_csrf"\r\n\r\nx' }))))
process.exit(0)
