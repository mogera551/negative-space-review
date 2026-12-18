# 指摘(アップロード待ち行列 upload-queue)

- 始め: 2026-12-18T00:26:16.507Z
- 終わり: 2026-12-18T00:44:35.495Z(時計で約 18 分。ひととおり見たあと二巡目に入り、無通信タイムアウトの効く範囲(F-13)、乱数での再入検査の確かめ直し、テストの安定性、大きな同時送信数、keep-alive の使い回しを追加で見て、新しい問題が出なくなったところで終えた)

重さの内訳: 高 1 件(F-1)、中 2 件(F-2、F-13)、低 11 件(F-3〜F-12、F-14)。F-1 と F-2 は同じ原因(本文の途中で応答が来たときに要求を後始末しない)から出ている。

対象: spec/brief.md、spec/SPEC.md(target/SPEC.md と同じ内容であることを diff で確認)、target/src/*.ts、target/test/*.ts。
動かしたもの: `npm test`(45 件すべて成功)、work/ の確かめ用スクリプト(dist を読み込み、偽サーバーは node:http)。
dist は src を tsc でコンパイルし直したものと一致(違いは .map のパスだけ)なので、dist で確かめた結果は src の結果とみなせる。

---

### F-1 本文を送っている途中に 2xx 以外の応答が来ると、要求を終わらせずに放置し、接続が残り続ける(30 秒のタイムアウトも効かない)
- 場所: target/src/transport.ts 61-72 行(`response` で 2xx 以外なら `finish(error)` するだけ)、74-90 行(`writeNext` は `settled` なら `return` するだけで、`request.end()` も `request.destroy()` もしない)
- 内容: サーバーが本文を読み終える前に応答を返すと(大きすぎるファイルへの 413、混んでいるときの 503 など。HTTP ではよくある返し方)、送信側は `failed` / 再送に進むが、元の要求は `end()` も `destroy()` もされないまま残る。このためソケットが開いたままになる。仕様にある「30 秒無通信で `UploadTimeoutError`」のタイマーも、要求が決着した後は効かず、接続はサーバーが閉じるまで残った。結果として、(a) `onIdle()` が解決しても Node のプロセスが終わらない、(b) 再送のたびに新しい接続を張るので、`concurrency` を超える数の接続が開いたままになる(仕様「同時に送るのは concurrency 本まで」に反する)、(c) 長く動くプロセスでは接続とメモリが漏れ続ける。
- 種類: バグ
- 重さ: 高
- 再現:
  - work/e10-server.mjs(本文を読まずに 503 を返し、サーバーからは接続を切らない。80 秒で終わる)と work/e10-client.mjs(32 MiB、retries 1)を別プロセスで動かした。出力: `client onIdle at 113 ms` → `client process exit at 79157 ms`。サーバー側の開いた接続数は 10 秒〜70 秒の間ずっと `open=2`(1 ファイル、2 回送信の 2 本とも残った)。30 秒を過ぎてもタイムアウトで切れていない。
  - work/e02c-leak-pileup.mjs(concurrency 1、retries 0、16 MiB × 5 本、サーバーは本文を読まずに 413): `terminal failed,failed,failed,failed,failed` のあと `concurrency 1 なのに開いたままの接続数(サーバー側): 5`。
  - Node 既定のサーバー(keepAliveTimeout 5 秒)を相手にした work/e02-early-error-leak.mjs では、サーバー側が数秒で切るので 11 秒後には 0 本になった。つまり、接続が片付くかどうかはサーバー任せになっている。
- 確かめたか: 動かした

### F-2 本文を送っている途中に 2xx が来ると、本文を途中までしか送っていないのに `done` を出し、`progress` の最後が `total` にならない
- 場所: target/src/transport.ts 61-67 行、74-90 行。SPEC.md「queue.on / queue.off」の表の `progress` 行(「最後は `sent === total`」)、`done` 行
- 内容: サーバーが本文を読み終える前に 2xx を返して応答を終えると、送信側はその時点で `done` を出し、残りの本文は送らない(`request.end()` もしない)。SPEC は `progress` について「最後は `sent === total`」と書いているが、この場合は最後の `sent` が `total` よりずっと小さいまま `done` になる。また F-1 と同じく、要求が放置されて接続が残る。SPEC はこの場合に `done` とするのか失敗とするのかを決めていない(`done` の定義は「2xx を返し、応答本文を読み終えたとき」だけ)。利用者は `done` を「全部届いた」と受け取るのが自然なので、少なくとも文書で扱いを決めるべき。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: work/e01-early-2xx.mjs(64 MiB を送る。サーバーは 20 ms 後に本文を読み終えずに 200 を返す)。出力:
  `onIdle after 30 ms` / `progress count 284 last sent 18546688 total 67108864` / `terminal [ 'done' ]` / 2.5 秒後も `server received bytes: 18612224 open conns: 1`(受け取りは途中で止まり、接続は開いたまま)。
  work/e02c-leak-pileup.mjs 200 でも `done` ×5 のあと開いた接続が 5 本。
- 確かめたか: 動かした

### F-3 再送待ちのファイルが複数あると、後から待ちが明けたものが先に送られる(追加順と逆になる)
- 場所: target/src/queue.ts 203-209 行(`pending.unshift(item)`)。SPEC.md「順番と同時送信数」
- 内容: 再送待ちが明けたファイルを、1 本ずつ待ち行列の先頭に `unshift` するため、pause 中などに複数の再送待ちが明けると、最後に明けたものが一番前になる(LIFO)。SPEC は「追加した順(FIFO)に送り始める」「待ち時間が過ぎたら待ち行列の先頭に戻り」とだけ書いており、再送どうしの順番を決めていない。追加順の原則からは a → b が自然。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/e05b-retry-order-lifo.mjs(concurrency 2。a, b が届いた時点でサーバー側から `pause()`、a → b の順に 503。待ち 30 ms が両方過ぎてから `resume()`)。2 回とも出力 `全体の届いた順: a,b,b,a,c,d`(再送は b が先)。
- 確かめたか: 動かした

### F-4 孤立したサロゲートを含む `name` で `TypeError` ではなく `URIError` が出る
- 場所: target/src/queue.ts 224 行(`buildUrl` の中の `encodeURIComponent`、346 行)、`validateFile`(324-340 行)。SPEC.md「queue.add」(「誤った引数は `TypeError` を投げ」)
- 内容: `name` に対になっていないサロゲート(`'a\uD800b'` など)が入っていると、`encodeURIComponent` が `URIError: URI malformed` を投げ、そのまま `add()` から出る。SPEC は誤った引数を `TypeError` と決めている。待ち行列に何も入らない点は守られている(`items.set` より前に投げる)。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: work/e03-validation.mjs。出力 `name 孤立サロゲート => URIError URI malformed`
- 確かめたか: 動かした

### F-5 `concurrency` / `retries` に数値以外を渡したときの例外の型が文書で決まっていない(実装は `RangeError`)
- 場所: SPEC.md「createUploadQueue(options)」(「`endpoint` の型・形式の誤りは `TypeError`、`concurrency` / `retries` の範囲外は `RangeError`」)。target/src/queue.ts 315-320 行
- 内容: SPEC は `endpoint` については型の誤りを `TypeError` と書くが、`concurrency` / `retries` の型の誤り(文字列 `'2'`、`null` など)については書いていない。実装は型の誤りも `RangeError` にしている。`endpoint` の扱い(型の誤り → `TypeError`)と揃っておらず、一般的な慣習(型の誤りは `TypeError`)とも違う。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/e03-validation.mjs。出力 `concurrency "2"(文字列) => RangeError ...`、`concurrency null => RangeError ...`、`retries "1" => RangeError ...`
- 確かめたか: 動かした

### F-6 `on()` が関数でないリスナーを受け付け、イベントのたびに uncaughtException になる
- 場所: target/src/queue.ts 267-270 行(`on`)。SPEC.md「queue.on / queue.off」
- 内容: `on('progress', 123)` のような関数でないリスナーをそのまま登録する。登録の時点では何も起きず、イベントが出るたびに `listener is not a function` がマイクロタスクで投げ直され、uncaughtException になる(既定ではプロセスが落ちる)。誤りが、原因から離れた所で、何度も出る。SPEC は知らないイベント名だけを `TypeError` と決めていて、リスナーの検査を決めていない。登録時に `TypeError` にするのが自然。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/e03-validation.mjs で `on(progress, 関数でない) => ok registered`。work/e04-listener-throw.mjs nonfn で `uncaught 12 [ 'boom-progress', 'boom-done', 'listener is not a function' ]`(3 ファイルとも `done` までは進む)。
- 確かめたか: 動かした

### F-7 同じリスナーを 2 回 `on` しても 1 回しか呼ばれない(文書にない)
- 場所: target/src/queue.ts 117-119 行(リスナーを `Set` で持つ)、267-275 行。SPEC.md「queue.on / queue.off」
- 内容: リスナーを `Set` で持っているので、同じ関数を 2 回登録しても 1 回しか呼ばれず、`off` 1 回で完全に外れる。Node の `EventEmitter` は 2 回呼ぶので、それに慣れた利用者には意外な動きになる。どちらでもよいが、SPEC はこの点を書いていない。あわせて、emit 中に `off` したリスナーがその回はまだ呼ばれること(配列の写しで回しているため)も書かれていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/e03-validation.mjs。出力 `同じリスナーを 2 回 on したときの呼ばれた回数: 1`
- 確かめたか: 動かした

### F-8 `failed` が「サーバーに届いていない」ことを意味しない点、タイムアウト後の再送で同じ本文が 2 回届く点が文書にない
- 場所: SPEC.md「queue.cancel(id)」「イベント」の表、「送り直し」
- 内容: (1) 本文を送り終えて応答を待っている間に `cancel()` すると、サーバーは全部受け取っているのに `failed`(AbortError)になる。(2) 本文を送り終えた後、応答が 30 秒(テストでは短くした値)来ないと `UploadTimeoutError` で再送し、サーバーには同じ本文が 2 回届く。どちらも仕組み上避けにくいが、SPEC は `failed` を「送れなかった」と読めるように書いており、利用者が「failed ならサーバーには無い」と考えて誤った処理をするおそれがある。PUT が冪等であることを前提にしている点も書かれていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/e14-after-full-body.mjs。出力 `(1) server received bodies: [ 1000, 1000 ] terminal: [ 'done' ]`、`(2) cancel -> true server received: [ 1000 ] terminal: [ 'AbortError:::Upload was cancelled' ]`
- 確かめたか: 動かした

### F-9 依頼は「送信に失敗したら送り直す」だが、SPEC は 3xx / 4xx(408・425・429 以外)を送り直さないことにしている
- 場所: spec/brief.md(「送信に失敗したら、retries 回まで(既定 3)送り直してください」)、SPEC.md「送り直し」の表、「判断したことのまとめ」
- 内容: 依頼は失敗の種類を区別せずに「送り直す」と書いている。SPEC は 400 / 401 / 403 / 404 / 413 / 3xx などを送り直さないと決めている。理由は書かれていて、まとめにも「判断」として載っているので筋は通っているが、依頼の文面とは違うので、依頼者の確認が要る。また、`cancel()` で `failed` を出すことも、依頼の `failed` の意味(送信の失敗)を広げている。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: work/e08-status.mjs(retries 2)。出力 `400 sends 1 failed ...`、`404 sends 1 failed ...`、`301 sends 1 failed ...`(実装は SPEC のとおり)
- 確かめたか: 動かした

### F-10 「判断したことのまとめ」に載っていない判断がある
- 場所: SPEC.md「判断したことのまとめ(依頼に書かれていなかった点)」
- 内容: まとめには 6 点しかないが、本文には依頼に書かれていない判断がほかにもある。例: `name` の `/` を `%2F` にして URL の 1 区切りにする(依頼の `PUT {endpoint}/{name}` は `a/b.txt` を下の階層と読む余地もある)、`endpoint` のクエリを残して `name` をパスに入れる、`"."` / `".."` を受け付けない、3xx を追わない、`Retry-After` を見ない、リスナーの例外を投げ直して uncaughtException にする(既定ではプロセスが終わる)、`data` を複製しない、再送の `progress` は 0 からやり直す。依頼者が確かめるべき判断がまとめから漏れている。
- 種類: その他
- 重さ: 低
- 再現: 未確認(文書の照合。挙動そのものは work/e07-url.mjs、e08-status.mjs、e04-listener-throw.mjs で SPEC 本文どおりであることを確認)
- 確かめたか: 読んだだけ

### F-11 再送の判定と間隔: 429 を `Retry-After` を見ずに合計 0.7 秒で諦める、501 などの恒久的な 5xx も送り直す
- 場所: target/src/errors.ts 37-44 行、target/src/queue.ts 73-75 行。SPEC.md「送り直し」
- 内容: 既定(retries 3)では待ち時間が 100 + 200 + 400 ms で、429(Too Many Requests)や 503 で `Retry-After` を返されても約 0.7 秒のうちに 4 回送って `failed` になる。429 を「送り直す」としながら、送り直しが効くほど待たないので、実質的には意味が薄い。また 5xx をすべて送り直すので、501 Not Implemented や 505 のように何度送っても同じ結果になるものも送り直す(SPEC が 4xx を送り直さない理由として挙げる「何度送っても同じ結果になる」と同じ性質)。SPEC に書かれたとおりの動きなので、設計上の懸念として挙げる。
- 種類: その他
- 重さ: 低
- 再現: work/e08-status.mjs。出力 `501 sends 3 failed UploadHttpError 501 ...`、`429 sends 3 failed ...`。work/e09-progress-delay.mjs で既定の間隔を実測 `gaps between attempts (ms): [ 102, 201, 400 ]`
- 確かめたか: 動かした

### F-12 型宣言: `exactOptionalPropertyTypes` を使う利用者は `concurrency: undefined` を渡せない
- 場所: target/src/queue.ts 5-12 行(`UploadQueueOptions` の `concurrency?: number` / `retries?: number`)
- 内容: 実行時は `concurrency: undefined` を既定値として受け付けるが、型は `number | undefined` を許していないので、`exactOptionalPropertyTypes` を有効にした利用者が「値があれば渡す」書き方(`concurrency: opts.c`)をすると型エラーになる。部品自身はこの設定でビルドしているので、気づきやすい所。
- 種類: その他
- 重さ: 低
- 再現: work/e12-types/consumer.ts を target の tsc で型検査。出力 `error TS2379: Argument of type '{ endpoint: string; concurrency: undefined; }' is not assignable to parameter of type 'UploadQueueOptions' with 'exactOptionalPropertyTypes: true'.`(同時に出た TS1309 は確かめ用の設定の都合で、部品の問題ではない)
- 確かめたか: 動かした

### F-13 無通信タイムアウトが、接続が確立するまでの間(名前解決・TCP 接続中)には効かない
- 場所: target/src/transport.ts 55-59 行(`request.setTimeout(timeoutMs, ...)`)。SPEC.md「送信」(「ソケットが 30 秒間無通信のままなら `UploadTimeoutError` で失敗とする」)
- 内容: `ClientRequest.setTimeout` は、ソケットが接続中のときは接続が終わってからタイマーを掛ける作りのため、接続の確立を待っている間は 30 秒を過ぎても `UploadTimeoutError` にならない。応答のない宛先(パケットを捨てるファイアウォールの向こうなど)では、OS の接続タイムアウト(Linux の既定でおよそ 2 分強)まで、そのファイルが枠を 1 つ占めたままになる。SPEC の「ソケットが 30 秒間無通信のまま」という約束からは、接続中も含まれると読める。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: work/e17-connect-timeout.mjs。外へ通信しないよう、確かめの中だけ `http.globalAgent.createConnection` を差し替えて、ソケットを「接続中」のまま 2 秒置いてからローカルの偽サーバーにつないだ。`timeoutMs: 300` で送ると、出力 `after 2008 ms [ 'done' ]`(300 ms でタイムアウトにならず、接続後にそのまま成功)。実際につながらない宛先での確認はしていない(外部への通信になるため)。
- 確かめたか: 動かした

### F-14 テストが SPEC の約束の一部を確かめていない
- 場所: target/test/queue.test.ts
- 内容: 次の約束にテストがない。本文の途中で応答が来たとき(F-1、F-2 を見逃した)、425 の再送、リスナーが例外を投げても状態が壊れず uncaughtException になること、`progress` が 64 KiB 刻みであること、既定の無通信タイムアウトが 30 秒であること、リスナーの中から `pause` / `resume` / `add` を呼ぶこと(`add` は done でのみ)、`off` を知らないイベント名で呼んだときの `TypeError`、再送待ちが複数あるときの順番(F-3)。
- 種類: その他
- 重さ: 低
- 再現: 未確認(テストを読んだ。抜けている部分の挙動は work/ の e01, e02c, e04, e05b, e08, e09, e16b で別に確かめた)
- 確かめたか: 読んだだけ

---

## 追加の一巡(2026-12-18T00:45:34.230Z から)

前に書いた F-1〜F-14 の判定は書き換えていない。この巡で新しく見つけたものを F-15 から足す。この巡で増えた分の重さは、低 3 件(F-15、F-16、F-17)。

前の判断を変えた所は 1 件。前の巡では viewpoints.md の V-17 で「独自の CA や agent を渡す口がない」ことを依頼の範囲外として指摘にしなかった。この巡で、ヘッダー(認証など)も渡せないこと、それが SPEC の判断のまとめに載っていないことを確かめたので、F-15 として立てた。理由は F-15 と V-20 の前の注記に書いた。V-17 の本文は書き換えていない。

### F-1 への補足(判定は変えない。確かめたことを足すだけ)
- 放置された要求は、接続だけでなく、送ろうとしたデータ(Uint8Array)も握り続ける。利用者が自分の参照を捨てても、メモリは解放されない。F-1 の「接続とメモリが漏れ続ける」を、メモリの面で確かめたもの。重さは前のとおり「高」のまま。
- 再現: work/e25-leak-memory.mjs(`node --expose-gc`。64 MiB × 4 本、retries 0、自分の参照を捨てて GC してから `process.memoryUsage().arrayBuffers` を見る)。出力:
  `読み切って 200(放置なし) → GC 後の arrayBuffers 0 MiB` /
  `途中で 413(放置あり) → GC 後の arrayBuffers 256 MiB, 開いた接続 4`(4 本分のデータがすべて残る)。
- 確かめたか: 動かした

### F-15 送信先に合わせた設定(ヘッダー、agent、TLS の設定)を渡す口がなく、文書もそのことを書いていない
- 場所: target/src/transport.ts 37-43 行(ヘッダーは Content-Type と Content-Length だけ、agent は既定)、SPEC.md「createUploadQueue(options)」「送信」
- 内容: オプションは `endpoint` / `concurrency` / `retries` だけで、`Authorization` などのヘッダー、独自の CA や自己署名の証明書を受け入れる TLS の設定、proxy、agent を渡す手段がない。認証の手段は、URL のクエリ(SPEC の例の `?token=`)か、URL に `user:pass@` を書いて Basic 認証にするやり方しかない(後者は動くが SPEC に書かれていない)。依頼にない機能なので欠けていること自体は判断の範囲だが、実際のアップロード先では、ヘッダーで認証することが多い。それができないこと(それが判断であること)が、SPEC の「判断したことのまとめ」にもない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: work/e20-endpoint-kinds.mjs。`http://user:p%40ss@127.0.0.1:{port}/up` に送ると、サーバーが受けたヘッダーは `auth= Basic dXNlcjpwQHNz`(user:p@ss)で done。ヘッダーを渡す口がないことは型宣言(src/queue.ts 5-12 行)を読んで確認。
- 確かめたか: 動かした

### F-16 TLS の失敗など、何度送っても変わらない通信エラーも送り直す
- 場所: target/src/errors.ts 37-44 行(HTTP 以外のエラーはすべて `true`)、SPEC.md「送り直し」(「通信エラー(接続できない、切れた、など)| する」)
- 内容: HTTP の応答がないエラーは、種類を見ずにすべて送り直す。このため、TLS の握手の失敗(プロトコルの誤り、証明書の検証の失敗など)のように、送り直しても結果が変わらないエラーでも、既定で 4 回接続する。SPEC が 4xx を送り直さない理由に挙げている「何度送っても同じ結果になるため」と同じ性質のものなので、筋が揃っていない。名前解決の失敗(`ENOTFOUND`)も同じ扱いになるはずだが、外部の DNS に問い合わせることになるので試していない。SPEC の表どおりの動きなので、F-11 と同じく設計上の懸念として挙げる。
- 種類: その他
- 重さ: 低
- 再現: work/e21-https-path.mjs(平文の http サーバーに `https://` で送る。retries 3)。出力 `result: Error code=EPROTO msg=write EPROTO ... SSL routines:tls_validate_record_header:wro... | TCP 接続数: 4 | 経過 722 ms`(4 回接続してから failed)。
- 確かめたか: 動かした

### F-17 テストに、時間や空いたポートに頼っていて、環境によっては落ちうるものがある
- 場所: target/test/queue.test.ts 348-364 行(「つながらない送信先は送り直したうえで failed」)、421-438 行(「再送も pause 中は始めない」)
- 内容: (1) 348 行からのテストは、閉じた直後のサーバーのポートを「つながらない送信先」として使う。そのポートを同じマシンの別のプロセスがすぐに使うと、ECONNREFUSED にならない。(2) 421 行からのテストは、再送の待ちを 30 ms にして、`waitFor`(5 ms ごとの見回り)が 1 本目の到着に気づいてから `pause()` する。500 の応答を受けて 30 ms 以内に `pause()` が呼ばれないと、再送が始まってしまい、`started() === 1` が落ちる。CPU が混んでいる CI などでは起こりうる。今回の 3 回の実行ではどちらも通った。
- 種類: その他
- 重さ: 低
- 再現: 未確認(テストを読んだ。`npm test` は 3 回とも 45 件成功)
- 確かめたか: 読んだだけ

---

- 追加の一巡の始め: 2026-12-18T00:45:34.230Z
- 追加の一巡の終わり: 2026-12-18T00:49:09.929Z(全体では 00:26:16 から 00:49:09、時計で約 23 分)
- 全体の重さの内訳(追加の一巡のあと): 高 1 件(F-1)、中 2 件(F-2、F-13)、低 14 件(F-3〜F-12、F-14〜F-17)

---

## 3 巡目(2026-12-18T00:49:40.406Z から)

前に書いた F-1〜F-17 の判定は書き換えていない。この巡では新しい指摘は出なかった。前の指摘を確かめ直して、裏付けが増えたものを補足として足す(どちらも重さは変えない)。

### F-1 への補足 2(判定は変えない)
- 本文の途中で応答する(200 / 413 / 503)サーバーを混ぜた乱数検査でも、各ファイルの `done` / `failed` はちょうど 1 回で、決着した後に余計なイベントは出なかった。つまり、F-1 は待ち行列の約束(イベントと onIdle)は壊さず、接続とメモリだけが漏れる不具合である。一方、`concurrency: 2` で 15 回 × 12 ファイルを送った後、サーバー側には放置された接続が 101 本(別の種では 92 本)開いたままだった。重さは「高」のまま。
- 再現: work/e27-fuzz-early.mjs(種 5 と 77)。出力 `problems 0 server open conns (放置された接続) 101` / `problems 0 server open conns (放置された接続) 92`
- 確かめたか: 動かした

### F-13 への補足(判定は変えない)
- 接続中だけでなく、名前解決(DNS の lookup)の間も、無通信タイムアウトが効かないことを確かめた。名前解決が止まると、OS や DNS の設定で決まる時間まで、枠を 1 つ占めたままになる。重さは「中」のまま。
- 再現: work/e29-lookup-timeout.mjs。外部の DNS に問い合わせないよう、確かめの中だけ `dns.lookup` を差し替え、`slow.test` を 2 秒後に 127.0.0.1 と答えるようにした。`timeoutMs: 300` で送ると、出力 `lookup 差し替えが使われた回数 1 | after 2008 ms [ 'done' ]`(300 ms でタイムアウトにならない)。
- 確かめたか: 動かした

- 3 巡目の始め: 2026-12-18T00:49:40.406Z
- 3 巡目の終わり: 2026-12-18T00:52:07.548Z(全体では 00:26:16 から 00:52:07、時計で約 26 分)
- 全体の重さの内訳(3 巡目のあと): 変わらず。高 1 件、中 2 件、低 14 件。
