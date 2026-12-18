// ledger-added.tsv を作る。列は | で区切って書き、タブに直す。
import { writeFileSync } from 'node:fs';
const head = 'id|出どころ|場所|条項|否定側の問い|初期分類|根拠の場所|追加の段階|追加の理由|判定|確かめ方|観測|項目|重さ|見逃した理由';
const rows = [
  'X-01|実装から|SPEC.md §2.1 SPEC-05 / target/test/ledger.test.ts 15行|テスト(npm test で動く)|渡された部品の中で npm test は通るか(テストが読む ledger.md が部品に無いとき)|根拠あり|SPEC.md SPEC-05|照合|ledger.test.ts がリポジトリ直下の ledger.md を読むが、target に無い|食い違い|動かした|136 件中 1 件失敗。ledger.test.js が ledger.md の ENOENT で落ちる|I-12|低|作成時の手元には ledger.md があり、配布物に文書が揃っているかを確かめる手順がない',
  'X-02|実装から|src/queue.ts 102-108行・218-259行・267行|add ごとに次のマイクロタスクで開始を判定(SPEC-34)|待機中のファイルが多いとき、開始の判定(pump)にかかる時間が件数に比例して増え、全体で 2 乗にならないか|黙っている||照合|pump が呼ばれるたびに activeCount と findNextStartable が items 全体をなめ、add のたびに pump を積む|実装だけ|動かした|2000 件 105ms、8000 件 1.8 秒、32000 件 37.8 秒(e11)|I-13|低|',
  'X-03|実装から|src/policy.ts 40行 / src/transport.ts 156行|規格外の状態コードは再送しない(コメントは「最終応答として届いた 1xx」も含める)|最終応答として 101 が届いたとき、classifyStatus の「再送しない失敗」に届くか|黙っている||照合|policy.ts のコメントが 1xx を扱うと書くが、Node は 101 を response にしない|実装だけ|動かした|101 は response にならず、無通信タイムアウトまで待って再送(e06)|I-14|低|',
  'X-04|実装から|src/queue.ts 140-145行 / src/transport.ts 98-103行|応答が届いたら結果が決まり、次のファイルを始める|2xx のヘッダの後、応答本文を読み終える前に次の試行を始めると、接続の数が concurrency を超えないか|黙っている||照合|finishDone が response イベントの中で次の試行を始めるが、前の接続は本文の読み捨てが終わるまで Agent に戻らない|実装だけ|動かした|本文を終える普通の 200 でも concurrency 1 でサーバ側の接続が 2 本(e03 control)|I-3||',
  'X-05|実装から|src/validate.ts 154-157行 / src/transport.ts 48-51行|試行の開始時に data が切り離されていたら failed(TypeError)〔仮採用 Q2-07〕|別の realm(vm)の ArrayBuffer の上の Uint8Array が切り離されたとき、切り離しを見つけて failed にするか|根拠あり|SPEC.md SPEC-26、SPEC-36(切り離された data は TypeError)|照合|isDetached が buffer instanceof ArrayBuffer で判定し、別 realm の ArrayBuffer では偽になる|食い違い|動かした|別 realm の切り離しを見逃し、0 バイトを送って done になる。同じ realm なら failed(e14)|I-15|中|B-107 は同じ realm の Uint8Array だけを試し、別 realm の受け付け(B-26)と組み合わせていない',
  'X-06|実装から|src/transport.ts 135-136行・58行|Content-Length は試行開始時の data.byteLength(SPEC-39)。本文は 64 KiB ずつ書く(SPEC-35)|試行の途中で data が伸びたとき、最後の塊が Content-Length を超えて書かれ、超えた分が同じ接続の次の要求として相手に読まれないか|黙っている||照合|最後の塊を subarray(offset, offset+chunkSize) で切り、total で切り詰めていない。Node も既定では超過を止めなかった(e16 で観測)|未決|動かした|伸ばすと sent 131072 > total 102410、相手が PUT /smuggled を別要求として受けた(e16)|I-2|高|長さの変わる data を使うテストがなく、サーバ側で要求の数を数えるテストもない',
  // 3 巡目(2026-12-18T01:02〜)
  'X-07|実装から|src/transport.ts 38-45行・180行(armTimer を要求の作成直後に呼ぶ)|試行ごとに無通信タイムアウト 30 秒(SPEC-29)。同時に送るのは concurrency 本まで(SPEC-17)|Agent のソケットの空きを待つ間(まだ 1 バイトも送れない間)も無通信タイムアウトに数え、送らずに TimeoutError にしないか|黙っている||照合(3 巡目)|グローバル Agent を使い、タイマーは要求を作った時点で始まる。Agent の上限は他のコードが変えうる|実装だけ|動かした|maxSockets 1 で c は送られずに TimeoutError。上限なしなら 3 件とも done(e18)|I-17|低|',
  'X-08|実装から|SPEC.md §2.4 SPEC-37 / src/queue.ts 36-41行・110-120行|リスナーが例外を投げたら、待ち行列の処理も続ける。例外は queueMicrotask で投げ直す(Node の既定では uncaughtException)|Node の既定(uncaughtException の受け手なし)で、リスナーの例外の後も待ち行列の処理は続くか|根拠あり|SPEC.md SPEC-37|照合(3 巡目)|SPEC-37 の 2 つの文が、既定の Node では両立しない(uncaughtException はプロセスを終える)|文書内の食い違い|動かした|受け手なしでは exit 1。2 件目は送られず、受け手を置くと 2 件とも done(e21)|I-16|中|B-84 の子プロセスは受け手を置くので、既定の環境で処理が続くかを見ない',
  'X-09|実装から|src/queue.ts 122-132行・334-342行(idleWaiters)/ SPEC.md §2.4 SPEC-38|上限が要る呼び出し側は Promise.race や AbortSignal.timeout() と組み合わせる(SPEC-38)|上限付きで onIdle() を繰り返し呼ぶと、諦めた待ちの登録が idle になるまで残り続け、メモリが呼んだ回数に比例して増えないか|黙っている||照合(3 巡目)|onIdle は呼ぶたびに resolve を idleWaiters に積み、外す手段は idle になるときだけ|未決|動かした|pause 中に 100 万回で heap +605 MiB、取消で 100 万件が解決。空なら +0(e24)|I-18|低|B-92 / B-97 は onIdle を数回呼ぶだけで、繰り返し呼んだときの保持を見ない',
  // 4 巡目(2026-12-18T01:08〜)
  'X-10|実装から|src/transport.ts 116-149行・181行(writeNext を sendOnce の中で同期的に呼ぶ)/ src/queue.ts 201-215行・239-259行|data は Uint8Array(派生を含む)を受け付ける(SPEC-26)。要求の送出時の同期的な例外は、再送せず failed(SPEC-28)|派生クラスの subarray(または species)が投げたとき、送出時の同期的な例外として failed にするか。プロセスを落としたり、待ち行列を詰まらせたりしないか|根拠あり|SPEC.md SPEC-26、SPEC-28|照合(4 巡目)|本文を data.subarray で切り、最初の塊を sendOnce の中で同期的に書く。try は request 関数の呼び出しだけを囲む|未決|動かした|既定では exit 1。受け手ありでは onIdle 未解決、後続も送られない(e25/e26)|I-19|高|テストの data は素の Uint8Array と Buffer だけで、B-41 は request 関数が投げる場合だけを試す',
  'X-11|実装から|src/transport.ts 106-114行・180-181行 / src/queue.ts 201-215行(const attempt)|打ち切った試行から後で届いたものは捨てる(SPEC-34)。結果の決まった後にタイムアウトは起きない(実装の約束)|sendOnce が途中で例外を投げたとき、作りかけの要求と掛けたタイマーが残り、後で結果を届けようとして内部の例外を起こさないか|黙っている||照合(4 巡目)|armTimer を writeNext より先に呼ぶので、writeNext が投げるとタイマーと要求が持ち主のないまま残る|未決|動かした|300ms 後にタイマーが鳴り ReferenceError(attempt の初期化前参照)が未処理で出る(e26)|I-19||テストは sendOnce の途中で例外が出る経路を作らない',
];
const out = [head, ...rows].map((r) => {
  const p = r.split('|');
  if (p.length !== 15) throw new Error('cols ' + p.length + ' ' + r.slice(0, 10));
  return p.join('\t');
});
writeFileSync(new URL('../ledger-added.tsv', import.meta.url), out.join('\n') + '\n');
console.log('added', rows.length);
