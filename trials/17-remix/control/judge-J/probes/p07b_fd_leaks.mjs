// J-25 再: 大きいファイルで HEAD / J-37(2) 再: GET の経路が request を見ずに file.stream() を返す場合
import * as http from 'node:http'
import * as fs from 'node:fs'
import { Readable } from 'node:stream'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { openLazyFile } from 'remix/fs'
const dir = new URL('./data/', import.meta.url).pathname
const fdCount = () => fs.readdirSync('/proc/self/fd').length
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function settle() { await sleep(300); globalThis.gc?.(); await sleep(300); globalThis.gc?.(); await sleep(200) }
async function listen(h) { const s = http.createServer(createRequestListener(h)); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s }
const agent = new http.Agent({ keepAlive: false })
const req = (port, path, method) => new Promise(res => { const q = http.request({ port, host: '127.0.0.1', path, method, agent }, r => { r.resume(); r.on('end', () => res(r.statusCode)) }); q.on('error', () => res('err')); q.end() })
{
  let cancels = 0
  const s = await listen(() => { const w = Readable.toWeb(fs.createReadStream(dir + 'big.bin')); return new Response(new ReadableStream({ pull: async c => { const rd = w.getReader(); const x = await rd.read(); rd.releaseLock(); x.done ? c.close() : c.enqueue(x.value) }, cancel: (r) => { cancels++; return w.cancel(r) } }, { highWaterMark: 0 })) })
  const port = s.address().port; await settle(); let b = fdCount()
  for (let i = 0; i < 100; i++) await req(port, '/', 'HEAD')
  await settle(); console.log('J25 直接ハンドラー HEAD 100 回 (8MB のファイル): fd 増加', fdCount() - b, 'cancel 呼び出し', cancels)
  s.close()
}
{
  const s = await listen(() => new Response(Readable.toWeb(fs.createReadStream(dir + 'big.bin'))))
  const port = s.address().port; await settle(); let b = fdCount()
  for (let i = 0; i < 100; i++) await req(port, '/', 'HEAD')
  await settle(); console.log('J25 直接ハンドラー HEAD 100 回 (Readable.toWeb そのまま, 8MB): fd 増加', fdCount() - b); s.close()
}
{
  const router = createRouter(); router.get('/f', () => new Response(openLazyFile(dir + 'big.bin').stream()))
  const s = await listen(router.fetch); const port = s.address().port; await settle(); let b = fdCount()
  for (let i = 0; i < 30; i++) await req(port, '/f', 'HEAD')
  await settle(); console.log('J37(2) ルーターの GET 経路 (file.stream()) に HEAD 30 回: fd 増加', fdCount() - b)
  s.close()
}
