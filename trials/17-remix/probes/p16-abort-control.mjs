// W-10 の対照: 切断のしかたを 1 つずつ変えて request.signal が中止されるかを見る
import http from 'node:http'
import http2 from 'node:http2'
import net from 'node:net'
import { createRequestListener } from 'remix/node-fetch-server'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let ev
const handler = async (request) => { request.signal.addEventListener('abort', () => ev.push('ABORTED')); await sleep(300); ev.push('handler done'); return new Response('late') }
// (1) HTTP/1.1 GET, client destroys socket
{ ev = []; let s = http.createServer(createRequestListener(handler)); await new Promise(r => s.listen(0, '127.0.0.1', r)); let c = net.connect(s.address().port, '127.0.0.1'); await new Promise(r => c.on('connect', r)); c.write('GET / HTTP/1.1\r\nHost: h\r\n\r\n'); await sleep(50); c.destroy(); await sleep(400); console.log('(1) h1 GET socket destroy:', ev.join(' ; ')); s.close() }
// (2) h2 GET stream cancel (RST_STREAM), session kept
async function h2(label, path, method, act) {
  ev = []; let s = http2.createServer(createRequestListener(handler)); await new Promise(r => s.listen(0, '127.0.0.1', r))
  let client = http2.connect(`http://127.0.0.1:${s.address().port}`); client.on('error', () => {})
  let st = client.request({ ':path': path, ':method': method }, { endStream: method === 'GET' }); st.on('error', () => {})
  if (method === 'POST') { st.write('partial') }
  await sleep(50); act(st, client); await sleep(400); console.log(label, ev.join(' ; ')); try { client.close() } catch {} s.close()
}
await h2('(2) h2 GET stream RST_STREAM:', '/', 'GET', (st) => st.close(http2.constants.NGHTTP2_CANCEL))
await h2('(3) h2 POST(body in progress) RST_STREAM:', '/', 'POST', (st) => st.close(http2.constants.NGHTTP2_CANCEL))
await h2('(4) h2 GET session destroy:', '/', 'GET', (st, c) => c.destroy())
process.exit(0)
