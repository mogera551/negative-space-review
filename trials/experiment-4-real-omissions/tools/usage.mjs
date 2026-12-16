// 使った量。使い方: node tools/usage.mjs <結果の json があるフォルダ>
import fs from 'node:fs'; import { tsv } from './rng.mjs';
const W = process.argv[2]; const runs = tsv(fs.readFileSync('runs.tsv', 'utf8')).slice(1);
const get = f => { const j = JSON.parse(fs.readFileSync(f, 'utf8')); const r = Array.isArray(j) ? j.find(x => x.type === 'result') : j; return r; };
console.log('担当\t仕様\t群\t本\t回\t秒\t出力\t入力(控えを含む)\t断られた道具'); const tot = {};
for (const [a, s, g, k, b] of runs) for (let i = 1; i <= 2; i++) { const f = `${W}/${a}-${i}.json`; if (!fs.existsSync(f)) continue; const r = get(f); const u = Object.values(r.modelUsage).reduce((p, m) => ({ o: p.o + m.outputTokens, i: p.i + m.inputTokens + m.cacheReadInputTokens + m.cacheCreationInputTokens }), { o: 0, i: 0 });
  console.log([a, s, g, k, i, Math.round(r.duration_ms / 1000), u.o, u.i, (r.permission_denials || []).length].join('\t')); (tot[s + g + b] ??= {})[a] = u.o; /* 続きの回の使用量は累計なので、最後の回の値を使う(2 回目の後に直した) */ }
console.log('\n仕様と群\t担当ごとの出力の累計\t平均'); for (const k in tot) { const v = Object.values(tot[k]); console.log(k + '\t' + JSON.stringify(tot[k]) + '\t' + Math.round(v.reduce((x, y) => x + y) / v.length)); }
