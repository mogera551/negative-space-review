// make-tsv.mjs の行の「確かめ方」と「観測と理由」を差し替える。使い方: node update-rows.mjs <json>
import fs from 'node:fs';
const file = new URL('make-tsv.mjs', import.meta.url);
let s = fs.readFileSync(file, 'utf8');
const updates = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const [id, how, reason] of updates) {
  const lines = s.split('\n');
  const i = lines.findIndex((l) => l.startsWith(`R('${id}',`));
  if (i < 0) throw new Error('not found ' + id);
  const parts = lines[i].match(/'((?:[^'\\]|\\.)*)'/g).map((x) => x.slice(1, -1));
  if (parts.length !== 9) throw new Error('parse ' + id + ' ' + parts.length);
  if (how) parts[7] = how;
  if (reason) parts[8] = reason;
  lines[i] = 'R(' + parts.map((p) => `'${p}'`).join(',') + '),';
  s = lines.join('\n');
}
fs.writeFileSync(file, s);
console.log('updated', updates.length);
