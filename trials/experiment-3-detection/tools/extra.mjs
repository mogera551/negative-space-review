// 後付けの計算: 1 回目だけの検出、ゆるい数え方、2 群の差の確かさ(Fisher の正確検定、両側)、台帳の行数
import fs from 'node:fs'; import { tsv } from './rng.mjs';
const rd = f => tsv(fs.readFileSync(f, 'utf8')).slice(1); const runs = rd('runs.tsv'); const sel = rd('selected-clauses.tsv'); const G = ['R', 'F', 'N'];
const n1 = Object.fromEntries(runs.map(([a]) => [a, rd(`results/snap/${a}-1/findings.tsv`).length]));
const cells = []; for (const s of ['M', 'S']) { const map = Object.fromEntries(rd(`pool/map-${s}.tsv`).map(([n, a, k]) => [n, { a, k: +k }])); const H = ['opus', 'sonnet'].map(j => rd(`judge/${s}-${j}/hits.tsv`));
  for (const c of sel.filter(c => c[1] === s && c[2] !== '独立した機能')) for (const [a, sp, g] of runs) if (sp === s) { const f = h => h.filter(x => x[0] === c[0] && x[2] === '検出' && map[x[1]].a === a).map(x => x[1]); const [o, n] = H.map(f); const both = o.filter(x => n.includes(x)); const any = H.flat().filter(x => x[0] === c[0] && map[x[1]].a === a);
    cells.push({ g, s, both: both.length > 0, first: both.some(x => map[x].k <= n1[a]), either: o.length + n.length > 0, loose: any.length > 0 }); } }
const P = (t, k) => console.log([t, ...G.map(g => { const c = cells.filter(x => x.g === g); return `${c.filter(x => x[k]).length}/${c.length}`; })].join('\t'));
console.log('7 種類\tR\tF\tN'); P('主な数え方(2 人とも検出)', 'both'); P('1 回目の指摘だけ', 'first'); P('どちらかが検出', 'either'); P('一部も含める', 'loose');
const lf = n => { let r = 0; for (let i = 2; i <= n; i++) r += Math.log(i); return r; }; const ch = (n, k) => lf(n) - lf(k) - lf(n - k);
const fisher = (a, n, b, m) => { const K = a + b, p = x => Math.exp(ch(n, x) + ch(m, K - x) - ch(n + m, K)); const p0 = p(a); let s = 0; for (let x = Math.max(0, K - m); x <= Math.min(n, K); x++) if (p(x) <= p0 * 1.0000001) s += p(x); return s.toFixed(3); };
const c = g => cells.filter(x => x.g === g && x.both).length;
console.log(`\n検出の差の p 値(28 回を独立とみなした甘い計算)\tN と F ${fisher(c('N'), 28, c('F'), 28)}\tN と R ${fisher(c('N'), 28, c('R'), 28)}\tF と R ${fisher(c('F'), 28, c('R'), 28)}`);
const q = {}; for (const s of ['M', 'S']) { const map = Object.fromEntries(rd(`pool/map-${s}.tsv`).map(([n, a]) => [n, a])); for (const [n, v] of rd(`judge/q${s}/quality.tsv`)) if (v === '書いてある') { const g = runs.find(r => r[0] === map[n])[2]; q[g] = (q[g] || 0) + 1; } }
console.log(`「書いてある」の差の p 値\tN と F ${fisher(q.N, 40, q.F, 40)}\tN と R ${fisher(q.N, 40, q.R, 40)}`);
console.log('\n手法の台帳\t行\t黙っている\t根拠あり\t指摘'); for (const [a, s, g, k] of runs) if (g === 'N') { const L = rd(`results/${a}/ledger.tsv`); const w = x => L.filter(r => (r[5] || '').trim().startsWith(x)).length; console.log([`${s}${k}`, L.length, w('黙っている'), w('根拠あり'), rd(`results/${a}/findings.tsv`).length].join('\t')); }
