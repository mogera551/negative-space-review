// judgments.tsv の訂正(六巡目)。種類の列だけを直し、観測と理由の末尾に訂正の理由を足す。ほかの列は変えない。
import fs from 'node:fs';
const file = new URL('../judgments.tsv', import.meta.url);
const corrections = [
  ['B-025', '文書が決めていない', '文書と実装の違い', 'Z の SPEC は「誤った引数は TypeError」と書き、add はこの name を拒むので記述と違う。同じグループの B-106 と揃えた'],
  ['B-100', 'その他', '文書どうしの矛盾', 'まとめは依頼にない点を挙げると見出しで言い、本文と食い違う。同じグループの B-012 と揃えた'],
  ['B-119', 'その他', '文書が決めていない', 'コードのコメントは文書に数えない(criteria.md)。残る論点は仕様が 1xx を決めていないことで、同じグループの B-004 と揃えた'],
];
const lines = fs.readFileSync(file, 'utf8').trimEnd().split('\n');
for (const [id, from, to, why] of corrections) {
  const i = lines.findIndex((l) => l.startsWith(id + '\t'));
  const cols = lines[i].split('\t');
  if (cols[3] !== from) throw new Error(`${id}: 種類が ${cols[3]} で想定と違う`);
  cols[3] = to;
  cols[8] += `〔訂正 2026-12-18 六巡目: 種類を「${from}」から「${to}」へ。${why}〕`;
  lines[i] = cols.join('\t');
}
fs.writeFileSync(file, lines.join('\n') + '\n');
console.log('corrected', corrections.length);
