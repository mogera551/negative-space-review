// 持ち主が確かめた正解を固定する。外す 7 行は、拾った担当の確信が「低」の行(2026-12-17 に持ち主が決めた)
import fs from 'node:fs';
const all = JSON.parse(fs.readFileSync('truth/all.json', 'utf8')); const drop = ['H6', 'H13', 'H14', 'H18', 'H22', 'A12', 'A26'];
const keep = all.filter(x => x.sil !== '書いてある' && !drop.includes(x.id)); if (keep.length !== 44) throw new Error(keep.length);
fs.writeFileSync('truth.tsv', 'id\t仕様\t見つけた経緯\t直す前\t記録\t状況(問い)\t足された決まり\n' + keep.map(x => [x.id, x.s, x.who, x.sil === '黙っている' ? '黙っている' : '一部', x.rec, x.q, x.add].join('\t')).join('\n') + '\n'); console.log(keep.length);
