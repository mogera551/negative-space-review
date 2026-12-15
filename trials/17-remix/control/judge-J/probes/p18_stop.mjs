// J-05/J-49: 要求の頭を途中まで送った接続があると stop() が終わらない / J-03: await using で終わらない要求
import * as net from 'node:net'
import { serve } from 'remix/node-fetch-server'
const mode = process.argv[2]
const sleep = ms => new Promise(r => setTimeout(r, ms))
const t0 = Date.now(); const ts = () => `${Date.now() - t0}ms`
if (mode === 'partial' || mode === 'partial-ht') {
  const server = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('ok'), serverOptions: mode === 'partial-ht' ? { headersTimeout: 4000, requestTimeout: 5000 } : undefined })
  const c = net.connect(server.port, '127.0.0.1', () => c.write('GET / HTTP/1.1\r\nHost: h\r\n'))
  c.on('close', () => console.log(`[${ts()}] 途中の接続が閉じた`)); c.on('error', () => { })
  await sleep(200)
  console.log(`[${ts()}] stop() を呼ぶ (pendingRequests=${server.pendingRequests})`)
  const limit = Number(process.argv[3] ?? 12000)
  const r = await Promise.race([server.stop().then(() => 'stop() 終了'), sleep(limit).then(() => `${limit}ms で終わらず`)])
  console.log(`[${ts()}] ${r}`)
  if (r.includes('終わらず')) { await Promise.race([server.stop(true).then(() => 'stop(true) で終了'), sleep(2000).then(() => 'stop(true) でも終わらず')]).then(x => console.log(`[${ts()}] ${x}`)) }
  process.exit(0)
}
if (mode === 'dispose') {
  let p
  const run = async () => {
    await using server = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Promise(() => { }) })
    p = fetch(`http://127.0.0.1:${server.port}/`).catch(e => 'client ' + e.cause?.code)
    await sleep(200)
    console.log(`[${ts()}] await using のブロックを抜ける`)
  }
  const r = await Promise.race([run().then(() => 'ブロックを抜けた (dispose 完了)'), sleep(5000).then(() => '5000ms 待っても dispose が終わらず')])
  console.log(`[${ts()}] ${r}`); process.exit(0)
}
