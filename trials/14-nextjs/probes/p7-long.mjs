// 長く待つ行: 出口があるかを 130 秒まで見る
import { get, p, rec, save, sleep } from './h.mjs'
const OUT = process.argv[2] || 'results/p7-prod.json'
const [a, b] = await Promise.all([
  get('/px/hang', { timeout: 130000 }),
  get('/api/p/never?k=w1', { timeout: 130000 }),
])
rec('W-19', { status: a.status, error: a.error, ms: a.ms })
rec('W-01', { status: b.status, error: b.error, ms: b.ms })
// W-07: 裏の再検証が止まったままになった項目は、70 秒後に再検証をやり直すか
{ const x = await p('tagged', { tag: 'w7b' }); await p('flag', { k: 'hang:w7b' }); await p('revalidateTag', { tag: 'w7b', profile: '"max"' }); await p('tagged', { tag: 'w7b' }); await sleep(300); await p('flag', { k: 'hang:w7b', v: 'off' })
  const seq = []; for (const t of [1, 30, 61, 70]) { await sleep(t * 1000 - (seq.length ? seq.at(-1).t * 1000 : 0)); const r = await p('tagged', { tag: 'w7b' }); seq.push({ t, n: r.v.n }) }
  rec('W-07 long', { first: x.v.n, seq, count: (await p('state')).counts['tagged:w7b'] }) }
save(OUT)
