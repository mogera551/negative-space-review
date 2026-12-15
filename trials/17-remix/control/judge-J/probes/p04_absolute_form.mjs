// J-26, J-61: absolute-form の request-target
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
const router = createRouter(); router.get('/abs', () => new Response('route /abs'))
const errs = []; const oe = console.error; console.error = (...a) => errs.push(String(a[0]).slice(0, 100))
async function run(opts, handler) {
  const s = http.createServer(createRequestListener(handler, opts)); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s
}
const raw = (port, txt) => new Promise(res => { const c = net.connect(port, '127.0.0.1', () => c.write(txt)); let d = ''; c.on('data', x => d += x); c.on('close', () => res(d.split('\r\n')[0] + ' | ' + (d.match(/url=[^\r\n]*/)?.[0] ?? ''))); setTimeout(() => c.destroy(), 1000) })
const echo = r => { const u = new URL(r.url); return new Response(`url=${r.url} host=${u.host} path=${u.pathname}`) }
for (const [label, opts, target, host] of [
  ['J26 既定', {}, 'http://other.example/x', 'h.example'],
  ['J26 Hostにポート', {}, 'http://other.example/x', 'h.example:8080'],
  ['J61 hostオプション固定', { host: 'app.example' }, 'http://app.example/abs', 'app.example'],
  ['J61 OPTIONS *', {}, '*', 'good.example'],
  ['J26 @入り', {}, 'http://a@evil.example/x', 'h.example'],
]) {
  const s = await run(opts, echo)
  const method = target === '*' ? 'OPTIONS' : 'GET'
  console.log(label, target, '=>', await raw(s.address().port, `${method} ${target} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`), '| log:', errs.splice(0).join(' / ')); s.close()
}
{ const s = await run({ host: 'app.example' }, router.fetch)
  console.log('J61 router', '=>', await raw(s.address().port, `GET http://app.example/abs HTTP/1.1\r\nHost: app.example\r\nConnection: close\r\n\r\n`)); s.close() }
console.error = oe
