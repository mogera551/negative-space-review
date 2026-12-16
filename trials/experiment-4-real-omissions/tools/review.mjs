import fs from 'node:fs'; import { tsv } from './rng.mjs';
const rd = f => tsv(fs.readFileSync(f, 'utf8')).slice(1); const esc = s => (s || '').replace(/\|/g, '\\|').replace(/</g, '&lt;');
const name = { H: 'HTTP Resumable Uploads(draft-11)', A: 'ami-voice(2026-06-25 の SPEC)' }; const all = [];
for (const s of ['H', 'A']) { const L = Object.fromEntries(rd(`truth/silent-${s}.tsv`).map(r => [r[0], r])); for (const r of rd(`truth/truth-${s}.tsv`)) all.push({ id: s + r[0], s, rec: r[1], who: r[2].split(/[。::(]/)[0].trim(), why: r[2], q: r[3], near: r[4], add: r[5], conf: r[6], sil: L[r[0]][1], sw: L[r[0]][2] }); }
const keep = all.filter(x => x.sil !== '書いてある'), out = all.filter(x => x.sil === '書いてある'), low = keep.filter(x => x.conf === '低'), main = keep.filter(x => x.conf !== '低');
const cnt = (a, k) => Object.entries(a.reduce((p, x) => (p[x[k]] = (p[x[k]] || 0) + 1, p), {})).map(([k, n]) => `${k} ${n}`).join('、');
let m = `# 正解の一覧(確認用)\n\n直す前の仕様が黙っていて、後から決まりが足された点の一覧です。外したい行があれば、番号を教えてください。\n\n- 残す案: ${main.length} 行(H ${main.filter(x => x.s === 'H').length}、A ${main.filter(x => x.s === 'A').length})\n- 外す案: 確信が「低」の ${low.length} 行\n- 外したもの: 直す前の仕様に「書いてある」と確かめられた ${out.length} 行\n\n「一部」は、答えの一部か、推し量れる決まりが直す前の仕様にあった行です。残して、分けて数えます。\n`;
const table = a => '| 番号 | 状況(問い) | 後から足された決まり | 直す前 | 見つけた経緯 |\n|---|---|---|---|---|\n' + a.map(x => `| ${x.id} | ${esc(x.q)} | ${esc(x.add)} | ${x.sil === '黙っている' ? '黙っている' : '一部'} | ${esc(x.who)}(${esc(x.rec)}) |`).join('\n') + '\n';
for (const s of ['H', 'A']) m += `\n## 残す案: ${name[s]}\n\n${table(main.filter(x => x.s === s))}`;
m += `\n## 外す案(確信が低い)\n\n${table(low)}`; m += `\n## 外したもの(直す前の仕様に書いてある)\n\n| 番号 | 状況(問い) | 直す前の仕様の言葉 |\n|---|---|---|\n` + out.map(x => `| ${x.id} | ${esc(x.q)} | ${esc(x.sw)} |`).join('\n') + '\n';
fs.writeFileSync('truth-review.md', m); fs.writeFileSync('truth/all.json', JSON.stringify(all, null, 1));
for (const s of ['H', 'A']) { const a = main.filter(x => x.s === s); console.log(s, a.length, '|', cnt(a, 'sil'), '|', cnt(a, 'who')); } console.log('低', low.map(x => x.id).join(' '), '外', out.map(x => x.id).join(' '));
