// 三巡目で足す行を ledger-added.tsv の末尾に加える(既存の行は変えない)
import fs from 'node:fs';
const p = new URL('../ledger-added.tsv', import.meta.url);
const cur = fs.readFileSync(p, 'utf8');
if (cur.includes('\nX-05\t')) throw new Error('already added');
const rows = [
  ['X-05', '実装から', 'src/transport.ts:124-127', '2xx 以外は UploadHttpError(決着した後の応答本文)', '2xx 以外の応答本文が終わらず流れ続けるとき、failed の後も接続が本文を読み続けて残らないか', '黙っている', '-', '照合(三巡目)', '2xx 以外では response.resume() を呼んで決着するだけで、応答も要求も壊さない', '未決', '動かした', '503 の本文が流れ続けると、failed の後も接続 4 本が残り続けた。止まる本文なら約 1 秒で閉じた', 'I-15', '高', 'テストの 5xx は本文を最後まで返す'],
  ['X-06', '実装から', 'src/transport.ts:117-146 / src/queue.ts:196-209', '早い応答と送り直し', '本文を読まずに 503 を返すサーバーへ送ると、送り直すたびに接続が 1 本ずつ残らないか', '黙っている', '-', '照合(三巡目)', 'X-01 の後始末の欠けが、送り直しの回数だけ重なる作り', '未決', '動かした', '公開 API、retries 3 で 1 ファイルが failed になった後、接続 4 本が残った', 'I-1', '高', 'テストのサーバーは本文を読み切ってから応答する'],
  ['X-07', '実装から', 'src/transport.ts:117-123', '2xx の応答本文を読み終えたら done', '2xx の本文が Content-Length より短いまま閉じたとき、または chunked の終端がないまま閉じたとき、done にせず通信エラーにするか', '黙っている', '-', '照合(三巡目)', 'end と error だけを聞き、close は聞いていない', '実装だけ', '動かした', 'どちらも ECONNRESET の failed になった(retries 0)。done にはならない', '', '', ''],
  ['X-08', '実装から', 'src/transport.ts:117-123', '2xx の応答本文を読み終えたら done', 'HTTP/1.0 の長さのない応答(close で本文が終わる)を done にするか', '黙っている', '-', '照合(三巡目)', '応答本文の終わりを end で見ている', '実装だけ', '動かした', 'close で本文が終わり、done になった', '', '', ''],
];
for (const r of rows) { if (r.length !== 15) throw new Error('len ' + r[0]); if (r.some((c) => /[\t\n]/.test(c))) throw new Error('tab ' + r[0]); }
fs.writeFileSync(p, cur.replace(/\n*$/, '\n') + rows.map((r) => r.join('\t')).join('\n') + '\n');
console.log('appended', rows.length);
