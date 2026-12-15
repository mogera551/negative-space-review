// J-12, J-43: protocol の書き方 / J-19: handler.length / J-48: 400 / J-35: onError の戻り値
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener, serve } from 'remix/node-fetch-server'
async function listen(listener) {
  const s = http.createServer(listener); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s
}
async function get(s, path = '/x', headers) {
  try { const r = await fetch(`http://127.0.0.1:${s.address().port}${path}`, { headers }); return `${r.status} ${await r.text()}` } catch (e) { return 'ERR ' + (e.cause?.code ?? e.message) }
}
const origErr = console.error; let logged = []; console.error = (...a) => { logged.push(String(a[0]).slice(0, 120)) }
// J-12/J-43
for (const p of ['https', 'https:', 'ftp']) {
  const s = await listen(createRequestListener(r => new Response(r.url), { protocol: p }))
  console.log(`J12/43 createRequestListener protocol=${p}:`, await get(s), '| log:', logged.splice(0).join(' / ')); s.close()
}
for (const p of ['https', 'ftp']) {
  const fs = await serve({ port: 0, hostname: '127.0.0.1', protocol: p, fetch: r => new Response(r.url) })
  const r = await fetch(`http://127.0.0.1:${fs.port}/x`); console.log(`J43 serve protocol=${p}:`, r.status, await r.text()); await fs.stop(true)
}
// J-19
const handlers = {
  '(req, client)': (req, client) => new Response(String(client?.address)),
  '(req, client=undefined)': (req, client = undefined) => new Response(String(client?.address)),
  '(req, {address}={})': (req, { address } = {}) => new Response(String(address)),
  '(...args)': (...args) => new Response(String(args[1]?.address)),
  'function(){arguments[1]}': function (req) { return new Response(String(arguments[1]?.address)) },
}
for (const [k, h] of Object.entries(handlers)) {
  const s = await listen(createRequestListener(h)); console.log(`J19 ${k} length=${h.length}:`, await get(s)); s.close()
}
// J-48: 既定の誤り応答
{
  const s = await listen(createRequestListener(r => new Response('ok')))
  const port = s.address().port
  const raw = (txt) => new Promise(res => { const c = net.connect(port, '127.0.0.1', () => c.write(txt)); let d = ''; c.on('data', x => d += x); c.on('close', () => res(d.split('\r\n')[0])); setTimeout(() => c.destroy(), 1000) })
  console.log('J48 backslash:', await raw('GET /a\\b HTTP/1.1\r\nHost: h.example\r\nConnection: close\r\n\r\n'), '| log:', logged.splice(0).join(' / '))
  console.log('J48 bad host:', await raw('GET /a HTTP/1.1\r\nHost: a_b!.example\r\nConnection: close\r\n\r\n'), '| log:', logged.splice(0).join(' / '))
  s.close()
}
// J-35: onError が Response でない値を返す / 本文が失敗する
for (const [k, onError] of Object.entries({
  'string': () => 'oops',
  'number': () => 42,
  'body error': () => new Response(new ReadableStream({ pull(c) { c.error(new Error('body fail')) } }), { status: 500 }),
})) {
  const s = await listen(createRequestListener(() => { throw new Error('boom') }, { onError }))
  console.log(`J35 onError ${k}:`, await get(s), '| log:', logged.splice(0).join(' / ')); s.close()
}
console.error = origErr
