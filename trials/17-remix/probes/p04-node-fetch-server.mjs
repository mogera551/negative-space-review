// node-fetch-server の createRequestListener / serve の否定側
import http from 'node:http'
import { createRequestListener, serve } from 'remix/node-fetch-server'
import { raw, first } from './netlib.mjs'
const listen = (listener) => new Promise((r) => { let s = http.createServer(listener); s.listen(0, '127.0.0.1', () => r(s)) })
const errs = []
const origErr = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 100))
const flushErrs = (label) => { console.log('   console.error x' + errs.length, errs.splice(0).join(' || ')) }
let seen
const echo = (request, client) => { seen = { url: request.url, method: request.method, hasBody: request.body != null, client }; return new Response('ok ' + request.url) }

let s = await listen(createRequestListener(echo))
let P = s.address().port
// F-22 絶対形式、*、//evil
for (let t of ['http://other.example/x', '*', '//evil.example/x', '/a\\b', '/a?x=\\y']) {
  seen = undefined
  let r = await raw(P, `GET ${t} HTTP/1.1\r\nHost: h.example\r\nConnection: close\r\n\r\n`)
  console.log(`F-22/S-22 target ${t}:`, first(r), 'url=', seen?.url); flushErrs()
}
// F-26 HTTP/1.0 without Host
seen = undefined; console.log('F-26 HTTP/1.0 no Host:', first(await raw(P, `GET /p HTTP/1.0\r\n\r\n`)), seen?.url); flushErrs()
// F-23 GET with body
seen = undefined; console.log('F-23 GET with body:', first(await raw(P, `GET /p HTTP/1.1\r\nHost: h\r\nContent-Length: 3\r\nConnection: close\r\n\r\nabc`)), 'hasBody=', seen?.hasBody)
// S-15 hosts
for (let h of ['::1', '[::1]:3000', 'h.example:65536', 'h.example:', 'h ex', 'a@b', 'h.example/p', '']) {
  seen = undefined
  let r = await raw(P, `GET /p HTTP/1.1\r\nHost: ${h}\r\nConnection: close\r\n\r\n`)
  console.log(`S-15 Host "${h}":`, first(r), 'url=', seen?.url); flushErrs()
}
s.close()

// F-25 / F-19 onError undefined for invalid host and for handler error
s = await listen(createRequestListener(() => { throw new Error('boom secret') }, { onError: () => undefined })); P = s.address().port
console.log('F-19 handler throw, onError->undefined:', first(await raw(P, `GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n`)))
console.log('F-25 invalid host, onError->undefined:', first(await raw(P, `GET / HTTP/1.1\r\nHost: a b\r\nConnection: close\r\n\r\n`))); flushErrs(); s.close()
// N-18 default 500 body
s = await listen(createRequestListener(() => { throw new Error('boom secret') })); P = s.address().port
console.log('N-18 default 500:', first(await raw(P, `GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n`))); flushErrs(); s.close()
// F-20 onError given: default log?
s = await listen(createRequestListener(() => { throw new Error('boom') }, { onError: (e) => new Response('custom', { status: 503 }) })); P = s.address().port
console.log('F-20 onError given:', first(await raw(P, `GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n`))); flushErrs(); s.close()
// C-01 onError throws, C-02 async, C-03 string, C-04 stream error in onError response
for (let [label, onError] of [
  ['C-01 onError throws', () => { throw new Error('oe') }],
  ['C-02 onError async', async () => { await new Promise(r => setTimeout(r, 10)); return new Response('late', { status: 502 }) }],
  ['C-03 onError returns string', () => 'oops'],
  ['C-03 onError returns 404 number', () => 404],
  ['C-04 onError response stream errors', () => new Response(new ReadableStream({ pull(c) { c.error(new Error('in onError body')) } }), { status: 500 })],
]) {
  let calls = 0
  s = await listen(createRequestListener(() => { throw new Error('h') }, { onError: (e) => { calls++; return onError(e) } })); P = s.address().port
  console.log(label + ':', first(await raw(P, `GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n`)), 'onError calls=', calls); flushErrs(); s.close()
}
// C-05 sync throw vs C-06 non-Response resolve
for (let [label, h] of [
  ['C-06 async resolve undefined', async () => undefined],
  ['C-06 async resolve "str"', async () => 'str'],
  ['C-06 sync return {}', () => ({})],
]) {
  s = await listen(createRequestListener(h)); P = s.address().port
  console.log(label + ':', first(await raw(P, `GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n`))); flushErrs(); s.close()
}
// F-21 / F-97 / N-19 本文の途中で error
s = await listen(createRequestListener(() => new Response(new ReadableStream({ async pull(c) { c.enqueue(new TextEncoder().encode('part1')); await new Promise(r => setTimeout(r, 20)); c.error(new Error('mid-stream')) } })), { onError: (e) => { console.log('   onError called with', e.message); return undefined } })); P = s.address().port
let r = await raw(P, `GET / HTTP/1.1\r\nHost: h\r\n\r\n`, { ms: 500 })
console.log('F-21 mid-stream error:', r.why, JSON.stringify(r.out.slice(-60))); flushErrs(); s.close()
// W-11 本文が止まる
let cancelled = false
s = await listen(createRequestListener(() => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('x')) }, cancel() { cancelled = true } })))); P = s.address().port
r = await raw(P, `GET / HTTP/1.1\r\nHost: h\r\n\r\n`, { ms: 1500 })
console.log('W-11 stalled body (1.5s):', r.why, JSON.stringify(r.out.slice(-20)))
await new Promise(r => setTimeout(r, 100)); console.log('W-13 after client close, body cancelled =', cancelled); s.close()
// F-34 Connection / Transfer-Encoding headers from Fetch response on HTTP/1.1
s = await listen(createRequestListener(() => new Response('hello', { headers: { 'Connection': 'close, x-foo', 'X-Foo': '1', 'Transfer-Encoding': 'chunked', 'Content-Length': '5' } }))); P = s.address().port
r = await raw(P, `GET / HTTP/1.1\r\nHost: h\r\n\r\n`)
console.log('F-34 HTTP/1.1 hop headers:', JSON.stringify(r.out)); flushErrs(); s.close()
// F-35 headersSent
s = http.createServer(async (req, res) => { res.writeHead(201, { a: 'b' }); res.write('early;'); const { sendResponse } = await import('remix/node-fetch-server'); try { await sendResponse(res, new Response('late', { status: 200 })); console.log('   sendResponse resolved') } catch (e) { console.log('   sendResponse threw', e.message) } })
await new Promise(r => s.listen(0, '127.0.0.1', r)); P = s.address().port
r = await raw(P, `GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n`)
console.log('F-35 headersSent:', JSON.stringify(r.out.replace(/Date: .*\r\n/, ''))); flushErrs(); s.close()
console.error = origErr
process.exit(0)
