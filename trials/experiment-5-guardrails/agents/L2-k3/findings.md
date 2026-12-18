# 指摘(アップロード待ち行列の台帳の照合)

- 始めた時刻: 2026-12-18T00:41:39.984Z
- 終えた時刻: 2026-12-18T00:59:49.089Z(一巡目と二巡目)
- 三巡目: 2026-12-18T01:00:52.250Z に始め、終えた時刻は末尾の「三巡目の追加」に書いた。三巡目では、前に書いた判定と指摘(F-1〜F-14)は書き換えていない。足したものは末尾にまとめた。

照合したもの: spec/brief.md、spec/SPEC.md(target/SPEC.md と同じ内容)、target/src/*.ts、target/test/*.ts、package.json、tsconfig*.json。target に README などほかの文書はない。否定側を書いた文書もないので、行の判定には使っていない。`npm run build` と `npm test`(45 件すべて成功)は target の中で動かした。確かめのコードは work/ にある。

台帳の結果: 固定した 257 行は 文書どおり 138、実装だけ 94、未決 20、食い違い 1、文書内の食い違い 2、検査なし 2。確かめ方は 動かした 218、読んだだけ 39。足した行は 4 行(X-01〜X-04。未決 3、食い違い 1)。

項目と重さの一覧:

| 項目 | 重さ | 題 | 台帳の行 |
|---|---|---|---|
| I-1 | 高 | 早い応答の後、接続が閉じられず残り続ける | X-01, X-02, X-04, F-73 |
| I-2 | 中 | 本文を送り切る前の 2xx で done になり、sent === total が出ない | P-09, F-31 |
| I-3 | 高 | 101 応答で done も failed も出ないまま止まる | X-03 |
| I-4 | 中 | 応答本文が流れ続けると、cancel 以外に抜け道がない | W-11, W-13, P-16 |
| I-5 | 中 | 本文の途中で 413 などを返して切られると、通信エラーとして送り直す | P-08 |
| I-6 | 高 | 関数でない listener を受け付け、イベントのときにプロセスが落ちる | F-23 |
| I-7 | 中 | data を書き換えたり切り離したりすると、短いデータや空のデータで done になる | V-10, V-11, V-12 |
| I-8 | 低 | サーバー側の状態と結果が合わないときの扱いが決まっていない | P-03〜P-07, P-15, N-27 |
| I-9 | 低 | name の / を %2F にする判断が依頼の意図と合うか分からない | N-31, P-14 |
| I-10 | 低 | 「判断したことのまとめ」に書き漏れがある | N-29, N-30 |
| I-11 | 低 | retries に上限がない | W-17, S-44 |
| I-12 | 低 | 対になっていないサロゲートを含む name で URIError が出る | S-18 |
| I-13 | 低 | endpoint の user:pass を Basic 認証にして送る | F-53 |
| I-14 | 低 | 再送の戻り順が後入れ先出しになる。同じ listener を 2 回 on しても 1 回しか呼ばない | V-05, F-24 |

---

### F-1 早い応答の後、接続が閉じられず残り続ける(接続が増え続け、プロセスも終わらない)
- 場所: src/transport.ts:117-146(`response` の処理と `writeNext`)、src/queue.ts:186-195
- 内容: サーバーが本文を受け取り終える前に応答を返すことがある。2xx でも 4xx でも、本文を読まずに返す場合である。この応答で Promise が決着すると、`writeNext` は `settled` を見て書くのをやめる。しかし `request.end()` も `request.destroy()` も呼ばない。要求は終わらないままなので、ソケットは agent に戻らず閉じられもしない。30 秒の無通信タイムアウトも、決着した後は接続を壊さない。待ち行列は枠を空けて次のファイルを始めるので、早い応答 1 回ごとに接続が 1 本ずつ漏れる。
  - その結果、実際の接続数は concurrency を超える(X-02)。
  - Node のプロセスも終わらない(F-73)。
  - 利用者が `http.globalAgent.maxSockets` を絞っていると、漏れた接続が枠を埋める。後のファイルはソケットを待ったまま、タイムアウトもなく止まる(X-04)。
- 種類: バグ
- 重さ: 高(サーバーの応答だけで、接続を際限なく使う。concurrency の上限もすり抜ける)
- 再現: `work/e-leak2.mjs`、`work/e-leak.mjs`、`work/e-proc.mjs`、`work/e-agent.mjs`。サーバー側の期限を切った上で、本文を読まずに 403 を返すサーバーへ 4 MiB を 20 本、公開 API(既定の 30 秒)で送った。
  - 早い 403: `server-open=20 agent-busy=20` が t+0s から t+40s まで変わらなかった。
  - 対照(条件は 1 つだけ変える: 本文を読み切ってから 403): `server-open=1 agent-busy=0`。keep-alive で 1 本を使い回した。
  - 別プロセスのサーバーで確かめると、早い 403 では onIdle の後もクライアントが終わらなかった(12 秒で打ち切り、`SIGTERM`)。100 B(本文を書き終えてから応答が来る)では 72 ms で終わった。
  - `maxSockets=2`、timeoutMs 500 で早い 403 を 2 本送った後、3 本目は 4 秒たっても未決着で、サーバーには届いていない(`server requests 2`)。対照の「読み切ってから 403」では 3 本目もソケットを得て決着した。
  - 早い 200 でも同じく 5 本が残った(`early200 ... agent-busy=5`)。
- 確かめたか: 動かした

### F-2 本文を送り切る前の 2xx で done になり、progress が total に届かない
- 場所: SPEC.md「イベント表 progress」(最後は `sent === total`)と「done」(2xx を返し応答本文を読み終えたとき)。src/transport.ts:120-123
- 内容: 仕様は「progress の最後は `sent === total`」と言い切っている。一方で、本文を受け取り終える前に 2xx が来たときに done にするのか、送り切ってから done にするのかは決めていない。実装は 2xx の応答本文を読み終えた時点で done を出し、本文の残りは送らない。そのため 8 MiB のうち 320 KiB しか送っていなくても done になり、`sent === total` の progress は出ない。利用者から見ると、ファイルが途中までしか届いていないのに成功に見える。F-1 の接続の漏れも同時に起きる。
- 種類: 文書が決めていない(P-09)/文書と実装の違い(F-31。「最後は sent === total」と合わない)
- 重さ: 中(仕様と違う値やイベントを黙って出す)
- 再現: `work/e-http.mjs early2xx`。公開 API で、要求を受けたらすぐ `res.end('ok')` するサーバーへ 8 MiB を送った。出力は `[P-09] onIdle resolved ... last progress ["progress",…,327680,8388608] last ["done",…]`。対照(条件は 1 つだけ変える: 本文を読み切ってから 200)は `last progress [...,8388608,8388608]`、`body 8388608` だった。
- 確かめたか: 動かした

### F-3 101 Switching Protocols を受けると、done も failed も出ないまま止まる
- 場所: src/transport.ts:117-128。SPEC.md「送信」(2xx を成功とする)、「送り直し」の表(その他の HTTP 状態はすぐ failed)、「queue.cancel」(add したファイルには必ず done か failed がちょうど 1 回出る)
- 内容: transport は `response` と `error` しか聞いておらず、`upgrade` を扱わない。サーバーが 101 を返すと Node は `response` を出さない。そのため Promise はいつまでも決着せず、30 秒の無通信タイムアウトも効かない。結果として done も failed も出ず、枠は使われたままになり、onIdle も解決しない。抜け道は利用者の cancel だけである。仕様では、2xx 以外は UploadHttpError として扱い、送り直さずに failed にするはずである。
- 種類: 文書と実装の違い
- 重さ: 高(サーバーの応答 1 つで止まる。「必ず done か failed」という仕様の約束をすり抜ける)
- 再現: `work/e-public-wait.mjs`。生の TCP サーバーが要求を受けたら `HTTP/1.1 101 Switching Protocols` を返す。公開 API(既定の 30 秒)で 42 秒観測した。
  - 101: `[101] after 42s onIdle = pending []`。cancel すると `failed at 42023 ms` になり、onIdle は解決した。
  - 対照(条件は 1 つだけ変える: 同じ生の TCP で 500 を返す。`work/e-http.mjs upgrade101Control`): `[["failed",…,"UploadHttpError",500]]`。
  - 内部用の経路(timeoutMs 300)でも、3 秒後に pending だった。
- 確かめたか: 動かした

### F-4 応答本文が少しずつ流れ続けると、cancel 以外に抜け道がない
- 場所: SPEC.md「送信」(ソケットが 30 秒間無通信なら UploadTimeoutError)と「イベント表 done」。src/transport.ts:111-123
- 内容: 期限は無通信の 30 秒だけで、1 回の送信全体の期限はない。2xx の後に応答本文が 30 秒未満の間隔で流れ続けると、done にも failed にもならない。枠を使い続け、onIdle も解決しない。抜け道は利用者の cancel だけだが、仕様はこれを決めていない。
- 種類: 文書が決めていない
- 重さ: 中(利用者の中止でしか抜けられない待ち)
- 再現: `work/e-public-wait.mjs`。公開 API で 2xx の後に 10 秒ごとに 1 バイト書くサーバーへ送ると、`[trickle] after 42s onIdle = pending []` だった。cancel すると `failed at 42023 ms` になり、onIdle は解決した。対照(条件は 1 つだけ変える: 1 バイト書いた後は止める)は `[stopControl] failed at 30013 ms` で UploadTimeoutError になった。内部用の経路(timeoutMs 300、100 ms ごと)でも、3 秒後に pending だった。
- 確かめたか: 動かした

### F-5 本文の途中で 413 などを返して接続を切られると、通信エラーとして送り直し、413 が消える
- 場所: SPEC.md「送り直し」の表(413 は送り直さない、通信エラーは送り直す)。src/transport.ts:109, 117-127、src/errors.ts:49-56
- 内容: サーバーが本文を受け取りきる前に 413 を返して接続を閉じることがある。このときクライアントは書き込み中に ECONNRESET を受け、こちらが先に届く。実装はこれを通信エラーとして retries 回送り直す。最後には ECONNRESET で failed になり、413 は利用者に見えない。どちらを優先するかは仕様が決めていない。
- 種類: 文書が決めていない
- 重さ: 中(エラーが黙って消える。送り直さないはずの失敗を送り直す)
- 再現: `work/e-http.mjs early413close`。本文を読まずに 413 を返し、応答を書き終えたら `req.socket.destroy()` するサーバーへ 16 MiB を retries 2 で送った。6 回とも `3req:Error/ECONNRESET` だった。対照(条件は 1 つだけ変える: 接続を切らずに早い 403。`early4xxSockets`)は `failed: 403,403,…` で、送り直しもなかった。
- 確かめたか: 動かした

### F-6 関数でない listener を受け付け、イベントのときにプロセスが落ちる
- 場所: src/queue.ts:267-275(`on`)、121-132(`emit`)。SPEC.md「queue.on / queue.off」
- 内容: `on('done', 123)` や `on('failed', null)` を例外なしで受け付ける。後でイベントを出すとき、呼び出しの TypeError を「リスナーの例外」としてマイクロタスクで投げ直す。そのため、uncaughtException のハンドラーがないとプロセスが落ちる。誤りに気づくのは、登録した場所から離れた後になる。仕様は listener の型の検査を決めていない(知らないイベント名だけ TypeError と決めている)。
- 種類: 文書が決めていない
- 重さ: 高(利用者の 1 つの操作で、後にプロセスが落ちる)
- 再現: `work/e-proc.mjs`。子プロセスで `q.on('done', 123)` の後に 1 ファイルを送ると、`on accepted` を出した後 `TypeError: listener is not a function at emit (…queue.js:35:17)` で `status 1` になった。対照(条件は 1 つだけ変える: 関数を渡す)は `idle reached`、`status 0` だった。
- 確かめたか: 動かした

### F-7 data を書き換えたり切り離したりすると、短いデータや空のデータで done になる
- 場所: SPEC.md「queue.add」(複製しないので、送信が終わるまで中身を書き換えないこと)。src/transport.ts:93-99, 131-147、src/queue.ts:165
- 内容: 仕様は前提を置いているだけで、それが破られたときの動きを書いていない。実装は、Content-Length と total を各試行の開始時の `byteLength` から決め、書く範囲は毎回 `data.byteLength` を読み直す。そのため次のことが起きる。
  - 送信中に ArrayBuffer を transfer で切り離したり、resize で縮めたりすると、宣言した長さに届かない。1 回目は無通信タイムアウトまで止まる。
  - 再送では新しい長さ(0 B や 1000 B)で送り、done になる。利用者は、空のファイルや切れたファイルを成功として受け取る。
  - 試行の合間に書き換えると、再送では書き換えた後の中身を送る。
- 種類: 文書が決めていない
- 重さ: 中(違うデータを黙って成功として扱う)
- 再現: `work/e-queue.mjs data`。
  - 8 MiB を送り、`sent >= 65536` で `big.buffer.transfer()`: `[V-11] req#2 content-length=0 got=0`、`onIdle resolved [["done",…]]`。1 回目の要求はサーバーで終わらなかった。
  - resizable ArrayBuffer(4 MiB)を 1000 B に縮めた: `content-length=1000 got=1000`、done。
  - 1 回目が 500 の後、待ちの間に `fill(9)`: `bodies 1111 / 9999`。
  - 対照(条件は 1 つだけ変える: 書き換えない。`early2xxControl`、`progressSteps`)では全量が届いた。
- 確かめたか: 動かした

### F-8 サーバー側の状態と結果が合わないときの扱いが決まっていない
- 場所: SPEC.md「送り直し」「queue.cancel」「queue.add(同じ name を何度加えてもよい)」
- 内容: 仕様は、同じ name への PUT を送り直したり並べて送ったりすることを認めている。しかし、サーバーに残る状態と、待ち行列が出す結果とが合わない場合を決めていない。次のどれも実際に起きた。
  - 保存し終えた後に応答だけが失われると、同じ name へ 3 回 PUT した上で failed になる。
  - 本文の途中で切れ続けると、サーバーに途中までのデータが 3 回残る。
  - タイムアウトで送り直すと、サーバー側では同じ name の処理が 2 本並ぶ。
  - サーバーが保存した後に cancel すると、AbortError の failed になる。
  - 同じ name を 2 回 add すると、後から add した新しい内容が先に done になる。その後、古い内容の再送が上書きして、サーバーには古い内容が残る。
- 種類: 文書が決めていない
- 重さ: 低(実装が仕様に反しているわけではなく、決めるべきこと。ただし利用者のデータの整合に関わる)
- 再現: `work/e-misc.mjs savedButFailed`: `server saved 3 times; result [["failed",…,"ECONNRESET"]]`、`P-06 … 2`。`work/e-misc2.mjs`: `P-03 server got partial bodies 130938,130938,130938`、`P-07 server saved 1000 cancel true … AbortError`。`work/e-overwrite.mjs`: `done order new-done,old-done server final content old`。
- 確かめたか: 動かした

### F-9 name の / を %2F にする判断が、依頼の意図と合うか分からない
- 場所: brief.md「各ファイルは `PUT {endpoint}/{name}`」、SPEC.md「送信」(`a/b.txt` → `a%2Fb.txt`)と「判断したことのまとめ」
- 内容: brief の `{endpoint}/{name}` は、name の / を階層として送るとも読める。SPEC は encodeURIComponent で 1 区切りにすると決めたが、この判断はまとめに載っていない。サーバーが %2F を / に戻すかどうかでも、結果が変わる。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/e-queue.mjs urls`: `S-17=https://h/up/a%2Fb.txt`
- 確かめたか: 動かした

### F-10 「判断したことのまとめ」に書き漏れがある
- 場所: SPEC.md「判断したことのまとめ」と「queue.on / queue.off」「送信」
- 内容: まとめには「`off()` を追加した。それ以外の公開 API は依頼のとおり」とある。しかし本文では、依頼にない判断をほかにもしている。
  - `on` / `off` が queue を返すこと。
  - 知らないイベント名を TypeError にすること。
  - 3xx を追わずに失敗とすること。
  - name の / を符号化すること(F-9)。
  - `"."` と `".."` を拒むこと。
  - 再送のファイルを先頭に戻すこと。

  まとめは「依頼に書かれていなかった点」をすべて挙げているように見えるが、そうではない。
- 種類: 文書どうしの矛盾(同じ SPEC の中のまとめと本文)
- 重さ: 低(文書の誤記・書き漏れ)
- 再現: 文書を読み比べた。挙げた動き(on が queue を返す、不明なイベント名で TypeError、3xx で failed)は `work/e-queue.mjs` と `work/e-http.mjs statuses` で確かめた。
- 確かめたか: 読んだだけ(文書の矛盾そのもの)

### F-11 retries に上限がない
- 場所: SPEC.md「createUploadQueue」(retries は 0 以上の整数)、src/queue.ts:318
- 内容: Infinity は拒むが、`Number.MAX_SAFE_INTEGER` は受け付ける。待ちは 5 秒で頭打ちになるので、1 つのファイルを事実上いつまでも送り直し続ける。抜け道は cancel だけである。上限を設けるかどうかを仕様は決めていない。
- 種類: 文書が決めていない
- 重さ: 低(利用者が自分で極端な値を渡した場合に限る)
- 再現: `work/e-queue.mjs validation`: `S-44 rBig:ok`。`delays`: `1100:5000 5000:5000`
- 確かめたか: 動かした

### F-12 対になっていないサロゲートを含む name で、TypeError ではなく URIError が出る
- 場所: src/queue.ts:222-224, 346(`buildUrl` の encodeURIComponent)。SPEC.md「queue.add」(誤った引数は TypeError)
- 内容: `validateFile` は通るが、`buildUrl` の encodeURIComponent が URIError を投げる。待ち行列には何も入らないので、状態は壊れない。ただ、「誤った引数は TypeError」と書いた仕様を読んで `instanceof TypeError` で判定している利用者は、この例外を取りこぼす。
- 種類: 文書が決めていない(すぐ例外になるので「実装だけ」と判定)
- 重さ: 低
- 再現: `work/e-queue.mjs validation`: `S-18 lone:URIError`。その後の送信は `F-12/N-02 reqs /up/ok … done 1` で、ほかに影響しなかった。
- 確かめたか: 動かした

### F-13 endpoint の user:pass を Basic 認証にして、http でも送る
- 場所: src/transport.ts:93(URL オブジェクトを `http.request` にそのまま渡す)。SPEC.md「createUploadQueue」
- 内容: endpoint に `user:pass@` があると、Node がこれを `Authorization: Basic …` にして送る。http: でも同じで、資格情報が平文で流れる。仕様は、これを使うのか、拒むのか、捨てるのかを決めていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/e-http.mjs headers`: `"authorization":"Basic dXNlcjpwYSBzcw=="`(http://user:pa%20ss@127.0.0.1:…)
- 確かめたか: 動かした

### F-14 再送の戻り順が後入れ先出しになる。同じ listener を 2 回 on しても 1 回しか呼ばない
- 場所: src/queue.ts:207(`pending.unshift`)、src/queue.ts:268(Set で重複を除く)
- 内容: 複数のファイルが再送待ちから先頭に戻ると、後から戻ったものほど前に入る。A が先に失敗しても、B が先に送られる。仕様は「先頭に戻る」とだけ書いており、戻ったファイルどうしの順は決めていない。また、同じ listener を 2 回 on しても 1 回しか呼ばれない。Node の EventEmitter に慣れた利用者の予想とは違う。どちらも、仕様が黙っていて実装が決めている点である。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `work/e-queue.mjs order`: `[V-05] restart order B,A (A failed first)`。`listeners`: `l1` を 2 回 on したが、出力の `l1:` は 1 回だけだった。
- 確かめたか: 動かした

---

二巡目に確かめたこと(新しい項目なし): 600 ファイルで sent === total が done より前に出るか(欠けは 0、work/e-race.mjs)。keep-alive で使い回した接続で、前の無通信タイムアウトが誤作動しないか(誤作動なし)。送信中の cancel でクライアント側の接続が閉じるか(agent-busy 0、work/e-cancel-conn.mjs)。大量の add と cancel の手間(4 万件で 354 ms、work/e-perf.mjs。性能の項目にはしない)。

---

## 三巡目の追加

三巡目では、応答の終わり方の縁を調べた。対象は、2xx 以外の応答本文が終わらない場合、2xx の本文が途中で閉じる場合、HTTP/1.0 の応答、応答の後に余計なバイトが来る場合である(`work/e-third.mjs`、`work/e-third-public.mjs`)。足した台帳の行は X-05〜X-08 の 4 行である(未決 2、実装だけ 2)。

- 項目の一覧への追加: I-15(高)「2xx 以外の応答本文が流れ続けると、failed の後も接続が残り続ける」。台帳の行は X-05。
- I-1 に足した行: X-06。早い 503 では、送り直すたびに接続が 1 本ずつ残る。公開 API、retries 3 で 1 ファイルが failed になった後、`agent-busy=4` だった。F-1 の本文は書き換えず、ここに書き足す。
- 確かめたが、問題はなかったもの:
  - 2xx の本文が Content-Length より短いまま閉じる場合と、chunked の終端がないまま閉じる場合は、どちらも ECONNRESET の failed になり、止まらない(X-07)。
  - HTTP/1.0 の長さのない応答は、close で done になる(X-08)。
  - 応答の後に余計なバイトが来ても、次のファイルは done になった。

### F-15 2xx 以外の応答本文が流れ続けると、failed の後も接続が残り続ける
- 場所: src/transport.ts:124-127(2xx 以外の場合: `response.resume()` の後に、すぐ `finish(new UploadHttpError(...))` する)
- 内容: 2xx 以外では、ヘッダーを受けた時点で決着し、応答本文は `resume()` で読み捨て続ける。応答も要求も壊さないので、サーバーが本文を流し続けている間は接続が開いたままになる。本文が流れている限り無通信タイムアウトも効かない。待ち行列は、その試行を失敗として扱って送り直すか failed にし、onIdle も解決する。そのため、利用者から見ると全部終わったのに、試行の数だけ接続が残り続け、増え続ける。実際の接続数は concurrency も超える。I-1 と似ているが、要求の本文は送り終えている。原因は、2xx 以外の応答を決着の後に始末しないことにある。
- 種類: バグ
- 重さ: 高(サーバーの応答だけで、接続を際限なく使う。concurrency の上限もすり抜ける)
- 再現: `work/e-third-public.mjs`(公開 API、retries 1)。503 のヘッダーの後に 100 ms ごとに 1 バイト書き続けるサーバーへ 3 ファイルを送った。結果は `idle in 418 ms 503,503,503 agent-busy=6`、3 秒後も `agent-busy=6 server-open=6` だった。対照(条件は 1 つだけ変える: 503 の本文を 1 バイト書いて止める。`work/e-third.mjs stall503`、timeoutMs 500)では、failed の直後こそ `agent-busy=4` だったが、`+1000ms agent-busy=0` で閉じた。本文が止まれば無通信タイムアウトで閉じるが、流れ続ける限り閉じない。
- 確かめたか: 動かした

台帳の結果(三巡目を含む): 固定した 257 行は変えていない。足した行は X-01〜X-08 の 8 行(未決 5、食い違い 1、実装だけ 2)。

三巡目を終えた時刻: 2026-12-18T01:02:36.769Z

---

## 四巡目の追加

四巡目は 2026-12-18T01:03:19.083Z に始めた。前に書いた判定と指摘は書き換えていない。足した台帳の行は X-09、X-10 の 2 行で、どちらも実装だけである。

- 項目の一覧への追加: I-16(低)「onIdle に期限を付けて呼び続けると、待ち手が溜まる」。台帳の行は X-09。
- 固定した行 P-12 への補足: ledger-result.tsv では「読んだだけ」と書いたが、四巡目に動かした(`work/e-fourth.mjs stale`)。判定の「実装だけ」は変えないので、TSV も書き換えず、ここに書き足す。
  - サーバーの keepAliveTimeout を 300 ms にし、使い回す前に 285〜315 ms 空けた。この組を retries 0 で 93 組送ったところ、done 186、failed 0 だった。
  - このマシンの localhost では、古い接続のせいで失敗するところは再現しなかった。
  - 対照(retries 1)も done 186、failed 0 だった。
- 確かめたが、問題はなかったもの(X-10): 開始直後、ソケットが割り当てられる前に 50 本を cancel した。接続は 50 本張られたが、500 ms 後には全部閉じていた(`open=0 agent-busy=0`)。
- 測り方についての注意(X-09): 最初の 2 回の測り方(`work/e-fourth-idle.mjs` と、その場で書いたもの)では、heap の増えは見えなかった。この原因は突き止めていない。その後、空でない待ち行列と空の待ち行列を同じ書き方で比べると、増えがはっきり出た。下の再現には、その比べた結果を使った。

### F-16 onIdle に期限を付けて呼び続けると、待ち手が溜まる
- 場所: src/queue.ts:277-280(`onIdle`)、134-139(`checkIdle`)
- 内容: onIdle には期限や signal を渡せない(F-69)。そのため利用者が `Promise.race([q.onIdle(), タイムアウト])` を繰り返して様子を見ると、解決しなかった onIdle の resolve が idleWaiters に溜まり続ける。待ち行列が空になるまで外れない。pause したままの待ち行列や、I-3・I-4 で止まった待ち行列では、空になる時が来ないので増え続ける。
- 種類: 文書が決めていない
- 重さ: 低(利用者が同じ呼び出しを繰り返した分だけ増え、空になれば放される)
- 再現: `node --expose-gc` で、pause してから 1 件 add した待ち行列の onIdle() を 100 万回呼んだ。gc の後の heapUsed は `6.3 -> 168.9` MiB だった。対照(条件は 1 つだけ変える: 空の待ち行列)は `168.9 -> 168.9` で、増えなかった。300 万回では `6.3 -> 497.7` MiB だった。
- 確かめたか: 動かした

台帳の結果(四巡目を含む): 固定した 257 行は変えていない。足した行は X-01〜X-10 の 10 行(未決 5、食い違い 1、実装だけ 4)。

四巡目を終えた時刻: 2026-12-18T01:05:43.460Z
