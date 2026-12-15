// F-47 の対照: 129 個目のタグ(捨てたと警告されるもの)で無効になるかを、無関係のタグと比べる
import { p, rec, save } from './h.mjs'
const RT = (tag) => p('revalidateTag', { tag, profile: '{"expire":0}' })
const run = async (label, tags, rt) => { await p('taggedMany', { tags: JSON.stringify(tags), label }); const a = await p('taggedMany', { tags: JSON.stringify(tags), label }); await RT(rt); const b = await p('taggedMany', { tags: JSON.stringify(tags), label }); return { before: a.v.n, after: b.v.n } }
const mk = (pre, n) => Array.from({ length: n }, (_, i) => pre + i)
rec('F-47-dropped-129th', await run('c1', mk('c1-', 129), 'c1-128'))
rec('F-47-unrelated', await run('c2', mk('c2-', 129), 'zz-unrelated'))
rec('F-47-130th', await run('c3', mk('c3-', 130), 'c3-129'))
rec('F-47-128-control', await run('c4', mk('c4-', 128), 'c4-127'))
rec('F-46-257-control', await run('c5', ['d'.repeat(257)], 'd'.repeat(257)))
rec('F-47-130-idx128', await run('c6', mk('c6-', 130), 'c6-128'))
save(process.argv[2] || 'results/p2b-prod.json')
