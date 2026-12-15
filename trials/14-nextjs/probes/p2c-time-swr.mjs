// W-09 の対照: revalidate を過ぎた後の最初の呼び出しが、古い値を返すか(SWR)、待って新しい値を返すか
import { p, rec, save, sleep } from './h.mjs'
const run = async (label, life, wait) => { const L = JSON.stringify(life); const a = await p('lifeCustom', { label, life: L }); await sleep(wait); const b = await p('lifeCustom', { label, life: L }); await sleep(400); const c = await p('lifeCustom', { label, life: L }); return { a: a.v.n, b: b.v.n, c: c.v.n, bAge: b.v.t - a.v.t } }
rec('W-09 r2 e600', await run('w9a', { revalidate: 2, expire: 600 }, 2600))
rec('W-09 r2 e600 stale60', await run('w9b', { stale: 60, revalidate: 2, expire: 600 }, 2600))
rec('W-09 r30? control no wait', await run('w9c', { revalidate: 30, expire: 600 }, 500))
rec('W-09 hours-like r=400', await run('w9d', { revalidate: 400, expire: 3600 }, 500))
save(process.argv[2] || 'results/p2c-prod.json')
