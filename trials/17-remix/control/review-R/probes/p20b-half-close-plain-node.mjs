// p20b: p20 の対照。node:http だけ(remix なし)で、half-close の後に 300ms 後に応答する
import * as http from 'node:http'
import * as net from 'node:net'
let server = http.createServer((req, res) => {
  res.on('close', () => console.log('res close, writableFinished=', res.writableFinished))
  setTimeout(() => res.end('done'), 300)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let got = await new Promise((resolve) => {
  let s = net.connect({ port: server.address().port, host: '127.0.0.1', allowHalfOpen: true }, () => { s.write('GET / HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'); s.end() })
  let buf = ''; s.on('data', (d) => (buf += d)); s.on('close', () => resolve(buf)); setTimeout(() => resolve('TIMEOUT ' + buf), 3000)
})
console.log('plain node half-close:', JSON.stringify(got.split('\r\n')[0]))
server.close(); server.closeAllConnections(); process.exit(0)
