// p19: serve().stop() のとき、要求の頭を途中まで送って止まっている接続があると、stop はいつ終わるか
// README: stop() は新しい接続を止め、idle と speculative(0 バイト)の接続をすぐ閉じ、処理中の要求の終わりを待つ
// 対照: 0 バイトの接続だけ / 何もない
import * as net from 'node:net'
import { serve } from 'remix/node-fetch-server'

async function trial(label, prepare) {
  let server = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('ok'), serverOptions: { headersTimeout: 4000, requestTimeout: 6000 } })
  let socks = await prepare(server.port)
  await new Promise((r) => setTimeout(r, 100))
  let t = Date.now()
  let done = await Promise.race([server.stop().then(() => 'stopped'), new Promise((r) => setTimeout(() => r('still waiting at 8s'), 8000))])
  console.log(`${label}: ${done} after ${Date.now() - t}ms, pendingRequests=${server.pendingRequests}`)
  for (let s of socks) s.destroy()
  await server.stop(true)
}
const connect = (port, data) => new Promise((resolve) => { let s = net.connect(port, '127.0.0.1', () => { if (data) s.write(data); resolve(s) }); s.on('error', () => {}) })
await trial('対照: 接続なし', async () => [])
await trial('対照: 0 バイトの接続', async (port) => [await connect(port)])
await trial('要求行だけ送った接続(頭の途中)', async (port) => [await connect(port, 'GET / HTTP/1.1\r\n')])
await trial('頭は送ったが本文が途中(Content-Length: 10, 2 バイト)', async (port) => [await connect(port, 'POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 10\r\n\r\nab')])
