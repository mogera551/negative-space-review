// J-24: 読まれなかった要求本文と keep-alive の次の要求
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { formData } from 'remix/middleware/form-data'
const mode = process.argv[2]
let handler
if (mode === 'unread') handler = () => new Response('no read', { status: 403 })
else if (mode === 'cancel') handler = async (r) => { await r.body?.cancel(); return new Response('cancelled', { status: 403 }) }
else if (mode === 'router404') { const router = createRouter(); handler = router.fetch }
else if (mode === 'formdata413') { const router = createRouter({ middleware: [formData({ maxFileSize: 1000 })] }); router.post('/', () => new Response('ok')); handler = async (r) => { try { return await router.fetch(r) } catch (e) { return new Response(e.constructor.name, { status: 413 }) } } }
const size = Number(process.argv[3] ?? 1048576)
let server
if (mode === 'nodehttp') server = http.createServer((req, res) => { res.end('plain node') })
else if (mode === 'nodehttp-pause') server = http.createServer((req, res) => { req.on('data', () => req.pause()); res.end('plain node pause') })
else server = http.createServer(createRequestListener(handler))
await new Promise(r => server.listen(0, '127.0.0.1', r)); const port = server.address().port
const t0 = Date.now()
const c = net.connect(port, '127.0.0.1')
let body
if (mode === 'formdata413') { const b = 'XB'; body = Buffer.concat([Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="f"; filename="a.bin"\r\nContent-Type: application/octet-stream\r\n\r\n`), Buffer.alloc(size, 97), Buffer.from(`\r\n--${b}--\r\n`)]); c.write(`POST / HTTP/1.1\r\nHost: h\r\nContent-Type: multipart/form-data; boundary=${b}\r\nContent-Length: ${body.length}\r\n\r\n`) }
else { body = Buffer.alloc(size, 97); c.write(`POST /nope HTTP/1.1\r\nHost: h\r\nContent-Type: application/octet-stream\r\nContent-Length: ${size}\r\n\r\n`) }
c.write(body)
let d = '', gotFirst = false
c.on('data', x => {
  d += x
  if (!gotFirst && /\r\n\r\n/.test(d)) { gotFirst = true; console.log(`[${Date.now() - t0}ms] 1つ目の応答: ${d.split('\r\n')[0]}`); setTimeout(() => c.write('GET /second HTTP/1.1\r\nHost: h\r\n\r\n'), 50) }
  const m = d.match(/HTTP\/1\.1 \d+[^\r]*/g); if (m && m.length >= 2) { console.log(`[${Date.now() - t0}ms] 2つ目の応答: ${m[1]}`); c.destroy(); server.close(); }
})
c.on('error', e => console.log(`[${Date.now() - t0}ms] 接続のエラー: ${e.code}`))
c.on('close', () => { console.log(`[${Date.now() - t0}ms] 接続が閉じた (応答 ${(d.match(/HTTP\/1\.1/g) || []).length} 個)`); server.close(); server.closeAllConnections?.() })
setTimeout(() => { console.log('15s 経過で打ち切り'); process.exit(0) }, 15000).unref()
