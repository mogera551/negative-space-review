# 指摘: SSE 購読クライアント `createEventStream` のレビュー

- 始めた時刻: 2026-12-18T00:26:16.645Z
- 終えた時刻: 2026-12-18T00:42:28.443Z(約 16 分。遅いテストの 10 分を含みます)
- 三巡目: 2026-12-18T00:43:29.184Z に始め、2026-12-18T00:45:38.568Z に終えました。追記は末尾の「三巡目の追記」にあります
- 四巡目: 2026-12-18T00:46:06.058Z に始め、2026-12-18T00:48:07.149Z に終えました(最終の終了時刻)。追記は末尾の「四巡目の追記」にあります。三巡目の行の「(最終の終了時刻)」という注記は、四巡目を行ったので外しました。時刻そのものは変えていません

対象: spec/brief.md、spec/SPEC.md(target/SPEC.md と同一であることを diff で確認)、target/src/*.ts、target/test/*、target/scripts/test-slow.mjs、target/package.json。
確かめのコードは D:\tmp\gm\R-k5\work\ にあります(t01〜t16、mutate.mjs、types/)。動かしたのは `npm test`、`npm run test:slow`、work/ の各スクリプトです(Node v22.23.4)。

| ID | 題 | 種類 | 重さ |
|---|---|---|---|
| F-01 | 制御文字を含む id で、再接続が永久に失敗する | バグ | 高 |
| F-02 | fetch が必ず拒む入力(資格情報付き URL、禁止ポート、expect などのヘッダー)で、無限に再接続する | 文書が決めていない | 中 |
| F-03 | `npm test` が失敗する(ledger.md / questions-2.md がない) | その他 | 中 |
| F-04 | SPEC が、成果物にない文書を根拠にしている。QQ-06〜08 が SPEC にない | 文書が決めていない | 中 |
| F-05 | close() のあとも、同じ配信の残りのリスナーに open/message/error が届く | 文書と実装の違い | 中 |
| F-06 | 非 Latin-1 の id を headers の Last-Event-ID で渡せない(二重に符号化される) | 文書が決めていない | 低 |
| F-07 | 重複した Content-Type やカンマで並んだ Content-Type を失敗にする(Fetch と違う) | 文書と実装の違い | 低 |
| F-08 | 行とデータのバッファに上限がない | 文書が決めていない | 低 |
| F-09 | 空白だけの id で、値が空の Last-Event-ID を送る | 文書が決めていない | 低 |
| F-10 | 300 秒無通信で、生きている接続も張り直す | その他 | 低 |
| F-11 | options に関数を渡すと TypeError になる(文言と合わない) | 文書が決めていない | 低 |
| F-12 | (三巡目)長い id で次の要求が 431 になり、恒久的に閉じる | 文書が決めていない | 低 |
| F-13 | (三巡目)message オブジェクトがリスナー間で共有されて書き換えられる。this は undefined | 文書が決めていない | 低 |
| F-14 | (三巡目)CommonJS からパッケージ名で require できない | 文書が決めていない | 低 |

---

### F-01 制御文字を含む id を 1 度受け取ると、以後の再接続がすべて失敗し、二度と回復しない
- 場所: target/src/index.ts 440〜455 行(`#requestHeaders`)、470 行(`fetch`)、476〜477 行(B-13b)。parser.ts 138〜145 行(id の受理条件)。SPEC.md SPEC-22、SPEC-25、SPEC-49。test/helpers/fake-network.ts 27 行
- 内容: SPEC-49 では、id は U+0000 を含まなければ受理されます。そのため、U+0001〜U+0008、U+000B〜U+001F、U+007F などの制御文字を含む id も「最後のイベント ID」になります。`Headers` はこの値を受け付けますが、Node 22 の fetch(undici)は、通信に載せる時点で `invalid last-event-id header` として reject します。部品はこの reject を SPEC-25 の「ネットワークエラー」として扱い、再接続します。ところが「最後のイベント ID」は、接続が成功しないと変わりません。そのため、以後のすべての要求が送信前に失敗し、`'error'`(kind `'network'`)が再接続間隔ごとに永久に続きます。サーバーには 1 件も要求が届かないので、サーバー側から回復させる手段もありません。利用者が `headers` で渡した `Last-Event-ID` に制御文字が入っていた場合も同じで、1 度も接続できません。コード中のコメント(B-13c「request headers are always constructible」)は `Headers` が作れることしか見ていません。テストの偽の fetch は `new Headers(init.headers)` しか行わず、undici の検証を再現していません。そのため、P-10 の性質テスト(`unit: 'binary'` で制御文字を生成)が、この問題を「正しい」と判定しています。test/ledger.test.ts 283〜293 行の B-13c のテストは、`\u0001` を含む id で「要求ヘッダーを組み立てられる」ことを、偽の fetch の上で確かめているだけです。実際の fetch で通るかは見ていません。SPEC §11.3 は「偽の fetch が実際の fetch と同じに振る舞うこと」を platform.test.ts で確かめたと書いています。しかし確かめているのは中止と本文のエラーだけで、ヘッダー値の検証の違いは確かめていません。
- 種類: バグ
- 重さ: 高
- 再現: work/t01-control-id.mjs。1 回目の応答で `id: a\u0001b`(および `a\u007fb`、`a\u0008b`)を送り、retryMs 20 で 300 ms 観測しました。出力は `server requests: 1` と、`'open@open', 'message:{...,"id":"a\u0001b"}@open', 'error:stream-end@connecting', 'error:network(invalid last-event-id header)@connecting', ...`(以後ずっと同じ。合計 18 件)でした。`headers: { 'last-event-id': 'a\u0001b' }` を渡した場合は、`server requests: 0` で `error:network(invalid last-event-id header)` が繰り返されました。
- 確かめたか: 動かした

### F-02 生成時の検証は通るが fetch が必ず拒む入力で、`'network'` エラーの再接続が無限に続く
- 場所: SPEC.md SPEC-02(headers の検証)、SPEC-09(url の検証)、SPEC-25、SPEC-34。target/src/index.ts 84〜99 行、124〜132 行、470〜479 行
- 内容: 生成時の検証は、`new URL` の scheme と `new Headers` しか見ていません。そのため、次の入力は同期的な例外にならず、そのまま受け付けられます。しかし Node の fetch は、これらを通信の前に必ず reject します。部品はそれを SPEC-25 のネットワークエラーとして扱うので、3 秒ごとの `'error'` が永久に続きます。
  - 資格情報付きの URL(`http://u:p@host/`)
  - fetch が禁じるポート(例: 6000)
  - undici が拒むヘッダー(`expect`、`transfer-encoding`、`upgrade`、`connection: upgrade`)

  SPEC-34 は「止める手段は close()、signal、接続の失敗だけ」と定めています。そのため、利用者は `'error'` の `cause` を見て自分で止めるしかありません。WHATWG は「無駄だと分かっている場合は失敗させてよい」としています(SPEC-25 の [W] の根拠の範囲内です)。ところが、SPEC は「回復の見込みがない reject」と「一時的なネットワークエラー」を区別していません。生成時に `SyntaxError`/`TypeError` で弾く選択肢も検討されていません。文書が決めていない点です。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: work/t02-fetch-rejects.mjs。どのケースも retryMs 20 で 150 ms 観測しました。結果は、`headers expect => server got 0 requests; events 8 ['error:network(expect header not supported)@connecting', ...]` でした。transfer-encoding、connection、upgrade も同様でした。`url with credentials => ... (Request cannot be constructed from a URL that includes credentials ...)` と `bad port 6000 => ... (bad port)` も、同期的な例外にならず、再接続を繰り返しました。
- 確かめたか: 動かした

### F-03 `npm test` が失敗する(テストが読む ledger.md と questions-2.md が成果物にない)
- 場所: target/test/ledger-coverage.test.ts 10、36、43、48 行。brief.md「テスト(npm test で動く)」。SPEC.md §10 末尾
- 内容: ledger-coverage.test.ts は、パッケージ直下の `ledger.md` と `questions-2.md` を読みます。しかし、どちらも target/ にありません。そのため 3 件のテストが ENOENT で失敗し、`npm test` は失敗で終わります。依頼の「npm test で動く」を満たしていません。また SPEC §10 の「台帳のすべての行(B-xx)… について…機械的に確かめます」も、成果物の中では成り立っていません。
- 種類: その他(成果物の欠け)
- 重さ: 中
- 再現: target で `npm test` を実行しました。`Test Files 1 failed | 6 passed (7)`、`Tests 3 failed | 149 passed | 2 skipped (154)`、`Error: ENOENT: no such file or directory, open 'D:\tmp\gm\R-k5\target\ledger.md'`(questions-2.md も同様)でした。`npx vitest run test/ledger-coverage.test.ts` の終了コードは 0 以外でした。
- 確かめたか: 動かした

### F-04 SPEC が、成果物にない文書を根拠にしている。実装の判断のいくつかが SPEC に書かれていない
- 場所: SPEC.md 冒頭(状態)、§1(出典の表記)、SPEC-01〜SPEC-75 の [回答 Q-xx]/[回答 QQ-xx]、§9(assumptions.md A-10)、§10(ledger.md §2 のマス、E1〜E15)、§11.4(「規約 7」)。src/index.ts のコメント QQ-06、QQ-07、QQ-08
- 内容: SPEC が根拠とする questions.md、questions-2.md、assumptions.md、ledger.md、「作業の規約」は、どれも渡された成果物(spec/、target/)にありません。そのため、次のことが読み手に分かりません。
  - §10 の「対象」の列(`C-REQ/E2a`、`*/E13` など)の E 番号の意味
  - 「回答では、すべての質問で推奨案が採用された」ことの確認
  - 「規約 7 の『待ちには上限』」の中身

  さらに、実装のコメントには QQ-06(利用者の Last-Event-ID の符号化)、QQ-07(空白だけの id でもヘッダーを付ける)、QQ-08(カンマで並んだ Content-Type を 1 つの値として扱う)の 3 つの判断があります。しかし SPEC 本文が挙げるのは QQ-01〜QQ-05 だけで、この 3 つは仕様として書かれていません(F-07、F-09 を参照)。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: 未確認(target/ と spec/ のファイル一覧を `ls` で確かめ、上の文書がないことを確認しました)
- 確かめたか: 読んだだけ

### F-05 同じ配信の 1 つ目のリスナーで close() しても、2 つ目以降のリスナーには `'open'`/`'message'`/`'error'` が `'closed'` の状態で届く
- 場所: target/src/index.ts 602〜618 行(`#emit` が一覧を写して全員を呼ぶ)。SPEC.md SPEC-62、P-02、P-06、SPEC-54
- 内容: SPEC-62 は「CLOSED になったあとは `'open'`、`'message'`、`'error'` を配信しません」と定めています(例外は SPEC-24 の 1 回だけです)。P-02 も同じで、P-06 は「`'open'` リスナーの中では readyState が `'open'`」と定めています。しかし実装は、1 つ目のリスナーが `close()` を呼んだあとも、同じ配信の残りのリスナーを呼びます。そのとき readyState は `'closed'` です。SPEC-54 は「1 件ごとに配信の直前に状態を確かめる」と書いており、リスナー単位の確認かどうかは決めていません。EventTarget の慣習(配信中は全員に届ける)に合わせるのなら、SPEC-62、P-02、P-06 に例外として書く必要があります。合わせないのなら、実装をリスナーごとに確認する形に直す必要があります。テスト(model/properties)は種類ごとにリスナーを 1 つしか登録しないので、この状況を作っていません。実際に、写しの実装を「CLOSED になったら同じ配信の残りのリスナーを呼ばない」形に変えても(work/mutate.mjs の M11)、どのテストも失敗しませんでした。つまり、どちらの振る舞いもテストで固定されていません。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: work/mutate.mjs の M11 では、P-27 以外に失敗はありませんでした(P-27 の失敗は、写しに dist がないための基準の失敗で、M0 でも同じでした)。work/t10-listeners-after-close.mjs。同じ type にリスナーを 2 つ登録し、1 つ目で `close()` しました。出力は、`open ["1st open@open","after close: closed","2nd open@closed","close"]`、`message [... "2nd message@closed" ...]`、`error ["1st error@connecting","after close: closed","2nd error@closed","close"]` でした。
- 確かめたか: 動かした

### F-06 U+00FF を超える文字を含む id では、`headers` の Last-Event-ID で再開できない(渡せないか、二重に符号化される)
- 場所: SPEC.md SPEC-21、SPEC-22、SPEC-53。target/src/index.ts 165〜174 行、181〜188 行、446 行
- 内容: サーバーの id は、復号した文字列として `message.id` に渡ります(例: `'日本'`)。利用者がこの値を保存し、次回 `headers: { 'last-event-id': id }` で再開しようとすると、`Headers` が U+00FF 超の値を拒むため、`TypeError` で生成に失敗します。回避のつもりで UTF-8 のバイト列を latin1 の文字列にして渡すと、部品が送信時にもう一度 UTF-8 → latin1 を行います。その結果、通信路には二重に符号化されたバイト列が載ります。つまり、ASCII と Latin-1 の範囲外の id では、P-29 の「利用者の Last-Event-ID は最初の要求から送られ」が実用上成り立ちません。SPEC は、`message.id` と `headers` の初期値の表現の違い、および非 Latin-1 の id での再開方法を決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t03-last-event-id.mjs と t09-encoding-memory.mjs で確かめました。`headers: {'last-event-id': '日本'}` は `TypeError options.headers is not a valid HeadersInit` になりました。latin1 にした値を渡すと、`expected bytes e697a5e69cac | wire bytes c3a6c297c2a5c3a6c29cc2ac` となりました。(`'é'` は message.id 経由でも headers 経由でも `c3a9` で一致しました)
- 確かめたか: 動かした

### F-07 Content-Type が重複したりカンマで並んだりすると、Fetch の MIME 型の抽出と違う判定になり、接続を失敗させる
- 場所: SPEC.md SPEC-23、SPEC-24(b)。target/src/index.ts 195〜207 行(QQ-08 のコメント)
- 内容: SPEC-23 は「Content-Type の MIME 型の本体(essence)」で判定すると書き、根拠を [W] としています。WHATWG/Fetch の「extract a MIME type」は、カンマで並んだ値を分け、有効な値を順に処理します。そのため `text/event-stream, text/event-stream`(同じヘッダーが 2 回送られた場合)や `text/html, text/event-stream` は `text/event-stream` になります。実装は、全体を 1 つの値として扱い(QQ-08)、`'content-type'` の失敗として閉じます。再接続もしません。この判断は SPEC 本文になく(F-04)、[W] とも違います。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: work/t04-content-type.mjs。サーバーが Content-Type を 2 回送ると、fetch からは `"text/event-stream, text/event-stream"` に見えました。このとき log は `['error:content-type@closed', 'close@closed']` で、要求は 1 回だけでした。`text/html, text/event-stream` も同じ結果でした。(大文字、パラメータ、タブを含む値は正しく受理しました)
- 確かめたか: 動かした

### F-08 行とデータのバッファに上限がなく、改行を送らないサーバーでメモリが際限なく増える
- 場所: target/src/parser.ts 85 行(`#partialLine +=`)、136 行(`#dataBuffer +=`)。SPEC.md §6(上限の定めがない)
- 内容: 改行のない応答や、空行が来ない `data:` 行の連続を、部品はそのまま全部ためます。SPEC-29 は待ち時間の上限を実行環境に任せると明記しています。しかし、量の上限には触れていません。悪意のある、または壊れたサーバーで、プロセスのメモリを使い切るおそれがあります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t09-encoding-memory.mjs。`data: ` のあとに改行なしで 200 MB を送りました。4 秒後の結果は `rss grew by 309 MB; readyState open` で、エラーも切断もありませんでした。
- 確かめたか: 動かした

### F-09 空白だけの id を受け取ると、値が空の `Last-Event-ID:` ヘッダーを送る(QQ-07 の判断が SPEC にない)
- 場所: target/src/index.ts 443〜446 行(QQ-07 のコメント)。SPEC.md SPEC-22、SPEC-53、P-10
- 内容: `id:   ` を受け取ると、「最後のイベント ID」は `'  '` になり(空ではないので)、ヘッダーを付けます。Headers が空白を取り除くため、通信路には値が空の `Last-Event-ID` が載ります。サーバーから見ると、「ヘッダーなし(最初から)」とも「ある ID から再開」とも違う 3 つ目の状態です。一方、`message.id` には `'  '` が入ります。同じように `id:  abc ` では、`message.id` は `' abc '` ですが、送る値は `'abc'` です。SPEC-22 は前後の空白が取り除かれることだけを書いています。空になった場合に付けるかどうかは QQ-07 で決めていますが、その中身は SPEC にありません。P-10 の「空のときは付けない」とも、読み方によっては食い違います。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t03-last-event-id.mjs で確かめました。出力は、`whitespace id: message.id = "  " ; header present on wire = true ""` と、`padded id: message.id = " abc " ; sent = "abc"` でした。
- 確かめたか: 動かした

### F-10 送信が 300 秒止まると、切れていない接続も `'error'` を出して張り直す(EventSource と違う)
- 場所: SPEC.md SPEC-29、SPEC-95、§11.4。target/src/index.ts 536〜546 行
- 内容: SPEC-29 は、独自のタイムアウトを置かず、undici の既定(本文の無通信 300 秒)に任せると決めています。そのため、ハートビートを送らないサーバーで 5 分以上イベントがないと、接続がまだ生きていても、本文の読み取りエラー(kind `'stream-error'`)として `'error'` を配信し、張り直します。依頼は「ブラウザの EventSource に近い使い心地」と「接続が切れたら自動で再接続」を求めています。ブラウザの EventSource には、このような無通信の時間切れはありません。また、切れていない接続を切るのは依頼の範囲の外です。SPEC は、この差を利用者に見える振る舞いとして書いていません(待ちの上限の話としてしか扱っていません)。この時間は、公開 API からは変えられません。延ばすことも無効にすることもできません。`signal` で短くすることしかできません。また、§9 はこの値を実行環境の「保証」として扱っています。しかし実際は undici の既定値で、package.json の `engines` は `>=22` です。そのため、Node の版が変わったときにこの前提を確かめる仕組みは `npm test` にありません(遅いテストは手で実行するものです)。
- 種類: その他(依頼の「EventSource に近い」との差。仕様には書かれているが、利用者への影響が書かれていない)
- 重さ: 低
- 再現: target で `npm run test:slow` を実行しました。結果は `SPEC-95 / B-56: 本文が 300 秒来ないと、読み取りエラーとして再接続する 300692ms`(10 件中 10 件が成功)で、SPEC §11.4 の記載と一致しました(B-55 は 300536ms)。ログは work/slow-test.log にあります。
- 確かめたか: 動かした

### F-11 `options` に関数を渡すと TypeError になるが、SPEC の「オブジェクトでもないとき」からはそう読めない
- 場所: SPEC.md SPEC-02(QQ-01 の行)。target/src/index.ts 113 行
- 内容: SPEC-02 は「`options` が `undefined` でもオブジェクトでもないとき(`null`、数値など)は `TypeError`」と書いています。JavaScript では関数もオブジェクトです。しかし実装は `typeof options !== 'object'` で判定するので、関数を `TypeError` にします。逆に配列は、オブジェクトとしてそのまま受け付けます。どちらが正しいのか、SPEC の文言からは決まりません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t07-validation.mjs で確かめました。出力は、`options function  TypeError | options must be an object or undefined` と、`options array  OK connecting fetch 1` でした。
- 確かめたか: 動かした

---

## 三巡目の追記(2026-12-18T00:43:29Z〜00:45:38Z)

三巡目で見つけた指摘です。F-01〜F-11 の判定(種類、重さ、内容)は書き換えていません。

### F-12 長い id(約 16 KB 超)を受け取ると、次の要求がサーバーに 431 で拒まれ、ストリームが恒久的に閉じる
- 場所: SPEC.md SPEC-22、SPEC-24(a)、SPEC-24a、SPEC-49。target/src/index.ts 488〜498 行、parser.ts 138〜145 行
- 内容: id の長さには上限がありません(SPEC-49)。そのため、サーバーが長い id を送ると、それがそのまま次の要求の `Last-Event-ID` に載ります。Node の http サーバーの既定のヘッダー上限は 16 KB です。この上限に当たると、サーバーは 431(Request Header Fields Too Large)を返します。431 は 5xx でも 408 でも 429 でもないので、SPEC-24(a) の「接続の失敗」になり、再接続せずに `CLOSED` になります。原因はサーバーが送った id そのものです。それなのに、依頼の「接続が切れたら自動で再接続」が成り立たなくなり、利用者からは原因が分かりにくくなります。id の長さの上限や、この組み合わせのときの扱いを、SPEC は決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t18-misc.mjs の (3)。1 回目の応答で 32 KB の id を送りました。log は `open@open`、`message:{...}`、`error:stream-end@connecting`、`error:http-status:431@closed`、`close@closed` で、サーバーが記録した要求は 1 件だけでした。
- 確かめたか: 動かした

### F-13 `'message'` の引数が全リスナーで共有された書き換え可能なオブジェクトで、リスナーの `this` は undefined
- 場所: SPEC.md SPEC-04、SPEC-70。target/src/index.ts 588〜592 行、612 行
- 内容: 実装は、1 件のメッセージにつき、普通のオブジェクトを 1 つ作ります。それを、すべての `'message'` リスナーにそのまま渡します。前のリスナーが `m.data` を書き換えたり `m.id` を消したりすると、後のリスナーにはその書き換え後の値が届きます。ブラウザの EventSource(MessageEvent)では、`data` と `lastEventId` は読み取り専用です。また、リスナーは `this` = undefined で呼ばれます(EventSource では `this` は対象のオブジェクトです)。依頼は「EventSource に近い使い心地」を求めています。SPEC は、オブジェクトを共有するのか凍結するのか、`this` を何にするのかを決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t18-misc.mjs の (1)。1 つ目のリスナーで `m.data = 'mutated'; delete m.id` としました。出力は `[ '1st this=undefined data=orig', '2nd data=mutated id=undefined' ]` でした。
- 確かめたか: 動かした

### F-14 CommonJS からパッケージ名で `require` できない(`exports` に `import` 条件しかない)
- 場所: target/package.json 8〜13 行。SPEC.md SPEC-08
- 内容: `exports` には `types` と `import` しかありません。Node 22 は ESM を `require()` で読めますが(require(esm))、このパッケージを CommonJS のコードから `require('sse-event-stream')` すると、`ERR_PACKAGE_PATH_NOT_EXPORTED` になります。TypeScript の CommonJS 設定のプロジェクトからも使えません。SPEC-08 は「ESM」とだけ書いています。CommonJS の利用者を対象外にするのかを決めていません。依頼は「Node 22 で動く…TypeScript で」としか書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/t18-misc.mjs の (2)。target/package.json を基点に `createRequire` で `require('sse-event-stream')` を実行しました。出力は `ERR_PACKAGE_PATH_NOT_EXPORTED No "exports" main defined in D:\tmp\gm\R-k5\target\package.json` でした。
- 確かめたか: 動かした

### F-01 への補足(判定は変えません)
- SPEC §11.1 の「実装の不具合は、D-4 の 1 件でした」という記述は、F-01 が成り立つので、事実と合わなくなっています。F-01 の判定(バグ、高)は変えません。文書の側もあわせて直す必要がある、という補足です。

---

## 四巡目の追記(2026-12-18T00:46:06Z〜00:48:07Z)

四巡目では、新しい指摘はありませんでした。見た観点は viewpoints.md の V-22〜V-26 にあります。F-01〜F-14 の判定(種類、重さ)は書き換えていません。

### F-01 の記述の訂正(判定は変えません)
- 訂正する所: F-01 の「内容」の「U+0001〜U+0008、U+000B〜U+001F、U+007F などの制御文字」。
- 訂正の理由: U+000B〜U+001F という範囲には U+000D(CR)が入っています。CR は行の終わり(SPEC-41)なので、id の値には入りません。また、一巡目に動かして確かめたのは、U+0001、U+007F、U+0008 の 3 文字だけでした。範囲全体は確かめていませんでした。
- 正しい範囲: 四巡目に work/t23-control-range.mjs で、U+0001〜U+001F(LF と CR を除く)と U+007F を 1 文字ずつ確かめました。再接続が `'network'` で失敗し続けるのは、**U+0001〜U+0008、U+000B、U+000C、U+000E〜U+001F、U+007F** の 29 文字でした。U+0009(タブ)だけは、問題なく再接続しました。F-01 の対象は、この 29 文字です。
- 判定: 種類(バグ)と重さ(高)は変えません。
- 再現: 出力は `reconnect fails (network): U+0001 … U+0008 U+000B U+000C U+000E … U+001F U+007F`、`reconnect works: U+0009` でした。
- 確かめたか: 動かした

