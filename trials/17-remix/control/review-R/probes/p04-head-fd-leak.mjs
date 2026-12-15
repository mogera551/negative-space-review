// p04: HEAD 要求でファイルのストリームを返すと、ファイル記述子が閉じられずに残るか
// 対照: 同じ処理を GET で行い、本文を最後まで読む
import * as http from 'node:http'
import * as fs from 'node:fs'
import { Readable } from 'node:stream'
import { createRequestListener } from 'remix/node-fetch-server'

const FILE = process.argv[2] ?? '/tmp/p04-big.bin'
const N = 200
let server = http.createServer(createRequestListener(() =>
  new Response(Readable.toWeb(fs.createReadStream(FILE)), { headers: { 'content-type': 'application/octet-stream' } })))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
let agent = new http.Agent({ keepAlive: true, maxSockets: 4 })
const fds = () => fs.readdirSync('/proc/self/fd').length

async function run(method) {
  let before = fds()
  await Promise.all(Array.from({ length: N }, () => new Promise((resolve) => {
    http.request({ agent, port, host: '127.0.0.1', method, path: '/' }, (res) => { res.resume(); res.on('end', resolve) }).end()
  })))
  await new Promise((r) => setTimeout(r, 300))
  globalThis.gc?.()
  await new Promise((r) => setTimeout(r, 300))
  console.log(`${method} x${N}: fds before=${before} after=${fds()}`)
}
await run('GET')
await run('HEAD')
agent.destroy(); server.close()
