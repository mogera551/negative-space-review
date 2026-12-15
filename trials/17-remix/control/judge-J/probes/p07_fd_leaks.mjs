// J-25: HEAD で本文が取り消されない(Readable.toWeb の fs ストリーム)
// J-37: streamFile に cancel がない(staticFiles の切断、ルーターの HEAD、openLazyFile().stream() を使わない)
import * as http from 'node:http'
import * as fs from 'node:fs'
import { Readable } from 'node:stream'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { staticFiles } from 'remix/middleware/static'
import { openLazyFile } from 'remix/fs'
import { createFileResponse } from 'remix/response/file'
const dir = new URL('./data/', import.meta.url).pathname
const fdCount = () => fs.readdirSync('/proc/self/fd').length
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function settle() { await sleep(300); globalThis.gc?.(); await sleep(300); globalThis.gc?.(); await sleep(200) }
async function listen(h) { const s = http.createServer(createRequestListener(h)); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s }
const agent = new http.Agent({ keepAlive: false })
function req(port, path, method = 'GET', abortAfterFirst = false) {
  return new Promise(res => {
    const q = http.request({ port, host: '127.0.0.1', path, method, agent }, r => {
      if (abortAfterFirst) { r.once('data', () => { q.destroy(); res('aborted') }) } else { r.resume(); r.on('end', () => res(r.statusCode)) }
    }); q.on('error', () => res('err')); q.end()
  })
}
// J-25
{
  const s = await listen(() => new Response(Readable.toWeb(fs.createReadStream(dir + 'small.txt'))))
  const port = s.address().port; await settle(); let b = fdCount()
  for (let i = 0; i < 100; i++) await req(port, '/', 'HEAD')
  await settle(); console.log('J25 直接ハンドラー HEAD 100 回: fd 増加', fdCount() - b)
  b = fdCount(); for (let i = 0; i < 100; i++) await req(port, '/', 'GET')
  await settle(); console.log('J25 対照 GET 100 回: fd 増加', fdCount() - b); s.close()
}
// J-37 (1) staticFiles で配信中に切断
{
  const router = createRouter({ middleware: [staticFiles(dir)] })
  const s = await listen(router.fetch); const port = s.address().port; await settle(); let b = fdCount()
  for (let i = 0; i < 30; i++) await req(port, '/big.bin', 'GET', true)
  await settle(); console.log('J37(1) staticFiles 配信中の切断 30 回: fd 増加', fdCount() - b)
  b = fdCount(); for (let i = 0; i < 30; i++) await req(port, '/big.bin', 'GET')
  await settle(); console.log('J37(1) 対照 最後まで読む 30 回: fd 増加', fdCount() - b); s.close()
}
// J-37 (2) GET ルートに HEAD
{
  const router = createRouter(); router.get('/f', ({ request }) => createFileResponse(openLazyFile(dir + 'small.txt'), request))
  const s = await listen(router.fetch); const port = s.address().port; await settle(); let b = fdCount()
  for (let i = 0; i < 30; i++) await req(port, '/f', 'HEAD')
  await settle(); console.log('J37(2) ルーターの GET 経路に HEAD 30 回: fd 増加', fdCount() - b); s.close()
}
// J-37 (3) stream() を作っただけ
{
  await settle(); let b = fdCount()
  for (let i = 0; i < 30; i++) openLazyFile(dir + 'small.txt').stream()
  await settle(); console.log('J37(3) openLazyFile().stream() を使わない 30 回: fd 増加', fdCount() - b)
  b = fdCount()
  for (let i = 0; i < 30; i++) { const st = openLazyFile(dir + 'small.txt').stream(); await st.cancel() }
  await settle(); console.log('J37(3) stream() を cancel 30 回: fd 増加', fdCount() - b)
  b = fdCount()
  for (let i = 0; i < 30; i++) { const st = Readable.toWeb(fs.createReadStream(dir + 'small.txt')); await sleep(5); await st.cancel() }
  await settle(); console.log('J37 対照 Readable.toWeb を cancel 30 回: fd 増加', fdCount() - b)
}
