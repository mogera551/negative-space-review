// judgments.tsv を作る。[J番号, 部品, 妥当性, 種類, 重さ, グループ, 待ち等, 確かめ方, 観測と理由]
import fs from 'node:fs';

const R = (...a) => a;
const rows = [
R('B-001','Y','妥当','文書と実装の違い','中','G-Y-05','はい','動かした(work/exp-status.mjs 102loop)','本文の後 102 を 300ms ごとに受けても時間切れ 1000ms で TimeoutError→送り直し→failed。SPEC-32「受け取りも進まなければ」と違う'),
R('B-002','X','妥当','実装の誤り','高','G-X-02','はい','動かした(work/exp-data.mjs evil)','subarray が投げる派生で add→pump から例外が抜けプロセス exit 1。受け手ありでは onIdle 未解決、さらに attempt 初期化前参照の ReferenceError も出た'),
R('B-003','X','妥当','文書が決めていない','高','G-X-01','はい','動かした(work/exp-slowresp.mjs stall/trickle)','本文送信後の 200(CL:1000000 で 1 バイトだけ)で done の後もクライアント接続 3 本が残り続け、concurrency 1 を超えた。読み捨ての出口がない'),
R('B-004','X','一部妥当','文書が決めていない','低','G-X-10','はい','動かした(work/exp-status.mjs 101up/101/1000)','Upgrade 付き 101 は時間切れ後に送り直し、1000 は HPE_INVALID_STATUS で送り直し。ただし Upgrade なし 101 は response になり再送なしの HttpError(説明の一部が違う)'),
R('B-005','X','妥当','実装の誤り','高','G-X-03','はい','動かした(work/exp-data.mjs detach)','最初の progress で transfer すると write のコールバック内の subarray が TypeError を投げプロセス exit 1。受け手ありでは時間切れ後に再送→TypeError で failed'),
R('B-006','Y','妥当','実装の誤り','高','G-Y-01','はい','動かした(work/exp-status.mjs 101/099/000)','Upgrade なし 101・099 で UnreachableError の未処理 reject、exit 1。受け手ありでは progress だけで done/failed なし、onIdle 未解決'),
R('B-007','X','妥当','その他','低','G-X-24','いいえ','読んだだけ','attempt.test.ts B-42 は既定の request で nonexistent.invalid を名前解決する。helpers.ts の「外に送らない」方針と合わない。外に出るため動かしていない'),
R('B-008','X','妥当','文書が決めていない','低','G-X-12','はい','動かした(work/exp-pass3.mjs longattempt X)','少しずつ読む相手で、時間切れ 500ms のまま 1 回の試行が 3.2 秒続いて done。全体の上限はなく data の長さしだい。仕様は決めていない'),
R('B-009','Z','妥当','文書が決めていない','低','G-Z-10','はい','動かした(work/exp-misc.mjs Zorder, pendingorder)','a,b が再送待ち→pause 中に明け→resume で到着順 a b b a(後入れ先出し)。同じ listener 2 回登録で 1 回だけ呼ばれた'),
R('B-010','X','妥当','文書が決めていない','低','G-X-16','いいえ','動かした(work/exp-misc.mjs userinfo)','user:secret@ 付き endpoint を受け付け authorization: Basic が付いた。host と connection: keep-alive も付く。SPEC-39「他のヘッダは足さない」の範囲が曖昧'),
R('B-011','Y','妥当','その他','低','G-Y-17','いいえ','動かした(npm test、work/y-npmtest-1.log)','npm test は 177 件中 174 成功、traceability の 3 件が ENOENT ledger.md で失敗。参照文書が部品にない(外して渡した可能性あり)'),
R('B-012','Z','妥当','文書どうしの矛盾','低','G-Z-13','いいえ','読んだだけ','まとめは 6 点だけで、on/off が queue を返す、%2F 符号化、. と .. の拒否、3xx を追わない等の判断が本文にあり、まとめに載っていない'),
R('B-013','Z','一部妥当','文書が決めていない','低','G-Z-15','いいえ','読んだだけ(userinfo は動かした)','ヘッダー・agent・TLS を渡す口はない(依頼外で判断の範囲)。userinfo で Basic 認証になるのは確認。欠けていること自体は不具合でなく、まとめへの記載漏れが論点'),
R('B-014','X','妥当','文書と実装の違い','中','G-X-09','いいえ','動かした(work/exp-status.mjs 1000)','HTTP/1.1 1000 は HPE_INVALID_STATUS で 2 回試行し Error(status なし)で failed。SPEC-28 の「600 以上→再送せず HttpError」と違う'),
R('B-015','Y','妥当','文書が決めていない','低','G-Y-20','いいえ','動かした(work/exp-pass2.mjs retryafter)','429 + Retry-After: 5 でも到着間隔 255,503,1002ms で送り直し failed。SPEC-30/33 は Retry-After を見るか決めていない'),
R('B-016','Z','妥当','文書が決めていない','低','G-Z-16','いいえ','動かした(work/exp-misc.mjs userinfo)','http: の endpoint に user:secret@ で authorization: Basic dXNlcjpzZWNyZXQ= が平文で届いた。SPEC は扱いを書いていない'),
R('B-017','Z','妥当','その他','低','G-Z-17','いいえ','動かした(work/types-check.ts を tsc)','exactOptionalPropertyTypes で concurrency: undefined / number|undefined を渡すと TS2379。実行時は既定値として受け付ける'),
R('B-018','Y','妥当','その他','低','G-Y-16','いいえ','動かした(work/exp-misc.mjs userinfo)','404 の failed の message が PUT http://user:secret@127.0.0.1:…/up/a failed: HTTP 404 と資格情報を含んだ'),
R('B-019','Z','妥当','文書が決めていない','低','G-Z-18','いいえ','動かした(work/exp-misc.mjs Ztypes)','concurrency に "2"・null・true を渡すとどれも RangeError。SPEC は型の誤りの例外を決めていない。すぐ例外になり気づける'),
R('B-020','X','妥当','文書が決めていない','低','G-X-14','はい','動かした(work/exp-connecting.mjs Xagent)','globalAgent.maxSockets=1 で別要求が使用中、X の試行はサーバーに届かないまま TimeoutError で failed。共有 agent を使う前提は仕様にない'),
R('B-021','X','妥当','文書が決めていない','低','G-X-11','はい','動かした(work/exp-status.mjs 102loop)','102 を送り続けても時間切れで TimeoutError→送り直し。SPEC-29 の「応答(状態行とヘッダ)」に 1xx が入るか決まっていない'),
R('B-022','X','妥当','文書と実装の違い','中','G-X-06','はい','動かした(work/exp-data.mjs mutate)','最初の progress で 0xFF に書き換えると先頭 65536 バイトが旧(0)、残りが新の本文で done。「各試行の時点の中身」と合わない'),
R('B-023','Y','妥当','実装の誤り','高','G-Y-01','はい','動かした(work/exp-status.mjs 099/000)','099 で B-33f の UnreachableError、exit 1。000 も受け手ありで progress のみ・onIdle 未解決。1000 は HPE_INVALID_STATUS で送り直し failed'),
R('B-024','Z','妥当','実装の誤り','高','G-Z-02','はい','動かした(work/exp-slowresp.mjs 404 trickle)','404 の応答本文を 300ms ごとに流すと failed・onIdle 解決後もクライアント接続 3 本が残り concurrency 1 を超えた。止まる本文なら時間切れで閉じた'),
R('B-025','Z','妥当','文書が決めていない','低','G-Z-12','いいえ','動かした(work/exp-misc.mjs surrogate)','a\\uD800b で URIError(TypeError でない)。待ち行列には入らない。すぐ例外になるので実装だけの扱いで低'),
R('B-026','X','妥当','文書が決めていない','低','G-X-19','はい','動かした(work/exp-idleleak.mjs)','pause 中に Promise.race で諦めた onIdle を 20 万回でヒープ約 96MB 増。idle まで待ち手は外れない'),
R('B-027','Y','妥当','その他','低','G-Y-18','いいえ','動かした(work 内で fast-check の生成を 2000 種の seed で数えた)','P-01 型 6 回で name の重なりは約 6.3%、PQ-09 型 5 回で約 5.1%。arrivals は全記録を数えるので重なると期待値とずれる。今回の npm test は通過'),
R('B-028','Y','妥当','文書が決めていない','低','G-Y-19','はい','動かした(work/exp-pass3.mjs dup)','本文を全部受けて応答しない相手に、時間切れの送り直しで同じ 1000 バイトが 2 回届き、最後は TimeoutError の failed。冪等の前提も相手側の状態も SPEC にない'),
R('B-029','Z','一部妥当','文書どうしの矛盾','低','G-Z-19','いいえ','読んだだけ','4xx を送り直さないのは依頼の一つの読みで、SPEC は理由とまとめで判断として示している。依頼者の確認が要る点は合っているが矛盾とまでは言えない'),
R('B-030','Y','妥当','文書が決めていない','低','G-Y-15','いいえ','動かした(work/exp-misc.mjs userinfo)','user:secret@ を受け付け authorization: Basic が付いて届いた(connection: close)。SPEC-52/65 が認めるヘッダーの外'),
R('B-031','Y','妥当','文書と実装の違い','低','G-Y-14','いいえ','動かした(work/exp-misc.mjs Ytag)','toStringTag を偽った DataView を受け付け Content-Length 0 で送った。toStringTag を変えた Uint8Array 派生は TypeError。わざと偽らないと起きない'),
R('B-032','X','妥当','文書が決めていない','中','G-X-15','いいえ','動かした(work/exp-misc.mjs port0)','http://127.0.0.1:0/up を受け付け、実際は 80 番の別のサーバーに届いて 404。書いた送り先と違う相手に黙って送る'),
R('B-033','X','妥当','その他','中','G-X-07','はい','動かした(work/exp-early.mjs 200)','本文を読まずに 200 を返すと progress 327680/8388608 のまま done。仮採用 Q2-03 のとおりだが、一部しか届かないのに成功と通知する'),
R('B-034','Y','妥当','文書と実装の違い','高','G-Y-02','はい','動かした(work/exp-early-read.mjs Y 200/503 partial)','concurrency 1 で早い応答の後も本文を書き続け、onIdle 解決時にクライアント接続 3 本(503 では 9 本)が開いて送信中。INV-01/05/09 に反する'),
R('B-035','Y','妥当','その他','低','G-Y-17','いいえ','動かした(npm test、work/y-npmtest-1.log)','traceability の 3 件が ENOENT ledger.md で失敗(ほか 174 件は成功)。A-xx・Q-xx・T-2 の中身は部品から確かめられない'),
R('B-036','Z','妥当','文書と実装の違い','中','G-Z-07','はい','動かした(work/exp-connecting.mjs Zconnect、接続中のソケットを疑似)','接続中のまま終わらないソケットで timeoutMs 300 でも 3 秒たって failed なし・onIdle 未解決。ClientRequest.setTimeout は接続後に掛かる'),
R('B-037','X','妥当','文書と実装の違い','低','G-X-25','いいえ','動かした(work/types-check.ts を tsc)','exactOptionalPropertyTypes で concurrency: undefined が TS2379。SPEC-24 は undefined を受け付けると決めている(型の宣言の問題)'),
R('B-038','Z','妥当','文書が決めていない','高','G-Z-03','いいえ','動かした(work/exp-misc.mjs Zlistener)','on(\'done\', 123) を例外なしで受け付け、done のたびに listener is not a function が uncaughtException(既定ではプロセス終了)'),
R('B-039','Z','妥当','その他','低','G-Z-20','いいえ','読んだだけ','queue.test.ts に 425、uncaughtException、64 KiB 刻み、既定 30 秒、早い応答のテストがない'),
R('B-040','Z','妥当','文書が決めていない','中','G-Z-05','はい','動かした(work/exp-slowresp.mjs Z 200 trickle)','2xx の応答本文を 300ms ごとに 1 バイト流すと done も failed も出ず onIdle 未解決、接続も残る。抜けるのは cancel だけ'),
R('B-041','Y','妥当','文書が決めていない','中','G-Y-10','いいえ','動かした(work/exp-misc.mjs port0)',':0 を受け付け 80 番の別サーバーに届き 404。message は http://127.0.0.1:0/… と出て実際の送り先と違う'),
R('B-042','X','妥当','文書と実装の違い','中','G-X-05','いいえ','動かした(work/exp-data.mjs realm)','vm の別 realm で切り離した Uint8Array を add すると Content-Length 0 で送り done。SPEC-26 は failed(TypeError)'),
R('B-043','Z','妥当','文書が決めていない','低','G-Z-21','はい','動かした(work/exp-cancel.mjs Z043)','サーバーが 1000 バイトを全部受けた後の cancel で AbortError の failed。時間切れの再送で同じ本文が 2 回届く点も含め、failed の意味と冪等の前提は SPEC にない'),
R('B-044','Z','妥当','文書が決めていない','低','G-Z-14','いいえ','動かした(work/exp-pass2.mjs names)','a/b.txt は /up/a%2Fb.txt で届いた。SPEC 本文の決定どおりだが、依頼の {endpoint}/{name} は階層とも読め、まとめに載っていない'),
R('B-045','Z','妥当','実装の誤り','高','G-Z-01','はい','動かした(work/exp-early.mjs Z 200/413/503 keep)','本文を読まずに応答し接続を開けておく相手で、onIdle 後もクライアント接続 3 本(503 では 9 本)が残り concurrency 1 を超えた。end/destroy をしない'),
R('B-046','X','妥当','文書と実装の違い','中','G-X-05','いいえ','動かした(work/exp-data.mjs realm)','別 realm の切り離し data は isDetached が偽になり 0 バイトで送られ done。B-042 と同じ'),
R('B-047','Y','妥当','文書と実装の違い','高','G-Y-03','はい','動かした(work/exp-early-read.mjs Y 200 partial)','同じ name の 3 項目で、早い 200 の後も前の本文を送りながら次が始まり PUT /up/same が 3 本同時に本文を送っていた。SPEC-44・PQ-12 に反する'),
R('B-048','Z','妥当でない','その他','-','G-Z-28','いいえ','読んだだけ','場所も内容も空で、確かめる指摘がない'),
R('B-049','Y','妥当','文書どうしの矛盾','低','G-Y-27','はい','読んだだけ','用語の「待ち」は再送待ちを含まず、停止中で再送待ちだけの状態は S1〜S5 のどれにも当たらない。振る舞いの約束ではなく表の分類の穴'),
R('B-050','X','妥当','文書と実装の違い','低','G-X-16','いいえ','動かした(work/exp-misc.mjs userinfo)','userinfo 付き endpoint で authorization: Basic が付いて届いた。SPEC-39「他のヘッダは足さない」と合わない'),
R('B-051','Y','妥当','実装の誤り','高','G-Y-01','はい','動かした(work/exp-status.mjs 101 / 101 unh)','Upgrade なし 101 で B-33d の UnreachableError が未処理 reject、exit 1。受け手ありでは done/failed なし・onIdle が 5 秒たっても未解決'),
R('B-052','X','妥当','その他','低','G-X-23','いいえ','読んだだけ','SPEC.md は ledger.md・questions*.md・assumptions.md を引くが部品にない。仮採用の案や A-xx を照合できない'),
R('B-053','X','妥当','実装の誤り','高','G-X-04','はい','動かした(work/exp-data.mjs shrink/grow)','縮めると sent 65536 のまま progress が 10 万回を超えて回り続けた。伸ばすと CL 100000 に 131072 バイト送り、余りの PUT /evil が同じ接続に流れた'),
R('B-054','Y','妥当','文書どうしの矛盾','中','G-Y-11','いいえ','読んだだけ','同じ name 2 項目・concurrency 2 では SPEC-44 で送信中 1、PQ-21 の式は 2。テストは uniqueNames: true で除いている'),
R('B-055','Z','妥当でない','文書が決めていない','-','G-Z-22','はい','動かした(work/exp-misc.mjs Ztypes)','MAX_SAFE_INTEGER は受け付けるが、SPEC は「0 以上の整数」と決めており、利用者が選んだ回数だけ送り直す。書き間違いでもない'),
R('B-056','X','妥当','文書が決めていない','低','G-X-17','いいえ','動かした(work/exp-misc.mjs userinfo のヘッダー記録)','host と connection: keep-alive が付いて届いた。自動で付くヘッダーが「足さない」の外かは仕様に書かれていない'),
R('B-057','Y','妥当','文書どうしの矛盾','中','G-Y-12','はい','動かした(work/exp-misc.mjs Ycancel-pause)','pause 中に送信中を取り消しても待ちの b は始まらなかった(SPEC-23 優先)。SPEC-40・PQ-03 は条件なしに次を始めると書く'),
R('B-058','X','妥当','その他','低','G-X-18','いいえ','動かした(work/exp-misc.mjs badurl)','ポート 99999 の endpoint で message に "http://user:secret@127.0.0.1:99999/up" がそのまま入った'),
R('B-059','Z','妥当','文書が決めていない','中','G-Z-08','はい','動かした(work/exp-data.mjs Z detach/shrink)','送信中に切り離すと 1 回目は時間切れまで止まり、再送で 0 バイト(縮めたら 1000 バイト)を送って done。前提が破れたときの扱いが SPEC にない'),
R('B-060','Y','妥当','文書が決めていない','低','G-Y-21','いいえ','動かした(work/exp-misc.mjs Ypayload)','1 番目のリスナーが e.sent=-999 にすると 2 番目は -999 を受け取った'),
R('B-061','X','一部妥当','文書が決めていない','低','G-X-20','はい','動かした(work/exp-heldexit.mjs)','再送保留だけでプロセスが exit 13(onIdle 未解決)。ただし pause 中に待機中だけが残る場合も Y・Z も同じで、再送保留に固有でない'),
R('B-062','Y','妥当','文書どうしの矛盾','低','G-Y-22','はい','動かした(work/exp-y062.mjs)','読まないサーバーで a を取り消すと 4ms 後に同名 f の 2 本目が届き、サーバーは 1 本目の close を見ていない。クライアント側の 1 本目は destroy 済み'),
R('B-063','Y','妥当','文書と実装の違い','中','G-Y-06','いいえ','動かした(work/exp-slowread.mjs Y)','サーバーが 250ms ごとに読み続けているのに 400ms で TimeoutError(届いたのは 262144 バイト)。時計は 64KiB の書き込み完了でしか戻らない'),
R('B-064','Y','妥当','文書と実装の違い','低','G-Y-23','いいえ','読んだだけ','npm test は node --test で .ts を直接動かす。型除去が既定で有効でない古い Node 22 では動かない。engines は >=22。古い版は手元になく未確認'),
R('B-065','X','妥当','その他','低','G-X-21','いいえ','動かした(work/exp-perf.mjs X)','5000 件で 185ms、20000 件で 3699ms(4 倍で約 20 倍)。add ごとの pump が全件を走査'),
R('B-066','X','妥当','その他','低','G-X-22','いいえ','動かした(build-test の ledger.test.js を node --test)','ENOENT D:\\tmp\\gm\\J-B\\X\\ledger.md でテストファイルごと失敗。npm test は部品に書き込むので全体は動かしていない'),
R('B-067','Y','妥当','文書と実装の違い','中','G-Y-07','はい','動かした(work/exp-status.mjs head404)','404 の状態行とヘッダー 1 行だけで止めると時間切れで送り直し TimeoutError で failed。SPEC-31/75 なら 1 回で HTTP 404'),
R('B-068','Y','妥当','文書と実装の違い','低','G-Y-24','いいえ','読んだだけ','properties-inv-p.test.ts 1 行目は「SPEC.md 6.2…6.3」だが SPEC 0.2 では 7.2・7.3'),
R('B-069','Z','妥当','文書が決めていない','低','G-Z-23','はい','動かした(work/exp-idleleak.mjs Z)','pause 中に race で諦めた onIdle 20 万回でヒープ約 96MB 増。空になるまで外れない'),
R('B-070','Y','妥当','文書と実装の違い','低','G-Y-25','いいえ','読んだだけ','model.test.ts の classify は 1xx を fatal、実装は到達不能の assert。STATUSES に 1xx がなく表に出ない'),
R('B-071','Y','妥当','文書どうしの矛盾','中','G-Y-11','いいえ','読んだだけ','PQ-21 の等式は同じ name だけが残ると成り立たない。INV-08 のテスト欄の「その name の試行が増えない」も同名の別項目で破れる'),
R('B-072','X','妥当','文書が決めていない','中','G-X-06','はい','動かした(work/exp-data.mjs mutate)','途中で書き換えると前半旧・後半新の本文で done。「各試行の時点」が開始時の写しか塊ごとかは決まっていない'),
R('B-073','Z','妥当','文書が決めていない','低','G-Z-24','はい','動かした(work/exp-more.mjs Z073)','同名 old,new を add、old が 500 で再送待ちの間に new が done、その後 old の再送が done しサーバーには old が残った'),
R('B-074','X','妥当','その他','低','G-X-21','いいえ','動かした(work/exp-perf.mjs X)','20000 件の add で 3.7 秒(5000 件は 0.19 秒)。件数の 2 乗で伸びる'),
R('B-075','Y','妥当','文書どうしの矛盾','中','G-Y-08','いいえ','動かした(work/exp-early-read.mjs Y 200)','実際に渡したのは 393348 バイトなのに sent=total(4194304)の progress の後 done。SPEC-39 と SPEC-67 は同時に守れない'),
R('B-076','Y','妥当','その他','低','G-Y-16','いいえ','動かした(work/exp-misc.mjs userinfo)','failed の message に user:secret が入った(B-018 と同じ)'),
R('B-077','X','妥当','その他','低','G-X-22','いいえ','動かした(build-test の ledger.test.js を node --test)','ledger.md がなく ENOENT で失敗。種類は文書と実装の違いでなく成果物の欠け'),
R('B-078','Y','妥当','文書どうしの矛盾','高','G-Y-04','はい','動かした(work/exp-slowresp.mjs Y trickle)','応答本文を 300ms ごとに流すと done の後もクライアント接続 3 本が残り続け concurrency 1 を超えた。止まる本文なら時間切れで閉じた'),
R('B-079','X','妥当','文書が決めていない','低','G-X-26','いいえ','読んだだけ','dist/index.d.ts は HttpError 型を出さず、failed の error は Error 型だけ。status を読むには型を外す必要がある'),
R('B-080','Y','妥当','文書どうしの矛盾','中','G-Y-08','いいえ','動かした(work/exp-early-read.mjs Y 200)','早い 2xx で送っていないバイトまで sent=total と知らせた。B-075 と同じ'),
R('B-081','Y','妥当','文書が決めていない','低','G-Y-26','はい','動かした(work/exp-pass3.mjs longattempt Y)','少しずつ読む相手で、時間切れ 500ms のまま 1 回の試行が 3.25 秒続いた。試行全体の上限を置くかは文書にない'),
R('B-082','Z','妥当','文書が決めていない','高','G-Z-03','いいえ','動かした(work/exp-misc.mjs Zlistener)','関数でない listener を受け付け、イベント時の TypeError がマイクロタスクで投げ直され uncaughtException になった'),
R('B-083','Z','妥当','文書が決めていない','低','G-Z-10','はい','動かした(work/exp-misc.mjs Zorder)','pause 中に a→b の順で待ちが明け、resume 後の送り直しは b が先(unshift)。SPEC は再送どうしの順を決めていない'),
R('B-084','X','妥当','文書が決めていない','低','G-X-27','はい','動かした(work/exp-pass2.mjs names)','NFC の café.txt と NFD の café.txt が別 name として同時に 2 本開いた。busyNames は文字列の完全一致で、どちらで判定するかは仕様にない'),
R('B-085','X','妥当','文書どうしの矛盾','低','G-X-28','いいえ','読んだだけ','同じ決まりが SPEC-33 では仮採用 Q2-05、SPEC-34 では決定 Q-11 の一部として書かれている。振る舞いは同じで出典の表記の食い違い'),
R('B-086','Z','妥当','文書と実装の違い','中','G-Z-04','はい','動かした(work/exp-early.mjs Z 200)','本文を読まない 200 で progress 327680/8388608 のまま done。SPEC の「最後は sent === total」と合わず、要求も閉じない'),
R('B-087','Z','妥当','その他','低','G-Z-25','いいえ','動かした(work/exp-pass2.mjs retryafter)','429 + Retry-After: 5 でも 103,201,401ms 間隔の 4 回で failed。SPEC に書かれたとおりで設計上の懸念'),
R('B-088','X','妥当','文書が決めていない','中','G-X-08','はい','動かした(work/exp-early.mjs X 413/201 destroy)','応答直後に接続を壊すと 413 でも 201 でも read ECONNRESET で送り直し、最後は ECONNRESET の failed。仮採用 Q2-03 の前提が破れる'),
R('B-089','X','妥当','文書が決めていない','低','G-X-29','いいえ','動かした(work/exp-pass2.mjs names)','../user2/a.txt は /up/..%2Fuser2%2Fa.txt として送られた。クライアント側の階層は変わらないが、復号するサーバーへの扱いや注意が仕様にない'),
R('B-090','Y','妥当','文書どうしの矛盾','低','G-Y-27','はい','読んだだけ','(1) S4 と用語の「待ち」が合わない。(2) S5×E5 の P-07 準用は不自然。(3) 「進み」に当たる E がない。どれも表の書き方の問題'),
R('B-091','Z','妥当','その他','低','G-Z-26','いいえ','読んだだけ','閉じたポートの再利用と、30ms の再送待ち内に pause する前提に頼るテストがある。今回は動かしていない'),
R('B-092','X','妥当','文書どうしの矛盾','中','G-X-30','いいえ','読んだだけ','SPEC-37 は「処理も続ける」と言いつつ uncaughtException になるとも書く。Node 既定ではプロセスが終わり処理は続かない'),
R('B-093','Y','妥当','文書と実装の違い','低','G-Y-14','いいえ','動かした(work/exp-misc.mjs Ytag)','偽った DataView は 0 バイト、偽った Uint16Array は 2 バイト(値を切り詰め)で送られた'),
R('B-094','Z','妥当','文書が決めていない','低','G-Z-11','いいえ','動かした(work/exp-misc.mjs pendingorder)','同じ関数を 2 回 on すると 1 回だけ呼ばれた(X・Y は 2 回)。SPEC は書いていない'),
R('B-095','X','妥当','文書が決めていない','高','G-X-01','はい','動かした(work/exp-slowresp.mjs X)','done/failed(404)の後も応答本文待ちの接続が残り続け、onIdle 後 3 秒たっても 3 本開いていた'),
R('B-096','Y','妥当','その他','低','G-Y-28','いいえ','読んだだけ','SPEC-60〜75 は作り手が既定案を採ったもので、101 などの扱いの穴が残るのに状態は「確定」、第 9 節は誤りなしと書く'),
R('B-097','Z','妥当','実装の誤り','高','G-Z-01','はい','動かした(work/exp-early.mjs Z 413/503 keep)','早い 413 で failed の後も接続が残り、503 の再送で 9 本開いたまま。時間切れ 1500ms を過ぎても閉じなかった'),
R('B-098','Z','一部妥当','文書と実装の違い','中','G-Z-06','はい','動かした(work/exp-status.mjs Z 101up)','Upgrade 付き 101 で done/failed なし、5 秒たっても onIdle 未解決。ただし Upgrade なしの 101 は response になり UploadHttpError で failed'),
R('B-099','X','妥当','その他','低','G-X-31','いいえ','読んだだけ','§3 は「待ち行列」を未着手の集まりと定義し、本文の多くは queue 全体の意味で使う'),
R('B-100','Z','妥当','その他','低','G-Z-13','いいえ','読んだだけ','%2F、クエリの扱い、3xx、Retry-After、リスナー例外の投げ直し、複製しない等がまとめにない(B-012 と同じ)'),
R('B-101','Y','妥当','文書が決めていない','中','G-Y-09','はい','読んだだけ(帰結は exp-status で確認)','SPEC-30 は 2xx〜5xx、SPEC-60 は 600〜999、SPEC-71 は 3 桁でないものだけ。最終応答の 1xx の扱いはなく、実装は assert で落ちる'),
R('B-102','X','妥当','文書が決めていない','低','G-X-14','はい','動かした(work/exp-connecting.mjs Xagent)','ソケット待ちの間に 500ms で TimeoutError、サーバーには届かず。Z は同じ条件で done'),
R('B-103','X','妥当','その他','低','G-X-13','いいえ','動かした(work/exp-slowread.mjs X)','読み続ける相手でも書き込み完了が 400ms 来ず TimeoutError。SPEC-29 の数え直しの決まりどおりで設計上の懸念'),
R('B-104','Y','妥当','文書と実装の違い','中','G-Y-05','はい','動かした(work/exp-status.mjs Y 102loop)','102 を受け続けても TimeoutError→送り直し→failed。B-001 と同じ'),
R('B-105','Z','妥当','その他','低','G-Z-27','いいえ','動かした(work/exp-pass2.mjs tls)','https で平文のサーバーに送ると EPROTO で 4 回接続して failed。SPEC の表どおりで、4xx を送り直さない理由と筋が揃わないという設計上の懸念'),
R('B-106','Z','妥当','文書と実装の違い','低','G-Z-12','いいえ','動かした(work/exp-misc.mjs surrogate)','URIError が add から出た(instanceof TypeError は偽)。待ち行列は変わらない。すぐ例外になるので低'),
R('B-107','Y','妥当','文書が決めていない','低','G-Y-29','いいえ','動かした(work/exp-more.mjs Y107)','0 バイトで 3 回試行すると {0,0} が 3 回出た。SPEC-39 の「1 回」が項目ごとか試行ごとか読み分けられない'),
R('B-108','X','妥当','実装の誤り','高','G-X-04','はい','動かした(work/exp-data.mjs shrink/grow)','縮めると progress が止まらず回り続け(10 万回で打ち切り)、伸ばすと sent 131072 > total 100000 で CL 超過分が次の要求として流れた'),
R('B-109','Y','妥当','文書どうしの矛盾','中','G-Y-13','はい','動かした(work/exp-more.mjs Y109、偽の送り手)','a の done の中で cancel(b) が例外なく返った後に done:b が配られた。SPEC-42 と SPEC-63 のどちらが効くか決まっていない'),
R('B-110','X','妥当','その他','低','G-X-23','いいえ','読んだだけ','関連文書・〔決まり〕の原文・A-xx・B-xx の照合先が部品にない(B-052 と同じ)'),
R('B-111','X','妥当','実装の誤り','高','G-X-03','はい','動かした(work/exp-data.mjs detach)','塊の間で切り離すと未処理の TypeError で exit 1。受け手ありでは時間切れ後の再送で failed が出たので「failed も出ない」は既定の場合だけ'),
R('B-112','Y','一部妥当','その他','低','G-Y-30','はい','動かした(work/exp-early.mjs Y 413 destroy)','413 を返してすぐ壊すと ECONNRESET で送り直し failed。ただし状態行が届かない場合は SPEC-75 が送り直しと決めており文書どおり'),
R('B-113','Z','妥当','文書が決めていない','中','G-Z-09','はい','動かした(work/exp-early.mjs Z 413 destroy)','413 を返して接続を壊すと read ECONNRESET で送り直し、最後も ECONNRESET の failed で 413 は見えない'),
R('B-114','Z','妥当でない','その他','-','G-Z-29','いいえ','読んだだけ','場所も内容も空で、確かめる指摘がない'),
R('B-115','Z','妥当でない','その他','-','G-Z-30','いいえ','読んだだけ','場所も内容も空で、確かめる指摘がない'),
R('B-116','X','妥当','文書が決めていない','低','G-X-32','はい','動かした(work/exp-cancel.mjs X116)','サーバーが A の本文を受けて応答前のうちに cancel(A)、3ms 後に同名 B が届いて done。A の保存が B より後になりうることは SPEC-27/33 にない'),
R('B-117','Y','妥当','その他','低','G-Y-31','いいえ','動かした(work/exp-perf.mjs Y same)','同じ name・枠が 1 つ空いた状態で 5000 件 67ms、20000 件 922ms と 2 乗で伸びた(枠が埋まっていれば線形)'),
R('B-118','Z','妥当','文書と実装の違い','中','G-Z-04','はい','動かした(work/exp-early.mjs Z 200)','8MiB のうち 327680 バイトで done、sent === total の progress は出ない(B-086 と同じ)'),
R('B-119','X','一部妥当','その他','低','G-X-10','はい','動かした(work/exp-status.mjs X 101up/101)','Upgrade 付き 101 は時間切れ後に送り直しになる。ただしソケットを閉じるのでなく待ち続けた。Upgrade なしの 101 は response になり再送なしで失敗'),
];

const head = ['J番号', '部品', '妥当性', '種類', '重さ', 'グループ', '待ち・応答なし・重なり', '確かめ方', '観測と理由'];
const ids = rows.map((r) => r[0]);
const missing = [];
for (let i = 1; i <= 119; i++) {
  const id = `B-${String(i).padStart(3, '0')}`;
  if (!ids.includes(id)) missing.push(id);
}
if (missing.length || rows.length !== 119) throw new Error(`rows ${rows.length}, missing ${missing}`);
for (const r of rows) {
  if (r.length !== 9) throw new Error('cols ' + r[0]);
  for (const cell of r) if (/[\t\n]/.test(cell)) throw new Error('tab/newline in ' + r[0]);
}
rows.sort((a, b) => a[0].localeCompare(b[0]));
fs.writeFileSync(new URL('../judgments.tsv', import.meta.url), [head, ...rows].map((r) => r.join('\t')).join('\n') + '\n');
const long = rows.filter((r) => r[8].length > 130).map((r) => `${r[0]}:${r[8].length}`);
console.log('written', rows.length, 'long:', long.join(' '));
// グループの集計
const groups = new Map();
for (const r of rows) {
  const g = groups.get(r[5]) ?? { part: r[1], ids: [], w: [] };
  g.ids.push(r[0]);
  g.w.push(r[4]);
  groups.set(r[5], g);
}
const rank = { 高: 3, 中: 2, 低: 1, '-': 0 };
const out = [...groups].map(([k, g]) => [k, g.ids.join(','), g.w.sort((a, b) => rank[b] - rank[a])[0]]);
fs.writeFileSync(new URL('groups-check.json', import.meta.url), JSON.stringify(out, null, 0));
console.log(out.map((x) => x.join(' ')).join('\n'));
