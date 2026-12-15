// p36b: p36 を、ファイル記述子の上限を下げたプロセス(ulimit -n 128)で。切断を繰り返した後に
// 普通の GET(最後まで読む)が成功するかを見る。実行: (ulimit -n 128; node p36b-static-abort-emfile.mjs)
import * as http from 'node:http'
import * as fs from 'node:fs'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { staticFiles } from 'remix/middleware/static'
if (!fs.existsSync('/tmp/p36-public/big.bin')) { fs.mkdirSync('/tmp/p36-public', { recursive: true }); fs.writeFileSync('/tmp/p36-public/big.bin', Buffer.alloc(5_000_000)) }
let errors = []
let router = createRouter({ middleware: [staticFiles('/tmp/p36-public')] })
let server = http.createServer(createRequestListener(router.fetch, { onError(e) { errors.push(e.code ?? e.message) } }))
server.on('error', (e) => errors.push('server:' + e.code))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
const client = new http.Agent({ keepAlive: false })
async function abortOnce() {
  await new Promise((resolve) => {
    let req = http.get({ port, host: '127.0.0.1', path: '/big.bin', agent: client }, (res) => res.once('data', () => { req.destroy(); resolve() }))
    req.on('error', () => resolve()); setTimeout(resolve, 2000)
  })
}
async function fullGet() {
  return new Promise((resolve) => {
    let req = http.get({ port, host: '127.0.0.1', path: '/big.bin', agent: client }, (res) => { let n = 0; res.on('data', (d) => (n += d.length)); res.on('end', () => resolve(`status ${res.statusCode}, ${n} bytes`)) })
    req.on('error', (e) => resolve('client error ' + e.code)); setTimeout(() => resolve('timeout'), 3000)
  })
}
console.log('before:', await fullGet(), 'fds=', fs.readdirSync('/proc/self/fd').length)
for (let i = 0; i < 150; i++) await abortOnce()
await new Promise((r) => setTimeout(r, 500))
let fdsNow; try { fdsNow = fs.readdirSync('/proc/self/fd').length } catch (e) { fdsNow = e.code }
console.log('after 150 aborted downloads:', await fullGet(), 'fds=', fdsNow, 'errors=', [...new Set(errors)])
server.close(); process.exit(0)
