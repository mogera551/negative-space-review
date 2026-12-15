// p36: staticFiles() ミドルウェアで大きいファイルを GET し、最初の塊を受けたら切断する、を 100 回。
// ファイル記述子が残るか。対照: 最後まで読む
import * as http from 'node:http'
import * as fs from 'node:fs'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { staticFiles } from 'remix/middleware/static'

let router = createRouter({ middleware: [staticFiles('/tmp/p36-public')] })
let server = http.createServer(createRequestListener(router.fetch))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
let port = server.address().port
const fds = () => fs.readdirSync('/proc/self/fd').length
async function run(label, abort) {
  let before = fds()
  for (let i = 0; i < 100; i++) {
    await new Promise((resolve) => {
      let req = http.get({ port, host: '127.0.0.1', path: '/big.bin', agent: false }, (res) => {
        if (abort) res.once('data', () => { req.destroy(); resolve() })
        else { res.resume(); res.on('end', resolve) }
      })
      req.on('error', () => resolve())
    })
  }
  await new Promise((r) => setTimeout(r, 500)); globalThis.gc?.(); await new Promise((r) => setTimeout(r, 500))
  console.log(`${label}: fds before=${before} after=${fds()}`)
}
await run('対照: 最後まで読む x100', false)
await run('最初の塊で切断 x100', true)
server.close()
