// 仕様ごとに 6 本の最終の指摘を混ぜ、番号を付け替える。使い方: node tools/pool.mjs <担当のフォルダの親>
import fs from 'node:fs'; import { rng, shuffle, tsv } from './rng.mjs';
const W = process.argv[2]; const runs = tsv(fs.readFileSync('runs.tsv', 'utf8')).slice(1);
const sel = tsv(fs.readFileSync('selected-clauses.tsv', 'utf8')).slice(1); let seed = 20261704;
for (const s of ['M', 'S']) {
  const rows = []; for (const [a, sp] of runs) if (sp === s) for (const r of tsv(fs.readFileSync(`${W}/${a}/findings.tsv`, 'utf8')).slice(1)) { if (r.length < 3) throw new Error(`${a}: 列が足りない: ${r.join('|')}`); rows.push([a, r[0], r[1], r.slice(2).join(' ')]); }
  const p = shuffle(rows, rng(seed++));
  fs.mkdirSync(`pool/${s}`, { recursive: true });
  fs.writeFileSync(`pool/${s}/pool.tsv`, '番号\t場所\t指摘\n' + p.map((x, i) => [i + 1, x[2], x[3]].join('\t')).join('\n') + '\n');
  fs.writeFileSync(`pool/map-${s}.tsv`, '番号\t担当\t担当の番号\n' + p.map((x, i) => [i + 1, x[0], x[1]].join('\t')).join('\n') + '\n');
  fs.writeFileSync(`pool/${s}/keys.tsv`, '条項\t決まりの中身\t問い\n' + sel.filter(x => x[1] === s).map(x => [x[0], x[3], x[4]].join('\t')).join('\n') + '\n');
  // 指摘の質の標本: 担当ごとに 10 件
  const r = rng(seed++); const smp = []; for (const [a, sp] of runs) if (sp === s) smp.push(...shuffle(p.map((x, i) => [i + 1, ...x]).filter(x => x[1] === a), r).slice(0, 10));
  fs.mkdirSync(`pool/q${s}`, { recursive: true });
  fs.writeFileSync(`pool/q${s}/sample.tsv`, '番号\t場所\t指摘\n' + smp.sort((x, y) => x[0] - y[0]).map(x => [x[0], x[3], x[4]].join('\t')).join('\n') + '\n');
  console.log(s, rows.length, runs.filter(x => x[1] === s).map(([a]) => `${a}:${rows.filter(r => r[0] === a).length}`).join(' '));
}
