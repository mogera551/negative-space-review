// 同じ条件で uncaughtException の処理を入れない(既定のプロセス)とき、プロセスが落ちるか
import http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
import { raw, first } from './netlib.mjs'
let s = http.createServer(createRequestListener((request) => new URL(request.url).pathname === '/ok' ? new Response('ok') : undefined)); await new Promise(r => s.listen(0, '127.0.0.1', r))
let P = s.address().port
console.log('first /ok:', first(await raw(P, 'GET /ok HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n')))
console.log('then /other:', first(await raw(P, 'GET /other HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n')))
console.log('then /ok again:', first(await raw(P, 'GET /ok HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n')))
process.exit(0)
