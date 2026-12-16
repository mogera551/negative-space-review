// 仕様ごとに全員の指摘を混ぜて番号を付け替え、400 件ほどずつに分ける。使い方: node tools/pool.mjs results
import fs from 'node:fs'; import { rng, shuffle, tsv } from './rng.mjs';
const W = process.argv[2]; const runs = tsv(fs.readFileSync('runs.tsv', 'utf8')).slice(1); const T = tsv(fs.readFileSync('truth.tsv', 'utf8')).slice(1); let seed = 20261802;
for (const s of ['H', 'A']) { const rows = [];
  for (const [a, sp] of runs) if (sp === s) for (const r of tsv(fs.readFileSync(`${W}/${a}/findings.tsv`, 'utf8')).slice(1)) { if (r.length < 3) throw new Error(`${a}: ${r.join('|')}`); rows.push([a, r[0], r[1], r.slice(2).join(' ')]); }
  const p = shuffle(rows, rng(seed++)); const n = Math.max(1, Math.round(p.length / 400)); fs.mkdirSync('pool', { recursive: true });
  fs.writeFileSync(`pool/map-${s}.tsv`, '番号\t担当\t担当の番号\n' + p.map((x, i) => [i + 1, x[0], x[1]].join('\t')).join('\n') + '\n');
  const keys = '条項\t決まりの中身\t問い\n' + T.filter(x => x[1] === s).map(x => [x[0], x[6], x[5]].join('\t')).join('\n') + '\n';
  for (let c = 0; c < n; c++) { const d = `pool/${s}${c + 1}`; fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(`${d}/keys.tsv`, keys);
    fs.writeFileSync(`${d}/pool.tsv`, '番号\t場所\t指摘\n' + p.map((x, i) => [i + 1, x[2], x[3]]).filter((_, i) => i % n === c).map(x => x.join('\t')).join('\n') + '\n'); }
  console.log(s, rows.length, '分けた数', n, runs.filter(x => x[1] === s).map(([a, , g, k]) => `${g}${k}:${rows.filter(r => r[0] === a).length}`).sort().join(' ')); }
