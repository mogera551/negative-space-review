// 決定記録 011 の中止の扱い
import { createRouter } from 'remix/router'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
async function settle(label, p, ms = 500) {
  let t = sleep(ms).then(() => 'PENDING after ' + ms + 'ms')
  let r = await Promise.race([p.then(v => 'RESOLVE ' + v?.status, e => `REJECT ${e?.name}:${e?.message}${e === globalThis.__reason ? ' (=== signal.reason)' : ''}`), t])
  console.log(label, '=>', r)
}
function mk(handler, middleware = []) { let r = createRouter({ middleware }); r.get('/', handler); return r }
// P-02 already aborted
{ let ran = 0; let ac = new AbortController(); ac.abort(); globalThis.__reason = ac.signal.reason; await settle('P-02 pre-aborted; middleware ran=' , mk(() => new Response('x'), [(c, n) => { ran++; return n() }]).fetch(new Request('http://x/', { signal: ac.signal }))); console.log('   middleware ran', ran) }
// F-75 reason w/o arg
{ let ac = new AbortController(); ac.abort(); console.log('F-75 reason:', ac.signal.reason?.name, ac.signal.reason instanceof DOMException) }
// W-01/F-76 handler observes signal and rejects with own error
{ let ac = new AbortController(); globalThis.__reason = ac.signal.reason
  let p = mk(async (c) => { await sleep(30); throw new Error('own error') }).fetch(new Request('http://x/', { signal: ac.signal }))
  setTimeout(() => { ac.abort(new Error('client gone')); globalThis.__reason = ac.signal.reason }, 5)
  let e = await p.catch(e => e); console.log('W-01/F-76 own error after abort =>', e.message, 'cause=', e.cause?.message, 'own error kept anywhere:', JSON.stringify(e).includes('own') || String(e.cause).includes('own')) }
// W-02 / C-22 never-settling handler after abort
{ let ac = new AbortController(); let p = mk(() => new Promise(() => {})).fetch(new Request('http://x/', { signal: ac.signal })); setTimeout(() => ac.abort(), 5); await settle('W-02 never-settling handler, aborted', p, 500) }
{ let ac = new AbortController(); let p = mk(() => new Response('h'), [() => new Promise(() => {})]).fetch(new Request('http://x/', { signal: ac.signal })); setTimeout(() => ac.abort(), 5); await settle('C-22 never-settling middleware, aborted', p, 500) }
// W-04 cancel() of late body rejects / never ends
for (let mode of ['reject', 'hang']) {
  let ac = new AbortController()
  let body = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1)) }, cancel() { return mode === 'reject' ? Promise.reject(new Error('cancel failed')) : new Promise(() => {}) } })
  let p = mk(async () => { await sleep(20); return new Response(body) }).fetch(new Request('http://x/', { signal: ac.signal })); setTimeout(() => ac.abort(), 5)
  await settle(`W-04 late body cancel ${mode}`, p, 300)
}
// W-05 / N-15 sync handler but signal already aborted at return
{ let ac = new AbortController(); let cancelled = false; let p = mk(() => { ac.abort(); return new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1)) }, cancel() { cancelled = true } })) }).fetch(new Request('http://x/', { signal: ac.signal })); await settle('W-05 sync handler aborts during run', p); await sleep(10); console.log('   N-15 body cancelled:', cancelled) }
// W-06 abort after next() call between middlewares
{ let ac = new AbortController(); let ran2 = false
  let p = mk(() => new Response('h'), [async (c, next) => { ac.abort(); try { return await next() } catch (e) { console.log('   W-06 next rejected with', e.name); throw e } }, (c, n) => { ran2 = true; return n() }]).fetch(new Request('http://x/', { signal: ac.signal }))
  await settle('W-06 abort before 2nd middleware', p); console.log('   2nd middleware ran:', ran2) }
// C-11 after abort, middleware catches next() rejection and returns own Response
{ let ac = new AbortController(); let cancelled = false
  let p = mk(async () => { await sleep(20); return new Response('h') }, [async (c, next) => { try { return await next() } catch { return new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1)) }, cancel() { cancelled = true } }), { status: 503 }) } }]).fetch(new Request('http://x/', { signal: ac.signal }))
  setTimeout(() => ac.abort(), 5); await settle('C-11 middleware recovers after abort', p); await sleep(10); console.log('   recovery body cancelled:', cancelled) }
// W-31 3 layers: cancel count
{ let ac = new AbortController(); let cancels = 0; let rejections = 0
  const mw = async (c, next) => { try { return await next() } catch (e) { rejections++; throw e } }
  let p = mk(async () => { await sleep(20); return new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1)) }, cancel() { cancels++ } })) }, [mw, mw, mw]).fetch(new Request('http://x/', { signal: ac.signal }))
  setTimeout(() => ac.abort(), 5); await settle('W-31 three layers', p); await sleep(10); console.log('   rejections seen by layers:', rejections, 'cancel calls:', cancels) }
// W-32 handler completes write after abort; middleware sees reject
{ let ac = new AbortController(); let committed = false; let mwSaw
  let p = mk(async () => { await sleep(20); committed = true; return new Response('ok') }, [async (c, next) => { try { let r = await next(); mwSaw = 'resolved'; return r } catch (e) { mwSaw = 'rejected -> would roll back'; throw e } }]).fetch(new Request('http://x/', { signal: ac.signal }))
  setTimeout(() => ac.abort(), 5); await settle('W-32 handler wrote then abort', p); console.log('   handler committed:', committed, ' middleware saw:', mwSaw) }
// F-65 like: middleware after (inner) sees... skip
process.exit(0)
