// ledger-result.tsv と ledger-added.tsv を作る。固定した台帳の id と突き合わせ、漏れと余りを確かめる。
import fs from 'node:fs';
const base = 'D:/tmp/gm/L2-k1';
const D = '文書どおり', J = '実装だけ', U = '未決', X = '食い違い', N = '文書内の食い違い', K = '検査なし';
const RUN = '動かした', READ = '読んだだけ';
// id | 判定 | 確かめ方 | 観測 | 項目 | 重さ | 見逃した理由
const rows = `
F-01|${K}|${RUN}|timeout・headers を渡しても例外なく無視、送るヘッダーは不変|||
F-02|${D}|${READ}|公開 API は固定(SPEC-05)。ヘッダーを足す口はない|||
F-03|${U}|${RUN}|user:secret@ を受け付け Authorization: Basic を付けて送った|I-8|中|本物のサーバーのテストは endpoint にユーザー情報を含めない
F-04|${J}|${RUN}|103 の後の 404 で failed(HTTP 404)。Node が 1xx を読み飛ばす|||
F-05|${U}|${RUN}|103 だけ受け取り切断 → ECONNRESET で送り直し、failed|I-4|中|1xx は Node が読み飛ばす前提で、1xx の後の切断を試していない
F-06|${D}|${READ}|待ち時間は SPEC-33 の式だけ。Retry-After は読まない|||
F-07|${D}|${RUN}|304・307 とも 1 回で failed、Location は追わない|||
F-08|${D}|${READ}|本文は読み捨て、状態コードだけで決める|||
F-09|${D}|${RUN}|本文を受け取る前に返した 200 で done|||
F-10|${N}|${RUN}|サーバー受信 0、送出 320KiB の時点で sent=total(32MiB)を出した|I-5|中|早い 2xx のテストは本文が小さく、送り切った後に応答している
F-11|${J}|${READ}|TLS のエラーも 'error' として送り直す(コメント B-32)|||
F-12|${D}|${READ}|名前解決の失敗も 'error' で送り直す(外部へ問い合わせるため動かさず)|||
F-13|${J}|${READ}|agent:false。環境変数のプロキシは使わない(Node 22 の決まり)|||
F-14|${J}|${READ}|sent は平文のチャンクの長さで数える|||
F-15|${J}|${RUN}|端数を送り出した後の時間切れ: sent=total を出してから failed|||
F-16|${U}|${RUN}|0 バイトの送り直しで {0,0} が試行ごとに出て計 2 回|I-10|低|0 バイトのテストは送り直しのない場合だけ
F-17|${D}|${READ}|欄は id・sent・total だけ|||
F-18|${D}|${RUN}|一時停止中の cancel で枠は空くが次は始まらない|||
F-19|${D}|${RUN}|一時停止中も時計は進み、満了で resume 待ちになる|||
F-20|${D}|${RUN}|resume の時点で未満了の再送待ちは満了まで待った|||
F-21|${D}|${READ}|一時停止中でも結果は done / failed として配る|||
F-22|${U}|${RUN}|停止中・再送待ちだけの状態は S1〜S5 のどれでもない(onIdle 保留)|I-11|低|セルの数え上げは表にあるセルだけを数え、表の外の状態を探さない
F-23|${N}|${RUN}|同じ name 2 件・concurrency 2 で送信中 1。min(2,2)=2 と合わない|I-7|中|PQ-21 のテストは uniqueNames で同じ name を作らない
F-24|${N}|${RUN}|同じ name の前が done の後、その name の試行が 1→2 に増える|I-7|中|INV-08 のテストは uniqueNames で同じ name を作らない
F-25|${J}|${READ}|文字列の完全一致で比べる(大小・正規化を区別)|||
F-26|${D}|${RUN}|前を取消→後ろが即開始。前が 404 で failed→次が開始|||
F-27|${J}|${READ}|戻り値は undefined(型は void)|||
F-28|${J}|${READ}|戻り値は undefined(型は void)|||
F-29|${J}|${READ}|余分な引数は JS の決まりで無視|||
F-30|${J}|${RUN}|取り出した add は TypeError(#endpointBase を読めない)で即失敗|||
F-31|${J}|${READ}|呼ぶたびに別の Promise を返す|||
F-32|${J}|${READ}|progress はまとめず、積んだものをすべて配る|||
F-33|${D}|${READ}|公開 API に close / destroy はない(SPEC-05・第 2 節)|||
F-34|${J}|${RUN}|時計と接続を unref しない。再送待ちが終わるまでプロセスが残る|||
F-35|${D}|${RUN}|failed の error.code = ECONNREFUSED を読めた|||
F-36|${J}|${RUN}|message は「timed out after N ms of inactivity」、cause なし|||
F-37|${J}|${READ}|options・イベント・UploadQueue など 8 つの型を公開|||
F-38|${D}|${READ}|エラーの型は公開せず、name と cause.status で見分ける|||
F-39|${J}|${READ}|package.json の engines は >=22。実行時の版の検査はない|||
F-40|${D}|${RUN}|name 'd/x y?#%' を /d/x%20y%3F%23%25 に符号化して送った|||
F-41|${D}|${RUN}|add していない待ち行列の onIdle はすぐ解決|||
F-42|${D}|${READ}|後回しの判定は待ち行列の中の #active だけを見る|||
F-43|${D}|${READ}|failed には最後の試行の error だけを渡す|||
F-44|${D}|${RUN}|undefined・'boom' で失敗 → Error に包み cause に元の値|||
F-45|${D}|${READ}|一時停止中でも最後が終われば #flush で解決|||
F-46|${D}|${READ}|pause は印を立てるだけ。resume 1 回で再開|||
F-47|${D}|${RUN}|停止中に満了した項目を取消: 枠は空くが次は始まらない|||
F-48|${D}|${READ}|終わる順は試行の結果の順で、保証しない|||
F-49|${D}|${RUN}|停止中の時間切れ→再送待ち→満了後も resume まで送らない|||
F-50|${D}|${RUN}|200 の後、本文の途中で切断しても done|||
F-51|${D}|${READ}|未配信のイベントがあれば空としない(#idle)|||
F-52|${D}|${READ}|resends は項目ごとに数える|||
W-01|${D}|${RUN}|接続後に本文を送り、200 で done|||
W-02|${D}|${RUN}|接続拒否で retries+1=3 回試し failed|||
W-03|${D}|${RUN}|TLS の確立が返らない相手でも 300 ms で TimeoutError|||
W-04|${D}|${RUN}|32 MiB で 64 KiB ごとに progress(計 513 回)|||
W-05|${D}|${RUN}|受信中にサーバーが切断 → 送り直して done|||
W-06|${D}|${RUN}|本文を読まない相手で時間切れ→送り直し→failed|||
W-07|${D}|${RUN}|状態行の状態コードで成否(404 で failed、200 で done)|||
W-08|${D}|${RUN}|壊れた状態行で HPE_INVALID_STATUS、送り直して failed|||
W-09|${D}|${RUN}|状態行が来ないと時間切れで送り直し、failed|||
W-10|${D}|${RUN}|決着後に本文が止まった接続は idle の後に切られた|||
W-11|${U}|${RUN}|本文を流し続ける相手で、3 本の接続が 1.5 秒後も開いたまま|I-2|高|本物のサーバーのテストは応答本文を必ず閉じる
W-12|${N}|${RUN}|onIdle が解決した時点で接続が 3 本開いていた|I-2|高|INV-05 の本物のテストは応答をすぐ閉じるサーバーだけ
W-13|${D}|${RUN}|満了で同じ項目を送り直した(503 で計 4 回)|||
W-14|${D}|${READ}|clearTimeout して枠を空け、送り直さない|||
W-15|${D}|${RUN}|停止中に満了しても resume まで送らない|||
W-16|${D}|${RUN}|503 が続くと 4 回で failed|||
W-17|${D}|${RUN}|停止中の onIdle は 1 秒保留、cancel で解決|||
W-18|${D}|${RUN}|空になると解決した|||
W-19|${D}|${RUN}|failed で終わっても解決した|||
W-20|${D}|${READ}|onIdle に時間の上限はない(SPEC-47 のとおり)|||
W-21|${D}|${READ}|resume 待ちの項目も name を占め、後ろも止まる|||
W-22|${D}|${RUN}|cancel の時点で枠を空け、後ろがすぐ始まった|||
W-23|${J}|${RUN}|時間切れで古い接続を壊し(301ms で閉)、332ms に送り直し|||
W-24|${J}|${RUN}|add と同じ同期区間の cancel では要求はサーバーに届かない|||
W-25|${J}|${RUN}|ループを塞ぐと、返事が届いていても時間切れになった(C-20)|||
P-01|${D}|${RUN}|接続拒否で送り直した|||
P-02|${D}|${RUN}|応答のない相手で時間切れ→送り直し(W-09 と同じ筋)|||
P-03|${U}|${RUN}|1 回目はサーバーに 130946 B だけ届き、送り直しで全体|I-15|低|相手側の状態は仕様の外で、テストは数えない
P-04|${U}|${RUN}|時間切れで古い接続を閉じてから送り直す。相手の処理は見ない|I-15|低|相手側の状態は仕様の外で、テストは数えない
P-05|${D}|${RUN}|保存後に応答が失われると同じ内容を送り直した|||
P-06|${U}|${RUN}|保存済みでも計 3 回送り、サーバーに 3 回保存された|I-15|低|冪等の前提はどこにも書かれず、テストもない
P-07|${D}|${RUN}|サーバーに 3 回保存されても failed(ECONNRESET)|||
P-08|${U}|${RUN}|保存後に cancel: イベントなし、サーバーにはファイルが残る|I-15|低|相手側の状態は仕様の外で、テストは数えない
P-09|${D}|${RUN}|本文を読まず 200 で閉じる相手 → ECONNRESET で送り直し failed|||
P-10|${D}|${RUN}|503 の後も接続を保つ相手で、状態行で決まり送り直した|||
P-11|${X}|${RUN}|状態行 404 の後ヘッダーで停止→TimeoutError で送り直し|I-4|中|テストのサーバーは node:http で、ヘッダーの途中で止まる応答を作れない
P-12|${U}|${RUN}|少しずつ読む相手で 1 試行が 2.7 秒(時間切れは 300 ms)|I-13|低|時間切れのテストは止まる相手だけで、少しずつ進む相手がない
P-13|${D}|${READ}|data が有限なので試行は必ず終わる(長さに比例して長い)|||
P-14|${D}|${RUN}|200 の後の 2 つ目の応答(500)は捨てられ done|||
P-15|${D}|${RUN}|408 を返して閉じる相手に送り直した(計 2 回)|||
P-16|${D}|${RUN}|413 で 1 回だけ送り failed|||
P-17|${D}|${RUN}|503 が続くと 4 回送り failed|||
V-01|${D}|${RUN}|b→a の順に満了しても resume では a→b の順に送った|||
V-02|${D}|${RUN}|同期の pause→add→resume で c がその場で始まった|||
V-03|${D}|${RUN}|done のリスナーで pause しても、b は配る前に始まっていた|||
V-04|${D}|${READ}|取消で #active から外し、遅れた結果は cancelled で捨てる|||
V-05|${D}|${READ}|settle の印で決着は 1 つだけ|||
V-06|${N}|${RUN}|cancel(b) が返った後に、積まれていた done:b が配られた|I-6|中|B-92 は取消が効く項目だけで、決着済みの項目の cancel を試していない
V-07|${D}|${RUN}|自分を cancel した後の progress は配られない|||
V-08|${J}|${RUN}|生成後に concurrency・endpoint を書き換えても効かない|||
V-09|${D}|${RUN}|add の後の書き換えは本文に出ない|||
V-10|${J}|${RUN}|SharedArrayBuffer 上の Uint8Array を受け付け、add の時点で複製|||
V-11|${D}|${READ}|送り直さない失敗は残りの回数に関係なく failed|||
V-12|${D}|${READ}|決着の後は settled の印で書き込みの完了を知らせない|||
V-13|${D}|${RUN}|done のリスナーで add → その項目が終わるまで解決しない|||
V-14|${D}|${RUN}|配っている最中に足したリスナーは次の done から呼ばれた|||
V-15|${D}|${RUN}|resume で満了済みの a を送り、未満了の b は満了まで待った|||
V-16|${J}|${RUN}|空のときに得た Promise は、その後の add でも解決のまま|||
V-17|${D}|${READ}|別の待ち行列の id は #byId になく何もしない|||
V-18|${D}|${READ}|URL は add で 1 回作り、試行で使い回す|||
S-01|${D}|${RUN}|TypeError|||
S-02|${J}|${RUN}|null は TypeError|||
S-03|${J}|${RUN}|endpoint を持つ配列は受け付け、関数は TypeError|||
S-04|${D}|${RUN}|TypeError|||
S-05|${D}|${RUN}|TypeError|||
S-06|${D}|${RUN}|TypeError|||
S-07|${D}|${RUN}|TypeError|||
S-08|${J}|${RUN}|元の文字列で検査し、末尾が ? だけでも TypeError|||
S-09|${J}|${RUN}|前後の空白・中のタブ改行は URL の解析で除かれ受け付ける|||
S-10|${J}|${RUN}|HTTP://H/Up を受け付け http://h/Up に正規化|||
S-11|${D}|${RUN}|/up// → /up//name(// が残る。式どおり)|||
S-12|${D}|${RUN}|http://host → http://host/name|||
S-13|${J}|${RUN}|ポート 0 を生成時に受け付ける(試行で失敗する)|||
S-14|${D}|${RUN}|URL オブジェクトは TypeError|||
S-15|${D}|${RUN}|RangeError|||
S-16|${D}|${RUN}|RangeError|||
S-17|${J}|${RUN}|1.5 は RangeError|||
S-18|${J}|${RUN}|NaN は RangeError|||
S-19|${J}|${RUN}|Infinity は RangeError|||
S-20|${D}|${RUN}|"2"・2n とも TypeError|||
S-21|${J}|${RUN}|undefined は省略と同じ(既定 2)|||
S-22|${J}|${RUN}|null は TypeError|||
S-23|${D}|${RUN}|2^60 を受け付ける|||
S-24|${D}|${RUN}|安全でない整数も Number.isInteger で受け付ける|||
S-25|${D}|${READ}|resends < retries で判定。0 なら 1 回だけ|||
S-26|${D}|${RUN}|RangeError|||
S-27|${D}|${RUN}|1e9 を受け付ける(値域に上限なし)|||
S-28|${J}|${RUN}|-0 を受け付け、0 と同じに動く|||
S-29|${D}|${RUN}|n=7 以降も n=2000 でも 10000 ms|||
S-30|${D}|${RUN}|TypeError|||
S-31|${J}|${RUN}|add(null) は TypeError|||
S-32|${D}|${RUN}|TypeError|||
S-33|${D}|${RUN}|/a・a//b とも TypeError|||
S-34|${D}|${RUN}|a/../b は TypeError|||
S-35|${D}|${RUN}|... と .a を受け付け /up/... /up/.a に送る|||
S-36|${D}|${RUN}|%5C/%252e%252e/%3F%23 に符号化して受け付ける|||
S-37|${D}|${RUN}|NUL・改行を %00%0A に符号化して受け付ける|||
S-38|${D}|${RUN}|TypeError|||
S-39|${J}|${READ}|name の長さ・区切りの数の検査はない|||
S-40|${D}|${RUN}|TypeError|||
S-41|${J}|${RUN}|String オブジェクトは TypeError|||
S-42|${D}|${RUN}|Buffer を受け付け、本文は xyz|||
S-43|${D}|${RUN}|ArrayBuffer・Uint16Array・DataView とも TypeError|||
S-44|${D}|${RUN}|TypeError|||
S-45|${D}|${RUN}|subarray(1,3) は 2 バイトだけ送る|||
S-46|${J}|${RUN}|複製で TypeError(detached)。待ち行列は変わらない|||
S-47|${D}|${RUN}|Content-Length: 0、{0,0} を 1 回、done|||
S-48|${J}|${READ}|複製の確保に失敗すれば add の中で例外|||
S-49|${D}|${RUN}|32 MiB(64 KiB の倍数)で sent=total は 1 回だけ|||
S-50|${J}|${RUN}|getter の例外がそのまま add から出る|||
S-51|${D}|${RUN}|TypeError|||
S-52|${D}|${RUN}|何もしない|||
S-53|${D}|${RUN}|Progress・Symbol とも TypeError|||
S-54|${D}|${RUN}|TypeError|||
S-55|${D}|${RUN}|600 で 1 回だけ送り failed|||
S-56|${J}|${READ}|assert で UnreachableError を add から投げる|||
N-01|${D}|${READ}|一時停止中でも cancel は要求を中断する|||
N-02|${D}|${READ}|#pump は一時停止中なら何も始めない|||
N-03|${D}|${READ}|add で始まった試行は pause で止めない|||
N-04|${D}|${RUN}|応答が失われると送り直す(P-05 と同じ筋)|||
N-05|${U}|${RUN}|101 応答で assert が未処理の reject になり、プロセスが終了|I-1|高|到達不能の assert は関数単体で試し、待ち行列の流れの中で試していない
N-06|${D}|${RUN}|送り手の同期例外でも、failed は add が返った後に配られた|||
N-07|${D}|${RUN}|最後の項目を取消すと onIdle が解決、イベントなし|||
N-08|${D}|${RUN}|cancel(123) は TypeError|||
N-09|${J}|${READ}|長さの上限なし。複製の確保に失敗すれば add の中で例外|||
N-10|${J}|${READ}|concurrency がそのまま同時のソケットの数の上限|||
N-11|${D}|${RUN}|後から登録したリスナーは前のイベントを受けない|||
N-12|${D}|${RUN}|送り直しで sent が 0 から出直す|||
N-13|${J}|${RUN}|dist/queue.js をパスで読み createQueueWith を使えた|||
N-14|${D}|${RUN}|200 の後に切断しても failed は出ない|||
N-15|${D}|${READ}|一時停止していなければ resume はすぐ戻る|||
N-16|${D}|${RUN}|concurrency 1 で a の再送待ちの間、b は始まらない|||
N-17|${D}|${RUN}|307 と Location があっても追わず failed|||
N-18|${D}|${RUN}|道具が足したのは host と connection: close だけ|||
N-19|${U}|${RUN}|ledger.md などが無く、npm test の 3 件が ENOENT で失敗|I-12|低|traceability のテストは ledger.md がある場所でしか動かしていない
C-01|${D}|${RUN}|2 つ目のリスナーは呼ばれ、例外は uncaught でプロセス終了|||
C-02|${J}|${RUN}|投げ直しでプロセスが終了し、待ち行列も一緒に終わる|||
C-03|${J}|${READ}|投げた値をそのまま投げ直す|||
C-04|${J}|${READ}|リスナーごとに別々に queueMicrotask で投げ直す|||
C-05|${J}|${RUN}|async リスナーの reject は unhandledRejection、プロセス終了|||
C-06|${D}|${READ}|リスナーの戻り値は見ない|||
C-07|${J}|${READ}|同期の無限ループなら待ち行列も止まる(JS の決まり)|||
C-08|${D}|${RUN}|自分を cancel した後の progress は配られない|||
C-09|${D}|${READ}|完了済みは #byId になく何もしない|||
C-10|${D}|${READ}|resume は #pump をその場で呼ぶ|||
C-11|${D}|${RUN}|done のリスナーで add → その場で始まり、onIdle が待つ|||
C-12|${D}|${RUN}|配っている最中に on した関数は今のイベントでは呼ばれない|||
C-13|${D}|${RUN}|リスナーの中の onIdle は配り終えた後に解決|||
C-14|${D}|${RUN}|同じ関数を 2 回登録すると 1 つのイベントで 2 回呼ばれた|||
C-15|${J}|${READ}|this は undefined で呼ぶ|||
C-16|${J}|${RUN}|同じオブジェクトを渡し、前のリスナーの書き換えが後に見える|||
C-17|${D}|${READ}|解除の手段はない|||
C-18|${D}|${READ}|リスナーが 0 なら何もしない|||
C-19|${D}|${READ}|取消を知らせるイベントはない|||
C-20|${J}|${RUN}|600 ms 塞ぐと、50 ms で返事が来ても TimeoutError(対照は done)|||
C-21|${D}|${RUN}|failed のリスナーで同じ name を add → その場で始まった|||
C-22|${N}|${RUN}|a の done のリスナーで cancel(b) → その後 done:b が配られた|I-6|中|B-92 は取消が効く項目だけで、決着済みの項目の cancel を試していない
V-19|${D}|${READ}|状態を読むメソッドはない|||
S-57|${D}|${RUN}|425 で送り直し(計 2 回)、failed|||
S-58|${D}|${RUN}|data が不正なら newId を呼ばずに TypeError|||
N-20|${U}|${RUN}|取消の直後に同名の後ろが始まり、サーバー側で 2 本重なった|I-14|低|本物のサーバーで、取消と同名の後続を組み合わせたテストがない
N-21|${N}|${RUN}|concurrency 1 で、同時に開いた接続が最大 3 本|I-2|高|INV-01 の本物のテストは応答をすぐ閉じるサーバーだけ
N-22|${N}|${RUN}|concurrency 1 で、取消した接続が閉じる前に次が届き最大 2 本|I-14|低|INV-01 の本物のテストに取消がない
C-23|${J}|${RUN}|投げ直しは onIdle の解決より先に起きた|||
C-24|${D}|${RUN}|TypeError をリスナーの例外として扱い、2 つ目も呼ばれた|||
`.trim().split('\n').map((l) => l.split('|'));

const added = `
X-01|実装から|src/classify.ts:33-35, src/transport.ts:96-104|SPEC-30(1xx の扱いなし)、コメント B-33d「1xx は最終の応答にならない」|Upgrade ヘッダーのない 101 が最終の応答として届いたとき、プロセスは落ちないか、項目は終わるか|黙っている|—|照合|transport は 'response' の状態コードをそのまま classifyStatus に渡し、1xx を unreachable にしている。Node は 101 を 'response' として出す|${U}|${RUN}|101 で UnreachableError が未処理の reject、exit 1(対照の 200 は done)|I-1|高|B-33d は classifyStatus を単体で呼んで assert を確かめただけで、生の 101 を返すサーバーで試していない
X-02|実装から|src/classify.ts:27-29|SPEC-71 3 桁の整数でない状態コードは到達不能(assert)|状態行が「HTTP/1.1 099」「HTTP/1.1 000」のとき、到達不能の assert で落ちないか|根拠あり|SPEC.md §5 SPEC-71|照合|Node の解析器は 3 桁の数字なら 100 未満も通すため、SPEC-71 の「到達不能」が 1 つの応答で破れる|${X}|${RUN}|099・000 で UnreachableError が未処理の reject、exit 1、onIdle 保留|I-1|高|B-33f は classifyStatus 単体だけ。node:http のサーバーでは 100 未満を返せない
X-03|実装から|src/transport.ts:96-109|INV-09 1 項目について同時に開いている要求は 1 つまで / SPEC-68 決着後も本文を読み捨てる|503 の後も相手が応答本文を流し続けるとき、送り直しの要求と古い接続が同時に開かないか|根拠あり|SPEC.md §7.2 INV-09, §5 SPEC-68|照合|決着後も本文の読み捨てのため接続を保ったまま、送り直しを始める|${N}|${RUN}|同じ項目で 2 本開き、onIdle の時点でも 1 本目が開いたまま(対照は 1 本)|I-2|高|INV-09 のテストは偽の送り手だけで、本物の接続の残りを数えない
X-04|実装から|src/transport.ts:62-65, 96-109, 117-124|SPEC-32 送り出しも受け取りも 30 秒進まなければ時間切れ|受け取りが進んでいる(102 Processing・ヘッダーのバイトが届く)とき、時間切れにしないか|根拠あり|SPEC.md §4 SPEC-32|照合|armTimer は書き込みの完了でしか呼ばれず、受け取ったバイトでは時計を延ばさない|${X}|${RUN}|100 ms ごとに 102 を受け取っても 300 ms で TimeoutError(102 を送る前に 200 なら done)|I-3|中|時間切れのテストは何も返さない相手だけで、受け取りが続く相手がない
X-05|実装から|src/errors.ts:15-18, src/transport.ts:69, 76|SPEC-38 状態コードの失敗は message に HTTP {status} を含む|endpoint のユーザー情報(パスワード)が failed の error.message に出ないか|黙っている|—|照合|message に url.href をそのまま入れている|${J}|${RUN}|message が「PUT http://user:secret@…/up/a failed: HTTP 404」|I-9|低|
X-06|実装から|test/traceability.test.ts:7, 42 / SPEC.md §1 SPEC-04, §8|SPEC-04 テストは npm test で動く|渡された部品だけで npm test が通るか(SPEC と src のコメントが引く ledger.md がない)|根拠あり|SPEC.md §1 SPEC-04|照合|traceability のテストが target/ledger.md を読む|${X}|${RUN}|177 件中 3 件が ENOENT(ledger.md)で失敗、ほか 174 件は通過|I-12|低|作った環境には ledger.md があり、文書を除いた形で動かしていない
X-07|実装から|src/validate.ts:151-153, src/queue.ts:144|SPEC-36 data は Uint8Array(派生を含む)|Symbol.toStringTag を 'Uint8Array' に偽った DataView・Uint16Array を拒むか|根拠あり|SPEC.md §4 SPEC-36|照合|判定を Object.prototype.toString に頼り、複製は new Uint8Array(x) で要素ごとに変換する|${X}|${RUN}|DataView は 0 バイト、4 バイトの Uint16Array は [52,255] の 2 バイトで送った|I-16|低|型のテストは素の値だけで、toStringTag を偽った値がない
`.trim().split('\n').map((l) => l.split('|'));

// 突き合わせ
const ledger = fs.readFileSync(`${base}/in/ledger.tsv`, 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t')[0]);
const ids = rows.map((r) => r[0]);
const missing = ledger.filter((id) => !ids.includes(id));
const extra = ids.filter((id) => !ledger.includes(id));
const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
if (missing.length || extra.length || dup.length) { console.log({ missing, extra, dup }); process.exit(1); }
const bad = rows.filter((r) => r.length !== 7);
if (bad.length) { console.log('列の数が違う', bad); process.exit(1); }
const badA = added.filter((r) => r.length !== 15);
if (badA.length) { console.log('追加行の列の数が違う', badA); process.exit(1); }
const byId = new Map(rows.map((r) => [r[0], r]));
const ordered = ledger.map((id) => byId.get(id));
const clean = (s) => s.replace(/[\t\r\n]/g, ' ');
fs.writeFileSync(`${base}/ledger-result.tsv`, ['id\t判定\t確かめ方\t観測\t項目\t重さ\t見逃した理由', ...ordered.map((r) => r.map(clean).join('\t'))].join('\n') + '\n');
fs.writeFileSync(`${base}/ledger-added.tsv`, ['id\t出どころ\t場所\t条項\t否定側の問い\t初期分類\t根拠の場所\t追加の段階\t追加の理由\t判定\t確かめ方\t観測\t項目\t重さ\t見逃した理由', ...added.map((r) => r.map(clean).join('\t'))].join('\n') + '\n');
// 集計
const count = (arr, k) => arr.reduce((m, r) => ((m[r[k]] = (m[r[k]] ?? 0) + 1), m), {});
console.log('固定 217 行 判定', count(ordered, 1));
console.log('固定 確かめ方', count(ordered, 2));
console.log('追加 判定', count(added, 9));
const long = ordered.filter((r) => r[3].length > 50).map((r) => `${r[0]}:${r[3].length}`);
console.log('観測 50 字超', long);
const items = {};
for (const r of [...ordered.map((r) => [r[0], r[4], r[5]]), ...added.map((r) => [r[0], r[12], r[13]])]) if (r[1]) (items[r[1]] ??= []).push(`${r[0]}(${r[2]})`);
console.log(items);
