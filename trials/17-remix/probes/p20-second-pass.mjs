// 2 巡目: 見ていなかった行のうち、手元で動かせるもの
import http from 'node:http'
import { createRouter } from 'remix/router'
import { getContext, asyncContext } from 'remix/middleware/async-context'
import { route } from 'remix/routes'
import { createRequestListener } from 'remix/node-fetch-server'
import { tryit } from './lib.mjs'
import { raw, first } from './netlib.mjs'
const st = async (p) => { let r = await p; return `${r.status} ${await r.text()}` }
// F-95 同じルートに 2 回登録
{ let r = createRouter(); r.get('/', () => new Response('first')); try { r.get('/', () => new Response('second')); } catch (e) { console.log('F-95 second registration threw:', e.message) } await tryit('F-95 duplicate route', () => st(r.fetch('http://x/'))) }
// V-16 context.url を書き換える
{ let r = createRouter({ middleware: [(c, n) => { try { c.url = new URL('http://x/other') } catch (e) { console.log('   V-16 set url threw', e.message) } return n() }] }); r.get('/', (c) => new Response('root url=' + c.url.pathname)); r.get('/other', () => new Response('other')); await tryit('V-16 rewrite context.url', () => st(r.fetch('http://x/'))) }
// F-15 getContext without asyncContext / outside request
await tryit('F-15 getContext outside request', async () => String(getContext()))
{ let r = createRouter(); r.get('/', () => { let v; try { v = String(getContext()) } catch (e) { v = 'THROW ' + e.message } return new Response(v) }); await tryit('F-15 getContext without asyncContext()', () => st(r.fetch('http://x/'))) }
{ let r = createRouter({ middleware: [asyncContext()] }); r.get('/', () => new Response(String(getContext()?.url?.pathname))); await tryit('F-15 control with asyncContext()', () => st(r.fetch('http://x/'))) }
// S-28 href のエスケープ
{ let routes = route({ edit: '/albums/:albumId/edit' }); for (let id of ['a/b', 'a?b', 'a#b', '', 'é ']) await tryit(`S-28 href albumId=${JSON.stringify(id)}`, async () => routes.edit.href({ albumId: id })) }
// C-07 同じ Response を 2 つの要求に返す
{ let shared = new Response('shared body'); let s = http.createServer(createRequestListener(() => shared)); let errs = []; console.error = (...a) => errs.push(String(a[0]).slice(0, 80)); await new Promise(r => s.listen(0, '127.0.0.1', r)); let P = s.address().port
  console.log('C-07 1st:', first(await raw(P, 'GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n'))); console.log('C-07 2nd:', first(await raw(P, 'GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n')), errs.join('|')); s.close() }
process.exit(0)
