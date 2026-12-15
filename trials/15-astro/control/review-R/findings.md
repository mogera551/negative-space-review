# Astro 7.5.1 レビューの結果

対象は astro@7.5.1(/home/user/src/astro、コミット cba07cc)です。読んだ文書は /home/user/arms/R/spec/ の 5 本です。

確かめ方は次のとおりです。

- 確認用のアプリは /home/user/arms/R/probes/app1 です。output: 'server'、@astrojs/node(standalone)、prefetch: true の設定です。node_modules は /home/user/arms/R/app/node_modules へのリンクです。
- 動かす手順は、`cd /home/user/arms/R/probes/app1 && npx astro build && PORT=4321 HOST=127.0.0.1 node dist/server/entry.mjs` でサーバーを立て、別の端末で `/home/user/arms/R/probes/scripts/` の各スクリプトを `node <スクリプト>` で動かします(ss.sh だけは `./ss.sh`)。
- ブラウザは Playwright の Chromium(ヘッドレス)です。結果の控えは /home/user/arms/R/probes/results/ にあります。
- 本番ビルドだけで確かめました。astro dev では確かめていません。

件数は 21 件です。動かしたものが 18 件、読んだだけのものが 3 件です。

---

### F-1 サーバーの島の props で、文書が「対応」とする型の大半が壊れて届く
- 場所: 文書 server-islands.mdx「Passing props to server islands」。実装 packages/runtime/src/internal/server/render/server-islands.ts 204 行(`JSON.stringify(this.props)`)、packages/astro/src/core/server-islands/endpoint.ts 175 行(`JSON.parse(propString)`)
- 内容: 文書は、対応する型として Map、Set、RegExp、Date、BigInt、URL、Uint8Array、Uint16Array、Uint32Array、Infinity を挙げています。実装は props を JSON.stringify と JSON.parse で運ぶため、島の中では次のように変わります。Map、Set、RegExp は空の `{}` になります。Date と URL は文字列になります。型付き配列は `{"0":1,"1":2,...}` という普通のオブジェクトになります。Infinity は null になります。島の中で `props.date.getTime()` や `props.map.get()` を呼ぶと例外になります。number、string、配列、普通のオブジェクトは正しく届きました(対照)。
- 種類: 文書と実装の違い
- 重さ: 高
- 再現: /home/user/arms/R/probes/app1/src/pages/si/props.astro と src/components/Types.astro。/home/user/arms/R/probes/scripts/si.cjs の出力の `PROPS:` 行(results/si.txt)
- 確かめたか: 動かした

### F-2 サーバーの島に BigInt の props を渡すと、ページ全体が 500 になる
- 場所: 文書 server-islands.mdx「Passing props to server islands」(BigInt は対応と書かれている)。実装 server-islands.ts 204 行
- 内容: `<Types server:defer big={10n} />` を置いたページは、`TypeError: Do not know how to serialize a BigInt` で 500 を返します。島だけが失敗するのではなく、島を含むページそのものが表示されません。
- 種類: 文書と実装の違い
- 重さ: 高
- 再現: /home/user/arms/R/probes/app1/src/pages/si/bigint.astro に curl で GET。結果は results/bigint.txt(ステータス 500 とサーバーのログ)
- 確かめたか: 動かした

### F-3 同じリクエストで session.delete(k) の後に session.set(k, v) をすると、新しい値が保存されない
- 場所: 実装 packages/astro/src/core/session/runtime.ts 166–173 行(delete が `#toDelete` に積む)、179–223 行(set は `#toDelete` から外さない)、285 行(保存時に `#toDelete` の鍵を消す)。文書 sessions.mdx「Interacting with session data」
- 内容: セッションをまだ読み込んでいない状態で `delete('cart')` を呼ぶと、鍵が削除予定の集合に入ります。その後で `set('cart', ['new'])` を呼んでも集合から外れないため、リクエストの終わりの保存で新しい値が消されます。同じリクエストの中の `get` は `['new']` を返すので、開発者は気づきにくいです。次のリクエストでは `cart` が無くなっています。`delete` → `destroy()` → `set` の順でも、同じく値が消えました。set だけの対照では値は残ります。
- 種類: バグ
- 重さ: 高
- 再現: /home/user/arms/R/probes/app1/src/pages/ss/delset.astro。/home/user/arms/R/probes/scripts/ss.sh の「delete then set」と「delete, destroy, set」の段(results/ss.txt)
- 確かめたか: 動かした

### F-4 ClientRouter でフォームを POST し、応答が HTML でないと、同じ URL に GET をもう一度送る
- 場所: 実装 packages/astro/src/transitions/router.ts 488–493 行(`fetchHTML` が null なら `preventDefault()`)、451–456 行(`location.href = to.href`)、498–501 行(別オリジンへのリダイレクトも同じ扱い)。文書 view-transitions.mdx「Transitions with forms」、astro-transitions.mdx「formData option」
- 内容: POST の応答が JSON などの HTML 以外だと、ルーターは「ブラウザに任せる」ために `location.href` へ代入します。これは GET です。サーバーには POST が 1 回届いて処理された後に、同じ URL への GET がもう 1 回届きます。利用者に見えるのは GET の応答で、POST の応答は捨てられます。フォームの中身は GET には載りません。fetch が失敗した場合や、before-preparation で preventDefault した場合も、同じ経路で GET になります。文書は、フォームの POST が HTML 以外を返すときにどうなるかを書いていません。HTML を返す POST の対照では、POST が 1 回だけ届きました。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/form.astro の `#tojson` と src/pages/vt/json.ts。scripts/vt.cjs の「5」の行(results/vt.txt。サーバー側の記録が POST と GET の 2 件)
- 確かめたか: 動かした

### F-5 navigate() に formData を渡したとき、form 要素が無いと TypeError で失敗する
- 場所: 実装 router.ts 464–487 行(`Reflect.get(HTMLFormElement.prototype, 'attributes', form)` で form が undefined か null)。文書 astro-transitions.mdx「formData option」(「Calling this method allows triggering the same behavior programmatically」)
- 内容: `navigate('/x', { formData })` のように sourceElement を渡さない場合と、form に属さない要素(div など)を sourceElement に渡した場合は、どちらも `TypeError: Illegal invocation` で navigate() の Promise が reject します。リクエストは送られず、画面も変わりません。文書は formData だけで POST できると書いています。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/form.astro の `#navfd` と `#navfd2`。scripts/vt.cjs の「3」の行(results/vt.txt)
- 確かめたか: 動かした

### F-6 fallback="none" で View Transition API の無いブラウザでは、navigate() が例外になる
- 場所: 実装 router.ts 712–715 行(`originalLocation` の初期化が `supportsViewTransitions || getFallback() !== 'none'` の中だけにある)、662 行、37–38 行(`samePage(undefined, ...)`)。文書 view-transitions.mdx「Fallback control」、astro-transitions.mdx「Fallback」
- 内容: 文書は、none なら非対応のブラウザでは普通のページ遷移になると書いています。リンクのクリックはそのとおりに動きました。しかし navigate() を呼ぶと `Cannot read properties of undefined (reading 'pathname')` で失敗し、遷移しません。`document.startViewTransition` を消して非対応ブラウザを模しました。API がある場合の対照では、navigate() は動きました。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/n1.astro、n2.astro。scripts/fallback-none.cjs(results/fallback-none.txt)
- 確かめたか: 動かした(非対応ブラウザは模擬です。本物の非対応ブラウザでは試していません)

### F-7 submitter の formmethod が大文字の "GET" だと、ClientRouter は POST で送る
- 場所: 実装 packages/astro/components/ClientRouter.astro 126 行(`getAttribute('formmethod')` を小文字にしない)、137 行(`method === 'get'` で比べる)。文書 view-transitions.mdx「Transitions with forms」
- 内容: `<button formmethod="GET">` で送信すると、ルーターは POST で multipart の本文を送ります。HTML では属性値の大文字小文字は区別しないので、ブラウザ本来の動作では GET になります(data-astro-reload を付けた対照で確認)。`formmethod="get"` の対照は GET でした。form 側の method 属性は `form.method` が小文字に直すので、この問題は submitter の formmethod だけで起きます。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/form.astro の `#getUpper` と `#getLower`。scripts/vt.cjs の「2」と「2b」の行(results/vt.txt)
- 確かめたか: 動かした

### F-8 サーバーの島の fallback に HTML コメントがあると、fallback の一部と開始の目印が残る
- 場所: 実装 packages/runtime/src/internal/server/render/server-islands.ts 278–280 行(`nodeType !== 8 && data !== START` の条件が、どのコメントでも止まる)。文書 server-islands.mdx「Server island fallback content」(「will be replaced with your component's content」)
- 内容: 置き換えの処理は、島のスクリプトから前へさかのぼって fallback を消します。止まる条件が「コメントであること」なので、fallback の中にコメントがあると、そこで止まります。そのコメントだけを消し、コメントより前の fallback と開始の目印のコメントを残したまま、島の中身を差し込みます。Astro のテンプレートに直接書いたコメントはコンパイラが消すので、`set:html` で確かめました。コメントを出す UI フレームワークの部品を fallback に置いた場合にも起きるはずですが、それは試していません。コメントの無い fallback の対照では、fallback はすべて消えました。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R/probes/app1/src/pages/si/comment2.astro(対照は si/comment.astro の #wrap2)。scripts/si.cjs の `WRAP3:` 行(results/si.txt)
- 確かめたか: 動かした

### F-9 同じセッションへの同時のリクエストで、片方の書き込みが消える
- 場所: 実装 runtime.ts 283–302 行(読み込んだ Map を丸ごと書き戻す)。文書 sessions.mdx(同時アクセスについての記述が無い)
- 内容: リクエスト A が最初に session を読み、時間のかかる処理の後で `set('a')` をします。その間にリクエスト B が `set('b')` をして保存を終えます。A は古い Map に a を足して丸ごと書き戻すため、b が消えます。続くリクエストで読むと a と c だけが残っていました。ショッピングカートのような用途を文書は挙げていますが、同時の書き込みでどうなるか(最後に書いた側が勝つこと)は書いていません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: /home/user/arms/R/probes/app1/src/pages/ss/race.astro。scripts/ss.sh の「concurrent」の段(results/ss.txt)
- 確かめたか: 動かした

### F-10 ClientRouter で移動した後は、後から足されたリンクを prefetch が見つけない
- 場所: 実装 packages/astro/src/prefetch/index.ts 337–346 行(MutationObserver を最初の `document.body` にだけ付ける)。swap で body 要素が入れ替わるため、新しい body は見張られません(packages/runtime/src/internal/transitions/swap-functions.ts 184 行)。文書 prefetch.mdx「Prefetch strategies」「Using with view transitions」
- 内容: 実装のコメントは「後から足されたリンク(サーバーの島など)を見張る」と書いています。ページを直接開いた場合は、後から足した `data-astro-prefetch="load"` のリンクが prefetch されました。ClientRouter で移動してきた場合は prefetch されませんでした。島の中身は後から入るので、移動先のページの島の中のリンクも同じく prefetch されないはずです(島では試していません)。文書は、後から足されたリンクの扱いを書いていません。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/pf/a.astro、pf/b.astro。scripts/prefetch.cjs(results/prefetch.txt の `afterDyn` の比較)
- 確かめたか: 動かした

### F-11 transition:persist の名前に `"` があると、そのページからの移動がすべて壊れる
- 場所: 実装 swap-functions.ts 173 行と 312 行(属性の値をエスケープせずにセレクターに埋め込む)。router.ts 304 行も同じ形。文書 view-transitions.mdx「Maintaining state」(「transition:persist can alternatively take a transition name as a value」)
- 内容: `transition:persist='a"b'` を置いたページから ClientRouter で移動すると、`querySelector` が SyntaxError を投げます。head は新しいページのものに替わり(title は P2)、body は古いまま、URL も古いままという、半端な状態で止まります。この要素が移動元にあるだけで、どのページへの移動も同じ状態になります。文書は名前に使える文字を決めていません。普通の名前の対照(vt/a から vt/b)は動きました。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/p1.astro、p2.astro。scripts/vt2.cjs の `persist-quote` の行(results/vt2.txt)
- 確かめたか: 動かした

### F-12 インラインのスクリプトは、同じページを再び訪れても一度も再実行されない
- 場所: 文書 view-transitions.mdx「Script re-execution」(「inline scripts have the potential to be re-executed ... if they exist on a page that is visited multiple times. Inline scripts might also re-execute when a visitor navigates to a page without the script, and then back」)。実装 swap-functions.ts 45–51 行、56–69 行、router.ts 756–759 行(実行済みの集合を中身の文字列で持ち、消さない)
- 内容: A(インラインスクリプトでカウンタを 1 増やす)から B、B から A へ移動し、さらに戻る操作を 2 回しました。カウンタは 1 のままでした。実装は、data-astro-rerun の無いインラインスクリプトを、中身が同じなら二度と実行しません。文書の「再実行されうる」という書き方は、実装の動きと合いません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/a.astro、b.astro。scripts/vt.cjs の「1」の行(results/vt.txt)
- 確かめたか: 動かした

### F-13 type="application/javascript" のスクリプトは、ルーターでの移動後に実行されない
- 場所: 実装 router.ts 200 行(`type !== 'module' && type !== 'text/javascript'` なら飛ばす)。文書 view-transitions.mdx「Client-side navigation process」の 7(「The router executes any new scripts added to the page」)、「Script order」(「to match browser behavior」)
- 内容: ページを直接開くと、type が application/javascript、text/javascript、なしの 3 つとも実行されました。ルーターで移動すると、application/javascript だけが実行されませんでした。ブラウザは application/javascript を JavaScript として実行します。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/t1.astro、t2.astro。scripts/scripttype.cjs(results/scripttype.txt)
- 確かめたか: 動かした

### F-14 submitter の formenctype を無視する
- 場所: 実装 router.ts 481–486 行(form の enctype 属性だけを見る)。文書 view-transitions.mdx「Transitions with forms」
- 内容: `enctype="application/x-www-form-urlencoded"` の form で `<button formenctype="multipart/form-data">` を押すと、ルーターは urlencoded で送ります。ブラウザ本来の動作(data-astro-reload の対照)では multipart です。文書は form の enctype 属性だけを説明していて、formenctype には触れていません。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/form.astro の `#mp`。scripts/vt.cjs の「6」と「6b」の行(results/vt.txt)
- 確かめたか: 動かした

### F-15 astro:before-swap の「読み取り専用」とされる属性が書き換えられる
- 場所: 文書 astro-transitions.mdx「direction」(「In an astro:before-swap event ... The property is readonly」)。実装 packages/runtime/src/internal/transitions/events.ts 43–52 行と 121–125 行(`Object.defineProperties` に `enumerable` だけを渡すため、代入で作られた `writable: true` が残る)
- 内容: before-swap の direction、from、navigationType、info、sourceElement は、どれも代入で値が変わりました。TypeScript の `readonly` は型の上だけで、実行時には守られていません。direction を変えても、遷移の向きの属性はもう付けた後なので、アニメーションには効きません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/events.astro。scripts/vt.cjs の「7」の行(results/vt.txt)
- 確かめたか: 動かした

### F-16 before-preparation の loader が例外を投げると、遷移が黙って止まる
- 場所: 実装 events.ts 152–153 行、router.ts 440 行(例外を捕まえない)。文書 view-transitions.mdx「astro:before-preparation」、astro-transitions.mdx「loader()」
- 内容: loader を置き換えて例外を投げると、URL も画面も変わらず、未処理の例外が 1 つ出るだけです。ふつうのページ遷移にも切り替わりません。読み込みに失敗したとき(fetch の失敗など)は、既定の loader が preventDefault を呼んでページ遷移に切り替えます。これとは扱いが違います。文書は、loader が失敗したときにどうなるかを書いていません。次の移動は普通に動きました。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/vt/l1.astro。scripts/vt2.cjs の `loader-throws` の行(results/vt2.txt)
- 確かめたか: 動かした

### F-17 サーバーの島の描画が失敗すると、fallback が出たままになり、知らせる手段が無い
- 場所: 実装 server-islands.ts 269 行(状態が 200 以外なら何もせず戻る)。文書 server-islands.mdx「Server island fallback content」「How it works」
- 内容: 島の部品が例外を投げると、エンドポイントは 500 を返します。ページには fallback(「loading」の表示など)がいつまでも残ります。イベントも出ません。文書は fallback を「読み込み中の表示」の例として挙げていますが、島が失敗したときにどうなるかを書いていません。鍵の不一致(文書の「Reusing the encryption key」)で 400 が返る場合も、同じ経路を通ります(こちらは試していません)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/si/misc.astro の #w2 と src/components/Boom.astro。scripts/si2.cjs(results/si2.txt)
- 確かめたか: 動かした

### F-18 prefetch() が同じ URL を書き方ごとに何度も prefetch する
- 場所: 実装 packages/astro/src/prefetch/index.ts 220–226 行、276 行(済みかどうかを、受け取った文字列のままで比べる)。文書 prefetch.mdx「Prefetch strategies」(「fine-tuned to only prefetch when needed and save your users' bandwidth」)
- 内容: `prefetch('/vt/a')`、`prefetch(location.origin + '/vt/a')`、`prefetch('./../vt/a')` は同じ URL なのに、`<link rel="prefetch">` が 3 つ足されました。リンクから来る prefetch は `anchor.href`(絶対 URL)を使うので、プログラムから相対パスで呼んだものとも重なります。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R/probes/app1/src/pages/pf/prog.astro。scripts/prefetch2.cjs の `dedupe` の行(results/prefetch2.txt)
- 確かめたか: 動かした

### F-19 head の中のスクリプトは「残る」のではなく、入れ替わる
- 場所: 文書 view-transitions.mdx「Client-side navigation process」の 5(「Scripts are left in if they exist on the new page」)。実装 swap-functions.ts 310–346 行(残す対象にスクリプトが無い)
- 内容: 移動の後、head の `<script src>` は、新しいページの同じスクリプトの要素に替わっていました。古い要素に付けた印は無くなっていました。スクリプトは deselectScripts の印で再実行されないので、実行の回数は文書と合います。要素そのものは残りません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: scripts/vt2.cjs の `head-script` の行(results/vt2.txt)
- 確かめたか: 動かした

### F-20 history の "push" と "auto" に違いが無い。data-astro-history="push" は "auto" として扱われる
- 場所: 文書 view-transitions.mdx「Replace entries in the browser history」、astro-transitions.mdx「history option」(auto は「if the URL cannot be transitioned to, the current URL will remain」)。実装 ClientRouter.astro 100 行(replace 以外は auto)、router.ts 233–259 行(replace 以外は pushState)
- 内容: 実装は replace かそれ以外かしか見ていません。文書が auto について書く「遷移できない URL なら履歴を変えない」という動きは、push でも同じです。遷移できない場合は、どちらもページ遷移になるからです。文書は 3 つの値を違うもののように書いていますが、実際の違いは replace かどうかだけです。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-21 GET と POST を切り替える長さの判定が、文書の言う「URL の長さ」と違う
- 場所: 文書 server-islands.mdx「Caching」(「the browser limits URLs to a maximum length of 2048 bytes ... If your query string causes your URL to exceed this limit」)。実装 server-islands.ts 39–44 行
- 内容: 実装は、パスと問い合わせ文字列だけの文字数を 2048 と比べています。スキームとホストは数えていません。ドメインが長いと、完全な URL では 2048 を超えるのに、GET が選ばれる場合があります。キャッシュの効き方が変わる境目なので、文書の書き方と合わせる必要があります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

---

## 確かめて、問題が無かったもの

- slide({ duration }) の戻る方向: 生成された CSS では、戻る方向は animation-name だけを上書きし、時間は前へ進む方向の規則を引き継いでいました。問題はありませんでした。
- prefetch のデータセーバー: saveData を模すと、hover では prefetch されず、mousedown(tap)で prefetch されました。プログラムからの prefetch() は行われませんでした。文書どおりです。
- サーバーの島の Astro.url: 文書どおり、`/_server-islands/<名前>` の URL でした。Referer には元のページが入っていました。props が長いときは POST に切り替わりました。
- session.destroy() の後の set: 新しい ID で値が保存されました(delete を挟まない場合)。

## 弱点

- 判定と重さは、私が一人で付けました。
- 動かした環境は Linux の Chromium(ヘッドレス)だけです。Firefox と Safari では試していません。F-6 の「非対応ブラウザ」は、API を消して模しただけです。
- astro dev では動かしていません。dev だけの経路(prepareForClientOnlyComponents など)は見ていません。
- 既存のテスト(packages/astro/test)は動かしていません。テストのファイルは、server-islands.test.ts で props の型を確かめる試験が無いことだけを確認しました。
- セッションは @astrojs/node が既定で用意するドライバーだけで試しました。
