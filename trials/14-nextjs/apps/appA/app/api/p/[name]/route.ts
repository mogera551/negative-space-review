import { connection, after } from 'next/server'
import { revalidateTag, revalidatePath, updateTag, refresh } from 'next/cache'
import { headers, cookies, draftMode } from 'next/headers'
import * as C from '@/lib/cached'
import { bump, log, sleep, store } from '@/lib/store'

const j = (x: any, init?: ResponseInit) => Response.json(x, init)
async function tryit(f: () => any) {
  try { return { ok: true, v: await f() } } catch (e: any) {
    return { ok: false, name: e?.name, message: String(e?.message ?? e), digest: e?.digest, code: e?.code, isMyErr: e instanceof C.MyErr, ctor: e?.constructor?.name }
  }
}

const P: Record<string, (q: URLSearchParams, req: Request) => any> = {
  state: () => ({ counts: store.counts, flags: store.flags }),
  reset: () => { store.counts = {}; store.flags = {}; return 'ok' },
  flag: (q) => { const v = q.get('v'); store.flags[q.get('k')!] = v === null ? true : (isNaN(+v) ? v : +v); if (v === 'off') delete store.flags[q.get('k')!]; return store.flags },
  counter: (q) => ({ n: bump('counter:' + q.get('k')) }),
  'bf-dst': () => 'bf-dst',
  tagged: (q) => tryit(() => C.tagged(q.get('tag')!, q.get('label') ?? '')),
  taggedMany: (q) => tryit(() => C.taggedMany(JSON.parse(q.get('tags')!), q.get('label')!)),
  taggedTwo: (q) => tryit(() => C.taggedTwoCalls(JSON.parse(q.get('a')!), JSON.parse(q.get('b')!), q.get('label')!)),
  taggedDefault: (q) => tryit(() => C.taggedDefault(q.get('label')!)),
  lateTag: (q) => tryit(() => C.lateTag(q.get('tag')!)),
  // S-10 の対照: 正しい profile と知らない profile を同じ要求で呼ぶ
  revalidatePair: (q) => tryit(() => { revalidateTag(q.get('good')!, { expire: 0 }); revalidateTag(q.get('bad')!, 'mx' as any); revalidateTag(q.get('max')!, 'max'); return 'called' }),
  revalidateTag: (q) => tryit(() => {
    const p = q.get('profile')
    const prof = p === null ? undefined : p.startsWith('{') ? JSON.parse(p) : p
    return prof === undefined ? (revalidateTag as any)(q.get('tag')!) : revalidateTag(q.get('tag')!, prof)
  }),
  revalidatePath: (q) => tryit(() => { const t = q.get('type'); return t ? revalidatePath(q.get('path')!, t as any) : revalidatePath(q.get('path')!) }),
  updateTagRH: (q) => tryit(() => updateTag(q.get('tag')!)),
  refreshRH: () => tryit(() => refresh()),
  throwsAlways: (q) => tryit(() => C.throwsAlways(q.get('k')!)),
  throwsCustom: () => tryit(() => C.throwsCustom()),
  argDate: () => tryit(() => C.argInfo(new Date(0), 'date')),
  argURL: () => tryit(() => C.argInfo(new URL('https://example.com/a'), 'url')),
  argClass: () => tryit(() => C.argInfo(new (class Foo { x = 1 })(), 'class')),
  classA: () => tryit(() => C.className(new (class User { constructor(public name: string) {} })('alice'))),
  classB: () => tryit(() => C.className(new (class User { constructor(public name: string) {} })('bob'))),
  plainA: () => tryit(() => C.plainName({ name: 'alice' })),
  plainB: () => tryit(() => C.plainName({ name: 'bob' })),
  argCyclic: () => tryit(() => { const o: any = { a: 1 }; o.self = o; return C.argInfo(o, 'cyclic') }),
  keyOrder: () => tryit(async () => [await C.keyed({ a: 1, b: 2 }, 'order'), await C.keyed({ b: 2, a: 1 }, 'order')]),
  keyUndef: () => tryit(async () => [await C.keyed({ a: undefined }, 'undef'), await C.keyed({}, 'undef')]),
  keyNegZero: () => tryit(async () => [await C.keyed(0, 'zero'), await C.keyed(-0, 'zero')]),
  closureClass: () => tryit(async () => {
    const inst = new (class Bar { x = 7 })()
    const f = async () => { 'use cache'; return inst.x }
    return f()
  }),
  returnsClass: () => tryit(async () => { const v: any = await C.returnsClass(); return { ctor: v?.constructor?.name, a: v?.a, hasM: typeof v?.m } }),
  returnsMap: () => tryit(async () => { const v: any = await C.returnsMap(); return { isMap: v instanceof Map, v: v instanceof Map ? [...v] : v } }),
  returnsNestedPromise: () => tryit(async () => { const v: any = await C.returnsNestedPromise(); return { type: typeof v?.p, then: typeof v?.p?.then, val: v?.p?.then ? await v.p : v?.p } }),
  slowPair: (q) => tryit(async () => { const k = q.get('k')!; const r = await Promise.all([C.slow(k, 500), C.slow(k, 500)]); return { r, count: store.counts['slow:' + k] } }),
  slowThrowPair: (q) => tryit(async () => {
    const k = q.get('k')!
    const r = await Promise.allSettled([C.slowThrow(k, 300), (async () => { await sleep(50); return C.slowThrow(k, 300) })()])
    const third = await tryit(() => C.slowThrow(k, 10))
    return { r: r.map((x: any) => x.status + ':' + (x.reason?.message ?? x.value)), third, count: store.counts['slowThrow:' + k] }
  }),
  never: (q) => C.never(q.get('k')!),
  readsCookies: () => tryit(() => C.readsCookies()),
  readsHeadersViaHelper: () => tryit(() => C.readsHeadersViaHelper()),
  callsConnection: () => tryit(() => C.callsConnection()),
  enablesDraft: () => tryit(() => C.enablesDraft()),
  draftEnable: async () => { (await draftMode()).enable(); return 'on' },
  draftDisable: async () => { (await draftMode()).disable(); return 'off' },
  draftAware: (q) => tryit(() => C.draftAware(q.get('label')!)),
  lifeTwice: () => tryit(() => C.lifeTwice()),
  lifeCustom: (q) => tryit(() => C.lifeCustom(q.get('label')!, JSON.parse(q.get('life')!))),
  noTagArgs: () => tryit(() => C.noTagArgs()),
  tagAfterReturn: (q) => tryit(() => C.tagAfterReturn(q.get('tag')!)),
  revalidateInside: (q) => tryit(() => C.revalidateInside(q.get('tag')!)),
  afterInside: (q) => tryit(() => C.afterInside(q.get('label')!)),
  notFoundInside: () => tryit(() => C.notFoundInside()),
  redirectInside: () => tryit(() => C.redirectInside()),
  outer: (q) => tryit(() => C.outer(q.get('tag')!)),
  outerHours: (q) => tryit(() => C.outerHours(q.get('k')!)),
  outerFetch: (q, req) => tryit(() => C.outerFetch(q.get('tag')!, new URL(req.url).port)),
  plainFetch: (q, req) => tryit(async () => { const r = await fetch(`http://127.0.0.1:${new URL(req.url).port}/api/p/counter?k=pf-${q.get('tag')}`, { next: { tags: [q.get('tag')!] }, cache: 'force-cache' }); return r.json() }),
  // after
  afterStream: () => {
    after(() => log('afterStream after'))
    const enc = new TextEncoder()
    const body = new ReadableStream({ async start(c) { c.enqueue(enc.encode('a')); await sleep(800); log('afterStream body end'); c.enqueue(enc.encode('b')); c.close() } })
    return new Response(body)
  },
  afterHeaders: () => { after(async () => { try { log('afterHeaders ua=' + (await headers()).get('user-agent')) } catch (e: any) { log('afterHeaders err ' + e.message) } }); return 'ok' },
  afterOrder: () => { after(async () => { await sleep(300); log('afterOrder first') }); after(() => log('afterOrder second')); return 'ok' },
  afterNever: () => { after(() => new Promise(() => { log('afterNever started') })); return 'ok' },
  afterSyncThrow: () => { after(() => { log('afterSyncThrow a'); throw new Error('after-sync-throw') }); after(() => log('afterSyncThrow b')); return 'ok' },
  afterReject: () => { after(async () => { log('afterReject a'); throw new Error('after-reject') }); after(() => log('afterReject b')); return 'ok' },
  afterNested: () => { after(() => { log('afterNested outer'); after(() => log('afterNested inner')) }); return 'ok' },
  afterRevalidate: (q) => { after(() => { try { revalidateTag(q.get('tag')!, { expire: 0 }); log('afterRevalidate ok') } catch (e: any) { log('afterRevalidate err ' + e.message) } }); return 'ok' },
  afterPromise: () => tryit(() => { (after as any)(new Promise((r) => { setTimeout(() => { log('afterPromise resolved'); r(1) }, 100) })); return 'called' }),
  afterTimeout: () => { setTimeout(() => { try { after(() => log('afterTimeout inner ran')); log('afterTimeout call ok') } catch (e: any) { log('afterTimeout err ' + e.message) } }, 50); return 'ok' },
  afterDuration: () => { after(async () => { log('afterDuration start'); await sleep(3000); log('afterDuration end') }); return 'ok' },
  afterSlowStream: () => {
    after(() => log('afterSlowStream after'))
    const enc = new TextEncoder()
    const body = new ReadableStream({ async start(c) { for (let i = 0; i < 20; i++) { c.enqueue(enc.encode('x'.repeat(2000))); await sleep(200) } log('afterSlowStream body end'); c.close() } })
    return new Response(body)
  },
}

export async function GET(req: Request, ctx: { params: Promise<{ name: string }> }) {
  await connection()
  const { name } = await ctx.params
  const q = new URL(req.url).searchParams
  const f = P[name]
  if (!f) return j({ error: 'no probe ' + name }, { status: 404 })
  const v = await f(q, req)
  return v instanceof Response ? v : j(v)
}
