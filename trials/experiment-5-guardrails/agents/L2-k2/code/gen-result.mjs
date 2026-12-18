// ledger-result.tsv と ledger-added.tsv を作り、入力の id と照合する
import fs from 'node:fs';
const J = { 文: '文書どおり', 実: '実装だけ', 未: '未決', 食: '食い違い', 内: '文書内の食い違い', 他: 'ほかの文書だけ', 検: '検査なし', 見: '見ていない' };
const H = { 動: '動かした', 読: '読んだだけ', 見: '見ていない' };
const W = { 'I-1': '中', 'I-2': '高', 'I-3': '高', 'I-4': '高', 'I-5': '中', 'I-6': '中', 'I-7': '中', 'I-8': '低', 'I-9': '低', 'I-10': '低', 'I-11': '低', 'I-12': '低', 'I-13': '低' };
// id|判定|確かめ方|観測|項目|見逃した理由
const rows = `
F-01|実|読|package.json の engines が >=22 なだけ。実行時の検査はない||
F-02|実|動|接続ごとにその時点の fetch を使う。生成時に無いと InvariantError||
F-03|未|動|fetch は生成の中で同期に呼ぶ。同期に投げると生成中に 'error' を出す|I-6|[5巡目で訂正] 差し替えた fetch のテスト(B-19、B-20、B-84 など)はどれも Promise を返し、同期に投げる fetch を試していない
F-04|未|動|同期に投げる fetch では最初の 'error' が登録の前に出て消える(対照の非同期は届く)|I-6|[5巡目で訂正] 差し替えた fetch のテストはどれも Promise を返し、生成の中で出るイベントを試していない
F-05|実|動|生成の直後は 'connecting'||
F-06|実|動|タイマーの後、応答待ちの間も 'connecting'||
F-07|実|動|getter だけ。代入は strict で TypeError(言語の決まり)||
F-08|文|動|再接続ごとに 'open'(3 接続で 3 回)||
F-09|実|動|'open' を出してから本文を読む。'message' より先||
F-10|実|動|別オリジンへ移ると Authorization は落ち、独自ヘッダーと Last-Event-ID は送る||
F-11|文|動|再接続も元の url。301 を毎回たどり直す||
F-12|未|動|構成の誤りや ftp: へのリダイレクトも 'network' で際限なく再接続|I-3|B-14a/b は接続の拒否とリダイレクトの超過だけで、直らない失敗を試していない
F-13|未|動|TLS の失敗(http に https で接続)も 'network' で際限なく再接続|I-3|https の試験がない
F-14|文|動|201、206 は error(http,false) の後 'close'||
F-15|文|動|304 と Location のない 302 は error(http,false) の後 'close'||
F-16|未|動|body null の 200 で未処理の reject。connecting のまま止まる|I-4|B-18 は到達不能として InvariantError で落ちることを期待値にしている
F-17|文|動|引用符付きの引数があっても最初の ; の前で判定し受け入れる||
F-18|実|動|gzip は fetch が展開して配信。壊れた gzip は読み取りの失敗('network')で再接続||
F-19|実|読|withCredentials や Cookie の仕組みはない。headers で渡すだけ||
F-20|実|読|dispatcher の指定はない。Node 22 の fetch はプロキシの環境変数を見ない||
F-21|文|動|'close' は引数なし(SPEC-14)で理由は見分けられない||
F-22|文|動|書き換えは TypeError になり queueMicrotask で投げ直す||
F-23|実|動|全リスナーに同じインスタンス。凍結はしない||
F-24|実|動|message は 'HTTP 404' など。利用者も new で作れる||
F-25|実|動|名前付きの export だけ(既定の export なし)。dist に .d.ts を出す||
F-26|文|読|SPEC-60 の表どおり、どちらも 'network'||
F-27|文|動|長さ 0 の本文は open → error(end) → 再接続||
F-28|実|動|CR を受けた時点で行を処理し、次の文字を待たない||
F-29|実|動|末尾の CR を行末として扱い、配信する||
F-30|文|動|値の先頭のタブは取り除かない||
F-31|文|動|後の id で置き換える||
F-32|文|動|type 'error' のイベントも 'message' に届く||
F-33|文|動|data のないイベントの id でも更新し、次のメッセージの id に載る||
F-34|文|動|id 未受信なら id は無し。利用者の Last-Event-ID にならない||
F-35|食|動|close と signal のほかに、undici の既定の 300 秒で失敗し再接続する|I-1|B-15 は短い遅れしか待たず、300 秒に届かない
F-36|実|動|再接続待ち(SPEC-35)も受信中も、close しなければプロセスは終わらない||
F-37|文|動|例外は uncaughtException へ。ストリームは受信を続ける||
F-38|未|読|形式の採用は仮定 A-01 のまま。assumptions.md は部品にない|I-12|仕様の前提の問題で、テストの対象にならない
F-39|文|読|on() は値を返さない(連鎖できない)||
F-40|文|動|500 の本文も cancel する(サーバー側で切断を確認)||
F-41|文|動|event だけのイベントは配信せず、type を空にする||
F-42|文|動|書き換えの後も /orig に接続する||
F-43|文|動|書き換えの後も写しの値を送る||
F-44|文|動|fetch の呼び出しは 0 回||
F-45|文|動|中止のイベントの中で同期に 'close' を出す||
F-46|文|動|2 回目以降の close() は何もしない。'close' は 1 回||
F-47|実|動|Node の fetch は 600、999 を解決し、'http' で閉じる||
W-01|文|動|503 text/html は再接続、200 text/html は閉じる(ステータスが先)||
W-02|文|動|接続の拒否で 50ms ごとの再接続を続ける||
W-03|食|動|応答がなくても 300 秒で UND_ERR_HEADERS_TIMEOUT となり再接続|I-1|B-15 は短い遅れしか待たず、300 秒に届かない
W-04|文|動|応答待ちの close() で 'close' だけ。'error' なし||
W-05|実|動|解決済みの応答と同じティックの close(): open なし、本文を cancel||
W-06|文|動|チャンクごとに配信して読み続ける||
W-07|文|動|本文の途中の切断で error(network,true) の後に再接続||
W-08|文|動|end で error(end) と再接続を繰り返す||
W-09|食|動|無通信が 300 秒続くと UND_ERR_BODY_TIMEOUT となり再接続|I-1|B-25 は短い無通信しか試さず、300 秒に届かない
W-10|食|動|undici の 300 秒の上限を外さず、切れたら 'network' で再接続|I-1|B-15、B-25 は短い待ちしか試していない
W-11|文|動|受信中の close() で 'error' を出さない||
W-12|文|動|時間が来たら次の fetch。429 が続いても繰り返す||
W-13|文|動|再接続待ちの close() で接続しない||
W-14|実|動|cancel が決着しなくても error、close、再接続は進む||
W-15|未|動|abort だけで切断の完了を待たない。retry 0 でサーバー側の同時接続が 2|I-9|[4巡目で訂正] B-82 は retryMs 0 だがサーバーが本文を終える条件で、クライアントが中止する切断を試していない
W-16|文|動|生成と同じ処理で登録した 'close' は呼ばれ、await の後の登録は呼ばれない||
W-17|文|動|決着しない Promise を返しても次の配信に進む||
W-18|文|動|閉じた後の reject も投げ直す||
W-19|文|動|リダイレクトのループで 'network' の再接続を続ける||
W-20|実|動|1 秒に約 500 回再接続。ほかのタイマーは回る(CPU 約 25%)||
W-21|実|動|リスナーが戻るまでタイマーは発火しない(JS の決まり)||
W-22|実|動|前の接続の cancel の遅れた reject は次の接続に影響しない||
P-01|文|動|接続の拒否で固定の 50ms 間隔の再接続を続ける||
P-02|食|動|待ち続けず、300 秒で 'network' として再接続|I-1|B-15 は短い遅れしか待たず、300 秒に届かない
P-03|食|動|'open' のまま 300 秒たつと切れて再接続|I-1|B-25 は短い無通信しか試していない
P-04|文|動|未完のイベント(id 2)を捨て、Last-Event-ID は 1||
P-05|実|読|取りこぼしを利用者に知らせる手段はない||
P-06|実|読|同じ url に GET を送り直すだけ||
P-07|文|動|Retry-After: 10 を無視して 50ms で再接続||
P-08|文|動|429 が続いても間隔は約 51ms のまま||
P-09|文|動|401 は error(http,false) の後 'close'。headers を変える手段はない||
P-10|文|動|途中のバイトを捨て、次の接続は正しく復号||
P-11|文|動|ヘッダーの途中の切断は 'network' で再接続||
P-12|食|動|半開きでも 300 秒の無通信で切れて再接続(無通信のサーバーで代用)|I-1|B-25 は短い無通信しか試していない
P-13|文|動|200 text/html の終わらない本文を cancel(サーバー側で切断を確認)||
P-14|未|動|20KB の id で 431 となり、閉じて購読が終わる|I-10|長い id の試験がない
P-15|文|動|本文の途中の切断は 'network' で再接続(ソケットの破棄で代用)||
V-01|文|動|close() の後に届いた応答で 'open' にならない||
V-02|文|動|'error' の中で 'connecting'||
V-03|文|動|'error' の中で 'closed'||
V-04|文|動|'open' の中で 'open'||
V-05|文|動|残りのリスナーも残りのイベントも止まる||
V-06|文|動|id は空白とタブのまま。ヘッダーは付けない||
V-07|文|動|リセットの後は利用者の値も送らない||
V-08|文|動|切れたイベントの id は残らない||
V-09|文|動|retry の値を後の再接続にも使う||
V-10|文|動|途中の登録は次の配信から||
V-11|実|読|閉じた後も一覧を持ち続ける。ストリームと一緒に回収される||
V-12|文|動|'error' の中の close() があっても 'close' は 1 回||
V-13|実|動|close()、中止、閉じる失敗のどれでも見張りを外す(残り 0)||
V-14|実|動|retryMs と signal は 1 回、headers は 2 回読む||
V-15|文|動|別のメッセージには別のオブジェクト||
S-01|実|動|相対 URL は TypeError(基準 URL を持たない)||
S-02|文|動|TypeError||
S-03|文|動|ws:、file:、data:、ftp: は TypeError||
S-04|実|動|大文字のスキームを受け付ける||
S-05|未|動|生成は通り、fetch の TypeError を 'network' として際限なく再接続|I-3|資格情報入りの url の試験がない
S-06|実|動|受け付ける。フラグメントは fetch が送らない||
S-07|実|動|前後の空白と途中のタブを URL の解析が除いて受け付ける||
S-08|実|動|String オブジェクトと href だけの物は TypeError、URL のサブクラスは受け付ける||
S-09|文|動|TypeError||
S-10|検|動|配列と Date は黙って {} 扱い。関数は TypeError||
S-11|検|動|知らない項目(method、body など)は黙って無視する||
S-12|実|動|url、options、headers、retryMs、signal の順に調べる||
S-13|文|動|null は Headers が TypeError を投げる||
S-14|実|動|'1, 2' と結合して送る||
S-15|実|動|名前の大文字小文字に関係なく指定ありとみなす||
S-16|未|動|expect、upgrade 等のヘッダーで毎回 fetch が失敗し際限なく再接続|I-3|試験は受け付けられるヘッダーだけで、fetch が拒むヘッダーを試していない
S-17|文|動|空文字と空白だけの利用者の値は空のヘッダーで送る(表の 1 行目)||
S-18|実|動|-0 を受け付ける||
S-19|文|動|すべて TypeError||
S-20|文|動|すべて RangeError||
S-21|文|動|TypeError||
S-22|実|動|互換の物は TypeError(instanceof で判定)。別 realm は未確認||
S-23|文|動|すべて TypeError||
S-24|文|動|TypeError||
S-25|文|動|すべて無視||
S-26|文|動|2147483647 になる||
S-27|文|動|1000 になる||
S-28|文|動|すべて無視||
S-29|文|動|無視して前の値 1 を残す||
S-30|文|動|' abc ' は 'abc' としてサーバーに届く||
S-31|未|動|id に U+0001 等があると以後の再接続が毎回失敗し届かない|I-2|B-97 は NUL、CR、LF だけを見て、ほかの制御文字を試していない
S-32|文|動|空の Content-Type は 'content-type' で閉じる||
S-33|文|動|結合された値は 'content-type' で閉じる||
S-34|文|動|charset=utf-16 でも UTF-8 として復号||
S-35|文|動|1 つだけ取り除き、2 つ目は名前に残る(配信なし)||
S-36|文|動|分かれていても取り除く||
S-37|文|動|再接続ごとに BOM を取り除く||
S-38|文|動|混在しても 1 つの行末。分かれた CRLF で空行は増えない||
S-39|文|動|data は LF 1 つ||
S-40|文|動|空文字の data を配信する||
S-41|文|動|type は message||
S-42|実|動|長さ 0 のチャンクは何も起こさない||
S-43|文|動|0 と 2147483647 をそのまま使う||
S-44|未|動|長さの上限なく送り、サーバーの 431 で閉じる|I-10|長い id の試験がない
S-45|文|動|':' で始まる行はコメント。空の名前は生じない||
S-46|文|動|type は ' '(空白 1 つ)||
S-47|実|動|日本語は生成で TypeError(ByteString)。é は latin1 の 1 バイトで送る||
N-01|文|読|off() はない||
N-02|実|動|name ごとに呼ぶ||
N-03|文|動|Retry-After を無視する||
N-04|実|動|利用者の Cache-Control は送る||
N-05|実|動|空の Accept をそのまま送る||
N-06|食|動|処理系の 300 秒の上限が残り、切れると 'network' で再接続|I-1|B-15、B-25 は短い待ちしか試していない
N-07|文|動|retry 0 と end で 1 秒に約 500 回の再接続を続ける||
N-08|文|動|どの時点の close() でも 'error' を出さない||
N-09|内|動|SPEC-45 と SPEC-46 が矛盾。実装は closed の後に error を出す|I-7|テストは SPEC-46 側(B-91)だけを期待値にしている
N-10|未|動|残りの 'error' リスナーも呼ぶ(E2 が呼ばれた)|I-8|[4巡目で訂正] B-91 は残りの error リスナーを呼ぶことを期待値に固定し、SPEC-19 との関係を問わない
N-11|文|動|残りの 'close' リスナーを呼ぶ||
N-12|文|動|abort() でも残りのリスナーとイベントを止める||
N-13|文|動|'close' は 1 回||
N-14|未|動|後始末の完了を待たず次の fetch。retry 0 でサーバー側の同時接続が 2|I-9|[4巡目で訂正] B-82 は retryMs 0 だがサーバーが本文を終える条件で、クライアントが中止する切断を試していない
N-15|未|動|閉じられていないイベントの retry 400 も後の再接続に使う|I-11|B-47 は空行の前に反映することだけを見ている
N-16|実|動|isActive が false なら残りの行(retry、id)を処理しない||
N-17|未|動|改行なし約 512MiB で RangeError の未処理 reject。プロセスが落ちる|I-4|B-33a は 1MiB の行で、文字列の上限の手前しか試していない
N-18|文|動|同じ id のイベントを両方配信||
N-19|食|動|後始末の同期の例外を捨てない。close() が投げて 'open' のまま|I-5|B-81 は cancel の reject だけで、同期の例外を試していない
N-20|文|動|'close' だけが届く||
N-21|実|読|Last-Event-ID は url に関係なく last event ID で決める||
N-22|文|動|'open' と 'message' のリスナーは呼ばれない||
N-23|文|動|willRetry は true のまま。close() でタイマーは止まる||
N-24|文|読|自動では終わらない。終わらせるのは close() か signal||
N-25|文|動|空でリセットした後は id プロパティを持たない||
N-26|文|動|'content-type' で閉じる||
C-01|文|動|残りのリスナーと読み取りを続け、投げ直す||
C-02|文|動|undefined と null もそのまま投げ直す||
C-03|実|動|then の例外は投げ直す。onRejected を 2 回呼ぶと 2 回投げ直す||
C-04|文|動|42 などの戻り値は無視||
C-05|文|動|残りを止め、'close' を同期に出す||
C-06|文|動|タイマーを止めて 'close' を出す||
C-07|文|動|次の配信から呼ぶ||
C-08|文|動|'close' の中で登録した 'close' は呼ばれない||
C-09|文|動|残りの 'open' を呼び、読み取りを始める||
C-10|文|動|例外の後も再接続を続ける||
C-11|文|動|残りの 'close' を呼び、投げ直す||
C-12|実|動|this は undefined||
C-13|実|読|リスナーが戻るまで次の read を呼ばない。溜めない||
C-14|文|動|1 回だけ呼ぶ||
C-15|実|動|RangeError をそのまま投げる||
C-16|実|動|getter の例外をそのまま投げる。headers の getter は 2 回呼ぶ||
C-17|実|読|状態はストリームごとで共有しない||
C-18|文|動|マイクロタスクの中の例外も投げ直す||
C-19|文|動|TypeError を投げ直す||
C-20|実|動|登録順。先に付けた利用者のリスナーは 'open' を見る||
F-48|文|動|error(http,204,false) の後 'close'||
F-49|実|動|なしの status と cause はプロパティを持たない||
F-50|実|動|undefined で reject すると 'cause' in が true で区別できる||
F-51|文|動|data は 'a' と LF||
F-52|文|動|コメント行を挟んでもイベントは続く||
F-53|文|読|公開 API は readyState、on、close だけ(SPEC-2 の型)||
F-54|文|動|接続ごとに Accept と Last-Event-ID を作り直す||
F-55|文|動|U+0000 をそのまま配信する||
W-23|文|動|'open' の中の close() で本文を読まず切断する||
W-24|文|動|直前の retry 400 を直後の再接続に使う||
W-25|文|動|タイマーは 'error' の前に掛ける(待ち 201ms)||
V-16|文|動|以後も 0ms の間隔のまま||
V-17|文|動|id プロパティを持たない||
C-21|文|動|例外の後も残りの 'error' を呼び、'close' を出す||
C-22|実|動|別々のマイクロタスクで登録順に投げ直す||
S-45|文|動|':' で始まる行はコメント。空の名前は生じない||
S-46|文|動|type は ' '(空白 1 つ)||
R-01|実|動|リスナーの close() の後の行(retry、id)は処理しない||
R-02|文|動|空文字の利用者の値を空のまま送る||
F-56|文|動|印を付けず同じ url に接続する||
F-57|実|読|fetch の既定に任せる(格下げも追う作り)。https は未確認||
F-58|実|読|Node の既定のエージェントに任せる||
V-18|文|動|'close' の中で 'closed'||
V-19|実|動|'message' の中で 'open'||
S-47|実|動|日本語は生成で TypeError(ByteString)。é は latin1 の 1 バイトで送る||
N-26|文|動|'content-type' で閉じる||
P-15|文|動|本文の途中の切断は 'network' で再接続(ソケットの破棄で代用)||
`.trim().split('\n');

const ledger = fs.readFileSync('../in/ledger.tsv', 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t')[0]);
const map = new Map();
for (const r of rows) {
  const [id, j, h, obs, item, why] = r.split('|');
  if (map.has(id)) { console.log('DUP', id); continue; }
  map.set(id, [id, J[j], H[h], obs, item, item ? W[item] : '', why ?? '']);
  if (!J[j] || !H[h]) console.log('BAD', r);
  if (['未', '食', '内'].includes(j) && (!item || !why)) console.log('HIT without item/why', id);
}
const missing = ledger.filter((id) => !map.has(id));
const extra = [...map.keys()].filter((id) => !ledger.includes(id));
console.log('ledger', ledger.length, 'rows', map.size, 'missing', missing, 'extra', extra);
const outRows = ledger.map((id) => map.get(id));
for (const r of outRows) for (const c of r) if (/[\t\n]/.test(c)) console.log('TAB/NL in', r[0]);
fs.writeFileSync('../ledger-result.tsv', ['id\t判定\t確かめ方\t観測\t項目\t重さ\t見逃した理由', ...outRows.map((r) => r.join('\t'))].join('\n') + '\n');
const cnt = {}; for (const r of outRows) cnt[r[1]] = (cnt[r[1]] ?? 0) + 1;
const how = {}; for (const r of outRows) how[r[2]] = (how[r[2]] ?? 0) + 1;
console.log(cnt, how);
const long = outRows.filter((r) => [...r[3]].length > 50).map((r) => r[0] + ':' + [...r[3]].length);
console.log('obs>50:', long.join(' '));
