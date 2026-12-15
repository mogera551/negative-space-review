// use cache の行(F、S、N、C、W の一部)を動かす
import { get, p, rec, save, sleep, logMark, logsSince } from './h.mjs'
const OUT = process.argv[2] || 'results/p1-prod.json'
await p('reset')
rec('F-07', { a: await p('throwsAlways', { k: 'x' }), b: await p('throwsAlways', { k: 'x' }), state: (await p('state')).counts['throws:x'] })
rec('F-08/F-10', await p('throwsCustom'))
rec('F-12', await p('argDate'))
rec('F-13', await p('argURL'))
rec('F-14', await p('argClass'))
rec('S-33', await p('argCyclic'))
rec('F-04', await p('keyOrder'))
rec('S-30', await p('keyUndef'))
rec('S-31', await p('keyNegZero'))
rec('F-05', await p('closureClass'))
rec('F-15', await p('returnsClass'))
rec('F-16', await p('returnsMap'))
rec('C-21', await p('returnsNestedPromise'))
rec('W-04', await p('slowPair', { k: 'w4' }))
rec('W-05', await p('slowThrowPair', { k: 'w5' }))
rec('F-19', await p('readsCookies'))
rec('F-20', await p('readsHeadersViaHelper'))
rec('N-01', await p('callsConnection'))
rec('F-23', await p('enablesDraft'))
rec('F-30', { a: await p('lifeTwice'), b: (await sleep(2500), await p('lifeTwice')), c: (await sleep(500), await p('lifeTwice')) })
rec('F-44', await p('noTagArgs'))
{ const m = logMark(); const a = await p('tagAfterReturn', { tag: 'tar' }); await sleep(200); rec('C-16', { a, logs: logsSince(m).map((x) => x.m) }) }
rec('C-17', await p('revalidateInside', { tag: 'ri' }))
{ const m = logMark(); const a = await p('afterInside', { label: 'rh' }); const b = await p('afterInside', { label: 'rh' }); await sleep(300); rec('F-109', { a, b, logs: logsSince(m).map((x) => x.m) }) }
rec('N-16', { nf: await p('notFoundInside'), rd: await p('redirectInside') })
// nested tags
{ const a = await p('outer', { tag: 'v8' }); await p('revalidateTag', { tag: 'v8', profile: '{"expire":0}' }); const b = await p('outer', { tag: 'v8' }); rec('V-08', { a, b }) }
{ const a = await p('outerFetch', { tag: 'v7' }); await p('revalidateTag', { tag: 'v7', profile: '{"expire":0}' }); const b = await p('outerFetch', { tag: 'v7' }); await sleep(300); const c = await p('outerFetch', { tag: 'v7' }); rec('V-07', { a, b, c }) }
{ const a = await p('plainFetch', { tag: 'f62' }); const b = await p('plainFetch', { tag: 'f62' }); await p('revalidateTag', { tag: 'f62', profile: '{"expire":0}' }); const c = await p('plainFetch', { tag: 'f62' }); rec('F-62', { a, b, c }) }
// F-29 nested lifetimes: outer hours, inner seconds
{ const a = await p('outerHours', { k: 'f29' }); await sleep(3000); const b = await p('outerHours', { k: 'f29' }); await sleep(500); const c = await p('outerHours', { k: 'f29' }); rec('F-29', { a, b, c }) }
// F-27 default
{ const a = await p('taggedDefault', { label: 'f27' }); await sleep(1500); const b = await p('taggedDefault', { label: 'f27' }); rec('F-27', { a, b }) }
// numeric lifetimes
for (const [id, life] of [['S-26', { revalidate: 2 ** 31 }], ['S-27', { revalidate: 0 }], ['S-28', { revalidate: -1 }], ['S-26b', { revalidate: 2 ** 31, expire: 2 ** 31 }], ['S-26c', { stale: 2 ** 31 }]]) {
  const a = await p('lifeCustom', { label: id, life: JSON.stringify(life) }); await sleep(1200)
  const b = await p('lifeCustom', { label: id, life: JSON.stringify(life) }); await sleep(300)
  const c = await p('lifeCustom', { label: id, life: JSON.stringify(life) })
  rec(id, { a, b, c })
}
save(OUT)
