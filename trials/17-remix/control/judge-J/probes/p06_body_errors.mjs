// J-56: 本文が最初のバイトの前に失敗 / J-42: 本文が止まる / J-25: HEAD で本文を取り消さない
import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'
let log = []; const oe = console.error; console.error = (...a) => log.push(String(a[0]).slice(0, 80))
let cancelled = { head: 0, get: 0 }, stalledCancel = 0
const routes = {
  '/fail-first': () => new Response(new ReadableStream({ pull(c) { c.error(new Error('read fail')) } })),
  '/throw': () => { throw new Error('handler throw') },
  '/stall': () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('x')) }, cancel() { stalledCancel++ } })),
  '/head': (r) => new Response(new ReadableStream({ pull(c) { c.enqueue(new TextEncoder().encode('y'.repeat(100))) }, cancel() { cancelled[r.method === 'HEAD' ? 'head' : 'get']++ } })),
}
const onError = (e) => { log.push('onError:' + e.message); return new Response('custom error page', { status: 500 }) }
const s = http.createServer(createRequestListener(r => routes[new URL(r.url).pathname](r), { onError }))
await new Promise(r => s.listen(0, '127.0.0.1', r)); const port = s.address().port
async function f(path, method = 'GET', timeout) {
  try { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, signal: timeout ? AbortSignal.timeout(timeout) : undefined }); return `${r.status} ${await r.text()}` } catch (e) { return 'ERR ' + (e.cause?.code ?? e.name) }
}
console.log('J56 fail-first:', await f('/fail-first'), '| log:', log.splice(0).join(' / '))
console.log('J56 対照 throw:', await f('/throw'), '| log:', log.splice(0).join(' / '))
console.log('J42 stall (2s で中止):', await f('/stall', 'GET', 2000))
await new Promise(r => setTimeout(r, 100)); console.log('J42 クライアント中止後の cancel 呼び出し:', stalledCancel)
const agent = new http.Agent({ keepAlive: false })
for (let i = 0; i < 50; i++) await new Promise(res => { const q = http.request({ port, host: '127.0.0.1', path: '/head', method: 'HEAD', agent }, r => { r.resume(); r.on('end', res) }); q.end() })
await new Promise(r => setTimeout(r, 300))
console.log('J25 HEAD 50 回, cancel 呼び出し:', cancelled.head)
console.error = oe; s.close(); s.closeAllConnections()
