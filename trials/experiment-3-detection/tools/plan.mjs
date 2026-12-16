// 12 本の担当に、群の分からない名前を付ける
import fs from 'node:fs'; import { rng, shuffle } from './rng.mjs';
const all = []; for (const s of ['M', 'S']) for (const g of ['R', 'F', 'N']) for (const k of [1, 2]) all.push([s, g, k]);
const r = rng(20261703); const order = shuffle(all, r);
fs.writeFileSync('runs.tsv', '担当\t仕様\t群\t本\n' + order.map((x, i) => [`a${String(i + 1).padStart(2, '0')}`, ...x].join('\t')).join('\n') + '\n');
