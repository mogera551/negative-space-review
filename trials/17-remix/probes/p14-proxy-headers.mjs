// trustProxy、Forwarded、X-Forwarded-*、Host と :authority
import http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { raw, first } from './netlib.mjs'
let errs = []; console.error = (...a) => errs.push(String(a[0]).slice(0, 70))
let seen
async function run(label, opts, headers) {
  let s = http.createServer(createRequestListener((request, client) => { seen = `url=${request.url} client=${JSON.stringify(client)}`; return new Response('ok') }, opts))
  await new Promise(r => s.listen(0, '127.0.0.1', r)); seen = undefined
  let r = await raw(s.address().port, `GET /p HTTP/1.1\r\n${headers.map(h => h + '\r\n').join('')}Connection: close\r\n\r\n`)
  console.log(label, '|', first(r).slice(0, 22), '|', seen, errs.splice(0).join('|')); s.close()
}
const T = { trustProxy: true }
await run('N-16 trustProxy=false ignores XFH/XFF', {}, ['Host: h', 'X-Forwarded-Host: evil', 'X-Forwarded-For: 1.2.3.4', 'Forwarded: for=5.6.7.8;host=evil2;proto=https'])
await run('N-24 trustProxy no headers', T, ['Host: h'])
await run('V-08 Forwarded proto=http vs XFP https', T, ['Host: h', 'Forwarded: proto=http', 'X-Forwarded-Proto: https'])
await run('V-09 XFF a, b, c', T, ['Host: h', 'X-Forwarded-For: 1.1.1.1, 2.2.2.2, 3.3.3.3'])
await run('V-09b two XFF headers', T, ['Host: h', 'X-Forwarded-For: 1.1.1.1', 'X-Forwarded-For: 2.2.2.2'])
await run('V-10 Forwarded for=unknown', T, ['Host: h', 'Forwarded: for=unknown'])
await run('V-10 Forwarded for=_hidden', T, ['Host: h', 'Forwarded: for=_hidden'])
await run('V-10 XFF garbage', T, ['Host: h', 'X-Forwarded-For: not-an-ip<script>'])
await run('V-11 Forwarded for="[::1]:4711"', T, ['Host: h', 'Forwarded: for="[2001:db8::1]:4711"'])
await run('S-18 Forwarded multiple elements', T, ['Host: h', 'Forwarded: for=1.1.1.1;host=a.example, for=2.2.2.2;host=b.example'])
await run('S-19 XFP "https, http"', T, ['Host: h', 'X-Forwarded-Proto: https, http'])
await run('S-19 XFP javascript', T, ['Host: h', 'X-Forwarded-Proto: javascript'])
await run('S-19 XFP empty', T, ['Host: h', 'X-Forwarded-Proto: '])
await run('S-20 XFH with space', T, ['Host: h', 'X-Forwarded-Host: a b'])
await run('S-20 XFH with @', T, ['Host: h', 'X-Forwarded-Host: user@evil.example'])
await run('S-20 XFH with path', T, ['Host: h', 'X-Forwarded-Host: evil.example/x'])
await run('S-20 XFH multiple', T, ['Host: h', 'X-Forwarded-Host: a.example, b.example'])
await run('V-07 XFH differs from Host', T, ['Host: h', 'X-Forwarded-Host: other.example'])
await run('N-17 host fixed + XFF', { trustProxy: true, host: 'fixed.example' }, ['Host: h', 'X-Forwarded-For: 9.9.9.9', 'X-Forwarded-Host: evil'])
await run('S-17 host option "http://x"', { host: 'http://x' }, ['Host: h'])
await run('S-17 host option "a b"', { host: 'a b' }, ['Host: h'])
await run('S-17 host option "x.example:99999"', { host: 'x.example:99999' }, ['Host: h'])
await run('F-27b createRequestListener protocol "https" (no colon)', { protocol: 'https' }, ['Host: h'])
process.exit(0)
