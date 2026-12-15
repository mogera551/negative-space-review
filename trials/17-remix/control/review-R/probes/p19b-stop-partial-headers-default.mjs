// p19b: p19 を serverOptions なし(Node の既定: headersTimeout 60s, requestTimeout 300s)で。最大 100 秒まで待つ
import * as net from 'node:net'
import { serve } from 'remix/node-fetch-server'
let server = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('ok') })
let s = net.connect(server.port, '127.0.0.1', () => s.write('GET / HTTP/1.1\r\n'))
s.on('error', () => {}); s.on('close', () => console.log(`client socket closed by server at ${Date.now() - t}ms`))
await new Promise((r) => setTimeout(r, 100))
let t = Date.now()
let done = await Promise.race([server.stop().then(() => 'stopped'), new Promise((r) => setTimeout(() => r('still waiting at 100s'), 100000))])
console.log(`default options: ${done} after ${Date.now() - t}ms`)
s.destroy(); await server.stop(true); process.exit(0)
