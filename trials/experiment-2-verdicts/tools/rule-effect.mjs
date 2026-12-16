// 結果の後で決まった線引き(既定の期限がなく、利用者が中止の合図を渡したときだけ抜けられる待ちは「未決」)を、
// 当てはまる 3 行だけに当てると、一致の数がどう変わるかを数える。後付けの計算。
// 使い方: node tools/rule-effect.mjs(trials/experiment-2-verdicts で)
import fs from 'node:fs';
const rows = ['G-37', 'G-47', 'G-54'];
const rd = f => fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).map(l => l.split('\t'));
const key = Object.fromEntries(rd('key.tsv').slice(1).map(r => [r[0], r[4]]));
const load = fs_ => Object.fromEntries(fs_.flatMap(f => rd(`results/${f}.tsv`)).filter(r => /^[GJ]-\d/.test(r[0])).map(r => [r[0], r[1]]));
const arms = { 'Opus(1 段目)': load(['O1g', 'O1j']), 'Sonnet(1 段目)': load(['S1g', 'S1j']), 'Opus(2 段目)': load(['O2']), 'Sonnet(2 段目)': load(['S2']) };
const hit = v => ['未決', '食い違い', '文書内の食い違い'].includes(v);
const same = x => { let a = 0, h = 0; for (const k in key) { a += x[k] === key[k]; h += hit(x[k]) === hit(key[k]); } return [a, h]; };
const n = Object.keys(key).length;
console.log('元と比べた相手\t判定が同じ\t線引きの後\t当たりか否かが同じ\t線引きの後');
for (const [name, x] of Object.entries(arms)) {
  const [a, h] = same(x), y = { ...x }; for (const r of rows) y[r] = '未決';
  const [a2, h2] = same(y);
  console.log(`${name}\t${a}/${n}\t${a2}/${n}\t${h}/${n}\t${h2}/${n}`);
}
