// 中の項目の対照(F-14、S-10、F-81)。本番版で動かす
import { get, p, rec, save, sleep } from './h.mjs'
const OUT = process.argv[2] || 'results/p9-prod.json'
const n = (r) => r?.v?.n
// F-14: クラスのインスタンス 2 つ(alice、bob)で鍵が分かれるか、中身を読めるか。普通のオブジェクトが対照
rec('F-14 class', { a: await p('classA'), b: await p('classB') })
rec('F-14 plain', { a: await p('plainA'), b: await p('plainB') })
// S-10: 知らない profile の呼び出しが、同じ要求のほかの呼び出しを道連れにするか。単独の good が対照
{ const tags = { good: 's10-good', bad: 's10-bad', max: 's10-max' }
  const before = {}; for (const t of Object.values(tags)) before[t] = n(await p('tagged', { tag: t }))
  const r = await p('revalidatePair', tags)
  await sleep(300); const after1 = {}; for (const t of Object.values(tags)) after1[t] = n(await p('tagged', { tag: t }))
  await sleep(300); const after2 = {}; for (const t of Object.values(tags)) after2[t] = n(await p('tagged', { tag: t }))
  rec('S-10 pair', { r, before, after1, after2 }) }
{ const before = n(await p('tagged', { tag: 's10-alone' })); await p('revalidateTag', { tag: 's10-alone', profile: '{"expire":0}' }); const after = n(await p('tagged', { tag: 's10-alone' })); rec('S-10 alone', { before, after }) }
{ const before = n(await p('tagged', { tag: 's10-maxalone' })); await p('revalidateTag', { tag: 's10-maxalone', profile: 'max' }); await sleep(300); const a1 = n(await p('tagged', { tag: 's10-maxalone' })); await sleep(300); const a2 = n(await p('tagged', { tag: 's10-maxalone' })); rec('S-10 max alone', { before, a1, a2 }) }
// F-81: revalidatePath('/api/data') の後、何回目の要求で新しくなるか
{ const s = []; for (let i = 0; i < 2; i++) s.push((await get('/api/data')).json); await p('revalidatePath', { path: '/api/data' }); for (let i = 0; i < 4; i++) { s.push((await get('/api/data')).json); await sleep(500) } rec('F-81 seq', s) }
save(OUT)
