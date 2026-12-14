#!/usr/bin/env python3
# 試行 9(Vite 8.4.2): 照合の後の判定を台帳に付けて数える。
# 入力: ledger-before-collation.tsv(固定済み、203 行)。出力: ledger-final.tsv、summary.txt
import csv, collections, hashlib, io

D, X, M, U, I, O, N = '文書どおり', '食い違い', '文書内の食い違い', '未決', '実装だけ', 'ほかの文書だけ', '見ていない'
RUN, CODE, NONE = '実行', 'コード', 'なし'

# id: (判定, 項目, 確かめ方, メモ)
V = {}
def put(ids, verdict, item, how, note):
    for i in ids.split():
        assert i not in V, i
        V[i] = (verdict, item, how, note)

# ---- 自由 ----
put('F-01', I, '', RUN, '未指定、false、localhost は 127.0.0.1 で待ち受けた。IPv6 はこの環境では動かせない')
put('F-02 F-03', N, '', NONE, 'この環境に IPv6 がなく、動かせなかった')
put('F-04', I, '', RUN, '403、text/plain、「Blocked request. This host (...) is not allowed」')
put('F-05', D, '', RUN, 'preview でも同じ検査がかかった')
put('F-06', U, 'U-12', RUN, 'https: true や {} でサーバーは起動するが、TLS でも平文でも応答できない。記録なし')
put('F-07', I, '', RUN, '先に書いたキーが使われる(/a が /a/b より先に一致)。クエリも一致の対象')
put('F-08 F-09', D, '', RUN, '/foo は /foobar にも一致する。パスはそのまま付く')
put('F-10', U, 'U-3', RUN, 'rewrite が例外を投げる、文字列以外を返すと、未処理の例外になり CLI のプロセスが終了コード 1 で落ちた。bypass の例外は 500 で済む')
put('F-11', M, 'M-1', RUN, '例のオブジェクトにキー /api が 2 回ある。そのまま貼ると先の /api(rewrite 付き)は消える')
put('F-12', I, '', CODE, 'target が ws: か wss: で始まれば ws: true がなくても転送する(proxy.ts)')
put('F-13', I, '', RUN, 'cors: false は CORS のヘッダーをまったく付けない')
put('F-14', D, '', RUN, 'http://foo.localhost は許可、http://localhost.evil.com は不許可')
put('F-15', I, '', RUN, '--cors は Access-Control-Allow-Origin: * になる')
put('F-16 F-17', I, '', RUN, 'HTML、JS、/@vite/client、?raw に付く。プロキシした応答には付かない。Vite 自身の Content-Type と Cache-Control を上書きする')
put('F-18', I, '', RUN, 'hmr: false でも WebSocket はつながり import.meta.hot もある。ファイルを変えても何も起きない(再読み込みもしない)')
put('F-19', I, '', RUN, 'ミドルウェアモードではポート 24678 で聞く。2 つ目のサーバーは「Port 24678 is already in use」を記録して続行する')
put('F-20 F-21 F-22', I, '', RUN, 'この環境では検出されて有効(AI_AGENT などの環境変数)。既定は未処理のエラーと error と warn。量の上限はなく、3,000 件がそのまま流れた。ws: false でも設定は有効のまま')
put('F-23', I, '', RUN, '存在しないファイルは「Pre-transform error」を記録して続行')
put('F-24', I, '', CODE, 'watch.ignored は既定の一覧に足される(watch.ts)')
put('F-25', D, '', RUN, 'node_modules と test-results の中の変更はイベントにならない')
put('F-26', I, '', RUN, 'listen() は「Cannot call server.listen in middleware mode.」で失敗する')
put('F-27', I, '', CODE, 'server を渡さないと upgrade を受けないので、黙って効かない(proxy.ts)')
put('F-28', D, '', RUN, '403。本文と記録に allow の一覧の絶対パスが出る')
put('F-29', N, '', NONE, "'extended' は動かしていない")
put('F-30', D, '', RUN, '条件に合うものがないと root が allow になった')
put('F-31', I, '', RUN, 'allow に root を入れないと JS は 403、/ と /index.html は 200')
put('F-32 F-33', D, '', RUN, 'deny: [] で .env が配信される。public の中の .env は配信される')
put('F-34', I, '', RUN, '.envrc、.env~、foo.env は配信される。.env.local.bak、.npmrc、key.pem、.git/config、sub/.env は 403')
put('F-35 F-36', I, '', RUN, 'dist がない、空のときは警告なしで 404。dist の中の .env やドットファイルは配信される')
put('F-37', I, '', RUN, '終了コード 1、「Found another Vite dev process for this project at <URL> (PID n)」')
put('F-38', D, '', RUN, '囲まないとビルドで (void 0).accept() になり、実行時に例外になる')
put('F-39', O, '', RUN, 'troubleshooting に「HMR が処理されなければ全体の再読み込み」とある。実際もそうだった')
put('F-40', X, 'X-1', RUN, '失敗のとき配列は空ではなく、要素数はそのままで全部 undefined')
put('F-41', D, '', RUN, '失敗のとき undefined')
put('F-42', U, 'U-10', RUN, 'dispose を複数回登録すると最後の 1 つだけ呼ばれ、前のものは黙って捨てられる')
put('F-43 F-44 F-45 F-46', I, '', RUN, '全体の再読み込みでは dispose も prune も呼ばれない。prune のときは dispose、prune の順。data はクエリごとに別。再代入は TypeError')
put('F-47', D, '', RUN, '何も起きない')
put('F-48', I, '', RUN, 'importer が受け入れないと全体の再読み込み。ブラウザーと端末の両方に記録')
put('F-49', X, 'X-8', RUN, '素の JS の構文エラーはサーバーが検出せず、vite:error は出なかった(文書の例は構文エラー)。import の解決の失敗では出た')
put('F-50 F-51 F-52', D, '', RUN, '動かした 15 通りで DEV は PROD の逆。値は文字列。シェルの VITE_ の変数はクライアントに出る')
put('F-53', I, '', RUN, '空文字の環境変数は「ある」に入り、.env の値より優先される')
put('F-54', M, 'M-2', RUN, 'env:81 は「変えたら再起動する」、srv:314 は env ファイルを監視すると書く。実際は .env を変えると自動で再起動した')
put('F-55 F-56', D, '', RUN, '例のとおり')
put('F-57', I, '', RUN, '別のファイルの変数もシェルの変数も展開される')
put('F-58', X, 'X-5', RUN, '%MODE% と %VITE_X% は置き換わる。「import.meta.env のどの性質も」のうち %SSR% は置き換わらない')
put('F-59', I, '', RUN, 'VITE_ で始まる名前だけ警告が出る。ほかは黙って残る')
put('F-60', I, '', RUN, 'preview の mode は production。--mode で変わる')
put('F-61 F-62 F-63', D, '', RUN, '文書どおり')
put('F-64', I, '', RUN, 'リンクした CommonJS はそのまま配信され、ブラウザーで「does not provide an export named default」。サーバーは警告しない')
put('F-65', D, '', RUN, '4 つとも変わらなければ古いキャッシュを使う')
put('F-66', X, 'X-6', RUN, '文書の例は package-lock.json や pnpm-lock.yaml。実装が読むのは node_modules/.package-lock.json などで、package-lock.json だけを変えても再実行しない')
put('F-67', D, '', RUN, 'build ではキャッシュを作らない')
put('F-68 F-69', I, '', RUN, '.html がなくても動く(要求のときに見つける)。CommonJS を exclude するとブラウザーで import のエラー。サーバーは警告しない')
put('F-70 F-71', D, '', RUN, '毎回作り直す。disabled は警告を出して最適化を止める')
put('F-72', I, '', RUN, '既存の依存のファイルが変わらなければ再読み込みしない。共通の部分ができると再読み込みする')
# ---- 待ち ----
put('W-01 W-02 W-03 W-04 W-05', I, '', RUN, '65535 まで試して「No available ports found」。EADDRNOTAVAIL はすぐ失敗。別のアドレスで使用中でも使用中と判定。strictPort は listen() の拒否、CLI は終了コード 1。再起動の後も同じポート')
put('W-06', I, '', RUN, '502、本文は空。エラーを記録し、サーバーは動き続ける')
put('W-07', U, 'U-13', RUN, '転送先が応答の途中で切ると、クライアントは 4 秒たっても待ち続けた')
put('W-08 W-09 W-10 W-11', I, '', RUN, '既定の期限はない。クライアントの中断は転送先に伝わる。WebSocket は転送先が死んでいればすぐ閉じ、黙っていれば開いたまま。やり直さない')
put('W-12', I, '', RUN, '切り替えた先も失敗すると「failed to connect to websocket」と今の構成をコンソールに出す')
put('W-13', X, 'X-2', RUN, '文書は「接続の期限」。実装は ping の間隔にだけ使う(クライアントの setInterval)')
put('W-14 W-15 W-16 W-17', I, '', RUN, '戻ると全体を再読み込みする。戻らなければ 1 秒ごとに試し続ける。切断中の変更は再読み込みで取り戻す。別の Vite が同じポートに立つと、その画面に再読み込みされる')
put('W-18 W-19', U, 'U-9', RUN, '取得や実行に失敗するとコールバックは undefined で呼ばれる。古いモジュールの dispose は済んでいて、次の更新でもう一度呼ばれる。コンソールには「hot updated」と出る')
put('W-20', U, 'U-8', RUN, '取得が終わらないと、ほかのモジュールの更新も黙って止まる。期限はない。server.close() も終わらない')
put('W-21', I, '', RUN, '取得の途中に次の更新が来ても、順に適用して最後の内容になる')
put('W-22', U, 'U-11', RUN, '依存に構文エラーがあると、CLI は ready を出した直後に終了コード 1 で落ちる。JS API では未処理の拒否になり、依存の要求は返らない')
put('W-23 W-24 W-25 W-26 W-27', I, '', RUN, '進行中は待たせる。期限はない。古い版のクエリは 504。4 つの連鎖でも再読み込みは起きなかった。listen は warmup を待たない')
put('W-28', U, 'U-2', RUN, '最初の変更から約 50 ms 以内の次の書き込みはイベントにならず、サーバーもブラウザーも前の内容のままになる(18/18)。既知(#23719)')
put('W-29 W-30 W-31 W-32', I, '', RUN, '削除は更新として送られ、取得が 404 で失敗する。ブラウザーを開けなくても続行。残ったロックは見分ける。同時の起動は片方だけが取る')
put('W-33', U, 'U-14', RUN, '一度つながった後の切断中の hot.send は、ためずに捨てる(コンソールに SendBeforeConnectError)')
put('W-34', U, 'U-8', RUN, 'dispose が例外を投げると、そのモジュールは再読み込みまで更新できない。終わらない Promise を返すと、ほかのモジュールの更新も黙って止まる')
put('W-35 W-36', I, '', RUN, 'SIGTERM はすぐ切る(進行中の要求は ECONNRESET)。標準入力が閉じても終了する。不正な設定での再起動は失敗を記録し、古いサーバーが残る')
put('W-37', O, '', RUN, 'troubleshooting に「循環の中なら全体の再読み込み」とある。実際も再読み込みで止まった')
# ---- 値 ----
put('V-01 V-02 V-03', I, '', RUN, 'クライアントは繰り上がったポートに追従する。host は CLI が勝つ。preview.headers は server.headers を引き継ぐ(文書に既定の記載なし)')
put('V-04', D, '', RUN, '4173 のまま')
put('V-05', I, '', RUN, '両方にあると ws の値が勝つ')
put('V-06', D, '', RUN, '文書の順になった')
put('V-07', D, '', RUN, '.env.[mode] が .env.local に勝つ。env:75 が答えていた(台帳で根拠なしとしたのは付け間違い)')
put('V-08', I, '', RUN, 'dev で --mode production でも NODE_ENV は development、PROD は false')
put('V-09', X, 'X-9', RUN, '文書は「NODE_ENV=... は .env にも書ける」。実装が受けるのは development だけで、ほかの値は警告を出して無視する')
put('V-10', D, '', RUN, 'シェルが勝つ')
put('V-11 V-12 V-13', I, '', RUN, '環境変数の追加は preview にも効く。存在しないキーと動的な参照は dev と build で同じ結果。include と exclude の両方にあると事前バンドルされる')
put('V-14', D, '', RUN, '引き継がれ、prune の後は空になる')
# ---- 構造(数値の端) ----
put('K-01', I, '', RUN, '0 は OS が選ぶ')
put('K-02 K-03', U, 'U-5', RUN, '-1、小数、true は listen() の外に未処理の例外が出てプロセスが落ちる。null は「Port null is in use」と出てポート 1 で待ち受けた。65536 以上や NaN は「No available ports found」')
put('K-04', I, '', RUN, 'abc と 99999 は「No available ports found between abc and 65535」。空文字は OS が選んだポート。-1 と小数は Node のスタックトレースで終了')
put('K-05 K-06', I, '', RUN, 'preview は範囲外を拒否する。ws.port の NaN や文字列は黙って通る')
put('K-07', U, 'U-5', RUN, '負、2^31 以上、文字列("30s")のとき、クライアントが約 4 ms ごとに ping を送り続けた(2.5 秒で 625 回)。0、NaN、Infinity は既定に戻る')
put('K-08', I, '', RUN, '不正な clientPort は WebSocket の生成で失敗し、コンソールにエラー')
put('K-09', U, 'U-5', RUN, 'interval が負や文字列だと「file watcher error」を出し続け、CPU を 1 コア使い切り、変更を検出しない')
put('K-10', U, 'U-5', RUN, 'proxyTimeout: -1、Infinity、timeout: "200" は、最初の転送で未処理の例外になり CLI のプロセスが落ちる。0 と NaN は期限なし')
# ---- 構造(書式) ----
put('K-11', U, 'U-6', RUN, "host: '' は全アドレスで待ち受け、URL を http://:port/ と表示する。数値や null は TypeError で落ちる")
put('K-12', U, 'U-6', RUN, "配列でなく文字列だと部分一致になり、空の Host も通る。'*' はワイルドカードではない。スキーム付きやポート付きは黙って一致しない")
put('K-13 K-14', I, '', RUN, "不正な正規表現は起動時に SyntaxError。/ で始まらないキーは黙って一致しない。'' や / は全部を転送する。スキームのない target は要求のときに 502")
put('K-15', U, 'U-4', RUN, "cors に文字列('https://my-site.test')、配列、数値、null を渡すと Access-Control-Allow-Origin: * になる。{ origin: 5 } はどの Origin も映す")
put('K-16 K-17 K-18 K-19 K-20', I, '', RUN, "改行入りのヘッダーは全要求が 500。hmr に文字列を渡すと {0: 'x'}。protocol が 'wss:' だと黙って HMR が効かない。一覧にないレベル名は黙って残る")
put('K-21', I, '', RUN, '存在しないパスは記録して続行(文字列と不正な glob は動かしていない)')
put('K-22', I, '', RUN, 'watch: true、false、[] は既定と同じで、監視は続く')
put('K-23 K-24 K-25', I, '', RUN, "昔の値('ssr'、'html')は通る。strict: 'false' は厳格のまま。allow や deny に文字列を渡すと起動時に TypeError")
put('K-26', U, 'U-6', RUN, "deny: ['{.env'] のような閉じていない glob は、エラーにならず何にも一致しない。.env が配信される")
put('K-27 K-28', I, '', RUN, 'origin はスキームなしでも通る。open は絶対 URL(//example.com)もそのまま開く')
put('K-29', I, '', RUN, '未知のオプションは「Unknown option」で終了コード 1')
put('K-30', U, 'U-7', RUN, '一覧にない値(debug、INFO)だと、起動の表示もエラーも何も出なくなる')
put('K-31', I, '', RUN, "空文字は既定の mode。'../x' や空白入りはそのまま通る。local はエラー")
put('K-32', U, 'U-6', RUN, "--host '' と --host 0 は全アドレスで待ち受け、「Network: http://0:port/」と表示する。--host=false は名前解決のエラー")
put('K-33', I, '', RUN, 'エラーで終了。受ける値に runner もある')
put('K-34', I, '', RUN, '存在しない root でも起動し 404 を返す。未知のコマンド名(vite start)は root として扱われる')
put('K-35', X, 'X-7', RUN, '文書は dotenv を使うと書く。実装は Node の parseEnv。BOM 付きのファイルは先頭の変数が消え、「KEY: value」は読まれない(dotenv 16.6.1 はどちらも読む)')
put('K-36 K-37 K-38', I, '', RUN, '自己参照と輪は空文字や元の文字列になり、止まらない。VITE_ だけのキーも出る。小文字は出ない。HTML の値はエスケープせずに入る')
put('K-39 K-40', I, '', RUN, '別名や空白入りは境界にならず全体の再読み込み。?. と accept (空白) は効く。存在しない依存は 500。動的な依存は自分を受ける扱い')
put('K-41 K-42', I, '', RUN, '循環参照と BigInt は送られず、コンソールにエラー。関数は undefined で届く。イベント名は空文字でも通る')
put('K-43 K-44', I, '', RUN, "解決できない名前は警告。'dep >' と '' は起動時にエラー。'> dep' は黙って通る。include に文字列を渡すと 1 文字ずつ警告、exclude に文字列を渡すと 500。entries の一致なしは黙って続行")
put('K-45', I, '', RUN, '前後の空白は除かれ、空の要素は無視される')
# ---- 否定形 ----
put('N-01 N-02 N-03', I, '', RUN, '44 通りの書き方で .env の中身は出なかった(200 の応答は index.html か Worker の包み)')
put('N-04', X, 'X-4', RUN, '許可されたモジュールが .env を import した後は、/.env と /.env?raw が中身を返す(文書は deny が allow より優先)')
put('N-05', D, '', RUN, '.env を指すリンクは配信される(文書は保証できないと書く)。allow の外を指すリンクも配信された')
put('N-06 N-07', I, '', RUN, '22 通りの書き方で allow の外の中身は出なかった(1 つは 500)')
put('N-08', X, 'X-4', RUN, 'allow の外のファイルは、import を消した後もサーバーを止めるまで配信され続ける(文書は「import されていなければ 403」)')
put('N-09 N-10', I, '', RUN, 'allow の外の .html は 403。許可されない Host では WebSocket は 400')
put('N-11', U, 'U-6', RUN, "比較は大文字と小文字を区別する。設定に ['MyHost.Test'] と書くと、ブラウザーが送る myhost.test は 403 になる。末尾のドットも 403。Host のない HTTP/1.0 は通る")
put('N-12', D, '', RUN, 'HTTPS では検査を飛ばす')
put('N-13', I, '', RUN, 'VITE_X=$DB_PASSWORD と書くと、秘密の値がビルドの出力に入る')
put('N-14 N-15', D, '', RUN, '%DB_PASSWORD% は置き換わらない。開発中の import.meta.env に VITE_ 以外は入らない')
put('N-16 N-17', I, '', RUN, '応答の本文は Origin によらず返る(ブラウザーでは未確認)。Origin 付きの WebSocket はトークンが要る。Origin なしはトークンなしでつながる')
put('N-18', X, 'X-3', RUN, 'ws: false でもクライアントは接続を 2 回試み、コンソールにエラーを出す。hot.send は TypeError を記録する')
put('N-19', D, '', RUN, 'watch: null では .env や設定を変えても再起動しない')
put('N-20 N-21', I, '', RUN, "キーが / や '' だと /@vite/client と HTML も転送される。JavaScript API はロックを作らない")
put('N-22', U, 'U-1', RUN, '--force の起動中は新しい版のクエリになる。次の普通の起動では版のクエリが元に戻り、ブラウザーはキャッシュにある作り直す前の内容を使う(サーバーの中身は新しい)')
put('N-23', I, '', RUN, 'そのまま配信される。CommonJS はブラウザーで import のエラー')
# ---- 待ち(相手側) ----
put('P-01', I, '', RUN, '気づかない。再接続のときの全体の再読み込みで取り戻す')
put('P-02', U, 'U-15', RUN, '確認の応答はない。更新が失敗しても、サーバーの記録は「hmr update」のまま')
put('P-03', I, '', RUN, '戻ると再読み込みする')
put('P-04 P-05', U, 'U-14', RUN, '確認の応答はない。切断中に送った分は捨てられ、再接続のときページが再読み込みされる')
put('P-06', U, 'U-13', RUN, '応答が途中で失われると、クライアントは待ち続ける。やり直しの指針はない')
put('P-07 P-08 P-09', I, '', RUN, '中断は転送先に伝わる。再起動で進行中の転送は ECONNRESET になり、転送先は処理を続ける。新旧の依存が混ざる状態は一瞬起き、すぐ再読み込みで揃う')
put('P-10', D, '', RUN, '別の版を入れてロックファイルが変われば、版のクエリが変わる')
put('P-11 P-12', I, '', RUN, '切断中の記録は捨てる。再接続では全体を再読み込みするので、古い状態は残らない')

ITEMS = collections.OrderedDict([
    ('U-1', ('中', '中', '--force で作り直した依存が、次の普通の起動でブラウザーの古いキャッシュに戻る')),
    ('U-2', ('中', '中', '約 50 ms 以内の 2 回目の書き込みを取りこぼす(既知 #23719)')),
    ('U-3', ('低', '中', 'プロキシの rewrite の例外で、開発サーバーのプロセスが落ちる')),
    ('U-4', ('中', '中', 'cors に型の違う値を渡すと、すべての Origin を許可する')),
    ('U-5', ('低', '低', '数値の設定を検査しない(ポート、ws.timeout、監視の間隔、プロキシの時間)')),
    ('U-6', ('低', '低', 'host の空文字、allowedHosts の文字列や大文字、deny の不正な glob')),
    ('U-7', ('低', '低', '--logLevel に一覧にない値を渡すと、エラーも出なくなる')),
    ('U-8', ('低', '低', '終わらない取得や dispose で、HMR が黙って止まる')),
    ('U-9', ('低', '低', '失敗した更新の後、dispose 済みの古いモジュールが残り、もう一度 dispose される')),
    ('U-10', ('低', '低', 'dispose を複数回登録すると、最後の 1 つだけが残る')),
    ('U-11', ('低', '低', '事前バンドルの失敗で、CLI のプロセスが落ちる')),
    ('U-12', ('低', '低', 'https: true や {} で、黙って応答できないサーバーが立つ')),
    ('U-13', ('低', '低', 'プロキシの先が途中で切れたとき、クライアントが待ち続ける')),
    ('U-14', ('低', '低', '切断中の hot.send は捨てられ、届いたかの確認もない')),
    ('U-15', ('低', '低', 'サーバーは、更新が適用されたかを知らない')),
    ('X-1', ('低', '低', 'accept の配列のコールバックは、失敗のとき空の配列にならない')),
    ('X-2', ('低', '低', 'ws.timeout は接続の期限ではなく ping の間隔')),
    ('X-3', ('低', '低', 'ws: false でもクライアントは接続を試みる')),
    ('X-4', ('低', '低', 'import の記録が、deny と allow の検査を越える')),
    ('X-5', ('低', '低', 'HTML の %SSR% は置き換わらない')),
    ('X-6', ('低', '低', 'ロックファイルとして読むファイルが、文書の例と違う')),
    ('X-7', ('低', '低', '.env の読み取りは dotenv ではない(BOM で先頭の変数が消える)')),
    ('X-8', ('低', '低', '素の JS の構文エラーでは vite:error が出ない')),
    ('X-9', ('低', '低', '.env の NODE_ENV は development しか効かない')),
    ('M-1', ('低', '低', 'プロキシの例のオブジェクトに、同じキーが 2 回ある')),
    ('M-2', ('低', '低', '.env を変えたときの再起動(手動と書く所と、監視すると書く所)')),
])

rows = list(csv.reader(open('ledger-before-collation.tsv', encoding='utf-8'), delimiter='\t'))
head, body = rows[0], rows[1:]
assert len(body) == 203, len(body)
ids = [r[0] for r in body]
assert set(ids) == set(V), (set(ids) - set(V), set(V) - set(ids))
for i, (v, item, how, note) in V.items():
    assert (item == '') == (v not in (X, M, U)), (i, v, item)
    assert item == '' or item in ITEMS, item
out = io.StringIO()
w = csv.writer(out, delimiter='\t', lineterminator='\n')
w.writerow(head + ['判定', '項目', '確かめ方', 'メモ'])
for r in body:
    w.writerow(r + list(V[r[0]]))
open('ledger-final.tsv', 'w', encoding='utf-8').write(out.getvalue())

HIT = (X, M, U)
src = collections.OrderedDict()
for r in body:
    s = src.setdefault(r[1], collections.Counter()); v = V[r[0]][0]
    s['行'] += 1; s[v] += 1; s['当たり'] += v in HIT; s['根拠あり'] += r[5] == 'あり'
L = []
p = lambda *a: L.append(' '.join(str(x) for x in a))
step1 = [r for r in body if not r[0].startswith('P-')]
silent1 = [r for r in step1 if r[5] != 'あり']; grounded1 = [r for r in step1 if r[5] == 'あり']
p('試行 9 Vite 8.4.2 の集計')
p('手順 1 の台帳:', len(step1), '行。根拠なし', len(silent1), f'({len(silent1)/len(step1):.1%})、根拠あり', len(grounded1))
p('相手側を足した台帳:', len(body), '行')
tot = collections.Counter(V[r[0]][0] for r in body)
p('判定:', '、'.join(f'{k} {tot[k]}' for k in (D, X, M, U, I, O, N)))
hits = sum(tot[k] for k in HIT)
p('当たり:', hits, f'/ {len(body)} ({hits/len(body):.1%})')
p('出どころ別(行、当たり、割合):')
for s, c in src.items(): p(f'  {s}: {c["行"]} 行、当たり {c["当たり"]} ({c["当たり"]/c["行"]:.1%})、根拠あり {c["根拠あり"]}')
ne = [r for r in body if r[7] == '数値の端']; fm = [r for r in body if r[7] == '書式']
p('  構造のうち数値の端:', len(ne), '行、当たり', sum(V[r[0]][0] in HIT for r in ne), '。書式:', len(fm), '行、当たり', sum(V[r[0]][0] in HIT for r in fm))
sv = collections.Counter(V[r[0]][0] for r in silent1)
p('手順 1 の根拠なしの行の行き先:', '、'.join(f'{k} {sv[k]}' for k in (I, U, X, M, O, N, D) if sv[k]))
p(f'  ほかの文書だけの割合: {sv[O]}/{len(silent1)} ({sv[O]/len(silent1):.1%})')
gv = collections.Counter(V[r[0]][0] for r in grounded1)
p('手順 1 の根拠ありの行:', '、'.join(f'{k} {gv[k]}' for k in (D, X, M, N) if gv[k]), f'。食い違いと文書内の食い違い {gv[X]+gv[M]}/{len(grounded1)} ({(gv[X]+gv[M])/len(grounded1):.1%})')
how = collections.Counter(V[r[0]][2] for r in body)
p('確かめ方:', '、'.join(f'{k} {v}' for k, v in how.items()))
p('項目:', len(ITEMS), '個')
wt = collections.Counter(v[1] for v in ITEMS.values()); wd = collections.Counter(v[0] for v in ITEMS.values())
p('  今ある実装で: 高', wt['高'], '中', wt['中'], '低', wt['低'], '。文書だけで使う人にとって: 高', wd['高'], '中', wd['中'], '低', wd['低'])
for k, (a, b, t) in ITEMS.items():
    rs = [i for i in ids if V[i][1] == k]
    p(f'  {k} [{a}/{b}] {t} ← {"、".join(rs)}')
open('summary.txt', 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('\n'.join(L))
print('sha256 ledger-final.tsv', hashlib.sha256(out.getvalue().encode()).hexdigest()[:16])
