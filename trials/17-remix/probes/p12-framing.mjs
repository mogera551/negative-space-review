// F-34 追加: HTTP/1.1 で Fetch の応答のフレーミング用ヘッダー(Transfer-Encoding、Content-Length)がそのまま書かれるか
// (a) 上流を fetch して Response をそのまま返す(プロキシの形) (b) Content-Length が本文より小さい (c) 対照: ヘッダーなし
import http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { raw } from './netlib.mjs'
let errs = []; console.error = (...a) => errs.push(String(a[0]).slice(0, 100))
let up = http.createServer((q, s) => { s.write('chunk1;'); s.end('chunk2') }); await new Promise(r => up.listen(0, '127.0.0.1', r))
let upRes = await fetch(`http://127.0.0.1:${up.address().port}/`); console.log('(a) fetch() response headers from upstream:', JSON.stringify([...upRes.headers])); await upRes.text()
const cases = {
  proxy: async () => { let r = await fetch(`http://127.0.0.1:${up.address().port}/`); let h = new Headers(r.headers); h.set('content-length', '7'); return new Response(r.body, { status: r.status, headers: h }) },
  clShort: () => new Response('hello world', { headers: { 'Content-Length': '5' } }),
  clLong: () => new Response('hi', { headers: { 'Content-Length': '50' } }),
  control: () => new Response('hello'),
}
for (let [k, h] of Object.entries(cases)) {
  let s = http.createServer(createRequestListener(h)); await new Promise(r => s.listen(0, '127.0.0.1', r))
  let r = await raw(s.address().port, 'GET / HTTP/1.1\r\nHost: h\r\n\r\nGET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n', { ms: 700 })
  console.log(`[${k}]`, r.why, JSON.stringify(r.out.replace(/Date: [^\r]*\r\n/g, '').replace(/Keep-Alive: [^\r]*\r\n/g, '')).slice(0, 300), errs.splice(0).join('|'))
  s.close()
}
process.exit(0)
