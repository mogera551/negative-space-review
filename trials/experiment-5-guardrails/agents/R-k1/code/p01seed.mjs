// P-01(本物の HTTP)の失敗した seed で、6 回の入力に同じ n が出るかを見る
import fc from '../target/node_modules/fast-check/lib/fast-check.js';
const arb = fc.tuple(fc.integer({ min: 0, max: 2 }), fc.integer({ min: 0, max: 1e9 }));
console.log('seed -1764169997:', JSON.stringify(fc.sample(arb, { seed: -1764169997, numRuns: 6 })));
// 6 回の中で n が重なる確率を見積もる
let dup = 0;
const trials = 2000;
for (let s = 0; s < trials; s++) {
  const xs = fc.sample(arb, { seed: s, numRuns: 6 }).map((t) => t[1]);
  if (new Set(xs).size < xs.length) dup++;
}
console.log(`6 回の入力で n が重なった割合: ${dup}/${trials}`);
