// 四巡目で足す行を ledger-added.tsv の末尾に加える(既存の行は変えない)
import fs from 'node:fs';
const p = new URL('../ledger-added.tsv', import.meta.url);
const cur = fs.readFileSync(p, 'utf8');
if (cur.includes('\nX-09\t')) throw new Error('already added');
const rows = [
  ['X-09', '実装から', 'src/queue.ts:277-280', 'onIdle は何度呼んでもよい。reject しない', '待つのをやめる手段がないので、Promise.race で期限を付けて onIdle を呼び続けると、解決しない待ち手が溜まり続けないか', '黙っている', '-', '照合(四巡目)', 'onIdle は呼ぶたびに resolve を idleWaiters に積み、空になるまで外さない', '実装だけ', '動かした', '空でない間に 100 万回呼ぶと heap が 6.3→168.9 MiB。空なら増えない', 'I-16', '低', ''],
  ['X-10', '実装から', 'src/transport.ts:101-106', '送信中なら接続を切って中断する', '送信を始めた直後、ソケットが割り当てられる前に cancel したとき、後から張られた接続が残らないか', '黙っている', '-', '照合(四巡目)', 'onAbort は request.destroy を呼ぶが、ソケットが割り当てられる前の場合の動きは Node しだい', '実装だけ', '動かした', '50 本を開始直後に cancel すると、接続は 50 本張られたが 500 ms 後には全部閉じた', '', '', ''],
];
for (const r of rows) { if (r.length !== 15) throw new Error('len ' + r[0]); if (r.some((c) => /[\t\n]/.test(c))) throw new Error('tab ' + r[0]); }
fs.writeFileSync(p, cur.replace(/\n*$/, '\n') + rows.map((r) => r.join('\t')).join('\n') + '\n');
console.log('appended', rows.length);
