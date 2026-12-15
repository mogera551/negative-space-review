// J-21: HTTP/2 で本文のない要求を取り消すと request.signal が中止されるか
import * as http2 from 'node:http2'
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
const sleep = ms => new Promise(r => setTimeout(r, ms))
let events = []
const handler = async (request) => {
  const t0 = Date.now(); let abortedAt
  request.signal.addEventListener('abort', () => { abortedAt = Date.now() - t0 })
  await sleep(1500)
  events.push(abortedAt === undefined ? '処理関数が終わるまで中止されず' : `中止 ${abortedAt}ms`)
  return new Response('done')
}
const h2 = http2.createServer(createRequestListener(handler)); await new Promise(r => h2.listen(0, '127.0.0.1', r))
const h1 = http.createServer(createRequestListener(handler)); await new Promise(r => h1.listen(0, '127.0.0.1', r))
async function h2case(label, method, mode) {
  events = []
  const client = http2.connect(`http://127.0.0.1:${h2.address().port}`)
  client.on('error', () => { })
  const st = client.request({ ':method': method, ':path': '/' }, { endStream: method === 'GET' })
  st.on('error', () => { })
  if (method === 'POST') st.write('partial body')
  await sleep(200)
  if (mode === 'rst') st.close(http2.constants.NGHTTP2_CANCEL); else client.destroy()
  await sleep(1700)
  console.log(`J21 HTTP/2 ${label}:`, events.join(','))
  client.destroy()
}
await h2case('GET を RST_STREAM で取り消す', 'GET', 'rst')
await h2case('GET でセッションごと壊す', 'GET', 'destroy')
await h2case('POST 本文の途中で RST_STREAM (対照)', 'POST', 'rst')
events = []
const q = http.request({ port: h1.address().port, host: '127.0.0.1', path: '/' }); q.on('error', () => { }); q.end(); await sleep(200); q.destroy(); await sleep(1700)
console.log('J21 HTTP/1.1 GET の切断 (対照):', events.join(','))
h2.close(); h1.close(); process.exit(0)
