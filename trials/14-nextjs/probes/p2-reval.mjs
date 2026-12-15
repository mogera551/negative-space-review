// 再検証(revalidateTag、updateTag、revalidatePath、refresh)とタグの行を動かす
import { get, p, act, rec, save, sleep, logMark, logsSince } from './h.mjs'
const OUT = process.argv[2] || 'results/p2-prod.json'
const T = (tag, label = '') => p('tagged', { tag, label })
const n = (r) => r?.v?.n
const RT = (tag, profile) => p('revalidateTag', profile === undefined ? { tag } : { tag, profile: typeof profile === 'string' ? profile : JSON.stringify(profile) })
// F-53/F-54 max
{ const a = await T('m53'); await RT('m53', 'max'); const b = await T('m53'); await sleep(300); const c = await T('m53'); rec('F-53/F-54', { a: n(a), b: n(b), c: n(c) }) }
// F-55 expire 0
{ const a = await T('e55'); await RT('e55', { expire: 0 }); const b = await T('e55'); rec('F-55', { a: n(a), b: n(b) }) }
// F-56 single arg
{ const a = await T('s56'); const r = await RT('s56'); const b = await T('s56'); rec('F-56', { r, a: n(a), b: n(b) }) }
// F-31 idempotent: same tag twice
{ const a = await p('taggedMany', { tags: JSON.stringify(['i31', 'i31']), label: 'i31' }); await RT('i31', { expire: 0 }); const b = await p('taggedMany', { tags: JSON.stringify(['i31', 'i31']), label: 'i31' }); rec('F-31', { a, b }) }
// F-51 case
{ const a = await T('posts51'); await RT('Posts51', { expire: 0 }); const b = await T('posts51'); rec('F-51', { a: n(a), b: n(b) }) }
// F-49 late tag
{ const a = await p('lateTag', { tag: 'l49' }); await RT('l49', { expire: 0 }); const b = await p('lateTag', { tag: 'l49' }); rec('F-49', { a, b }) }
// C-16 tag after return applied?
{ await RT('tar', { expire: 0 }); const b = await p('tagAfterReturn', { tag: 'tar' }); rec('C-16b', { b }) }
// lengths
const s256 = 'a'.repeat(256), s257 = 'b'.repeat(257)
{ const a = await T(s256); await RT(s256, { expire: 0 }); const b = await T(s256); rec('S-02', { a: n(a), b: n(b) }) }
{ const m = logMark(); const a = await T(s257); const r = await RT(s257, { expire: 0 }); const b = await T(s257); rec('F-46', { a: n(a), r, b: n(b) }) }
{ const pre = 'c'.repeat(256); const t1 = pre + 'X'; const a = await T(pre); await RT(t1, { expire: 0 }); const b = await T(pre); rec('N-26', { a: n(a), b: n(b) }) }
{ const t = 'あ'.repeat(200); const a = await T(t); await RT(t, { expire: 0 }); const b = await T(t); rec('S-05', { a, b: n(b) }) }
{ const a = await T('a6'); const b0 = await T('b6'); await RT('a6,b6', { expire: 0 }); const a2 = await T('a6'); const b2 = await T('b6'); const ab = await T('a6,b6'); await RT('a6,b6', { expire: 0 }); const ab2 = await T('a6,b6'); rec('S-06', { a: n(a), a2: n(a2), b: n(b0), b2: n(b2), ab: n(ab), ab2: n(ab2) }) }
{ const a = await T(''); const r = await RT('', { expire: 0 }); const b = await T(''); rec('S-01', { a, r, b: n(b) }) }
// 129 tags, 200 tags in two calls
{ const tags = Array.from({ length: 129 }, (_, i) => 't47-' + i); await p('taggedMany', { tags: JSON.stringify(tags), label: 'f47' }); await RT('t47-128', { expire: 0 }); const b = await p('taggedMany', { tags: JSON.stringify(tags), label: 'f47' }); await RT('t47-127', { expire: 0 }); const c = await p('taggedMany', { tags: JSON.stringify(tags), label: 'f47' }); rec('F-47', { after128: b, after127: c }) }
{ const a1 = Array.from({ length: 100 }, (_, i) => 'x48-' + i), b1 = Array.from({ length: 100 }, (_, i) => 'y48-' + i); await p('taggedTwo', { a: JSON.stringify(a1), b: JSON.stringify(b1), label: 'f48' }); await RT('y48-99', { expire: 0 }); const b = await p('taggedTwo', { a: JSON.stringify(a1), b: JSON.stringify(b1), label: 'f48' }); rec('F-48', { b }) }
// profiles
for (const [id, prof] of [['S-07a', { expire: -1 }], ['S-07b', { expire: 'NaN' }], ['S-08', { expire: 2 ** 31 }], ['S-09', {}], ['S-10', 'mx']]) {
  const tag = 'pr-' + id; const a = await T(tag); const r = await RT(tag, prof === 'mx' ? 'mx' : JSON.stringify(prof).replace('"NaN"', 'null')); const b = await T(tag); await sleep(300); const c = await T(tag)
  rec(id, { r, a: n(a), b: n(b), c: n(c) })
}
// W-06 background revalidation throws
{ const a = await T('w6'); await p('flag', { k: 'throw:w6' }); await RT('w6', 'max'); const b = await T('w6'); await sleep(300); const c = await T('w6'); await sleep(300); const d = await T('w6'); await p('flag', { k: 'throw:w6', v: 'off' }); await sleep(100); const e = await T('w6'); await sleep(300); const f = await T('w6'); rec('W-06', { a: n(a), b, c, d, e: n(e), f: n(f) }) }
// W-07 background revalidation hangs
{ const a = await T('w7'); await p('flag', { k: 'hang:w7' }); await RT('w7', 'max'); const b = await T('w7'); await sleep(300); const c = await T('w7'); await p('flag', { k: 'hang:w7', v: 'off' }); await sleep(300); const d = await T('w7'); await sleep(300); const e = await T('w7'); rec('W-07', { a: n(a), b: n(b), c: n(c), d: n(d), e: n(e), counts: (await p('state')).counts['tagged:w7'] }) }
// W-08 two concurrent after max
{ await T('w8'); await p('flag', { k: 'slow:w8', v: 300 }); await RT('w8', 'max'); const [x, y] = await Promise.all([T('w8'), T('w8')]); await sleep(600); const z = await T('w8'); await p('flag', { k: 'slow:w8', v: 'off' }); rec('W-08', { x: n(x), y: n(y), z: n(z), counts: (await p('state')).counts['tagged:w8'] }) }
// W-29 revalidate again while background in flight
{ await T('w29'); await p('flag', { k: 'slow:w29', v: 500 }); await RT('w29', 'max'); const x = await T('w29'); await sleep(100); await RT('w29', 'max'); await sleep(700); const y = await T('w29'); await sleep(800); const z = await T('w29'); await p('flag', { k: 'slow:w29', v: 'off' }); rec('W-29', { x: n(x), y: n(y), z: n(z), counts: (await p('state')).counts['tagged:w29'] }) }
// W-09 time-based (seconds profile: revalidate 1s)
{ const a = await p('lifeCustom', { label: 'w9', life: '"seconds"' }); await sleep(1500); const b = await p('lifeCustom', { label: 'w9', life: '"seconds"' }); await sleep(300); const c = await p('lifeCustom', { label: 'w9', life: '"seconds"' }); rec('W-09', { a: n(a), b: n(b), c: n(c) }) }
{ const L = JSON.stringify({ stale: 0, revalidate: 1, expire: 2 }); const a = await p('lifeCustom', { label: 'w10', life: L }); await sleep(2600); const b = await p('lifeCustom', { label: 'w10', life: L }); rec('W-10', { a: n(a), b: n(b) }) }
// updateTag / refresh in route handler
rec('F-64', await p('updateTagRH', { tag: 'x' }))
rec('F-87', await p('refreshRH'))
// actions
{ const a = await T('u67'); const r = await act('actUpdateTag', ['u67']); const b = await T('u67'); rec('F-67', { a: n(a), r: { status: r.status, hasPage: r.hasPage }, b: n(b) }) }
{ const r = await act('actUpdateTag', ['unrelated-tag']); rec('F-68', { status: r.status, hasPage: r.hasPage, len: r.len }) }
{ const r = await act('actNothing'); rec('F-68-control', { status: r.status, hasPage: r.hasPage, len: r.len }) }
{ const r = await act('actRevalidateMax', ['act-page']); rec('F-60', { status: r.status, hasPage: r.hasPage, len: r.len }) }
{ const r = await act('actRevalidateExpire0', ['act-page']); rec('F-60-control', { status: r.status, hasPage: r.hasPage }) }
{ const r = await act('actRevalidateMaxAndRefresh', ['act-page']); rec('N-08', { status: r.status, hasPage: r.hasPage }) }
{ const a = await T('act-other'); const r = await act('actRefresh'); const b = await T('act-other'); rec('F-88', { a: n(a), b: n(b), status: r.status, hasPage: r.hasPage }) }
{ const r = await act('actRefreshTwice'); rec('F-90', { status: r.status, hasPage: r.hasPage, text: r.text?.slice(0, 200) }) }
{ const a = await T('u72'); const r = await act('actUpdateThenThrow', ['u72']); const b = await T('u72'); rec('F-72', { a: n(a), b: n(b), status: r.status, hasPage: r.hasPage, text: r.text?.slice(0, 300) }) }
{ const m = logMark(); const a = await T('u66'); const r = await act('actAfterUpdateTag', ['u66']); await sleep(300); const b = await T('u66'); rec('F-66', { a: n(a), b: n(b), status: r.status, logs: logsSince(m).map((x) => x.m).filter((x) => x.startsWith('actAfter')) }) }
{ const r = await act('actUpdateInsideCached', ['u06']); rec('N-06', { status: r.status, text: r.text?.slice(0, 400) }) }
{ const r = await act('actSetCookieThenUpdate', ['act-page'], '/act', { Cookie: 'vc=old' }); const m = r.text?.match(/vc=([^<"\\]+)/); rec('V-01', { status: r.status, hasPage: r.hasPage, vcRendered: m?.[1], setCookie: r.headers?.['set-cookie'] }) }
{ const r = await act('actRedirectInTry'); rec('C-19', { status: r.status, text: r.text?.slice(0, 300), loc: r.headers?.location, xar: r.headers?.['x-action-redirect'] }) }
{ const r = await act('actThrow'); rec('F-95', { status: r.status, text: r.text?.slice(0, 500) }) }
{ const r = await act('actReturnClass'); rec('F-96a', { status: r.status, text: r.text?.slice(0, 400) }) }
{ const r = await act('actReturnFn'); rec('F-96b', { status: r.status, text: r.text?.slice(0, 400) }) }
{ const r = await act('actReturnMap'); rec('C-12', { status: r.status, text: r.text?.slice(0, 300) }) }
{ const r = await act('actArrow'); rec('F-93', { status: r.status, text: r.text?.slice(0, 200) }) }
{ const m = logMark(); const t0 = Date.now(); const r = await act('actAfter'); const t1 = Date.now(); await sleep(200); rec('W-26', { status: r.status, respDone: t1, logs: logsSince(m).map((x) => [x.m, x.t - t1]) }) }
save(OUT)
