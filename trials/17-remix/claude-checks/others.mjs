import { createRequestListener } from 'remix/node-fetch-server'
import http from 'node:http'
import net from 'node:net'
const which = process.argv[2]
const raw = (port, data) => new Promise(res => { const s = net.connect(port, '127.0.0.1', () => s.write(data)); let b = ''; s.on('data', d => b += d); setTimeout(() => { s.destroy(); res(b) }, 800); s.on('error', e => res('ERR ' + e.code)) })
async function listen(h) { const s = http.createServer(createRequestListener(h)); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s.address().port }
if (which === 'desync' || which === 'desync-control') {
  const n = which === 'desync' ? 5 : 10
  const port = await listen(req => new URL(req.url).pathname === '/a' ? new Response('AAAAAXXXXX', { headers: { 'content-length': String(n) } }) : new Response('BBBBB'))
  const out = await raw(port, 'GET /a HTTP/1.1\r\nHost: x\r\n\r\nGET /b HTTP/1.1\r\nHost: x\r\n\r\n')
  console.log(which, JSON.stringify(out.replace(/Date: [^\r]*\r\n/g, '')))
}
if (which === 'sync-undefined' || which === 'async-undefined') {
  process.on('exit', c => console.log(which, 'exit code', c))
  const port = await listen(which === 'sync-undefined' ? () => undefined : async () => undefined)
  const out = await raw(port, 'GET / HTTP/1.1\r\nHost: x\r\n\r\n')
  console.log(which, 'response', JSON.stringify(out.slice(0, 40))); process.exit(0)
}
