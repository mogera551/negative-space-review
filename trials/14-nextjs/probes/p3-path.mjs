// revalidatePath、ページ、Draft Mode、React.cache、layout、通すだけの値の行を動かす
import { get, p, act, rec, save, sleep } from './h.mjs'
const OUT = process.argv[2] || 'results/p3-prod.json'
const V = async (path) => { const r = await get(path); const m = r.text?.match(/id="v">([^<]*(?:<!-- -->[^<]*)*)</); return m ? m[1].replace(/<!-- -->/g, '') : `status=${r.status}` }
const twice = async (path) => { const a = await V(path); await sleep(400); const b = await V(path); return [a, b] }
const RP = (path, type) => p('revalidatePath', type ? { path, type } : { path })
// 最初に一通り読む(prerender の値が出る)
for (const x of ['/rp/a', '/rp/b', '/news', '/rwsrc', '/blog/x', '/blog/x/y', '/grp/g', '/docs/a/b']) rec('init ' + x, await twice(x))
rec('F-80 before', await twice('/news'))
{ await RP('/rp/a'); rec('V-05 /rp/a after RP(/rp/a)', await twice('/rp/a')); rec('V-05 /rp/b after RP(/rp/a)', await twice('/rp/b')) }
{ await RP('/blog/[slug]', 'page'); rec('F-75 /blog/x', await twice('/blog/x')); rec('F-75 /blog/x/y', await twice('/blog/x/y')) }
{ await RP('/blog/[slug]', 'layout'); rec('F-76 /blog/x', await twice('/blog/x')); rec('F-76 /blog/x/y', await twice('/blog/x/y')) }
{ const r = await RP('/blog/[slug]'); rec('F-73 result', r); rec('F-73 /blog/x', await twice('/blog/x')) }
{ const r = await RP('/blog/x', 'page'); rec('F-74 result', r); rec('F-74 /blog/x', await twice('/blog/x')) }
{ await RP('/rwsrc'); rec('F-78 /news after RP(/rwsrc)', await twice('/news')); await RP('/news'); rec('F-78 /news after RP(/news)', await twice('/news')) }
{ const r = await RP('/(main)/grp/[slug]', 'page'); rec('S-16', { r, v: await twice('/grp/g') }) }
{ const r = await RP('/docs/[...slug]', 'page'); rec('S-45', { r, v: await twice('/docs/a/b') }) }
{ const r = await RP('/news?x=1'); rec('S-11', { r, v: await twice('/news') }) }
{ const r = await RP('/news/'); rec('S-12', { r, v: await twice('/news') }) }
{ const r = await RP('/' + 'n'.repeat(1024)); rec('S-13', { r }) }
{ const r = await RP('news'); rec('S-14', { r, v: await twice('/news') }) }
{ const r = await RP('/blog/[slug]', 'Page'); rec('S-17', { r, v: await twice('/blog/x') }) }
{ const r = await RP('/does/not/exist'); rec('F-82', { r }) }
{ const a = await get('/api/data'); const b = await get('/api/data'); await RP('/api/data'); const c = await get('/api/data'); rec('F-81', { a: a.json, b: b.json, c: c.json }) }
{ await RP('/', 'layout'); rec('F-80 after', { news: await twice('/news'), rpb: await twice('/rp/b'), blog: await twice('/blog/x/y') }) }
// F-84 revalidatePath in action on current path
{ const r = await act('actRevalidatePath', ['/act']); rec('F-84', { status: r.status, hasPage: r.hasPage }) }
// F-25/F-26 stale time header on RSC request
{ const r = await get('/news', { headers: { RSC: '1' } }); rec('F-26', { status: r.status, stale: r.headers['x-nextjs-stale-time'], ct: r.headers['content-type'] }) }
{ const r = await get('/act', { headers: { RSC: '1' } }); rec('F-26b dynamic', { status: r.status, stale: r.headers['x-nextjs-stale-time'] }) }
// Draft mode
{
  const on = await get('/api/p/draftEnable'); const ck = (on.headers['set-cookie'] || '').split(';')[0]
  const a = await p('draftAware', { label: 'dm' }); const b = await p('draftAware', { label: 'dm' })
  const g = (await import('./h.mjs')).get
  const c = (await g('/api/p/draftAware?label=dm', { headers: { cookie: ck } })).json; const d = (await g('/api/p/draftAware?label=dm', { headers: { cookie: ck } })).json
  const e = await p('draftAware', { label: 'dm' })
  rec('F-22/N-13/V-09', { cookie: !!ck, normal1: a, normal2: b, draft1: c, draft2: d, normalAfter: e })
}
rec('F-24/N-02', { html: (await get('/rc')).text?.match(/id="child">[^<]*<\/span><span id="after">[^<]*/)?.[0] })
rec('F-38', { a: (await get('/lay')).text?.match(/LAY=(?:<!-- -->)?\d+|PG=(?:<!-- -->)?\d+/g), b: (await get('/lay')).text?.match(/LAY=(?:<!-- -->)?\d+|PG=(?:<!-- -->)?\d+/g) })
rec('N-03', { one: (await get('/nlay/1')).text?.match(/NLAY[^<]*(<!-- -->[^<]*)*/)?.[0], two: (await get('/nlay/2')).text?.match(/NLAY[^<]*(<!-- -->[^<]*)*/)?.[0], two2: (await get('/nlay/2')).text?.match(/NLAY[^<]*(<!-- -->[^<]*)*/)?.[0] })
for (const x of ['revalidate', 'update', 'refresh']) { const r = await get('/render-' + x); rec('render-' + x, { status: r.status, v: r.text?.match(/id="v">([^<]*(<!-- -->[^<]*)*)/)?.[1] }) }
{ const r = await get('/direct-action'); rec('C-13', { status: r.status, v: r.text?.match(/DIRECT[^<]*(<!-- -->[^<]*)*/)?.[0] }) }
{ const a = await get('/pass'); const b = await get('/pass'); const pick = (t) => t?.match(/CALL=[^<]*(<!-- -->[^<]*)*|KIDS=(<!-- -->)?[^<]*|K=(<!-- -->)?\d+/g); rec('N-17/N-18', { a: pick(a.text), b: pick(b.text), status: a.status }) }
{ const r = await get('/ldcc'); rec('F-152', { status: r.status, noindex: /noindex/.test(r.text || '') }) }
save(OUT)
