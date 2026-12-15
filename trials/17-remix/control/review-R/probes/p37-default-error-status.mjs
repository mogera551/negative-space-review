// p37: onError を渡さない既定の createRequestListener で、要求の形の誤りが何番になるか
// 03 章: 既定は「generic 500」。README / JSDoc: 不正なホストなどは 400
import * as http from 'node:http'
import * as net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
console.error = () => {}
let server = http.createServer(createRequestListener((request) => { if (new URL(request.url).pathname === '/throw') throw new Error('x'); return new Response('ok') }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const send = (raw) => new Promise((resolve) => { let s = net.connect(server.address().port, '127.0.0.1', () => s.write(raw)); let b = ''; s.on('data', (d) => (b += d)); s.on('end', () => resolve(b.split('\r\n')[0])) })
console.log('パスにバックスラッシュ:', await send('GET /a\\b HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'))
console.log('不正な Host(user@evil):', await send('GET / HTTP/1.1\r\nHost: user@evil\r\nConnection: close\r\n\r\n'))
console.log('対照: ハンドラーが投げる:', await send('GET /throw HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'))
server.close()
