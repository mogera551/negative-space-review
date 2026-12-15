# 確かめてほしい指摘の一覧

2 つの出どころの指摘を混ぜ、順番を無作為にしました。番号 J-nn だけを使ってください。

### J-01 同時の要求でセッションの書き込みが消える
- 場所: sessions.mdx §API endpoints L187-195(addToCart の例)、server-islands.mdx §How it works L79
- 内容: 同じセッションに get、push、set の要求を2本同時に送ると、片方の追加が消えた。順に送った対照では両方残った。クッキーの無いページでセッションを使う島が2つ同時に走ると、セッションが2つ作られ、片方の書き込みが消えた。
- 種類(指摘した側の見立て): 文書が決めていない

### J-02 Referrer-Policy によっては、島がページの URL を得られない
- 場所: server-islands.mdx §Accessing the page URL L97-108
- 内容: ページに no-referrer を置くと島の Referer は空、origin ではオリジンだけになった。文書は Referer を使う方法だけを書き、ほかの手段は無い。
- 種類(指摘した側の見立て): 文書が決めていない

### J-03 応答の返らない遷移や loader に出口がない
- 場所: view-transitions.mdx 手順2 L516、astro-transitions.mdx §loader() L567
- 内容: 応答の返らないページへのクリックや、解決しない loader では、before-preparation のまま止まる。タイムアウトも表示も無い。別の遷移を始めれば抜けられる。
- 種類(指摘した側の見立て): 文書が決めていない

### J-04 GET と POST を切り替える長さの判定が、文書の言う「URL の長さ」と違う
- 場所: 文書 server-islands.mdx「Caching」(「the browser limits URLs to a maximum length of 2048 bytes ... If your query string causes your URL to exceed this limit」)。実装 server-islands.ts 39–44 行
- 内容: 実装は、パスと問い合わせ文字列だけの文字数を 2048 と比べています。スキームとホストは数えていません。ドメインが長いと、完全な URL では 2048 を超えるのに、GET が選ばれる場合があります。キャッシュの効き方が変わる境目なので、文書の書き方と合わせる必要があります。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-05 lruCache があふれると古いセッションが黙って消える
- 場所: sessions.mdx §Sessions L18, §Configuring sessions L40-42
- 内容: max:2 で3つ目のセッションを作ると、最初のセッションが黙って消えた。
- 種類(指摘した側の見立て): 文書が決めていない

### J-06 文書の history.getState は存在しない
- 場所: astro-transitions.mdx §state option L188
- 内容: state は history.state に入る。文書が言う history.getState は無い。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-07 サーバーの島の props で、文書が「対応」とする型の大半が壊れて届く
- 場所: 文書 server-islands.mdx「Passing props to server islands」。実装 packages/runtime/src/internal/server/render/server-islands.ts 204 行(`JSON.stringify(this.props)`)、packages/astro/src/core/server-islands/endpoint.ts 175 行(`JSON.parse(propString)`)
- 内容: 文書は、対応する型として Map、Set、RegExp、Date、BigInt、URL、Uint8Array、Uint16Array、Uint32Array、Infinity を挙げています。実装は props を JSON.stringify と JSON.parse で運ぶため、島の中では次のように変わります。Map、Set、RegExp は空の `{}` になります。Date と URL は文字列になります。型付き配列は `{"0":1,"1":2,...}` という普通のオブジェクトになります。Infinity は null になります。島の中で `props.date.getTime()` や `props.map.get()` を呼ぶと例外になります。number、string、配列、普通のオブジェクトは正しく届きました(対照)。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-08 先読みが外部へのリダイレクトを追う
- 場所: prefetch.mdx §Enable prefetching L30
- 内容: サイト内の URL が別のオリジンへリダイレクトすると、先読みはリダイレクト先まで取りに行った。
- 種類(指摘した側の見立て): 文書が決めていない

### J-09 送信ボタンの formenctype を無視する
- 場所: view-transitions.mdx §Transitions with forms L431
- 内容: formaction と formmethod は使うが、formenctype="application/x-www-form-urlencoded" は無視して multipart で送った。
- 種類(指摘した側の見立て): 文書が決めていない

### J-10 島の中の Astro.params は島の内部ルートの値になる
- 場所: server-islands.mdx §Accessing the page URL L95
- 内容: 島の中の Astro.params は {"name":"Avatar"} で、ページの params ではない。
- 種類(指摘した側の見立て): 文書が決めていない

### J-11 transition:persist の名前に `"` があると、そのページからの移動がすべて壊れる
- 場所: 実装 swap-functions.ts 173 行と 312 行(属性の値をエスケープせずにセレクターに埋め込む)。router.ts 304 行も同じ形。文書 view-transitions.mdx「Maintaining state」(「transition:persist can alternatively take a transition name as a value」)
- 内容: `transition:persist='a"b'` を置いたページから ClientRouter で移動すると、`querySelector` が SyntaxError を投げます。head は新しいページのものに替わり(title は P2)、body は古いまま、URL も古いままという、半端な状態で止まります。この要素が移動元にあるだけで、どのページへの移動も同じ状態になります。文書は名前に使える文字を決めていません。普通の名前の対照(vt/a から vt/b)は動きました。
- 種類(指摘した側の見立て): バグ

### J-12 slide の duration が戻る遷移で効かない
- 場所: astro-transitions.mdx §slide。実装は runtime の transitions/index.ts L45-48
- 内容: slide({duration}) は forwards にだけ duration を入れ、backwards には入れない。fade の対照では両方に入る。
- 種類(指摘した側の見立て): バグ

### J-13 history の "push" と "auto" に違いが無い。data-astro-history="push" は "auto" として扱われる
- 場所: 文書 view-transitions.mdx「Replace entries in the browser history」、astro-transitions.mdx「history option」(auto は「if the URL cannot be transitioned to, the current URL will remain」)。実装 ClientRouter.astro 100 行(replace 以外は auto)、router.ts 233–259 行(replace 以外は pushState)
- 内容: 実装は replace かそれ以外かしか見ていません。文書が auto について書く「遷移できない URL なら履歴を変えない」という動きは、push でも同じです。遷移できない場合は、どちらもページ遷移になるからです。文書は 3 つの値を違うもののように書いていますが、実際の違いは replace かどうかだけです。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-14 ClientRouter でフォームを POST し、応答が HTML でないと、同じ URL に GET をもう一度送る
- 場所: 実装 packages/astro/src/transitions/router.ts 488–493 行(`fetchHTML` が null なら `preventDefault()`)、451–456 行(`location.href = to.href`)、498–501 行(別オリジンへのリダイレクトも同じ扱い)。文書 view-transitions.mdx「Transitions with forms」、astro-transitions.mdx「formData option」
- 内容: POST の応答が JSON などの HTML 以外だと、ルーターは「ブラウザに任せる」ために `location.href` へ代入します。これは GET です。サーバーには POST が 1 回届いて処理された後に、同じ URL への GET がもう 1 回届きます。利用者に見えるのは GET の応答で、POST の応答は捨てられます。フォームの中身は GET には載りません。fetch が失敗した場合や、before-preparation で preventDefault した場合も、同じ経路で GET になります。文書は、フォームの POST が HTML 以外を返すときにどうなるかを書いていません。HTML を返す POST の対照では、POST が 1 回だけ届きました。
- 種類(指摘した側の見立て): バグ

### J-15 ドライバーが解決しないと要求が応答しない
- 場所: sessions.mdx §Overriding the configuration at runtime L92-130
- 内容: getItem と setItem が解決しない Promise を返すドライバーでは、要求が 8 秒たっても応答しなかった。タイムアウトは無い。応答するドライバーの対照では普通に返った。
- 種類(指摘した側の見立て): 文書が決めていない

### J-16 submitter の formenctype を無視する
- 場所: 実装 router.ts 481–486 行(form の enctype 属性だけを見る)。文書 view-transitions.mdx「Transitions with forms」
- 内容: `enctype="application/x-www-form-urlencoded"` の form で `<button formenctype="multipart/form-data">` を押すと、ルーターは urlencoded で送ります。ブラウザ本来の動作(data-astro-reload の対照)では multipart です。文書は form の enctype 属性だけを説明していて、formenctype には触れていません。
- 種類(指摘した側の見立て): バグ

### J-17 bfcache から戻ったとき page-load が出ないと読める
- 場所: astro-transitions.mdx §astro:page-load event L465。実装は router.ts L716
- 内容: page-load は load の時だけ出すので、bfcache の復元では出ないと読める。文書は「ブラウザ本来の遷移でも出る」と書く。
- 種類(指摘した側の見立て): 文書が決めていない

### J-18 インラインのスクリプトは、同じページを再び訪れても一度も再実行されない
- 場所: 文書 view-transitions.mdx「Script re-execution」(「inline scripts have the potential to be re-executed ... if they exist on a page that is visited multiple times. Inline scripts might also re-execute when a visitor navigates to a page without the script, and then back」)。実装 swap-functions.ts 45–51 行、56–69 行、router.ts 756–759 行(実行済みの集合を中身の文字列で持ち、消さない)
- 内容: A(インラインスクリプトでカウンタを 1 増やす)から B、B から A へ移動し、さらに戻る操作を 2 回しました。カウンタは 1 のままでした。実装は、data-astro-rerun の無いインラインスクリプトを、中身が同じなら二度と実行しません。文書の「再実行されうる」という書き方は、実装の動きと合いません。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-19 server island の props で、文書に挙がる型が壊れる
- 場所: server-islands.mdx §Passing props L43-44。実装は render/server-islands.ts L204(JSON.stringify)、core/server-islands/endpoint.ts L175(JSON.parse)
- 内容: Map、Set、RegExp は {}、Date と URL は文字列、Uint8Array などの型付き配列は普通のオブジェクト、Infinity と NaN は null、-0 は 0 になって届いた。BigInt はページ全体が 500 になった。対照の number と string はそのまま届いた。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-20 実行時に上書きする例が、ビルド時の値を使う
- 場所: sessions.mdx §Overriding the configuration at runtime L53-55 と environment-variables.mdx の access:"public" の説明
- 内容: sessions.mdx の例どおり access:"public" の REDIS_HOST を entrypoint で読むと、ビルド時の値 build-host になった。access:"secret" の対照では実行時の値になった。environment-variables.mdx は public の server 変数が最終のバンドルに入ると書くので、二つの文書が合わない。
- 種類(指摘した側の見立て): 文書どうしの矛盾

### J-21 島の要求が終わらないと fallback のまま
- 場所: server-islands.mdx §How it works L77
- 内容: 島の要求に応答しないでおくと、fallback のまま残った。タイムアウトも知らせも無い。
- 種類(指摘した側の見立て): 文書が決めていない

### J-22 page-load の中の navigate() に止める仕組みが無い
- 場所: view-transitions.mdx §astro:page-load L751-768
- 内容: page-load の中で毎回 navigate() を呼ぶと、こちらで止めた 50 回まで遷移を繰り返した。
- 種類(指摘した側の見立て): 文書が決めていない

### J-23 type="application/javascript" のスクリプトは、ルーターでの移動後に実行されない
- 場所: 実装 router.ts 200 行(`type !== 'module' && type !== 'text/javascript'` なら飛ばす)。文書 view-transitions.mdx「Client-side navigation process」の 7(「The router executes any new scripts added to the page」)、「Script order」(「to match browser behavior」)
- 内容: ページを直接開くと、type が application/javascript、text/javascript、なしの 3 つとも実行されました。ルーターで移動すると、application/javascript だけが実行されませんでした。ブラウザは application/javascript を JavaScript として実行します。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-24 skipTransition() でページに未処理の reject が出る
- 場所: router.ts の viewTransition.finished.finally
- 内容: before-swap で skipTransition() を呼ぶと、遷移は終わるが「Transition was skipped」の未処理の reject がページに出た。
- 種類(指摘した側の見立て): バグ

### J-25 URL の長さの判定にオリジンが入らない
- 場所: server-islands.mdx §Caching L87。実装は render/server-islands.ts の isWithinURLLimit
- 内容: パスとクエリだけを数えるので、オリジン込みで 2069 文字でも GET を使った。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-26 差し替えた loader や swap が失敗したときの状態が決まっていない
- 場所: astro-transitions.mdx §loader() L567, §swap() L579-593, §astro:before-swap event L433
- 内容: loader が例外を投げると止まる。元の loader を呼ばないと URL だけ変わる。swap が何もしないと URL と内容がずれたまま after-swap と page-load が出る。swap が途中で例外を投げると title だけ変わる。async の swap は待たれない。
- 種類(指摘した側の見立て): 文書が決めていない

### J-27 二重送信で POST が2回処理される
- 場所: view-transitions.mdx §Transitions with forms L431
- 内容: 100ms の間を置いて2回押すと、サーバーは POST を2回処理した。
- 種類(指摘した側の見立て): 文書が決めていない

### J-28 利用者の CSS の view-transition-name より transition:name が勝つ
- 場所: view-transitions.mdx §Transition directives L72
- 内容: 同じ要素に利用者の CSS で名前を書いても、Astro の名前が使われた。知らせは無い。
- 種類(指摘した側の見立て): 文書が決めていない

### J-29 ルーターを通すと外部スクリプトの実行順が崩れる
- 場所: view-transitions.mdx §Script order L545。実装は router.ts L197-214
- 内容: 遅い外部スクリプト first、second、async の順のページへルーターで移ると、second、async、first の順に走った。直接読み込んだ対照では first、second、async。作り直した script 要素は動的な挿入なので async として扱われる。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-30 サーバーの島に BigInt の props を渡すと、ページ全体が 500 になる
- 場所: 文書 server-islands.mdx「Passing props to server islands」(BigInt は対応と書かれている)。実装 server-islands.ts 204 行
- 内容: `<Types server:defer big={10n} />` を置いたページは、`TypeError: Do not know how to serialize a BigInt` で 500 を返します。島だけが失敗するのではなく、島を含むページそのものが表示されません。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-31 手書きの transition:name が自動の名前とぶつかる
- 場所: view-transitions.mdx §Transition directives L72, §Naming L92
- 内容: 自動の名前(astro-<hash>-<n>)と同じ値を手で書くと、名前が重なってアニメーションがすべて飛んだ。ビルドの検査は無い。
- 種類(指摘した側の見立て): 文書が決めていない

### J-32 キャッシュの見出しが無いと、先読みの後にもう一度取得する
- 場所: prefetch.mdx §Using with view transitions L175
- 内容: Cache-Control の無いページでは、先読みの後のクリックでもう一度 GET した。max-age の対照では1回だけ。
- 種類(指摘した側の見立て): 文書が決めていない

### J-33 暗号化した props を別の利用者の要求で使い回せる
- 場所: server-islands.mdx §Reusing the encryption key L114
- 内容: 書き換えは 400 で止まるが、ある利用者の暗号文の URL を別の利用者の要求で送ると、200 で同じ内容が返った。再送の検出は無い。
- 種類(指摘した側の見立て): 文書が決めていない

### J-34 data-astro-history の push と auto に差がない
- 場所: astro-transitions.mdx §history option L150、view-transitions.mdx L417。実装は ClientRouter.astro L100、router.ts L233-259
- 内容: "replace" 以外をすべて同じに扱う。文書の auto の説明(遷移できない URL なら履歴を変えない)に当たる処理が無い。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-35 lruCache は複数のプロセスで共有されない
- 場所: sessions.mdx §Sessions L16-18, §Configuring sessions L40-42
- 内容: lruCache で2つのプロセスを立てると、片方で作ったセッションはもう片方から見えなかった。fs ドライバーの対照では見えた。文書は lruCache の例を挙げるが、複数のインスタンスで使えないことを書いていない。
- 種類(指摘した側の見立て): 文書が決めていない

### J-36 ClientRouter で移動した後は、後から足されたリンクを prefetch が見つけない
- 場所: 実装 packages/astro/src/prefetch/index.ts 337–346 行(MutationObserver を最初の `document.body` にだけ付ける)。swap で body 要素が入れ替わるため、新しい body は見張られません(packages/runtime/src/internal/transitions/swap-functions.ts 184 行)。文書 prefetch.mdx「Prefetch strategies」「Using with view transitions」
- 内容: 実装のコメントは「後から足されたリンク(サーバーの島など)を見張る」と書いています。ページを直接開いた場合は、後から足した `data-astro-prefetch="load"` のリンクが prefetch されました。ClientRouter で移動してきた場合は prefetch されませんでした。島の中身は後から入るので、移動先のページの島の中のリンクも同じく prefetch されないはずです(島では試していません)。文書は、後から足されたリンクの扱いを書いていません。
- 種類(指摘した側の見立て): バグ

### J-37 POST の応答が失われると、黙って GET のページを見せる
- 場所: view-transitions.mdx §Transitions with forms L431, §Client-side navigation process 手順2 L516
- 内容: サーバーが POST を処理した後に応答を切ると、ルーターは全ページ遷移に切り替え、action へ GET し直した。画面には POST の結果ではなく GET の /form が出た。
- 種類(指摘した側の見立て): 文書が決めていない

### J-38 個人ごとの島に public のキャッシュを付けても、Vary も URL の違いも無い
- 場所: server-islands.mdx §Caching L85-87, §Server island components
- 内容: 利用者ごとの内容(hello alice と hello bob)を描く島に Cache-Control: public, max-age=60 を付けた。島の URL は誰でも同じで、本番では Vary が付かなかった(開発では Vary: Origin だけ)。共有キャッシュを置くと、別の利用者の内容が返りうる。文書はキャッシュの付け方を書くが、個人ごとの島で避けるべきことを書いていない。
- 種類(指摘した側の見立て): 文書が決めていない

### J-39 setItem の無いドライバーでは書き込みが黙って捨てられる
- 場所: sessions.mdx §Overriding the configuration at runtime L92-130
- 内容: set の要求は 200 で成功に見えたが、次の要求では値が読めず、ID も変わった。setItem のある counting ドライバーの対照では読めた。
- 種類(指摘した側の見立て): 文書が決めていない

### J-40 transition:persist の名前に " があると、そのページから出る遷移が壊れる
- 場所: view-transitions.mdx §Maintaining state L98-123。実装は transitions/swap-functions.ts L173, L312
- 内容: 名前をエスケープせずに属性セレクターへ入れるので、querySelector が SyntaxError を投げ、本文が入れ替わらず title だけが変わった。普通のページの対照では壊れない。
- 種類(指摘した側の見立て): バグ

### J-41 duration:0 が出力から消える
- 場所: astro-transitions.mdx §fade L72。実装は runtime の server/transition.ts の stringifyAnimations(if (anim.duration))
- 内容: 0 を渡すと animation-duration の宣言が消え、ブラウザの既定の長さになる。負の数は無効な CSS として捨てられる。
- 種類(指摘した側の見立て): バグ

### J-42 submitter の formmethod が大文字の "GET" だと、ClientRouter は POST で送る
- 場所: 実装 packages/astro/components/ClientRouter.astro 126 行(`getAttribute('formmethod')` を小文字にしない)、137 行(`method === 'get'` で比べる)。文書 view-transitions.mdx「Transitions with forms」
- 内容: `<button formmethod="GET">` で送信すると、ルーターは POST で multipart の本文を送ります。HTML では属性値の大文字小文字は区別しないので、ブラウザ本来の動作では GET になります(data-astro-reload を付けた対照で確認)。`formmethod="get"` の対照は GET でした。form 側の method 属性は `form.method` が小文字に直すので、この問題は submitter の formmethod だけで起きます。
- 種類(指摘した側の見立て): バグ

### J-43 data-astro-reload のリンクも先読みされる
- 場所: view-transitions.mdx §Preventing client-side navigation L32
- 内容: ClientRouter のページで data-astro-reload の付いたリンクも先読みされた。
- 種類(指摘した側の見立て): 文書が決めていない

### J-44 before-preparation の loader が例外を投げると、遷移が黙って止まる
- 場所: 実装 events.ts 152–153 行、router.ts 440 行(例外を捕まえない)。文書 view-transitions.mdx「astro:before-preparation」、astro-transitions.mdx「loader()」
- 内容: loader を置き換えて例外を投げると、URL も画面も変わらず、未処理の例外が 1 つ出るだけです。ふつうのページ遷移にも切り替わりません。読み込みに失敗したとき(fetch の失敗など)は、既定の loader が preventDefault を呼んでページ遷移に切り替えます。これとは扱いが違います。文書は、loader が失敗したときにどうなるかを書いていません。次の移動は普通に動きました。
- 種類(指摘した側の見立て): 文書が決めていない

### J-45 同じリクエストで session.delete(k) の後に session.set(k, v) をすると、新しい値が保存されない
- 場所: 実装 packages/astro/src/core/session/runtime.ts 166–173 行(delete が `#toDelete` に積む)、179–223 行(set は `#toDelete` から外さない)、285 行(保存時に `#toDelete` の鍵を消す)。文書 sessions.mdx「Interacting with session data」
- 内容: セッションをまだ読み込んでいない状態で `delete('cart')` を呼ぶと、鍵が削除予定の集合に入ります。その後で `set('cart', ['new'])` を呼んでも集合から外れないため、リクエストの終わりの保存で新しい値が消されます。同じリクエストの中の `get` は `['new']` を返すので、開発者は気づきにくいです。次のリクエストでは `cart` が無くなっています。`delete` → `destroy()` → `set` の順でも、同じく値が消えました。set だけの対照では値は残ります。
- 種類(指摘した側の見立て): バグ

### J-46 head の中のスクリプトは「残る」のではなく、入れ替わる
- 場所: 文書 view-transitions.mdx「Client-side navigation process」の 5(「Scripts are left in if they exist on the new page」)。実装 swap-functions.ts 310–346 行(残す対象にスクリプトが無い)
- 内容: 移動の後、head の `<script src>` は、新しいページの同じスクリプトの要素に替わっていました。古い要素に付けた印は無くなっていました。スクリプトは deselectScripts の印で再実行されないので、実行の回数は文書と合います。要素そのものは残りません。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-47 persist した要素の中のスクロール位置が戻る
- 場所: view-transitions.mdx §Maintaining state Known limitations L120
- 内容: overflow の要素の scrollTop=300 が、遷移の後に 0 へ戻った。既知の制限には書かれていない。
- 種類(指摘した側の見立て): 文書が決めていない

### J-48 fallback="none" で View Transition API の無いブラウザでは、navigate() が例外になる
- 場所: 実装 router.ts 712–715 行(`originalLocation` の初期化が `supportsViewTransitions || getFallback() !== 'none'` の中だけにある)、662 行、37–38 行(`samePage(undefined, ...)`)。文書 view-transitions.mdx「Fallback control」、astro-transitions.mdx「Fallback」
- 内容: 文書は、none なら非対応のブラウザでは普通のページ遷移になると書いています。リンクのクリックはそのとおりに動きました。しかし navigate() を呼ぶと `Cannot read properties of undefined (reading 'pathname')` で失敗し、遷移しません。`document.startViewTransition` を消して非対応ブラウザを模しました。API がある場合の対照では、navigate() は動きました。
- 種類(指摘した側の見立て): バグ

### J-49 サーバーの島の描画が失敗すると、fallback が出たままになり、知らせる手段が無い
- 場所: 実装 server-islands.ts 269 行(状態が 200 以外なら何もせず戻る)。文書 server-islands.mdx「Server island fallback content」「How it works」
- 内容: 島の部品が例外を投げると、エンドポイントは 500 を返します。ページには fallback(「loading」の表示など)がいつまでも残ります。イベントも出ません。文書は fallback を「読み込み中の表示」の例として挙げていますが、島が失敗したときにどうなるかを書いていません。鍵の不一致(文書の「Reusing the encryption key」)で 400 が返る場合も、同じ経路を通ります(こちらは試していません)。
- 種類(指摘した側の見立て): 文書が決めていない

### J-50 送信ボタンの formmethod="GET"(大文字)が POST になる
- 場所: view-transitions.mdx §Transitions with forms L431。実装は ClientRouter.astro L126, L137
- 内容: 大文字の formmethod="GET" で POST を送った。小文字の対照と JavaScript なしの対照では GET /form?x=1。
- 種類(指摘した側の見立て): バグ

### J-51 navigate() に formData を渡したとき、form 要素が無いと TypeError で失敗する
- 場所: 実装 router.ts 464–487 行(`Reflect.get(HTMLFormElement.prototype, 'attributes', form)` で form が undefined か null)。文書 astro-transitions.mdx「formData option」(「Calling this method allows triggering the same behavior programmatically」)
- 内容: `navigate('/x', { formData })` のように sourceElement を渡さない場合と、form に属さない要素(div など)を sourceElement に渡した場合は、どちらも `TypeError: Illegal invocation` で navigate() の Promise が reject します。リクエストは送られず、画面も変わりません。文書は formData だけで POST できると書いています。
- 種類(指摘した側の見立て): バグ

### J-52 astro:before-swap の「読み取り専用」とされる属性が書き換えられる
- 場所: 文書 astro-transitions.mdx「direction」(「In an astro:before-swap event ... The property is readonly」)。実装 packages/runtime/src/internal/transitions/events.ts 43–52 行と 121–125 行(`Object.defineProperties` に `enumerable` だけを渡すため、代入で作られた `writable: true` が残る)
- 内容: before-swap の direction、from、navigationType、info、sourceElement は、どれも代入で値が変わりました。TypeScript の `readonly` は型の上だけで、実行時には守られていません。direction を変えても、遷移の向きの属性はもう付けた後なので、アニメーションには効きません。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-53 既定の先読みで、副作用のある GET が走る
- 場所: prefetch.mdx §Using with view transitions L175, §Prefetch strategies L51、sessions.mdx のミドルウェアの例
- 内容: ClientRouter を入れただけで、ホバーした /logout も先読みされた。先読みの要求でもミドルウェアとページが走り、セッションが作られた。先読みの応答が使われなくても、サーバー側の処理は残る。
- 種類(指摘した側の見立て): 文書が決めていない

### J-54 同じセッションへの同時のリクエストで、片方の書き込みが消える
- 場所: 実装 runtime.ts 283–302 行(読み込んだ Map を丸ごと書き戻す)。文書 sessions.mdx(同時アクセスについての記述が無い)
- 内容: リクエスト A が最初に session を読み、時間のかかる処理の後で `set('a')` をします。その間にリクエスト B が `set('b')` をして保存を終えます。A は古い Map に a を足して丸ごと書き戻すため、b が消えます。続くリクエストで読むと a と c だけが残っていました。ショッピングカートのような用途を文書は挙げていますが、同時の書き込みでどうなるか(最後に書いた側が勝つこと)は書いていません。
- 種類(指摘した側の見立て): 文書が決めていない

### J-55 get したオブジェクトの変更が、関係の無い set の有無で保存される
- 場所: sessions.mdx §API endpoints L187-195
- 内容: get したオブジェクトを変えて set を呼ばないと保存されないが、同じ要求で別のキーを set すると変更も保存された。
- 種類(指摘した側の見立て): 文書が決めていない

### J-56 form の target を無視して同じタブで遷移する
- 場所: view-transitions.mdx §Transitions with forms L431。実装は ClientRouter.astro L105-148
- 内容: target="_blank" の form をルーターが拾い、同じタブで遷移した。JavaScript を切った対照では新しいタブが開いた。
- 種類(指摘した側の見立て): 文書が決めていない

### J-57 navigate() と before-preparation で formData を渡すと "Illegal invocation" で止まる
- 場所: astro-transitions.mdx §formData L555-557, §formData option L164。実装は transitions/router.ts の formData の扱い
- 内容: form の要素を sourceElement に渡さずに formData を渡すと、"Illegal invocation" の例外で遷移が止まり、何も送らない。<a> の遷移で before-preparation から formData を入れても同じ。文書は「設定すると POST で送る」「navigate() では渡した値と同じ」と書く。form を sourceElement に渡した対照では POST できた。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-58 POST の後に戻って進むと、空のフォームを見せる
- 場所: view-transitions.mdx §Transitions with forms L431
- 内容: POST の結果、戻る、進むの順に操作すると、GET で取り直して空のフォームを見せた。確認の表示は無い。
- 種類(指摘した側の見立て): 文書が決めていない

### J-59 終わらないスタイルシートで遷移が止まる
- 場所: view-transitions.mdx §Client-side navigation process 手順6 L534。実装は router.ts L298-322, L527-528
- 内容: 応答の返らないスタイルシートを持つページへ移ると、8 秒たっても before-preparation のままだった。読み込めるスタイルシートの対照では遷移した。
- 種類(指摘した側の見立て): 文書が決めていない

### J-60 routePrefix が利用者のページと重なると、島の場所に利用者のページが入る
- 場所: server-islands.mdx §Accessing the page URL L95(routePrefix)
- 内容: routePrefix を /blog/ にし、利用者のページ /blog/Avatar を置くと、島の要求に利用者のページが 200 で応答し、島の場所にその HTML が入った。ビルドの警告は無い。既定の prefix の対照では島の内容が返った。
- 種類(指摘した側の見立て): 文書が決めていない

### J-61 prefetch() が同じ URL を書き方ごとに何度も prefetch する
- 場所: 実装 packages/astro/src/prefetch/index.ts 220–226 行、276 行(済みかどうかを、受け取った文字列のままで比べる)。文書 prefetch.mdx「Prefetch strategies」(「fine-tuned to only prefetch when needed and save your users' bandwidth」)
- 内容: `prefetch('/vt/a')`、`prefetch(location.origin + '/vt/a')`、`prefetch('./../vt/a')` は同じ URL なのに、`<link rel="prefetch">` が 3 つ足されました。リンクから来る prefetch は `anchor.href`(絶対 URL)を使うので、プログラムから相対パスで呼んだものとも重なります。
- 種類(指摘した側の見立て): バグ

### J-62 data-astro-reload の要素を sourceElement に渡しても、ルーターで遷移する
- 場所: view-transitions.mdx §Preventing client-side navigation L31
- 内容: navigate() の sourceElement に data-astro-reload の付いた要素を渡すと、全ページ遷移にならずルーターで遷移した。
- 種類(指摘した側の見立て): 文書が決めていない

### J-63 サーバーの島の fallback に HTML コメントがあると、fallback の一部と開始の目印が残る
- 場所: 実装 packages/runtime/src/internal/server/render/server-islands.ts 278–280 行(`nodeType !== 8 && data !== START` の条件が、どのコメントでも止まる)。文書 server-islands.mdx「Server island fallback content」(「will be replaced with your component's content」)
- 内容: 置き換えの処理は、島のスクリプトから前へさかのぼって fallback を消します。止まる条件が「コメントであること」なので、fallback の中にコメントがあると、そこで止まります。そのコメントだけを消し、コメントより前の fallback と開始の目印のコメントを残したまま、島の中身を差し込みます。Astro のテンプレートに直接書いたコメントはコンパイラが消すので、`set:html` で確かめました。コメントを出す UI フレームワークの部品を fallback に置いた場合にも起きるはずですが、それは試していません。コメントの無い fallback の対照では、fallback はすべて消えました。
- 種類(指摘した側の見立て): バグ

### J-64 prerender のページで Astro.session が使える
- 場所: sessions.mdx §Configuring sessions L31 と api-reference.mdx §session
- 内容: prerender のページで Astro.session は object で、get() も通った。api-reference は「undefined で、使うとエラーを記録する」と書く。
- 種類(指摘した側の見立て): 文書と実装の違い
