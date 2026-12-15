// after と proxy の行を動かす
import http from 'node:http'
import { get, p, act, rec, save, sleep, logMark, logsSince, BASE } from './h.mjs'
const OUT = process.argv[2] || 'results/p4-prod.json'
const L = (m) => logsSince(m).map((x) => x.m)
const timed = async (path, opts) => { const m = logMark(); const r = await get(path, opts); const done = Date.now(); await sleep(opts?.wait ?? 400); return { status: r.status, ms: r.ms, logs: logsSince(m).map((x) => [x.m.slice(0, 160), x.t - done]) } }
// after
rec('F-99', await timed('/api/p/afterStream'))
rec('W-16', await timed('/afterpage', { wait: 600 }))
rec('F-101', await timed('/afterthrow'))
rec('F-104/N-12', await timed('/aftercookies'))
rec('N-12 next request', (await get('/aftercookies')).status)
rec('F-105', await timed('/api/p/afterHeaders', { headers: { 'user-agent': 'probe-ua' } }))
rec('F-110', await timed('/afterrc'))
rec('F-112', await timed('/api/p/afterOrder', { wait: 600 }))
rec('C-01', await timed('/api/p/afterSyncThrow'))
rec('C-02', await timed('/api/p/afterReject'))
rec('C-03', await timed('/api/p/afterNested'))
{ await p('tagged', { tag: 'c04' }); const a = await p('tagged', { tag: 'c04' }); const t = await timed('/api/p/afterRevalidate?tag=c04'); const b = await p('tagged', { tag: 'c04' }); rec('C-04', { a: a.v.n, t, b: b.v.n }) }
rec('S-44', await timed('/api/p/afterPromise', { wait: 400 }))
rec('F-106', await timed('/api/p/afterTimeout', { wait: 400 }))
rec('F-111', await timed('/afterduration', { wait: 3500 }))
rec('F-111b dynamic', await timed('/api/p/afterDuration', { wait: 3500 }))
{ const t = await timed('/api/p/afterNever', { wait: 300 }); const nxt = await get('/api/p/state'); rec('W-15', { t, next: nxt.status }) }
rec('F-109 page', await timed('/aftercached'))
rec('F-109 page again', await timed('/aftercached'))
// W-17 client disconnects mid-stream
{
  const m = logMark()
  await new Promise((res) => { const req = http.get(BASE + '/api/p/afterSlowStream', (r) => { r.once('data', () => { req.destroy(); res() }) }) ; req.on('error', () => res()) })
  await sleep(5000)
  rec('W-17', L(m))
}
// proxy
const px = async (path, opts) => { const m = logMark(); const r = await get(path, opts); await sleep(opts?.wait ?? 200); return { status: r.status, body: r.text?.slice(0, 200), hdr: { pxran: r.headers?.['x-px-ran'], loc: r.headers?.location, cfg: r.headers?.['x-cfg-header'], resp: r.headers?.['x-resp-only'], up: r.headers?.['x-upstream'], setcookie: r.headers?.['set-cookie'] }, error: r.error, ms: r.ms, logs: L(m).map((x) => x.slice(0, 160)) } }
rec('C-06', await px('/px/throw'))
rec('C-07', await px('/px/reject'))
rec('F-131a', await px('/px/string'))
rec('F-131b', await px('/px/object'))
rec('F-135', await px('/px/response'))
rec('F-132', await px('/px/rewrite-ext'))
rec('F-133', await px('/px/redirect-rel'))
rec('F-126/V-02/V-03/V-04', await px('/px/hdr', { headers: { cookie: 'a=1; c=3' } }))
rec('V-03/V-04 no header copy', await px('/px/hdr-nodelete', { headers: { cookie: 'a=1; c=3' } }))
rec('W-18', await px('/px/wait-never'))
rec('C-09', await px('/px/wait-reject'))
rec('C-10', await px('/px/wait-late', { wait: 400 }))
rec('F-140', await px('/px/wait-log', { wait: 800 }))
rec('W-19', await px('/px/hang', { timeout: 20000 }))
rec('F-108', await px('/px/after', { wait: 300 }))
rec('F-52', await px('/px/revalidate'))
rec('F-86', await px('/px/revalidatePath'))
rec('F-34 a', await px('/px/cachefn')); rec('F-34 b', await px('/px/cachefn'))
rec('N-04', await px('/cachepx'))
rec('F-33', await px('/px/cachetag'))
rec('N-05', await px('/px/serverfn'))
rec('F-145', [await px('/px/global'), await px('/px/global')])
rec('F-144', await px('/px/fs'))
rec('F-125', await px('/px/headers-seen', { headers: { rsc: '1', 'next-router-state-tree': 'x', 'next-router-prefetch': '1', 'x-custom': 'c' } }))
rec('F-129', await px('/px/undefined'))
rec('F-137', await px('/px/rw-to-bf'))
rec('F-136', await px('/cfg-redirect'))
rec('F-119', { a: await px('/m/a'), ac: await px('/m/a/c') })
rec('F-120', { about: await px('/about'), team: await px('/about/team') })
rec('F-121', await px('/public'))
rec('S-23', await px('/%61bout'))
rec('S-24', await px('/ABOUT'))
rec('S-23b', await px('/about%2F..%2Fnoproxy'))
rec('N-10', { with: await px('/pf/x', { headers: { 'next-router-prefetch': '1' } }), without: await px('/pf/x') })
{ const m = logMark(); const r = await act('actNothing', [], '/noproxy'); await sleep(200); rec('F-123/N-09', { status: r.status, logs: L(m) }) }
{ const m = logMark(); const r = await act('actHeaders', [], '/px/hdr'); await sleep(200); rec('V-02 action', { status: r.status, text: r.text?.slice(-120), logs: L(m) }) }
save(OUT)
