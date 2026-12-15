// p04b: p04 を Remix 自身の openLazyFile(remix/fs)の stream() で。HEAD x200 でファイル記述子が残るか
// 対照: GET。さらに fetch-router の GET 経路(HEAD は GET に落ちる)を通した場合
import * as http from 'node:http'
import * as fs from 'node:fs'
import { openLazyFile } from 'remix/fs'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'

const FILE = '/tmp/p04-big.bin'
if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, Buffer.alloc(1_000_000, 1))
const N = 200
let router = createRouter()
router.get('/routed', () => new Response(openLazyFile(FILE).stream()))
let server = http.createServer(createRequestListener((request) =>
  new URL(request.url).pathname === '/routed' ? router.fetch(request) : new Response(openLazyFile(FILE).stream())))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
let agent = new http.Agent({ keepAlive: true, maxSockets: 4 })
const fds = () => fs.readdirSync('/proc/self/fd').length
async function run(method, path) {
  let before = fds()
  await Promise.all(Array.from({ length: N }, () => new Promise((resolve) => {
    http.request({ agent, port, host: '127.0.0.1', method, path }, (res) => { res.resume(); res.on('end', resolve) }).end()
  })))
  await new Promise((r) => setTimeout(r, 300)); globalThis.gc?.(); await new Promise((r) => setTimeout(r, 300))
  console.log(`${method} ${path} x${N}: fds before=${before} after=${fds()}`)
}
await run('GET', '/direct')
await run('HEAD', '/direct')
await run('HEAD', '/routed')
agent.destroy(); server.close()
