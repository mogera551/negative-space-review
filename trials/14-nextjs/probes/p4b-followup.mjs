// p4 の続き: 対照と追加の確認
import { get, p, act, rec, save, sleep, logMark, logsSince } from './h.mjs'
const L = (m) => logsSince(m).map((x) => x.m.slice(0, 160))
const OUT = process.argv[2] || 'results/p4b-prod.json'
// F-100: 静的なページの after(next start のときに走るか)
{ const m = logMark(); await get('/afterstatic'); await get('/afterstatic'); await sleep(300); rec('F-100 runtime', L(m)) }
{ const m = logMark(); await get('/afterduration'); await sleep(300); rec('F-100 static route runtime', L(m)) }
// F-123/N-09
{ const m = logMark(); const r = await act('actNothing', [], '/noproxy'); await sleep(300); rec('F-123', { status: r.status, logs: L(m) }) }
// F-126 対照: NextResponse.next({ headers }) だけ
{ const h = await get('/px/hdr2'); rec('F-126 control', { resp: h.headers['x-resp-only'], page: h.text.match(/id="v">([^<]*)/)?.[1] }) }
{ const h = await get('/px/hdr-nodelete', { headers: { cookie: 'a=1; c=3' } }); rec('V-03/V-04 no header copy', { setcookie: h.headers['set-cookie'], page: h.text.match(/id="v">([^<]*)/)?.[1] }) }
// F-52/F-86 が効くか
{ const a = await p('tagged', { tag: 'px-t' }); await get('/px/revalidate'); const b = await p('tagged', { tag: 'px-t' }); await sleep(300); const c = await p('tagged', { tag: 'px-t' }); rec('F-52 effect', { a: a.v, b: b.v, c: c.v }) }
{ const V = async () => (await get('/rp/a')).text.match(/T=(?:<!-- -->)?(\d+)/)?.[1]; const a = await V(); await get('/px/revalidatePath'); const b = await V(); await sleep(500); const c = await V(); rec('F-86 effect', { a, b, c }) }
// F-120 対照: '/about/:path*' でなく '/about'
rec('F-120', { about: (await get('/about')).headers['x-px-ran'], team: (await get('/about/team')).headers['x-px-ran'] })
rec('F-121', { public: (await get('/public')).headers['x-px-ran'], publicx: (await get('/public/x')).headers['x-px-ran'] })
save(OUT)
