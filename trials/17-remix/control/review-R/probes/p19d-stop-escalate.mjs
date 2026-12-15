// p19d: p19 の続き。stop() が待っている最中に stop(true) を呼ぶと(README の「escalate」)、終わるか
import * as net from 'node:net'
import { serve } from 'remix/node-fetch-server'
let server = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('ok') })
let s = net.connect(server.port, '127.0.0.1', () => s.write('GET / HTTP/1.1\r\n')); s.on('error', () => {})
await new Promise((r) => setTimeout(r, 100))
let t = Date.now()
let graceful = server.stop()
await new Promise((r) => setTimeout(r, 1000))
let forced = server.stop(true)
let res = await Promise.race([Promise.all([graceful, forced]).then(() => 'both resolved'), new Promise((r) => setTimeout(() => r('still waiting 5s after escalate'), 5000))])
console.log(`escalate: ${res} (${Date.now() - t}ms since stop())`)
process.exit(0)
