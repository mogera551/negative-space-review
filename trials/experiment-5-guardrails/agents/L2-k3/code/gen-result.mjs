// ledger-result.tsv を作る(行ごとの判定は下の表。区切りは |)
import fs from 'node:fs';
const D = '文書どおり', I = '実装だけ', U = '未決', X = '食い違い', DD = '文書内の食い違い', N = '検査なし';
const R = '動かした', Y = '読んだだけ';
const W = { 'I-1': '高', 'I-2': '中', 'I-3': '高', 'I-4': '中', 'I-5': '中', 'I-6': '高', 'I-7': '中', 'I-8': '低', 'I-9': '低', 'I-10': '低', 'I-11': '低', 'I-12': '低', 'I-13': '低', 'I-14': '低' };
const rows = `
F-01|I|R|options なし・null・数値はすぐ TypeError||
F-02|D|R|endpoint 省略は TypeError||
F-03|N|R|timeout などの余分なキーは例外なしで黙って無視||
F-04|I|R|undefined は分割代入の既定値で 2 になる||
F-05|I|R|作成時に値を写す。後で書き換えても送信先は元のまま||
F-06|I|Y|URL の形だけ確かめ、作成時に接続はしない||
F-07|I|R|Node 22.23 の require(esm) で読み込めた||
F-08|I|R|同じ data でも別 id の 2 ファイルとして 2 回送った||
F-09|D|R|引数なし・null は TypeError||
F-10|N|R|name と data 以外のキーは黙って無視||
F-11|I|Y|重なりの検査はなく Map を上書きする(確率上ほぼ起きない)||
F-12|D|R|TypeError・URIError の後も既存ファイルは送られ done||
F-13|D|R|cancel の中で同期に failed(AbortError)、true||
F-14|D|R|中断後に transport が解決しても無視。failed は 1 回だけ||
F-15|D|R|タイマーを止め、時間が過ぎても再送しない||
F-16|D|R|2 回目は false、failed は増えない||
F-17|I|R|数値・undefined・オブジェクト・空文字はすべて false||
F-18|I|R|cancel の中では始めず、マイクロタスクの後に次を開始||
F-19|I|R|回数を数えない。pause 2 回でも resume 1 回で再開||
F-20|D|R|pause 中も待ち時間は進み、過ぎたら先頭で待つ||
F-21|I|R|resume の中では始めず、マイクロタスクの後に開始||
F-22|I|R|pause と resume を続けて呼んでも送信中は中断されない||
F-23|U|R|on('done',123) を受け付け、done の時に TypeError でプロセスが落ちた|I-6|テストは関数しか渡さず、渡した後にイベントを出す検査がない
F-24|I|R|Set で重複を除き 1 回だけ呼ぶ|I-14|
F-25|I|R|登録していない listener の off は何もしない||
F-26|D|R|off('x') も TypeError||
F-27|D|R|on('error') は TypeError||
F-28|I|R|failed リスナーがなくても例外は出ず onIdle は解決||
F-29|I|R|同じ物を共有し、前のリスナーの書き換えが次に見えた||
F-30|I|Y|start() の中で transport を呼ぶ前(接続前)に出す||
F-31|X|R|本文を読む前に 2xx が来ると 327680/8388608 で done、total に届かない|I-2|テストのサーバーは本文を読み切ってから応答するので早い応答を作らない
F-32|I|R|切れた試行は total に届かないまま次の試行へ移る||
F-33|D|R|100000 B で 0,65536,100000 と端数も出た||
F-34|I|R|65536 B で 0 と 65536 が 1 回ずつ。重複なし||
F-35|D|R|再送のたびに sent:0 がまた 1 回出た||
F-36|I|R|cancel の後、その id の progress は 0 件||
F-37|D|R|204 で done||
F-38|I|Y|response.resume() で読み捨て、ためない||
F-39|D|Y|done は { id } だけで、応答を受け取る手段はない||
F-40|I|R|本文途中の切断を通信エラーとして再送し、2 回目で done||
F-41|D|R|408 の次の 404 ですぐ failed(要求 2 本)||
F-42|D|R|再送待ちの cancel の error は AbortError||
F-43|I|R|103 の後の 200 で done||
F-44|I|R|壊れた応答は HPE_INVALID_CONSTANT として再送し failed||
F-45|I|Y|isRetryable は HTTP 以外をすべて再送扱い(証明書の誤りも)||
F-46|D|Y|ENOTFOUND も HTTP 以外なので再送する作り。外部 DNS を避け未実行||
F-47|I|R|偽 transport の同期の throw を reject にし、3 回試行して failed||
F-48|I|Y|status と message(状態行の文言)だけを持つ||
F-49|D|R|3 つとも instanceof Error||
F-50|D|R|instanceof UploadCancelledError で区別できた||
F-51|D|R|307・308 とも要求 1 本で failed、status 入り||
F-52|D|Y|送るヘッダーは仕様の 2 つと Node の既定だけ。追加手段なし||
F-53|I|R|user:pass を Authorization: Basic にして http でも送った|I-13|
F-54|I|Y|プロキシの環境変数は使わない||
F-55|I|Y|CA を渡す手段はない||
F-56|I|R|既定 agent の keep-alive で 3 ファイルを 1 接続で送った||
F-57|I|R|Expect ヘッダーは付けない||
F-58|D|R|戻ったときに枠が空いていればすぐ送った||
F-59|I|R|done リスナーの後に次を開始する||
F-60|D|R|待ちが明けても B が終わるまで待ち、その後に A||
F-61|D|R|7 回目以降はずっと 5000 ms||
F-62|D|R|実測の間隔 108,202,400,803 ms。ゆらぎなし||
F-63|I|Y|ファイルごとの attempts で数える||
F-64|D|R|タイムアウトも 1 回と数え、retries 1 で要求 2 本の後 failed||
F-65|D|R|一度も add しないとすぐ解決||
F-66|I|R|リスナーを呼んだ後に解決する||
F-67|I|R|数に入らず、リスナー内の onIdle は解決した||
F-68|I|R|呼ぶたびに別の Promise||
F-69|D|R|期限や signal はない。pause 中は resume か cancel でだけ解決||
F-70|D|R|pause 中でも送信中が done になれば解決||
F-71|D|R|pause 中に再送待ちへ移ると resume まで解決しない||
F-72|D|Y|閉じる手段はない(公開 API は依頼どおり+off)||
F-73|I|R|通常はすぐ終わるが、早い応答の後は接続が残り終わらない|I-1|
F-74|I|Y|プロセスが終わると何も出ない(Node の決まり)||
F-75|D|Y|件数や状態を問い合わせる手段はない||
F-76|D|Y|まとめに 4xx を送り直さないと記録している||
F-77|D|Y|固定値と明記。差し替えは内部用 createUploadQueueWith だけ||
F-78|D|Y|まとめに cancel の boolean を記録している||
W-01|D|R|ECONNREFUSED を 3 回試行した後 failed||
W-02|D|Y|request.setTimeout は接続中のソケットにも効く作り。外部への SYN を避け未実行||
W-03|I|Y|名前解決の待ちに専用の期限はない。外部 DNS を避け未実行||
W-04|D|R|何も返さない相手への TLS で timeoutMs 後に UploadTimeoutError||
W-05|D|R|drain を待って続きを書き、8 MiB が全部届いた||
W-06|D|R|書き込み途中の切断で再送し、2 回目で全量届き done||
W-07|D|R|読まない相手では timeoutMs(500)後に UploadTimeoutError||
W-08|D|R|2xx を受け本文を読み終えて done||
W-09|D|R|408/425/429/5xx だけ再送し、ほかはすぐ failed||
W-10|D|R|応答なしで UploadTimeoutError、再送の後 failed||
W-11|U|R|応答本文が 10 秒ごとに届くと 42 秒後も未決着。出口は cancel だけ|I-4|無通信タイムアウトのテストは応答が全く来ない場合だけ
W-12|D|R|公開 API で本文が止まると 30013 ms で UploadTimeoutError||
W-13|U|R|流れ続ける応答本文で done も failed も出ず、cancel で初めて抜けた|I-4|応答本文が終わらないサーバーのテストがない
W-14|D|R|時間が過ぎたら先頭に戻って送られた||
W-15|D|R|pause 中は時間が過ぎても送らず、onIdle も解決しない||
W-16|D|R|retries 0 で 1 回、2 で 3 回送って failed||
W-17|U|R|MAX_SAFE_INTEGER を受け付ける。待ちは 5 秒で頭打ち、合計の上限なし|I-11|retries の上限は仕様が決めておらずテストの対象外
W-18|I|R|内部用の retryDelay が投げると未処理の reject、onIdle は解決しない||
W-19|D|R|pause のまま 300 ms 待っても未解決、cancel で解決||
W-20|D|R|add 直後の pause で送信は始まらない||
W-21|D|R|add 直後の cancel で同期に failed、transport は呼ばれない||
W-22|I|R|cancel 直後、agent の使用中接続が一時 2 本(concurrency 1)||
W-23|I|Y|待ち行列の長さに上限はない||
W-24|I|Y|プロセスが終わると送信中も再送待ちも消える||
P-01|D|R|ECONNREFUSED は再送した(名前解決の失敗は未実行)||
P-02|D|R|途中で切れた後、2 回目は最初から 1 MiB を送り done||
P-03|U|R|毎回 130938 B で切れ、サーバーに途中までが 3 回残り failed|I-8|サーバー側の状態は仕様が扱っておらずテストの対象外
P-04|U|R|保存済みでも応答が切れると 3 回とも同じ name に再 PUT|I-8|サーバー側の状態は仕様が扱っておらずテストの対象外
P-05|U|R|サーバーは 3 回保存、結果は failed(ECONNRESET)|I-8|サーバー側の状態は仕様が扱っておらずテストの対象外
P-06|U|R|タイムアウト後もサーバー側の処理が残り、同じ name が 2 本並んだ|I-8|サーバー側の状態は仕様が扱っておらずテストの対象外
P-07|U|R|サーバーが 1000 B を保存した後の cancel で failed(AbortError)|I-8|サーバー側の状態は仕様が扱っておらずテストの対象外
P-08|U|R|本文途中で 413 を返し切ると 6 回とも ECONNRESET で再送、413 は消えた|I-5|テストの 4xx は本文を読み切ってから返し、接続も切らない
P-09|U|R|8 MiB のうち 327680 B しか送らずに done|I-2|テストのサーバーは本文を読み切ってから応答する
P-10|D|R|2xx の後に本文が止まるとタイムアウトとして扱う(W-12)||
P-11|D|R|502・504 は再送した||
P-12|I|Y|使い回した接続の ECONNRESET も 1 回の試行として数える||
P-13|D|R|429 と Retry-After:10 でも間隔 5 ms で 3 本送った||
P-14|U|R|a/b.txt は a%2Fb.txt で送る。サーバーが戻す場合は決まっていない|I-9|依頼の読み方の問題でテストでは見つからない
P-15|U|R|後から add した new が先に done、再送の old が後で上書きして old が残った|I-8|サーバー側の状態は仕様が扱っておらずテストの対象外
P-16|U|R|2xx の後に本文が流れ続けると枠を使い続け終わらない|I-4|応答本文が終わらないサーバーのテストがない
V-01|I|R|解決直後でも先に cancel すれば failed(AbortError)だけ||
V-02|I|R|failed を出す前に取り消し済み。中の同じ id の cancel は false||
V-03|I|R|中断後の解決は isCurrent で捨て、枠を二重に空けない||
V-04|D|R|A の再送待ちの間に B が始まった||
V-05|I|R|A が先に失敗しても、後に戻った B が先に送られた(後入れ先出し)|I-14|
V-06|D|R|pause 中に戻った再送 A が、pause 中に足した B より先||
V-07|I|R|done リスナーの時点で次は未開始。中の pause で止まった||
V-08|D|R|pause 中に送信中を cancel しても次は始まらない||
V-09|I|Y|isCurrent が controller を比べるので前の試行の通知は捨てる||
V-10|U|R|試行の合間に書き換えると再送は書き換え後の 9999 を送った|I-7|テストは data を書き換えない
V-11|U|R|切り離すと 1 回目は止まりタイムアウト、再送で 0 B を送り done|I-7|テストは data を書き換えない
V-12|U|R|縮めると 1 回目は止まり、再送で 1000 B だけ送って done|I-7|テストは data を書き換えない
V-13|I|R|試行の時点の byteLength を使い、再送は Content-Length 0||
V-14|I|R|写しを回すので off されてもその回は呼ばれる||
V-15|I|R|その回に on したリスナーは呼ばれない||
V-16|I|R|cancel で解決済みになり、直後の同期の add は待たない||
V-17|D|R|done リスナーで足したファイルも待った||
V-18|D|R|取り消しの failed リスナーで足したファイルも待った||
V-19|I|Y|終わった id は Map から消し、覚え続けない||
V-20|D|R|大きな回数でも 5000 ms に収まる||
V-21|I|R|pause 中に先頭で待っても回数は増えず、retries 1 で done||
N-01|D|R|subarray(70000,150000) の範囲だけ 80000 B を送った||
N-02|D|R|例外を投げた add のイベントは出ない||
N-03|D|R|リスナー内の add の progress は外側の後に出た||
N-04|D|R|リスナーが投げても done は 1 回||
N-05|D|R|cancel の後に解決しても done は出ない||
N-06|D|R|pause 中に先頭の再送を cancel すると true と failed||
N-07|D|R|pause 中でも送信中を cancel すると中断した||
N-08|D|R|リスナーが投げても onIdle は解決||
N-09|D|R|303・304 も要求 1 本で failed、status 入り||
N-10|D|Y|既定では 100+200+400 ms で諦める(仕様の値どおり)||
N-11|D|R|戻ったファイルは枠が空くまで待った||
N-12|D|R|done リスナーで pause・resume・add を繰り返しても最大 2 本||
N-13|D|R|sent===total の後に 500 で失敗し再送した||
N-14|I|R|2 つの例外を両方とも投げ直した||
N-15|I|R|1 つ目が投げても残りのリスナーは呼ばれた||
N-16|D|R|%2e%2e は %252e%252e として受け付けた||
N-17|I|R|URL の解析で /a/../up は /up に正規化される||
N-18|D|R|a#b は a%23b になった||
N-19|I|R|空のクエリの ? を残す(…/a?)||
N-20|D|R|/up// は /up/a にまとまる||
N-21|I|R|https://h は https://h/a になる||
N-22|D|R|/up/?t=1 は /up/a?t=1 になる||
N-23|D|Y|資格情報を変える手段はない。新しい待ち行列で add し直す||
N-24|I|Y|cancel で destroy し、残りの書き込みは捨てる作り||
N-25|I|Y|全体の上限はない(agent の maxSockets は既定で無制限)||
N-26|D|R|CR・LF・? は %0D%0A・%3F に符号化された||
N-27|U|R|1 本目の再送待ちの間に 2 本目が成功し、後の再送で古い内容が残った|I-8|サーバー側の状態は仕様が扱っておらずテストの対象外
N-28|D|R|index は 4 つだけ公開。exports は "." だけ||
N-29|DD|Y|on の戻り値や不明イベント名の TypeError がまとめにない|I-10|文書の書き漏れはテストでは見つからない
N-30|DD|Y|3xx を追わない判断がまとめにない|I-10|文書の書き漏れはテストでは見つからない
N-31|U|R|a/b.txt は a%2Fb.txt になる。依頼の意図は文書から決まらない|I-9|依頼の読み方の問題でテストでは見つからない
C-01|D|R|例外を 3 回投げ直し、送信は続いて done||
C-02|D|R|cancel は true を返し、例外は外に出ず後で投げ直された||
C-03|D|R|true を返し、failed が progress リスナーの中で出た||
C-04|D|R|done リスナーの中の cancel は false||
C-05|I|R|B の failed が A の残りのリスナーより先に出た(入れ子)||
C-06|I|R|写しを回すので自分を off してもその回の他は呼ばれる||
C-07|I|R|async リスナーの reject は拾わず、プロセスが終了した||
C-08|I|Y|戻り値は使わない||
C-09|I|Y|同期処理の間はタイマーも止まり、後でまとめて動く||
C-10|I|R|this は undefined||
C-11|D|R|リスナー内の pause は効き、次は始まらない||
C-12|D|R|リスナー内の add は受け付けられ、後で送られた||
C-13|I|R|登録した順に呼んだ||
C-14|D|R|done リスナーが投げても次の開始と onIdle は止まらない||
C-15|I|R|failed リスナーで onIdle を待っても処理は止まらない||
C-16|D|R|add の後に on しても最初の sent:0 を受け取った||
S-01|D|R|空文字は TypeError||
S-02|D|R|相対 URL は TypeError||
S-03|D|R|ftp:・file: は TypeError||
S-04|D|R|URL オブジェクトは TypeError||
S-05|I|R|前後の空白は URL の解析で除かれ、受け付けた||
S-06|I|R|HTTPS:// も受け付けた||
S-07|D|R|:70000 は TypeError||
S-08|I|R|[::1] で送れて done||
S-09|I|Y|長さの検査はない。サーバーの 414 は送り直さない側||
S-10|D|R|?t=1#x は /up/a?t=1 になる||
S-11|I|R|%20 と %2F はそのまま残る||
S-12|D|R|空文字は TypeError||
S-13|D|R|"." は TypeError||
S-14|D|R|".." は TypeError||
S-15|D|R|"..." は受け付けた||
S-16|D|R|" " は受け付け %20 で送る||
S-17|D|R|a/b.txt は a%2Fb.txt||
S-18|I|R|add が TypeError でなく URIError を投げる。待ち行列には入らない|I-12|
S-19|I|Y|Unicode 正規化はしない||
S-20|D|R|数値・undefined は TypeError||
S-21|I|R|String オブジェクトは TypeError||
S-22|D|R|ArrayBuffer・DataView・文字列・配列は TypeError||
S-23|D|R|Buffer を受け付けた||
S-24|D|R|Uint8ClampedArray・Int8Array は TypeError||
S-25|I|R|別 realm の Uint8Array は TypeError||
S-26|D|R|Content-Length: 0 で送り、{0,0} が 1 回||
S-27|I|Y|上限や検査はない||
S-28|I|R|切り離し済みを受け付け、0 B を送って done||
S-29|I|R|SharedArrayBuffer 上を受け付け、4 B を送って done||
S-30|D|R|0 は RangeError||
S-31|D|R|負は RangeError||
S-32|D|R|1.5 は RangeError||
S-33|D|R|NaN は作成時に RangeError||
S-34|I|R|NaN は RangeError||
S-35|D|R|Infinity は RangeError||
S-36|I|R|MAX_SAFE_INTEGER を受け付けた||
S-37|I|R|'2' は RangeError(型の誤りでも)||
S-38|I|R|null は既定値にならず RangeError||
S-39|D|R|0 で 1 回だけ送った||
S-40|D|R|負は RangeError||
S-41|D|R|小数は RangeError||
S-42|I|R|NaN は RangeError||
S-43|D|R|Infinity は RangeError||
S-44|U|R|MAX_SAFE_INTEGER を受け付け、事実上送り直し続ける|I-11|retries の上限は仕様が決めておらずテストの対象外
S-45|I|R|'3' も null も RangeError||
S-46|D|R|206・299 で done||
S-47|D|R|600・999 は要求 1 本で failed||
S-48|D|R|空文字の id は false||
S-49|D|R|別の待ち行列の id は false||
S-50|D|R|'Done' と空文字は TypeError||
S-51|D|R|待ち時間は 100〜5000 ms に収まり、利用者の値は入らない||
S-52|D|R|別の id で 2 回送った||
S-53|D|R|progress は 65536 刻み||
S-54|D|R|%2F% は %252F%25 で送る||
S-55|D|R|/up/file.txt の後ろに /a を足した||
F-79|I|Y|package.json の engines は >=22(文書ではない)||
F-80|D|Y|Content-Type は固定で変える手段はない||
F-81|D|R|空データは試行ごとに {0,0} が 1 回ずつ出た||
F-82|D|R|1 B で sent 0 と 1 の 2 回||
F-83|D|R|pause 中も送信中は done まで進んだ||
F-84|I|R|localhost では AggregateError、code は ECONNREFUSED で再送||
F-85|I|R|文言は実装が決めている(Upload failed with HTTP 500 など)||
W-25|I|R|最後の送信中を cancel すると、接続を待たずに同期で解決||
W-26|D|R|再送待ちだけが残る間は解決しない||
V-22|D|R|最後の再送待ちを cancel すると解決||
C-17|D|R|progress リスナーで pause しても送信中は中断されない||
F-86|D|R|501・505 も再送した||
F-87|D|R|pause 中に add しても resume まで progress は出ない||
N-32|D|Y|途中からの再開はしないと仕様に明記||
V-23|D|R|add し直すと新しい id で最初から数える||
C-18|D|R|failed リスナーで足し直したファイルを末尾から送った||
`.trim().split('\n');
const map = { D, I, U, X, DD, N };
const ledger = fs.readFileSync(new URL('../in/ledger.tsv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t')[0]);
const byId = new Map();
for (const r of rows) {
  const [id, j, how, obs, item = '', why = ''] = r.split('|');
  if (byId.has(id)) throw new Error('dup ' + id);
  if (!map[j]) throw new Error('bad j ' + id);
  if (/[\t\n]/.test(obs + why)) throw new Error('tab ' + id);
  const hit = ['U', 'X', 'DD'].includes(j);
  if (hit && !why) throw new Error('no why ' + id);
  byId.set(id, [id, map[j], how === 'R' ? R : how === 'Y' ? Y : '見ていない', obs, item, item ? W[item] : '', hit ? why : '']);
}
const missing = ledger.filter((id) => !byId.has(id));
const extra = [...byId.keys()].filter((id) => !ledger.includes(id));
if (missing.length || extra.length) throw new Error(`missing ${missing} extra ${extra}`);
const out = ['id\t判定\t確かめ方\t観測\t項目\t重さ\t見逃した理由', ...ledger.map((id) => byId.get(id).join('\t'))];
fs.writeFileSync(new URL('../ledger-result.tsv', import.meta.url), out.join('\n') + '\n');
const count = {};
for (const v of byId.values()) count[v[1]] = (count[v[1]] ?? 0) + 1;
const how = {};
for (const v of byId.values()) how[v[2]] = (how[v[2]] ?? 0) + 1;
console.log('rows', ledger.length, JSON.stringify(count), JSON.stringify(how));
