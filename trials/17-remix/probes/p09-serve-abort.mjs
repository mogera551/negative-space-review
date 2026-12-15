// node-fetch-server: 切断・本文の読み取り・stop() の出口
import net from 'node:net'
import { serve } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'
import { raw, first } from './netlib.mjs'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let errs = []; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 90))
const log = (...a) => console.log(...a)
let ev = []
// W-08 / P-01: 本文の途中で切断
{
  let server = await serve({ port: 0, hostname: '127.0.0.1', onError: (e) => { ev.push('onError ' + e?.name); }, async fetch(request) {
    ev.push('handler start aborted=' + request.signal.aborted)
    request.signal.addEventListener('abort', () => ev.push('signal abort'))
    try { let t = await request.text(); ev.push('text resolved len=' + t.length) } catch (e) { ev.push('text rejected ' + e.name) }
    return new Response('x')
  } })
  let s = net.connect(server.port, '127.0.0.1'); await new Promise(r => s.on('connect', r))
  s.write('POST / HTTP/1.1\r\nHost: h\r\nContent-Length: 100\r\n\r\nabc'); await sleep(100); s.destroy(); await sleep(200)
  log('W-08 disconnect mid-body:', ev.splice(0).join(' ; '), '| errs:', errs.splice(0).join('|'))
  // W-17: router.fetch が中止で reject したとき onError は呼ばれるか
  await server.stop(true)
}
{
  let router = createRouter(); router.post('/', async ({ request }) => { await request.text(); return new Response('x') })
  let server = await serve({ port: 0, hostname: '127.0.0.1', onError: (e) => { ev.push('onError ' + e?.name) }, fetch: router.fetch })
  let s = net.connect(server.port, '127.0.0.1'); await new Promise(r => s.on('connect', r))
  s.write('POST / HTTP/1.1\r\nHost: h\r\nContent-Length: 100\r\n\r\nabc'); await sleep(100); s.destroy(); await sleep(200)
  log('W-17 router via serve, disconnect mid-body:', ev.splice(0).join(' ; ') || '(onError not called)', '| errs:', errs.splice(0).join('|'))
  await server.stop(true)
}
// W-09 slowloris: 本文を送らない。出口(タイムアウト)はあるか(既定設定)
{
  let server = await serve({ port: 0, hostname: '127.0.0.1', async fetch(request) { ev.push('h start'); try { await request.text(); ev.push('text done') } catch (e) { ev.push('text rejected ' + e.name) } return new Response('x') } })
  log('   server.requestTimeout=', server.server.requestTimeout, 'headersTimeout=', server.server.headersTimeout, 'timeout=', server.server.timeout)
  let s = net.connect(server.port, '127.0.0.1'); let closed = false; s.on('close', () => closed = true); s.on('data', d => ev.push('data ' + d.toString().split('\r\n')[0]))
  await new Promise(r => s.on('connect', r)); s.write('POST / HTTP/1.1\r\nHost: h\r\nContent-Length: 100\r\n\r\nabc')
  await sleep(2500); log('W-09 body never completes (2.5s):', ev.splice(0).join(' ; '), 'socket closed:', closed)
  // W-14 / F-79: stop() は処理中の要求を待つ。出口はあるか
  let stopped = false; server.stop().then(() => stopped = true)
  await sleep(1000); log('W-14 stop() with stuck request after 1s: resolved=', stopped, 'pendingRequests=', server.pendingRequests)
  // W-16: stop(true) で処理中の要求の signal は中止されるか
  await server.stop(true); await sleep(50); log('W-16 after stop(true):', ev.splice(0).join(' ; '), 'stopped=', stopped)
  s.destroy()
}
// F-28 / W-15 / W-28: keep-alive の接続で、stop() 中に次の要求
{
  let release; let gate = new Promise(r => release = r)
  let server = await serve({ port: 0, hostname: '127.0.0.1', async fetch(request) { let u = new URL(request.url); if (u.pathname === '/slow') await gate; return new Response('ok ' + u.pathname) } })
  let A = net.connect(server.port, '127.0.0.1'); let Aout = ''; let Aclosed = false; A.on('data', d => Aout += d); A.on('close', () => Aclosed = true)
  await new Promise(r => A.on('connect', r))
  A.write('GET /slow HTTP/1.1\r\nHost: h\r\n\r\n')
  let B = net.connect(server.port, '127.0.0.1'); let Bout = ''; let Bclosed = false; B.on('data', d => Bout += d); B.on('close', () => Bclosed = true)
  await new Promise(r => B.on('connect', r)); B.write('GET /fast HTTP/1.1\r\nHost: h\r\n\r\n'); await sleep(100)
  let stopped = false; server.stop().then(() => stopped = true); await sleep(100)
  log('W-28 idle keep-alive B closed by stop():', Bclosed)
  release(); await sleep(100)
  log('F-28 A after in-flight done: got', JSON.stringify(Aout.split('\r\n')[0]), 'closed=', Aclosed, 'stopped=', stopped, /connection: close/i.test(Aout) ? '(Connection: close sent)' : '(no Connection: close)')
  if (!Aclosed) { A.write('GET /again HTTP/1.1\r\nHost: h\r\n\r\n'); await sleep(200); log('W-15 new request on same conn during stop:', JSON.stringify(Aout.split('\r\n\r\n').slice(-1)[0]).slice(0, 40), 'closed=', Aclosed, 'stopped=', stopped) }
  // F-29 stop twice same promise
  let p1 = server.stop(), p2 = server.stop(); log('F-29 stop() twice returns same promise:', p1 === p2)
  await Promise.race([p1, sleep(500)]); A.destroy(); B.destroy()
  // F-30 after stop
  try { server.ref(); server.closeIdleConnections(); log('F-30 ref/closeIdle after stop: no throw') } catch (e) { log('F-30 throw', e.message) }
}
// W-27: ヘッダーを途中まで送った接続
{
  let server = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('ok') })
  let s = net.connect(server.port, '127.0.0.1'); await new Promise(r => s.on('connect', r)); s.write('GET / HTTP/1.1\r\nHost: h\r\nX-Partial: ')
  await sleep(50); let stopped = false; server.stop().then(() => stopped = true); await sleep(1500)
  log('W-27 partial headers conn, stop() resolved after 1.5s:', stopped, 'headersTimeout=', server.server.headersTimeout)
  await server.stop(true); s.destroy()
}
// P-07 / F-32: 処理関数が応答を返したが本文が流れている間の pendingRequests と stop()
{
  let server = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response(new ReadableStream({ async pull(c) { await sleep(300); c.enqueue(new TextEncoder().encode('x')); c.close() } })) })
  let r = raw(server.port, 'GET / HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n', { ms: 1000 })
  await sleep(100); log('F-32 pendingRequests while body streaming:', server.pendingRequests)
  let t0 = Date.now(); await server.stop(); log('P-07 stop() waited for body ms~', Date.now() - t0, first(await r))
}
// F-31 port in use; S-21 port NaN; F-27 protocol; F-80 bad tls; F-78 hostname
{
  let a = await serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('') })
  try { await serve({ port: a.port, hostname: '127.0.0.1', fetch: () => new Response('') }); log('F-31 no error') } catch (e) { log('F-31 port in use rejects:', e.code) }
  await a.stop()
  try { let b = await Promise.race([serve({ port: Number.parseInt('abc'), fetch: () => new Response('') }), sleep(500).then(() => 'pending')]); log('S-21 port NaN ->', b === 'pending' ? b : 'listening on ' + b.port); if (b !== 'pending') await b.stop() } catch (e) { log('S-21 port NaN: threw', e.code, String(e.message).slice(0, 60)) }
  for (let proto of ['ftp', 'HTTPS', 'javascript', ' https']) { let c = await serve({ port: 0, hostname: '127.0.0.1', protocol: proto, fetch: (rq) => new Response(rq.url) }); let rr = await raw(c.port, 'GET /p HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n'); log(`F-27 protocol ${JSON.stringify(proto)}:`, first(rr), errs.splice(0).join('|')); await c.stop() }
  try { let d = serve({ port: 0, fetch: () => new Response(''), tls: { key: 'bad', cert: 'bad' } }); log('F-80 bad tls: returned', typeof d?.then); await d } catch (e) { log('F-80 bad tls: threw synchronously or rejected:', e.code ?? e.message?.slice(0, 50)) }
  for (let h of ['0.0.0.0', '::', '[::1]']) { try { let e = await serve({ port: 0, hostname: h, fetch: () => new Response('') }); log(`F-78 hostname ${h}: hostname=${e.hostname} url=${e.url}`); await e.stop() } catch (er) { log('F-78', h, er.code) } }
}
// N-07 本文を読まずに応答 → keep-alive の次の要求
{
  let n = 0
  let server = await serve({ port: 0, hostname: '127.0.0.1', fetch: async (request) => { n++; return new Response('n=' + n + ' ' + request.method + ' ' + new URL(request.url).pathname) } })
  let r = await raw(server.port, 'POST /a HTTP/1.1\r\nHost: h\r\nContent-Length: 30\r\n\r\nGET /smuggled HTTP/1.1\r\nX: 1\r\n\r\nGET /b HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n', { ms: 800 })
  log('N-07 unread body then pipelined req:', JSON.stringify(r.out.split('\r\n\r\n').filter((x, i) => i % 2 === 1).join(' || ').slice(0, 120)))
  await server.stop(true)
}
process.exit(0)
