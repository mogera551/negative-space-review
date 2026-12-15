// staticFiles、compression、logger の否定側(範囲外の文書の表にある条項)
import { createRouter } from 'remix/router'
import { staticFiles } from 'remix/middleware/static'
import { compression } from 'remix/middleware/compression'
import { logger } from 'remix/middleware/logger'
import { tryit } from './lib.mjs'
const root = new URL('./fixture/public', import.meta.url).pathname
let r = createRouter({ middleware: [staticFiles(root)] }); r.post('/a.txt', () => new Response('post handler')); r.get('/*rest', () => new Response('fallthrough'))
const st = async (req) => { let res = await r.fetch(req); return `${res.status} ${JSON.stringify((await res.text()).slice(0, 40))} range=${res.headers.get('content-range')}` }
await tryit('F-70 POST to static path', () => st(new Request('http://x/a.txt', { method: 'POST' })))
for (let p of ['/../outside/secret.txt', '/%2e%2e/outside/secret.txt', '/..%2foutside/secret.txt', '/link.txt']) await tryit(`F-71/F-94 ${p}`, () => st(new Request('http://x' + p)))
for (let range of ['bytes=999999-', 'bytes=0-1,3-4', 'garbage', 'bytes=-3']) await tryit(`F-93 Range ${range}`, () => st(new Request('http://x/a.txt', { headers: { Range: range } })))
let c = createRouter({ middleware: [compression()] })
c.get('/big', () => new Response('x'.repeat(5000), { headers: { 'Content-Type': 'text/plain' } }))
c.get('/enc', () => new Response('x'.repeat(5000), { headers: { 'Content-Type': 'text/plain', 'Content-Encoding': 'br' } }))
c.get('/nt', () => new Response('x'.repeat(5000), { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-transform' } }))
c.get('/206', () => new Response('x'.repeat(5000), { status: 206, headers: { 'Content-Type': 'text/plain', 'Content-Range': 'bytes 0-4999/9999' } }))
for (let [p, m] of [['/big', 'GET'], ['/big', 'HEAD'], ['/enc', 'GET'], ['/nt', 'GET'], ['/206', 'GET']]) await tryit(`F-92 ${m} ${p}`, async () => { let res = await c.fetch(new Request('http://x' + p, { method: m, headers: { 'Accept-Encoding': 'gzip' } })); return `${res.status} ce=${res.headers.get('content-encoding')}` })
let lines = []; let orig = console.log
let l = createRouter({ middleware: [logger({ log: (s) => lines.push(s) })] }); l.get('/', () => { throw new Error('x') })
await l.fetch('http://x/').catch(() => {}); orig('F-91 logger on throw: lines=', lines.length, lines.join(' | ').slice(0, 80))
let l2 = createRouter({ middleware: [logger({ log: (s) => lines.push(s) })] }); lines = []; await l2.fetch('http://x/nothing'); orig('F-02 logger on 404:', lines.length, lines.join(' | ').slice(0, 80))
process.exit(0)
