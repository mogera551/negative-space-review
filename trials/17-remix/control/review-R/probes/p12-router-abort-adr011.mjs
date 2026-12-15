// p12: 決定記録 011 の「ルーターが今すること」1〜3 を、router.fetch に直接 AbortSignal 付きの Request を渡して確かめる
import { createRouter } from 'remix/router'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
function trackedBody(tag, log) {
  return new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1)) }, cancel() { log.push(`${tag}: body cancelled`) } }, { highWaterMark: 0 })
}
async function run(label, setup, abortAfterMs) {
  let log = []
  let router = setup(log)
  let ac = new AbortController()
  let reason = new Error('client went away')
  if (abortAfterMs === 0) ac.abort(reason)
  else setTimeout(() => ac.abort(reason), abortAfterMs)
  let req = new Request('http://x.test/p', { signal: ac.signal })
  let t = Date.now()
  let outcome
  try {
    let res = await Promise.race([router.fetch(req), sleep(1000).then(() => 'TIMEOUT')])
    outcome = res === 'TIMEOUT' ? 'まだ決着しない(1 秒)' : `resolved ${res.status}`
  } catch (e) {
    outcome = `rejected ${e === reason ? '(abort reason そのもの)' : e?.message}`
  }
  await sleep(50)
  console.log(`${label}: ${outcome} after ~${Date.now() - t}ms | ${log.join('; ')}`)
}

// 1: 始まる前に中止済み
await run('1 事前に中止', (log) => { let r = createRouter(); r.get('/p', () => { log.push('handler ran'); return new Response('x') }); return r }, 0)
// 2: 非同期ミドルウェアの途中で中止 → 次(ハンドラー)を始めないか
await run('2 ミドルウェア中に中止', (log) => {
  let r = createRouter({ middleware: [async (c, next) => { await sleep(100); return next() }] })
  r.get('/p', () => { log.push('handler ran'); return new Response('x') }); return r
}, 20)
// 3a: 非同期ハンドラーが中止の後に本文つきの応答を返す
await run('3a 中止後に応答', (log) => { let r = createRouter(); r.get('/p', async () => { await sleep(100); return new Response(trackedBody('handler', log)) }); return r }, 20)
// 3b: 非同期ハンドラーが中止の後に自分の誤りで失敗する
await run('3b 中止後に自前の誤り', (log) => { let r = createRouter(); r.get('/p', async () => { await sleep(100); throw new Error('own error') }); return r }, 20)
// 3c: 同期ハンドラーは応答済み。その後のミドルウェアの後処理(非同期)の途中で中止し、ミドルウェアが別の応答を返す
await run('3c 後処理中に中止し、ミドルウェアが自前の応答を返す', (log) => {
  let r = createRouter({ middleware: [async (c, next) => { let res = await next(); await sleep(100); return new Response(trackedBody('mw-own', log)) }] })
  r.get('/p', () => new Response(trackedBody('handler', log))); return r
}, 20)
// 3d: ミドルウェアが next() の誤りを捕まえて、自前の応答を返す(中止の後)
await run('3d ミドルウェアが中止を捕まえて応答を返す', (log) => {
  let r = createRouter({ middleware: [async (c, next) => { try { return await next() } catch (e) { log.push('mw caught: ' + (e?.message)); return new Response(trackedBody('mw-catch', log)) } }] })
  r.get('/p', async () => { await sleep(100); return new Response('x') }); return r
}, 20)
// 4: 決着しないハンドラー → router.fetch は待ち続ける(011 に書かれたとおりか)
await run('4 決着しないハンドラー', (log) => { let r = createRouter(); r.get('/p', () => new Promise(() => {})); return r }, 20)
