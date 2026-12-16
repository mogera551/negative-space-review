// 結果の後で決まった線引きを、当てはまるとした行だけに当てると、一致の数がどう変わるかを数える。後付けの計算。
// 元の判定と付け直した判定の両方を、線引きのとおりに置き換える。線引きが全員に守られた場合の数で、実際に守られるかは測っていない。
// 使い方: node tools/rule-effect.mjs(trials/experiment-2-verdicts で)
import fs from 'node:fs';
const first = { 'G-37': '未決', 'G-47': '未決', 'G-54': '未決' };
const all = { ...first, 'G-24': '実装だけ', 'G-29': '実装だけ', 'G-34': '実装だけ', 'G-10': '文書どおり', 'G-15': '未決',
  'G-01': '文書どおり', 'G-11': '文書どおり', 'G-12': '文書どおり', 'G-18': '食い違い', 'J-51': null, 'J-54': null, 'J-55': null }; // null は台帳の行にしない
const rd = f => fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).map(l => l.split('\t'));
const key = Object.fromEntries(rd('key.tsv').slice(1).map(r => [r[0], r[4]]));
const load = fs_ => Object.fromEntries(fs_.flatMap(f => rd(`results/${f}.tsv`)).filter(r => /^[GJ]-\d/.test(r[0])).map(r => [r[0], r[1]]));
const O1 = load(['O1g', 'O1j']), S1 = load(['S1g', 'S1j']), O2 = load(['O2']), S2 = load(['S2']);
const pairs = [['元と Opus(1 段目)', key, O1], ['元と Sonnet(1 段目)', key, S1], ['Opus と Sonnet(1 段目)', O1, S1], ['元と Opus(2 段目)', key, O2], ['元と Sonnet(2 段目)', key, S2], ['Opus と Sonnet(2 段目)', O2, S2]];
const hit = v => ['未決', '食い違い', '文書内の食い違い'].includes(v);
const count = (x, y, rule) => {
  let n = 0, a = 0, h = 0;
  for (const k in key) { if (rule[k] === null) continue; const p = rule[k] ?? x[k], q = rule[k] ?? y[k]; n++; a += p === q; h += hit(p) === hit(q); }
  return [`${a}/${n}`, `${h}/${n}`];
};
for (const [title, i] of [['判定が同じ', 0], ['当たりか否かが同じ', 1]]) {
  console.log(`${title}\t線引きの前\t1 つ目だけ(3 行)\t5 つすべて(15 行。うち 3 行は外す)`);
  for (const [name, x, y] of pairs) console.log([name, ...[{}, first, all].map(r => count(x, y, r)[i])].join('\t'));
  console.log('');
}
