// 実装から: 処理関数が同期で undefined / null を返したとき、createRequestListener はどうなるか
// 対照: async で undefined を返す(p04 の C-06 では 500)
import http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { raw, first } from './netlib.mjs'
let errs = []; console.error = (...a) => errs.push(String(a[0]).slice(0, 80))
process.on('uncaughtException', (e) => { console.log('   !! uncaughtException:', e.message); })
const mode = process.argv[2]
const handler = mode === 'sync-undefined' ? () => undefined : mode === 'sync-null' ? () => null : async () => undefined
let s = http.createServer(createRequestListener(handler)); await new Promise(r => s.listen(0, '127.0.0.1', r))
console.log(mode, first(await raw(s.address().port, 'GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n')), errs.join('|'))
console.log('router.fetch.length =', createRouter().fetch.length)
process.exit(0)
