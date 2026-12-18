// ledger-added.tsv を作る
import fs from 'node:fs';
const head = 'id\t出どころ\t場所\t条項\t否定側の問い\t初期分類\t根拠の場所\t追加の段階\t追加の理由\t判定\t確かめ方\t観測\t項目\t重さ\t見逃した理由';
const rows = [
  ['X-01', '実装から', 'src/transport.ts:117-146', '応答で決着した後の要求の後始末', '本文を送り切る前に応答(2xx でも 4xx でも)が来たとき、要求を end も destroy もしないまま接続が残り続けないか', '黙っている', '-', '照合', 'writeNext は決着後に書くのをやめるが request.end() も destroy() も呼ばない。決着後は無通信タイムアウトも接続を壊さない作りに見えた', '未決', '動かした', '早い 403 の 20 本が 40 秒後も開いたまま。プロセスも終わらない', 'I-1', '高', 'テストのサーバーは本文を読み切ってから応答し、残る接続も数えない'],
  ['X-02', '実装から', 'src/queue.ts:186-195 / src/transport.ts:117-127', '同時に送るのは concurrency 本まで', '早い応答で枠を空けたとき、閉じていない接続を数えずに次を始め、実際の接続数が concurrency を超え続けないか', '根拠あり', 'SPEC.md 順番と同時送信数', '照合', '枠は transport の決着で空けるが、接続の後始末は待たない', '未決', '動かした', 'concurrency 1 で接続 20 本が開いたまま残った', 'I-1', '高', 'テストは同時の要求数だけを数え、開いた接続の数を数えない'],
  ['X-03', '実装から', 'src/transport.ts:117-128', '2xx 以外の応答は UploadHttpError。add したファイルには必ず done か failed', '101 Switching Protocols を受けたとき、response が出ず、done も failed も無通信タイムアウトも出ないまま止まらないか', '根拠あり', 'SPEC.md 送信(2xx を成功とする)/送り直しの表(その他の HTTP 状態)/queue.cancel(必ず done か failed)', '照合', 'transport は response と error しか聞かず、upgrade を扱わない', '食い違い', '動かした', '公開 API で 42 秒たっても done も failed も出ない。500 では即 failed', 'I-3', '高', 'テストは 1xx や 101 を返すサーバーを使わない'],
  ['X-04', '実装から', 'src/transport.ts:93-115', 'ソケットが 30 秒間無通信なら UploadTimeoutError', 'globalAgent のソケットが空くのを待つ間(maxSockets に達したとき)、無通信タイムアウトが効かずに止まらないか', '黙っている', '-', '照合', 'request.setTimeout はソケットが割り当てられてから効く。X-01 で残った接続が agent の枠を埋めうる', '未決', '動かした', 'maxSockets=2 で早い 403 を 2 本の後、3 本目は 4 秒後も未決着。対照は進んだ', 'I-1', '高', 'テストは globalAgent の設定を変えず、残る接続も作らない'],
];
for (const r of rows) { if (r.length !== 15) throw new Error('len ' + r[0]); if (r.some((c) => /[\t\n]/.test(c))) throw new Error('tab ' + r[0]); }
fs.writeFileSync(new URL('../ledger-added.tsv', import.meta.url), [head, ...rows.map((r) => r.join('\t'))].join('\n') + '\n');
console.log('added', rows.length);
