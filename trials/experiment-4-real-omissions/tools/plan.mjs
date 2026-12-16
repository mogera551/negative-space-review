// 28 本の担当に、群の分からない名前を付ける。N は 2 本、R と F は 6 本
import fs from 'node:fs'; import { rng, shuffle } from './rng.mjs';
const all = []; for (const s of ['H', 'A']) for (const [g, n] of [['R', 6], ['F', 6], ['N', 2]]) for (let k = 1; k <= n; k++) all.push([s, g, k, g === 'N' ? k : k <= 3 ? 1 : 2]);
fs.writeFileSync('runs.tsv', '担当\t仕様\t群\t本\t組\n' + shuffle(all, rng(20261801)).map((x, i) => [`b${String(i + 1).padStart(2, '0')}`, ...x].join('\t')).join('\n') + '\n');
