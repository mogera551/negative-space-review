// HTTP/2 (h2c): :authority と Host の食い違い(F-24)、RST_STREAM での中止(W-10)、Connection が名指すヘッダーの除去(F-33)
import http2 from 'node:http2'
import { createRequestListener } from 'remix/node-fetch-server'
let errs = []; console.error = (...a) => errs.push(String(a[0]).slice(0, 80))
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let ev = []
let handler = async (request) => {
  let u = new URL(request.url)
  if (u.pathname === '/slow') { request.signal.addEventListener('abort', () => ev.push('signal aborted')); await sleep(300); ev.push('slow handler done'); return new Response('late') }
  return new Response('url=' + request.url, { headers: { Connection: 'x-foo', 'X-Foo': '1', 'X-Bar': '2', 'Keep-Alive': 'timeout=5' } })
}
async function trial(label, opts, reqHeaders) {
  let srv = http2.createServer(createRequestListener(handler, opts)); await new Promise(r => srv.listen(0, '127.0.0.1', r))
  let client = http2.connect(`http://127.0.0.1:${srv.address().port}`)
  let out = await new Promise((resolve) => { let st = client.request(reqHeaders); let h; let d = ''; st.on('response', x => h = x); st.on('data', c => d += c); st.on('end', () => resolve(`${h[':status']} ${d} hdrs=${Object.keys(h).filter(k => !k.startsWith(':') && k !== 'date').join(',')}`)); st.on('error', e => resolve('ERR ' + e.message)) })
  console.log(label, '|', out, '|', errs.splice(0).join('|'))
  client.close(); srv.close()
}
await trial('F-24 :authority == Host', {}, { ':path': '/', ':authority': 'a.example', host: 'a.example' })
await trial('F-24 :authority != Host', {}, { ':path': '/', ':authority': 'a.example', host: 'b.example' })
await trial('F-24 mismatch but host option set', { host: 'fixed.example' }, { ':path': '/', ':authority': 'a.example', host: 'b.example' })
await trial('S-16 :authority a.example:80 vs Host a.example (http)', {}, { ':path': '/', ':authority': 'a.example:80', host: 'a.example' })
await trial('S-16 :authority a.example:443 vs Host a.example (http)', {}, { ':path': '/', ':authority': 'a.example:443', host: 'a.example' })
await trial('S-16 same but protocol https option', { protocol: 'https:' }, { ':path': '/', ':authority': 'a.example:443', host: 'a.example' })
// W-10 RST_STREAM
{
  let srv = http2.createServer(createRequestListener(handler)); await new Promise(r => srv.listen(0, '127.0.0.1', r))
  let client = http2.connect(`http://127.0.0.1:${srv.address().port}`)
  let st = client.request({ ':path': '/slow' }); st.on('error', () => {}); await sleep(50); st.close(http2.constants.NGHTTP2_CANCEL); await sleep(400)
  console.log('W-10 RST_STREAM(CANCEL), connection kept:', ev.join(' ; '), '| client.closed=', client.closed, errs.splice(0).join('|'))
  client.close(); srv.close()
}
process.exit(0)
