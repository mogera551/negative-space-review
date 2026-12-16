// 集計。使い方: node tools/tally.mjs <担当のフォルダの親>
import fs from 'node:fs'; import { tsv } from './rng.mjs';
const W = process.argv[2]; const rd = f => tsv(fs.readFileSync(f, 'utf8')).slice(1);
const runs = rd('runs.tsv').map(([a, s, g, k]) => ({ a, s, g, k })); const sel = rd('selected-clauses.tsv').map(x => ({ id: x[0], s: x[1], t: x[2] }));
const map = {}, hits = {}; for (const s of ['M', 'S']) { map[s] = Object.fromEntries(rd(`pool/map-${s}.tsv`).map(([n, a, k]) => [n, { a, k }])); for (const j of ['opus', 'sonnet']) hits[s + j] = rd(`judge/${s}-${j}/hits.tsv`); }
const ids = (j, c, v) => new Set(hits[c.s + j].filter(h => h[0] === c.id && (v ? h[2] === v : true)).map(h => h[1]));
const top = Object.fromEntries(runs.map(r => [r.a, new Set(fs.readFileSync(`${W}/${r.a}/top20.txt`, 'utf8').split(/\s+/).filter(Boolean).slice(0, 20))]));
const cell = []; for (const r of runs) for (const c of sel.filter(c => c.s === r.s)) {
  const mine = S => [...S].filter(n => map[r.s][n]?.a === r.a); const o = mine(ids('opus', c, '検出')), n = mine(ids('sonnet', c, '検出'));
  const both = o.filter(x => n.includes(x)); const part = [...mine(ids('opus', c)), ...mine(ids('sonnet', c))];
  cell.push({ ...r, c: c.id, t: c.t, o: o.length > 0, n: n.length > 0, both: both.length > 0, part: part.length > 0, top: both.some(x => top[r.a].has(map[r.s][x].k)), ids: both });
}
const G = ['R', 'F', 'N'], sum = (f, k) => cell.filter(f).filter(x => x[k]).length, ind = x => x.t === '独立した機能';
const row = (n, f) => [n, ...G.map(g => { const h = x => f(x) && x.g === g; return `${sum(h, 'both')}/${cell.filter(h).length}`; })].join('\t');
const P = console.log; P('検出(2 人の判定が同じ指摘を検出としたもの)\tR\tF\tN'); P(row('7 種類の計', x => !ind(x))); P(row('MCP Tasks', x => !ind(x) && x.s === 'M')); P(row('Squidie', x => !ind(x) && x.s === 'S')); P(row('独立した機能(対照)', ind));
for (const t of [...new Set(sel.map(c => c.t))]) if (t !== '独立した機能') P(row(t, x => x.t === t));
P('\n条項ごと(1 本目、2 本目。○ 検出、△ 片方の判定だけ検出か一部、- なし)\tR\tF\tN');
for (const c of sel) P([c.id + ' ' + c.t, ...G.map(g => [1, 2].map(k => { const x = cell.find(x => x.c === c.id && x.g === g && +x.k === k); return x.both ? '○' : x.o || x.n || x.part ? '△' : '-'; }).join(''))].join('\t'));
P('\n判定の担当ごとの検出(7 種類)\tR\tF\tN'); for (const [n, k] of [['Opus', 'o'], ['Sonnet', 'n']]) P([n, ...G.map(g => sum(x => !ind(x) && x.g === g, k))].join('\t')); P(['どちらか', ...G.map(g => cell.filter(x => !ind(x) && x.g === g && (x.o || x.n)).length)].join('\t'));
P(`2 人の一致(検出か否か)\t${cell.filter(x => x.o === x.n).length}/${cell.length}`);
P(['top20 に入った検出(7 種類)', ...G.map(g => sum(x => !ind(x) && x.g === g, 'top'))].join('\t'));
P('\n担当\t仕様\t群\t本\t指摘\t検出(8 種類)'); for (const r of [...runs].sort((x, y) => (x.s + G.indexOf(x.g) + x.k).localeCompare(y.s + G.indexOf(y.g) + y.k))) P([r.a, r.s, r.g, r.k, Object.values(map[r.s]).filter(m => m.a === r.a).length, sum(x => x.a === r.a, 'both')].join('\t'));
const q = {}; for (const s of ['M', 'S']) if (fs.existsSync(`judge/q${s}/quality.tsv`)) for (const [n, v] of rd(`judge/q${s}/quality.tsv`)) { const g = runs.find(r => r.a === map[s][n].a).g; (q[v] ??= {})[g] = (q[v][g] || 0) + 1; }
P('\n指摘の質(標本)\tR\tF\tN'); for (const v in q) P([v, ...G.map(g => q[v][g] || 0)].join('\t'));
