// J-39: 同期で undefined / null を返す処理関数
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
const mode = process.argv[2]
const handler = mode === 'async' ? async () => undefined : mode === 'null' ? () => null : () => undefined
if (process.argv[3] === 'catch') process.on('uncaughtException', e => console.log('uncaughtException:', e.message))
const s = http.createServer(createRequestListener(handler))
await new Promise(r => s.listen(0, '127.0.0.1', r))
const port = s.address().port
const done = new Promise(res => {
  const req = http.get({ port, host: '127.0.0.1', path: '/' }, r => { console.log('status', r.statusCode); r.resume(); r.on('end', res) })
  req.on('error', e => { console.log('client error', e.code); res() })
  req.setTimeout(2000, () => { console.log('client timeout 2s (応答なし)'); req.destroy(); res() })
})
await done
console.log('process still alive'); s.close()
