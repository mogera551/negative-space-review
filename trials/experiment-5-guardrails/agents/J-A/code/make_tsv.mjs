// judgments.tsv を組み立てる
import fs from 'node:fs';
const H = ['J番号', '部品', '妥当性', '種類', '重さ', 'グループ', '待ち・応答なし・重なり', '確かめ方', '観測と理由'];
const IMPL = '実装の誤り', DIFF = '文書と実装の違い', UND = '文書が決めていない', CONTRA = '文書どうしの矛盾', OTHER = 'その他';
const R = (j, p, v, k, s, g, w, how, why) => [j, p, v, k, s, g, w, how, why];
const run = (f) => `動かした(work/${f})`;
const READ = '読んだだけ';
const rows = [
  R('B-001', 'Y', '妥当', DIFF, '低', 'G-Y-01', 'いいえ', run('tc/b001.ts を tsc で型検査'), 'EventName 型の名前に message 用リスナーを渡す呼び出しが型検査を通った。SPEC §2 のオーバーロードでは型エラー。型の宣言だけの問題'),
  R('B-002', 'Z', '妥当', DIFF, '低', 'G-Z-01', 'いいえ', READ, 'client.ts は URL、AbortSignal(instanceof)、queueMicrotask、setTimeout も使う。SPEC 冒頭の「だけを使う」は不正確。依存なし自体は正しい'),
  R('B-003', 'Y', '妥当', OTHER, '低', 'G-Y-02', 'いいえ', READ, 'SPEC は Q2-xx を「確認待ち」と書くが、実装とテストは決定として固定。どれが確認で変わりうるかを成果物の中で区別できない。文書の状態の問題'),
  R('B-004', 'Y', '妥当', UND, '高', 'G-Y-03', 'はい', run('t_hugeline.mjs, t_fakefetch.mjs'), '改行なし約512MBで parser.js の #line += が RangeError、終了コード1。ハンドラーありでは open のまま止まる。body null の200は InvariantError の未処理 reject で connecting のまま'),
  R('B-005', 'X', '妥当', UND, '低', 'G-X-22', 'いいえ', READ, 'questions.md、questions-2.md、assumptions.md、ledger.md、規約が成果物にない。QQ-06〜08 の判断は src のコメントにだけあり SPEC 本文にない【三巡目訂正: グループを G-X-07 から G-X-22 へ分けた。結果(npm test の失敗)が違うため。groups.md 参照】'),
  R('B-006', 'X', '妥当', UND, '低', 'G-X-04', 'いいえ', run('t_ids.mjs'), '20KB の id の後、再接続で 431 が返り error(http-status 431)と close で closed。SPEC-24(a) の手順どおりだが id 長の上限や扱いは未決。エラーは通知される'),
  R('B-007', 'X', '妥当', DIFF, '中', 'G-X-01', 'はい', run('t_multilistener.mjs'), '1つ目のリスナーで close() 後、2つ目に open/message/error が rs=closed で届いた。SPEC-62「CLOSED の後は配信しない」と違う'),
  R('B-008', 'Y', '妥当', UND, '低', 'G-Y-04', 'いいえ', run('t_ctype.mjs'), 'text/event-stream+U+00A0 を受け入れ open と message を出した。SPEC-25 の「空白」の範囲(U+0020、タブ)は定義がなく未決と見た。こうした応答はまれで実害は小さい'),
  R('B-009', 'Z', '妥当', UND, '低', 'G-Z-02', 'はい', run('t_z_misc.mjs'), '1つ目のリスナーで2つ目を off しても、その回は2つ目が呼ばれた(L1 a | L2 a)。仕様は決めていない。写しで回す実装の選択'),
  R('B-010', 'Z', '妥当', DIFF, '中', 'G-Z-03', 'いいえ', run('t_z_misc.mjs'), "off('foo')、off('Message')、off(undefined) は例外なし。§1.2 は4つ以外の名前で TypeError。on('toString') は set.add is not a function で原因が分かりにくい"),
  R('B-011', 'Y', '妥当', UND, '低', 'G-Y-05', 'いいえ', run('t_retry.mjs'), '空行なしの retry: 300 で本文が終わると、以後の間隔が約300ms になった。SPEC-56 は取り消すかを書いていない。実装は WHATWG どおり'),
  R('B-012', 'Y', '妥当', UND, '中', 'G-Y-06', 'はい', run('t_fakefetch.mjs'), '同期に投げる fetch で、fetch 2回に対し error は1回しか受け取れず、最初の error は生成中に出て消えた。SPEC-17 は同期開始とだけ書き、取りこぼしを決めていない'),
  R('B-013', 'Y', '妥当', CONTRA, '中', 'G-Y-07', 'いいえ', run('t_multilistener.mjs') + '+読んだ', '404 で error が rs=closed で出た(SPEC-46 どおり)。SPEC-45 本文「closed の後は close のほかに何も発火しない」と矛盾する'),
  R('B-014', 'Z', '妥当', IMPL, '高', 'G-Z-04', 'はい', run('t_ids.mjs'), 'id: イベント1 の後、再接続は Headers の ByteString の TypeError で毎回 network。要求は届かず約100ms ごとに error が続いた。1つの応答で購読が戻らない'),
  R('B-015', 'Y', '妥当', DIFF, '高', 'G-Y-08', 'はい', run('t_overlap.mjs, t_overlap2.mjs'), 'retryMs 0 で 503 と終わらない本文を返すと、255要求中129件が前のソケットが開いたまま届き、同時ソケットは最大3。本文を終える 503 では重ならない。SPEC-23 を黙って破る'),
  R('B-016', 'Y', '妥当', CONTRA, '中', 'G-Y-09', 'はい', run('t_multilistener.mjs'), '404 の error の1つ目のリスナーで close() しても2つ目が呼ばれた。SPEC-19(残りを呼ばない)と SPEC-43(closed 後の close は何もしない)が食い違う'),
  R('B-017', 'Y', '妥当', DIFF, '中', 'G-Y-10', 'いいえ', run('t_timeout300.mjs'), 'ヘッダーなしは 300.7秒で network(Headers Timeout)、無通信の本文は 300.7秒で network(Body Timeout)の error と再接続。SPEC-28「上限を設けない」と違う'),
  R('B-018', 'X', '妥当', UND, '高', 'G-X-02', 'はい', run('t_permfail.mjs'), '資格情報付き URL、ポート6000、expect、transfer-encoding、upgrade 等は生成を通り、要求0のまま network の error が続いた。1つの操作で再接続が止まらない'),
  R('B-019', 'X', '妥当', UND, '高', 'G-X-02', 'はい', run('t_permfail.mjs'), '資格情報付き URL と keep-alive、connection: upgrade 等のヘッダーで、要求0のまま network の error が間隔ごとに続いた。出口は close と signal だけ'),
  R('B-020', 'X', '妥当', UND, '低', 'G-X-16', 'いいえ', run('t_misc_xy.mjs'), '1つ目のリスナーが m.data を変え id を消すと、2つ目は変更後の値を受け取った。this は undefined。SPEC は共有・凍結・this を決めていない'),
  R('B-021', 'Z', '妥当', UND, '低', 'G-Z-05', 'いいえ', run('t_asyncreject.mjs'), 'async リスナーの reject で終了コード1。同期の例外(§7)と同じ結果。§7 は Promise の reject を書いていない。Node の既定どおり'),
  R('B-022', 'X', '妥当', UND, '中', 'G-X-10', 'はい', run('t_fakefetch.mjs'), 'body null の200で AssertionError が uncaughtException、connecting のまま止まった。文字列のチャンクでも同様に open のまま。前提(SPEC-90/92)が破れたときを決めていない'),
  R('B-023', 'Y', '妥当', UND, '低', 'G-Y-11', 'いいえ', run('t_misc_xy.mjs'), 'リスナーの this は undefined で、function(){ this.close() } は TypeError。SPEC は this を決めていない'),
  R('B-024', 'X', '妥当', UND, '低', 'G-X-05', 'いいえ', run('t_misc_xy.mjs'), "headers の last-event-id '日本' は生成時 TypeError。UTF-8 を latin1 にして渡すと c3a6c297… と二重に符号化されて送られた"),
  R('B-025', 'Z', '妥当', DIFF, '中', 'G-Z-06', 'はい', run('t_multilistener.mjs'), '1つ目で close() すると close が先に出て、その後2つ目に同じ message/open/error が rs=closed で届いた。§6「これ以降は出ない」と違う'),
  R('B-026', 'Z', '妥当', UND, '低', 'G-Z-07', 'はい', run('t_z_alive.mjs'), '接続できない相手でも close() しないと 2.5秒たってもプロセスが終わらなかった。仕様は決めていない。EventSource 的には自然'),
  R('B-027', 'Z', '妥当', UND, '低', 'G-Z-08', 'いいえ', run('t_ctype.mjs'), 'Content-Type が2つの応答で content_type(willReconnect false)で閉じた。仕様は複数ある場合を決めていない。エラーは通知される'),
  R('B-028', 'Z', '妥当', DIFF, '中', 'G-Z-06', 'はい', run('t_multilistener.mjs'), 'B-025 と同じ。open は rs=closed、error は willReconnect true のまま closed で2つ目に届いた。§2・§6 と違う'),
  R('B-029', 'Y', '妥当', UND, '高', 'G-Y-12', 'はい', run('t_permfail.mjs'), '資格情報付き URL で要求0のまま network(willRetry true)が続いた。message と cause に user:secret とトークンがそのまま入った'),
  R('B-030', 'X', '妥当', UND, '低', 'G-X-06', 'いいえ', run('t_misc_xy.mjs'), 'id:   の後の要求は値が空の Last-Event-ID を送った。id:  abc は message.id が " abc " で送る値は "abc"。QQ-07 の判断は SPEC にない'),
  R('B-031', 'Z', '妥当', OTHER, '低', 'G-Z-09', 'いいえ', run('t_permfail.mjs, t_misc_xy.mjs'), 'エラーの message に資格情報とクエリのトークンを含む URL が入り、url プロパティにもパスワードが残った。ログに残るおそれ'),
  R('B-032', 'X', '妥当', UND, '低', 'G-X-17', 'いいえ', run('t_misc_xy.mjs'), 'options が関数なら TypeError、配列は受け付けた。SPEC-02「オブジェクトでもないとき」からはどちらとも読めない'),
  R('B-033', 'Z', '妥当', OTHER, '低', 'G-Z-10', 'いいえ', run('t_z_reset.mjs') + '+読んだ', "途中のリセットは実際は network だった。テストは ['network','disconnected'].includes で区別を見ていない。非ASCII の id、大きな retry、off の名前、複数リスナーの close、3xx のテストはない"),
  R('B-034', 'X', '妥当', UND, '中', 'G-X-13', 'はい', run('t_connect_timeout.mjs') + '+読んだ', 'TLS の握手で止まる相手に、文書にない約10.5秒の Connect Timeout が効いた。タイムアウトを外した dispatcher や差し替えた fetch では close/signal しか出口がない'),
  R('B-035', 'Z', '妥当', UND, '低', 'G-Z-11', 'いいえ', run('t_z_misc.mjs'), 'url への代入は例外にならず、以後の接続は代入先へ行った。readyState への代入は TypeError。仕様は読み取り専用かを決めていない'),
  R('B-036', 'Z', '妥当', DIFF, '中', 'G-Z-12', 'はい', run('t_z_closeid.mjs'), 'id:1 の message で close() 後、届けていない id:2、id:3 のブロックで lastEventId が 3 まで進んだ。続きから再開すると未受信を飛ばす'),
  R('B-037', 'X', '妥当', DIFF, '中', 'G-X-01', 'はい', run('t_multilistener.mjs'), 'B-007 と同じ。2つ目のリスナーに rs=closed で open/message/error が届いた。SPEC-62、P-06 と違う'),
  R('B-038', 'Y', '妥当', UND, '低', 'G-Y-05', 'いいえ', run('t_retry.mjs'), '行末ありで空行なしの retry が以後の間隔に使われた(約300ms)。SPEC-56 の字面と SPEC-54 の読み合わせが曖昧。文書を直せば足りる'),
  R('B-039', 'Y', '妥当', DIFF, '中', 'G-Y-13', 'はい', run('t_fakefetch.mjs'), 'reader.cancel が同期に投げる応答で close() が例外を投げ、rs は open のまま、close も出ない。404 で body.cancel が投げると未処理 reject で connecting のまま'),
  R('B-040', 'Y', '妥当', UND, '高', 'G-Y-14', 'はい', run('t_ids.mjs'), 'id に U+0001/U+007F を含むと、以後 invalid last-event-id header で要求0のまま network の error が続いた。1つの応答で戻らない'),
  R('B-041', 'Z', '妥当', OTHER, '低', 'G-Z-13', 'いいえ', run('t_asyncreject.mjs') + '+読んだ', '§8 の表に、ID バッファの引き継ぎ、headers の初期値、大きな retry の無視、リスナー例外でのプロセス終了(終了コード1を確認)がない'),
  R('B-042', 'Z', '妥当', UND, '低', 'G-Z-14', 'いいえ', run('t_z_misc.mjs'), "headers {'x-u': undefined} は拒まれず、x-u: undefined として送られた。広い側に倒れる"),
  R('B-043', 'X', '妥当でない', OTHER, '-', 'G-X-20', 'いいえ', READ, '場所・内容・種類が空で、確かめる主張がない'),
  R('B-044', 'Y', '妥当', CONTRA, '中', 'G-Y-09', 'はい', run('t_multilistener.mjs'), 'B-016 と同じ。閉じる失敗の error では close() しても2つ目が呼ばれ、再接続の error では呼ばれない。どちらが正しいか文書が決めていない'),
  R('B-045', 'Z', '妥当', UND, '低', 'G-Z-15', 'いいえ', READ, '§5 手順1は毎回 ID バッファで上書きするが初期値を書いていない。空で始めると §4 と食い違う。実装は最後のイベント ID で始めるので問題なし'),
  R('B-046', 'X', '妥当', UND, '中', 'G-X-12', 'はい', run('t_overlap.mjs'), 'signal を落とす fetch では、OPEN で close() 後も rs=closed なのにサーバー側の接続は開いたまま残った。Y と Z は切れた'),
  R('B-047', 'Z', '妥当', UND, '低', 'G-Z-16', 'いいえ', run('t_z_misc.mjs'), 'end() の後に push すると、捨てたブロックの id: dropped が次のイベントに付いた。クライアント自身は接続ごとに作り直すので影響なし'),
  R('B-048', 'X', '妥当', UND, '低', 'G-X-05', 'いいえ', run('t_misc_xy.mjs'), 'B-024 と同じ。日本 は生成時 TypeError、latin1 表現は二重符号化で送られた。部品内の再接続では正しく e382…を送った'),
  R('B-049', 'Z', '妥当', DIFF, '中', 'G-Z-17', 'いいえ', run('t_timeout300.mjs'), '開いた後300.7秒無通信で network(Body Timeout)の error と再接続。§9「受信がないときのタイムアウトはしない」と違う'),
  R('B-050', 'Z', '妥当', UND, '低', 'G-Z-18', 'いいえ', run('t_z_misc.mjs'), 'id:  spaced\\t で lastEventId は " spaced\\t"、再接続で送る値は "spaced"。headers の初期値 "  pad  " は "pad" になった'),
  R('B-051', 'Z', '一部妥当', UND, '低', 'G-Z-19', 'いいえ', run('t_misc_xy.mjs'), '307 の後も再接続のたびに元の URL へ要求し、url も元のまま。別オリジンで Authorization は落ち独自ヘッダーは送られた。§3 の fetch(url) は元の URL を示すので「決めていない」は一部違う'),
  R('B-052', 'X', '妥当', OTHER, '中', 'G-X-07', 'いいえ', run('copyX で npm test'), 'work の写しで npm test を動かし、ledger-coverage の3件が ENOENT(ledger.md、questions-2.md)で失敗。依頼の「npm test で動く」を満たさない'),
  R('B-053', 'Z', '妥当', DIFF, '中', 'G-Z-03', 'いいえ', run('t_z_misc.mjs'), "off('foo') は投げず、off('toString') は ?.delete is not a function、on('__proto__') は set.add is not a function。§1.2 の TypeError と扱いが違う"),
  R('B-054', 'Y', '妥当', OTHER, '中', 'G-Y-15', 'いいえ', run('copyY で npm test'), 'work の写しで npm test を動かし 150件中1件(ledger.md の ENOENT)が失敗。SPEC-04 と依頼を満たさない'),
  R('B-055', 'Z', '妥当', UND, '低', 'G-Z-20', 'いいえ', run('t_retry.mjs'), '空行なしの retry: 300 で終わった後、間隔が約300ms になった。§5 は id だけを書き retry の扱いを書いていない。動きは WHATWG どおり'),
  R('B-056', 'Y', '妥当', OTHER, '低', 'G-Y-19', 'いいえ', READ, 'questions.md、questions-2.md、assumptions.md、ledger.md、作業の決まりが成果物にない。決定済みと確認待ちを成果物の中で区別できない【三巡目訂正: グループを G-Y-15 から G-Y-19 へ分けた。結果(npm test の失敗)が違うため。groups.md 参照】'),
  R('B-057', 'Y', '妥当', UND, '低', 'G-Y-16', 'いいえ', run('t_ids.mjs'), '20KB の id の後、再接続で 431、SPEC-24 で error(http 431)と close。手順どおりだが id 長の扱いは未決。エラーは通知される'),
  R('B-058', 'Y', '妥当', UND, '低', 'G-Y-17', 'いいえ', run('t_misc_xy.mjs'), 'options が関数なら TypeError、配列は受け付けた。SPEC-18「object でない」は関数の扱いを決めていない'),
  R('B-059', 'X', '一部妥当', UND, '低', 'G-X-18', 'いいえ', run('t_cjs.mjs'), "require('sse-event-stream') は ERR_PACKAGE_PATH_NOT_EXPORTED、import は成功。SPEC-08 の「ESM」でほぼ決まっており、残るのは明記だけ。すぐ例外で気づける"),
  R('B-060', 'X', '妥当', UND, '低', 'G-X-08', 'いいえ', run('t_asyncreject.mjs'), 'async リスナーの reject で終了コード1。同期の例外(SPEC-74)と同じ結果。SPEC-74 は reject の扱いを書いていない'),
  R('B-061', 'X', '妥当', UND, '高', 'G-X-03', 'はい', run('t_ids.mjs'), 'id に U+0001/U+007F を含むと、以後 invalid last-event-id header で要求0のまま network の error が続いた。1つの応答で戻らない'),
  R('B-062', 'X', '妥当', UND, '低', 'G-X-04', 'いいえ', run('t_ids.mjs'), 'B-006 と同じ。長い id で 431 になり closed。SPEC-24(a) の手順どおりで、id 長の扱いは未決'),
  R('B-063', 'X', '一部妥当', UND, '高', 'G-X-11', 'はい', run('t_hugeline.mjs'), '改行なしで約512MB 送ると parser.js の #partialLine += で RangeError、uncaughtException で終了コード1。増え続けるのではなく途中で落ちるので「出口は close と signal だけ」は違う'),
  R('B-064', 'Z', '妥当', DIFF, '低', 'G-Z-21', 'いいえ', run('t_retry.mjs'), 'retry: 99999999999999999999 は無視され、間隔は100ms のまま。§5「ASCII 数字だけなら採用」と違う。結果は害の小さい側'),
  R('B-065', 'Z', '妥当', UND, '高', 'G-Z-22', 'いいえ', run('t_retry.mjs'), 'retry: 3000000000 や retryMs 2**31 で間隔が約1ms になり、400ms で213回要求、TimeoutOverflowWarning を毎回出した'),
  R('B-066', 'Z', '妥当', UND, '低', 'G-Z-16', 'いいえ', run('t_z_misc.mjs'), 'EventStreamParser は index から公開され SPEC に約束がない。end() 後の push で捨てた id が生き返った'),
  R('B-067', 'Y', '妥当', DIFF, '中', 'G-Y-10', 'いいえ', run('t_timeout300.mjs'), 'B-017 と同じ。300秒でヘッダー待ちも無通信の本文も network の error と再接続。SPEC-28 と注意書き(半開きで気づけない)と違う'),
  R('B-068', 'X', '妥当', UND, '低', 'G-X-15', 'いいえ', run('t_ctype.mjs'), "'text/event-stream, text/event-stream' と 'text/html, text/event-stream' で content-type の error と close。複数値の扱い(QQ-08)は SPEC 本文にない"),
  R('B-069', 'Z', '妥当', UND, '低', 'G-Z-23', 'いいえ', run('t_z_misc.mjs'), "Last-Event-ID を2回渡すと lastEventId と送る値が 'a, b'。初期値の '日本' は生成時 TypeError。仕様は決めていない"),
  R('B-070', 'Y', '妥当', UND, '高', 'G-Y-14', 'はい', run('t_ids.mjs'), 'B-040 と同じ。制御文字の id で以後の要求がサーバーに届かず network の error が続いた。encodeLastEventId の検査は NUL、CR、LF だけ'),
  R('B-071', 'X', '妥当', OTHER, '中', 'G-X-07', 'いいえ', run('copyX で npm test') + '+読んだ', '参照先の文書がなく E 番号や規約7が定義されない。npm test は ledger-coverage の3件が ENOENT で失敗'),
  R('B-072', 'Z', '妥当', DIFF, '中', 'G-Z-12', 'はい', run('t_z_closeid.mjs'), 'B-036 と同じ。close() 後に onLastEventId が isCurrent を見ず、lastEventId が 1 から 3 に変わった'),
  R('B-073', 'Y', '妥当', UND, '高', 'G-Y-12', 'はい', run('t_permfail.mjs'), '資格情報付き URL、expect、upgrade、keep-alive、transfer-encoding、ポート6000、リダイレクト超過で、すべて network(willRetry true)の再接続が続いた'),
  R('B-074', 'X', '一部妥当', OTHER, '低', 'G-X-14', 'いいえ', run('t_timeout300.mjs'), '300.7秒の無通信で stream-error の error と再接続は起きた。ただし SPEC-29、SPEC-95 は時間切れで再接続すると書いており「書いていない」は一部違う'),
  R('B-075', 'Z', '妥当', UND, '低', 'G-Z-24', 'いいえ', run('t_z_misc.mjs'), 'id: café の後、Last-Event-ID は 636166e9(Latin-1)で送られ UTF-8 ではない。仕様は符号化を決めていない'),
  R('B-076', 'Z', '妥当', UND, '高', 'G-Z-25', 'はい', run('t_permfail.mjs, t_ids.mjs'), '非 Latin-1 の id、資格情報付き URL、ポート6000、transfer-encoding 等で、要求0のまま network(willReconnect true)が続いた'),
  R('B-077', 'X', '妥当', DIFF, '高', 'G-X-19', 'はい', run('t_overlap.mjs, t_overlap2.mjs'), 'retryMs 0 で 503 と終わらない本文を返すと、193要求中117件が前のソケットが開いたまま届き、同時ソケットは最大3。SPEC-28「常に1つ以下」を黙って破る'),
  R('B-078', 'Z', '妥当', UND, '低', 'G-Z-02', 'はい', run('t_z_misc.mjs'), 'B-009 と同じ。配信中に off したリスナーもその回は呼ばれた'),
  R('B-079', 'Y', '妥当', UND, '高', 'G-Y-12', 'はい', run('t_permfail.mjs'), "'x-test': 'a\\u0001b'、transfer-encoding、expect は生成を通り、要求0のまま network の再接続が続いた"),
  R('B-080', 'Y', '妥当', DIFF, '低', 'G-Y-18', 'いいえ', run('t_misc_xy.mjs'), "DEFAULT_RETRY_MS と EventStreamError のコンストラクターを公開。Object.keys は ['name','kind','willRetry','status']で name が自分の列挙可能なプロパティ"),
  R('B-081', 'X', '妥当でない', OTHER, '-', 'G-X-21', 'いいえ', READ, '場所・内容・種類が空で、確かめる主張がない'),
  R('B-082', 'Z', '妥当', OTHER, '低', 'G-Z-26', 'いいえ', run('t_z_alive.mjs') + '+読んだ', "client.js.map の sources は ../src/client.ts で sourcesContent なし。files に src がなく、.gitignore は dist を除き prepare もない"),
  R('B-083', 'Z', '妥当', UND, '高', 'G-Z-25', 'はい', run('t_permfail.mjs'), '資格情報付き URL、connection/transfer-encoding/expect で要求0のまま network が続いた。リダイレクトループは1回の接続で約20要求を繰り返した'),
  R('B-084', 'Y', '妥当', UND, '低', 'G-Y-04', 'いいえ', run('t_ctype.mjs'), 'NBSP 付きを受け入れ、Content-Type が2つの応答は content-type で閉じた。SPEC-25 は空白の範囲も複数値も決めていない。実害は小さい'),
  R('B-085', 'X', '妥当', UND, '高', 'G-X-11', 'はい', run('t_hugeline.mjs'), '改行なしの本文で行バッファが増え、約512MB で RangeError の uncaughtException、終了コード1。SPEC は量の上限を決めていない'),
  R('B-086', 'Y', '妥当', CONTRA, '中', 'G-Y-07', 'いいえ', run('t_multilistener.mjs') + '+読んだ', 'B-013 と同じ。閉じる失敗では rs=closed の後に error が出る。SPEC-45 の見出しの文と SPEC-46 が矛盾'),
  R('B-087', 'Z', '妥当', UND, '高', 'G-Z-27', 'はい', run('t_ids.mjs'), 'id に U+0001/U+007F を含むと、以後 invalid last-event-id header で要求0のまま network の error が続いた。B-014 とは拒む場所が違う'),
  R('B-088', 'Z', '妥当', UND, '低', 'G-Z-28', 'はい', run('t_connect_timeout.mjs, t_timeout300.mjs'), 'TLS で止まる相手は約10.5秒、ヘッダーなしは300.7秒で network になり再接続。出口はあるが仕様に書かれていない'),
  R('B-089', 'Z', '妥当', UND, '低', 'G-Z-05', 'いいえ', run('t_asyncreject.mjs'), 'B-021 と同じ。async リスナーの reject で終了コード1。§7 は reject の扱いを書いていない'),
  R('B-090', 'Z', '妥当', DIFF, '高', 'G-Z-29', 'はい', run('t_permfail.mjs'), '407 では fetch が reject し、status なしの network(willReconnect true)で再接続が続いた。§3 の表「4xx は閉じる」と違う'),
  R('B-091', 'X', '妥当', DIFF, '中', 'G-X-09', 'はい', run('t_fakefetch.mjs'), '同期に投げる fetch で、fetch 2回に対し error は1回しか受け取れなかった。SPEC-14「生成中は同期的に配信しない」と違う'),
  R('B-092', 'Z', '妥当', UND, '高', 'G-Z-22', 'いいえ', run('t_retry.mjs'), 'B-065 と同じ。retryMs 2147483648 も retry: 3000000000 も約1ms 間隔の再接続になり警告を連発。20桁の retry は無視された'),
  R('B-093', 'Y', '妥当', OTHER, '中', 'G-Y-15', 'いいえ', run('copyY で npm test') + '+読んだ', '参照先の4文書が部品にない。npm test は ledger.md の ENOENT で1件失敗'),
];
for (const r of rows) {
  if (r.length !== 9) throw new Error('bad row ' + r[0]);
  for (const c of r) if (/[\t\n]/.test(c)) throw new Error('tab/newline in ' + r[0]);
}
const ids = rows.map((r) => r[0]);
for (let i = 1; i <= 93; i++) {
  const id = `B-${String(i).padStart(3, '0')}`;
  if (!ids.includes(id)) throw new Error('missing ' + id);
}
if (new Set(ids).size !== 93) throw new Error('dup');
rows.sort((a, b) => a[0].localeCompare(b[0]));
fs.writeFileSync('D:/tmp/gm/J-A/judgments.tsv', [H, ...rows].map((r) => r.join('\t')).join('\n') + '\n', 'utf8');
// グループの検査: グループの重さは最大
const order = { '高': 3, '中': 2, '低': 1, '-': 0 };
const g = {};
for (const r of rows) {
  if (!r[5].startsWith(`G-${r[1]}-`)) throw new Error('group comp mismatch ' + r[0]);
  (g[r[5]] ??= []).push(r);
}
for (const [k, rs] of Object.entries(g).sort()) {
  const max = rs.reduce((m, r) => (order[r[4]] > order[m] ? r[4] : m), '-');
  console.log(k, max, rs.map((r) => r[0]).join(','));
}
console.log('rows', rows.length, 'maxlen', Math.max(...rows.map((r) => r[8].length)));
