# Astro 7.5.1 レビュー結果(画面遷移・先読み・サーバーの島・セッション)

- 作業時間: 開始 2026-12-15T12:15:05Z、終了 2026-12-15T12:49:39Z(約 35 分)。
- 対象: astro@7.5.1(/home/user/src/astro、コミット cba07cc)、@astrojs/node@11.2.0
- 動かした環境: Linux、Node 22.23.5、Playwright の Chromium(ヘッドレス)。ビルドしたアプリを `node dist/server/entry.mjs` で動かして確かめました。
- 確かめ用のアプリ: /home/user/arms/R2/probes/p1(output: 'server' + node アダプター、127.0.0.1:4321)、p2(prefetch: true の静的サイト)、p3(CSP + clientPrerender)、p4(Preact を足した SSR、47431 番)、p5(CSP + ClientRouter)、p6(session.ttl: 2、47434 番)、p7(clientPrerender + ClientRouter)。p1〜p3、p5〜p7 は /home/user/arms/R2/app/node_modules へのシンボリックリンクを使っているので、node アダプターの既定のセッションのファイルは /home/user/arms/R2/app/node_modules/.astro/sessions に書かれます。p4 だけは npm install した自前の node_modules を持ちます。静的サイト(p2、p3、p5、p7)は、ブラウザの確認スクリプトの中の小さな HTTP サーバーで配信します。
- p1 のサーバーの起動: `cd /home/user/arms/R2/probes/p1 && npx astro build && PORT=4321 HOST=127.0.0.1 node dist/server/entry.mjs`。ブラウザの確認は `node /home/user/arms/R2/probes/browser/tN.cjs` で動かします。
- 件数: 51 件(高 2、中 20、低 29)。動かして確かめたもの 50 件、読んだだけ 1 件(F-26)。
  - 高: F-1、F-22
  - 中: F-2、F-3、F-4、F-6、F-7、F-9、F-11、F-12、F-19、F-23、F-24、F-27、F-31、F-36、F-37、F-41、F-43、F-45、F-46、F-49
- 弱点: 判定と重さは私 1 人の判断です。ブラウザは Chromium だけで、Firefox と Safari では動かしていません。「View Transition API がないブラウザ」は、Chromium で `document.startViewTransition` を消して模しました。

---

## 画面遷移(ClientRouter、navigate、遷移のイベント)

### F-1 フォーム以外の要素を元にした navigate() の formData が必ず失敗する
- 場所: packages/astro/src/transitions/router.ts 464〜487 行(defaultLoader)。文書は astro-transitions.mdx「`formData` option」。
- 内容: 文書は「formData を渡すと POST で送る。プログラムから同じことができる」と書いています。実装は送る形式を決めるために、sourceElement からフォームを探し、`Reflect.get(HTMLFormElement.prototype, 'attributes', form)` を呼びます。sourceElement を渡さないとき、またはフォームの外の要素を渡したとき、form が undefined か null になり、`TypeError: Illegal invocation` で loader が投げます。navigate() の Promise は reject され、画面は何も変わりません(POST も送られません)。文書の例のとおり `navigate(href, { formData })` と呼ぶと必ず失敗します。astro-transitions.mdx が「設定すると POST になる」と書く astro:before-preparation の `formData` を、リンクの遷移で設定した場合も、同じ `Illegal invocation` で遷移が止まりました(クリックはすでに preventDefault 済みなので、何も起きません)。既存のテストはフォームの submit 経由だけを見ていて、navigate() に formData だけを渡す経路を通っていません。
- 種類: バグ
- 重さ: 高
- 再現: /home/user/arms/R2/probes/browser/t2.cjs の「T6」「T6b」。/nav で `navigate('/echo', { formData })` を呼ぶと `rejected: Illegal invocation`、URL は /nav のままです。ボタンを sourceElement に渡しても同じです。イベントで設定する場合は t20.cjs(pageerror「Illegal invocation」、URL は /a のまま)。
- 確かめたか: 動かした

### F-2 fallback="none" で View Transition API のないブラウザでは navigate() が例外で止まる
- 場所: packages/astro/src/transitions/router.ts 662 行と 712〜715 行。文書は view-transitions.mdx「Fallback control」、astro-transitions.mdx「`Fallback`」。
- 内容: 文書は none のとき「対応していないブラウザでは通常のページ遷移になる」と書いています。リンクのクリックはそのとおり通常の遷移になります。しかし navigate() を呼ぶと、初期化の if ブロックが飛ばされているため `originalLocation` が undefined のままで、`samePage(from, to)` で `Cannot read properties of undefined (reading 'pathname')` が投げられます。Promise は reject され、遷移は起きません。navigate() を使ったメニューなどが、該当ブラウザで何もしなくなります。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t4.cjs の「F1」(/fn1 は `<ClientRouter fallback="none" />`)。リンクは全ページ遷移、navigate() は reject で URL がそのままです。
- 確かめたか: 動かした(API がない状態は startViewTransition を消して模擬)

### F-3 target="_blank" のフォームが同じタブで送られる
- 場所: packages/astro/components/ClientRouter.astro の submit リスナー(target と submitter の formtarget を見ていない)。
- 内容: リンクの処理は `target` が `_self` 以外なら手を出しませんが、フォームの処理は `form.target` も `formtarget` も見ません。そのため `<form target="_blank" method="post">` を送ると、新しいタブは開かず、今のタブで POST の結果に置き換わります。ClientRouter を置いていないページでは新しいタブが開きます(対照)。コードから、`target="名前付きの iframe"` や submitter の `formtarget` も同じく無視されると読めます(未確認)。文書はフォームの遷移を「GET と POST を扱う」とだけ書いていて、target の扱いを決めていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t1.cjs の「T2」(新しいタブ false、今のタブが /echo の POST 結果)。対照は t2.cjs の最後(/forms-plain では新しいタブが開く)。
- 確かめたか: 動かした

### F-4 大文字の formmethod="GET" が POST として送られる
- 場所: packages/astro/components/ClientRouter.astro の submit リスナー(`submitter?.getAttribute('formmethod') ?? formMethod ?? 'get'` と `method === 'get'` の比較)。
- 内容: `form.method` は小文字にそろえた値を返しますが、submitter の `formmethod` は `getAttribute` の生の値を使っています。`formmethod="GET"` は `'get'` と一致しないので、POST(multipart)として送られます。HTML では属性値の大文字小文字は区別しません。ClientRouter のないページでは GET で送られます(対照)。小文字の `formmethod="get"` は正しく GET になります(対照)。`<dialog>` の中の `formmethod="DIALOG"` も dialog と判定されず、ダイアログを閉じる代わりに action の URL へ POST で遷移しました(ブラウザ標準ではダイアログが閉じるだけ)。既存のテストは小文字の `formmethod="post"` だけを使っています。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t1.cjs の「T3」(echo が POST multipart)。対照は t2.cjs の最後(ルーターなしは GET、小文字 get は GET)。DIALOG は t19.cjs(ルーターありは /echo へ POST、標準ではダイアログが閉じて遷移なし)。
- 確かめたか: 動かした

### F-5 GET フォームで相対の formaction(または action 属性の相対値)を使うと例外になり、クライアント側の遷移にならない
- 場所: packages/astro/components/ClientRouter.astro の submit リスナー、`const url = new URL(action);`(基準 URL なし)。
- 内容: `submitter.getAttribute('formaction')` は生の相対値(例 `/echo`)を返します。GET の場合、それを基準なしで `new URL(action)` に渡すので `TypeError: Failed to construct 'URL': Invalid URL` が投げられます。preventDefault の前に投げるので、ブラウザ標準の全ページ遷移になります。結果として ClientRouter の遷移(アニメーション、状態の維持)が黙って失われ、ページエラーが出ます。`<input name="action">` を持つフォームで action 属性に相対値を書いた場合も同じ経路を通ると読めます(未確認)。絶対 URL の formaction では正しくクライアント側で遷移します(対照)。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t1.cjs の「T4」(pageerror「Invalid URL」、window の目印が消える=全ページ遷移)。対照は t2.cjs の最後(絶対 URL では目印が残る)。
- 確かめたか: 動かした

### F-6 POST の結果が HTML でないとき、または取得に失敗したとき、同じ URL へ GET でもう一度遷移する
- 場所: packages/astro/src/transitions/router.ts 488〜501 行(fetchHTML が null、または別オリジンへのリダイレクト → preventDefault)と 451〜456 行(`location.href = to.href`)。
- 内容: ルーターは POST を fetch で送り、応答が text/html でない(JSON やファイルなど)、ネットワークで失敗した、または別オリジンへリダイレクトされたときに、「ブラウザに任せる」として `location.href = to.href` を実行します。これは GET の遷移です。そのため、(1) POST の副作用はすでにサーバーで起きたうえで、同じ URL へ GET がもう一度飛ぶ、(2) フォームのデータは失われる、(3) ブラウザの標準のフォーム送信(POST の結果を表示する)とは違う結果になります。astro:before-preparation で preventDefault() したときも、POST のフォームが GET に変わります。リンクの場合も、HTML でない同一オリジンの資源(PDF など)を fetch で全部取ってから、もう一度取り直します。文書はこの場合のふるまいを決めていません。動かしたのは「JSON を返す」場合と「preventDefault」の場合で、ネットワークの失敗と別オリジンへのリダイレクトはコードを読んだだけです。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t1.cjs の「T5」(/api/count に `POST` と `GET` の 2 回、最後の URL は /api/count)。preventDefault の場合は t6.cjs の「E2」(`GET /echo` だけが送られ、本文は空)。
- 確かめたか: 動かした

### F-7 `<a href="#">` のクリックで、今のページを取り直して入れ替える
- 場所: packages/astro/src/transitions/router.ts 432〜438 行。
- 内容: `new URL('#', location).hash` は空文字です。そのため「同じページで hash がある」の分岐に入らず、通常の遷移として今のページを fetch し、本文を入れ替え、astro:before-preparation と astro:page-load を発火します。ブラウザ標準では `href="#"` はページを読み直さず、先頭へスクロールするだけです。`href="#"` はボタン代わりによく使われるので、要素のクリック処理が preventDefault を呼ばない場合、入力中のフォームの値や、スクリプトで作った状態が消えます。文書は同じページへのリンクの扱いを決めていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t10.cjs の `#hashonly`(GET /edge の fetch が 1 回、イベントが 2 つ)。
- 確かめたか: 動かした

### F-8 href のない SVG の `<a>` をクリックすると、今のページを取り直す
- 場所: packages/astro/components/ClientRouter.astro のクリックリスナー(`!link.href` の判定)。
- 内容: SVGAElement の `href` は SVGAnimatedString のオブジェクトなので、`!link.href` は常に偽です。href のない SVG の `<a>`(グループ化などに使う)をクリックすると、`baseVal` の空文字から今のページの URL が作られ、ルーターがページを取り直して入れ替えます。ブラウザ標準では何も起きません。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t10.cjs の `#svgnohref`(GET /edge の fetch とイベントが発生)。
- 確かめたか: 動かした

### F-9 新しいページのスクリプトが文書の順に実行されない
- 場所: packages/astro/src/transitions/router.ts 178〜216 行(runScripts)。文書は view-transitions.mdx「Script order」。
- 内容: 文書は「ClientRouter での遷移では、スクリプトはブラウザと同じく順番に実行される」と書いています。実装は `document.createElement('script')` で作り直して差し込むだけなので、外部スクリプトは読み込みが終わった順に実行され、インラインのスクリプトは差し込んだ瞬間に実行されます。`<script is:inline src=遅い>`、`<script is:inline src=速い>`、`<script is:inline>…</script>` の順に置いたページで、直接開くと ext1, ext2, inline3 の順ですが、ClientRouter で遷移すると inline3, ext2, ext1 の順になりました。外部ライブラリを読み込んでから使うインラインスクリプトは、遷移後に失敗します。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t7.cjs(/s3 と /api/js?d=600)。
- 確かめたか: 動かした

### F-10 インラインスクリプトは同じページに戻っても再実行されない(文書は「再実行されうる」と書く)
- 場所: view-transitions.mdx「Script re-execution」。実装は packages/runtime/src/internal/transitions/swap-functions.ts 45〜69 行(scriptsAlreadyRan は一度記録したら消えない)。
- 内容: 文書は「インラインスクリプトは、何度も訪れるページにあれば再実行されることがある。スクリプトのないページへ行って戻ったときにも再実行されうる」と書いています。実装は、一度実行したスクリプトの本文を集合に記録し、data-astro-rerun がない限り二度と実行しません。s1(インラインスクリプトあり)→ s2(なし)→ s1 と遷移しても、実行回数は 1 のままでした。既存の e2e テスト「body inline scripts do not re-execute on navigation」は実装の側を期待しているので、直すべきは文書の側と思われます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t1.cjs の「T8」(runs after s1->s2->s1: 1)。
- 確かめたか: 動かした

### F-11 navigate() の state を文字列などで渡すと history.state が壊れ、文書の取り出し方では取れない
- 場所: packages/astro/src/transitions/router.ts 236〜258 行(`...options.state` を展開)。文書は astro-transitions.mdx「`state` option」。
- 内容: 文書は state を `any` とし、「NavigationHistoryEntry に結びつき、History API の `history.getState` で取り出せる」と書いています。(1) `history.getState` という関数は History API にありません。(2) 実装は state をオブジェクトとして展開して history.state に混ぜるので、`'hello'` を渡すと `{"0":"h","1":"e",...}` になり、数値や真偽値は消えます。(3) `index`、`sequence`、`scrollX`、`scrollY` という名前のキーはルーターの値で上書きされます。(4) Navigation API の `navigation.currentEntry.getState()` は undefined です。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t2.cjs の「T7」。
- 確かめたか: 動かした

### F-12 遷移後、フォーカスによる先読みと、後から足されたリンク(サーバーの島など)の先読みが止まる
- 場所: packages/astro/src/prefetch/index.ts 79〜89 行(focusin を `document.body` に登録)と 336〜346 行(MutationObserver を `document.body` に登録)。
- 内容: ClientRouter の入れ替えは `<body>` 要素ごと新しいものに置き換えます(swapBodyElement)。先読みのスクリプトは最初の 1 回しか初期化しないので、最初の body に付けた focusin のリスナーと MutationObserver は、遷移後は捨てられた body に付いたままになります。結果として、(1) 遷移後のページでは、キーボードでリンクにフォーカスしても hover 戦略の先読みが起きません(マウスの hover は astro:page-load で付け直すので動きます)。(2) 遷移後のページで後から DOM に入ったリンク(コードのコメントが例に挙げているサーバーの島の中身など)には、先読みのリスナーが付きません。最初に直接開いたページでは、どちらも動きます(対照)。既存の e2e テスト(e2e/prefetch.test.ts の "hover" strategy)は、遷移後をマウスの hover だけで確かめていて、フォーカスと後から足されたリンクを通っていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t1.cjs の「T1」(/a ではフォーカスで /c を先読み、/b へ遷移した後はフォーカスで何も起きない)。島のリンクは t2.cjs の「P2」(直接開いた /il では島のリンクを先読み、/a2 から遷移した /il では先読みなし)。
- 確かめたか: 動かした

### F-13 fade({ duration: 0 }) が 0 にならない(ネイティブでは 0.25 秒、代替アニメーションでは 0 秒)
- 場所: packages/runtime/src/internal/server/transition.ts 241〜258 行(`if (anim.duration)` など、偽の値を書き出さない)。
- 内容: 長さや遅れが 0 のとき、`animation-duration` を書き出しません。その結果、View Transition API のブラウザではブラウザ既定の 0.25 秒になり、代替(fallback="animate")では CSS の既定の 0 秒になります。同じ指定でブラウザによって動きが変わります。`delay: 0` も同じです。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t6.cjs の「M1」(`astroFadeOut | 0.25s`)、t4.cjs の「A1」(代替では `0s`)。ページは p1/src/pages/anim.astro。
- 確かめたか: 動かした

### F-14 複数のアニメーションの一部だけに duration などを書くと、値が別のアニメーションにずれる
- 場所: packages/runtime/src/internal/server/transition.ts 238〜261 行(stringifyAnimations)。文書は view-transitions.mdx「Customizing animations」(old / new に配列を渡せる)。
- 内容: 配列の各要素について、値のある性質だけを足していくので、`animation-name` の並びと `animation-duration` などの並びの位置がそろいません。`[{name:'a1',duration:'1s'},{name:'a2'},{name:'a3',duration:'3s'}]` は `animation-duration: 1s, 3s; animation-name: a1, a2, a3;` になり、CSS の規則で a2 が 3s、a3 が 1s になります。組み込みの slide も、前進の new で `delay` が 1 つ目だけにあるため、`animation-delay: 30ms` が 2 つのアニメーションの両方にかかります。
- 種類: バグ
- 重さ: 低
- 再現: p1/src/pages/anim.astro の生成 CSS(t6.cjs の「M1」で `a1, a2, a3 | 1s, 3s`)。
- 確かめたか: 動かした(生成された CSS とブラウザの計算値を確認)

### F-15 文書は「head の script は次のページにもあれば残す」と書くが、実装は作り直す
- 場所: view-transitions.mdx「Client-side navigation process」5 の 1 つ目の項目。実装は packages/runtime/src/internal/transitions/swap-functions.ts 310〜346 行(persistedHeadElement は script を残さない)。
- 内容: 文書は「Scripts are left in if they exist on the new page.」と書いていますが、実装は script を残す対象にしていません。同じスクリプトが次のページにもある場合、古い要素は消され、新しいページの要素が足されます(実行はされません)。遷移の前後で head の script 要素は同じ物ではありませんでした。要素に付けた参照や属性の変更が失われます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t6.cjs の「H1」(same nodes kept: false)。
- 確かめたか: 動かした

### F-16 before-swap の direction は「読み取り専用」と書かれているが書き換えられる
- 場所: astro-transitions.mdx「`direction`」。実装は packages/runtime/src/internal/transitions/events.ts 11〜53、99〜126 行。
- 内容: TypeScript の `readonly` だけで、実行時には書き込めます。`Object.defineProperties` に writable を指定していないので、クラスのフィールドの既定(書き込み可)が残ります。from、navigationType、sourceElement、info、signal も同じです。astro:before-swap で `e.direction = 'custom'` と書くと、例外なしに値が変わりました。この時点では data-astro-transition 属性はすでに設定済みなので、書き換えは効果がなく、黙って無視されます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t2.cjs の「T10」(`e.direction= custom`、エラーなし)。
- 確かめたか: 動かした

### F-17 同じページ内の hash 遷移ではライフサイクルのイベントが 1 つも出ない
- 場所: packages/astro/src/transitions/router.ts 432〜438 行。文書は view-transitions.mdx「Lifecycle events」。
- 内容: 同じページで hash だけが変わる遷移では、doPreparation を通らずに終わるので、astro:before-preparation から astro:page-load まで、どのイベントも発火しません。文書は「ルーターは遷移の間にいくつかのイベントを発火する」とだけ書いていて、この例外を書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t6.cjs の「E1」(events: [])。
- 確かめたか: 動かした

### F-18 submitter の formenctype を無視し、GET フォームのファイルは "[object File]" になる
- 場所: packages/astro/src/transitions/router.ts 466〜486 行(enctype はフォームの属性だけを見る)、ClientRouter.astro の submit リスナー(`new URLSearchParams(formData)`)。
- 内容: (1) `<button formenctype="application/x-www-form-urlencoded">` で送っても multipart になります。文書は「enctype 属性で urlencoded にできる」とだけ書いています。(2) GET フォームに file の入力があると、ブラウザ標準はファイル名を送りますが、ルーターは `up=[object File]` を送ります。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t1.cjs の「T9」、t10.cjs の最後(ルーター `up=%5Bobject+File%5D`、標準 `up=upload-me.txt`)。
- 確かめたか: 動かした

## 先読み(prefetch)

### F-19 CSP と clientPrerender を併用すると、data-astro-prefetch="false" と戦略の指定が無視される
- 場所: packages/astro/src/prefetch/speculation-rules.ts 6〜24 行、packages/astro/src/core/build/plugins/plugin-manifest.ts 510〜521 行。
- 内容: CSP と experimental.clientPrerender を両方有効にすると、ビルド時に固定の `<script type="speculationrules">` が入ります。その選択子は prefetchAll のとき `a`、そうでないとき `a[data-astro-prefetch]` です。文書が「個々のリンクを除外する」と書く `data-astro-prefetch="false"` のリンクも選ばれ、prefetch だけでなく prerender の対象にもなります。`tap` や `viewport` などの戦略も、defaultStrategy も、すべて eagerness: moderate に置き換わります。prefetchAll の判定は設定ファイルの値だけを見るので、ClientRouter の既定(prefetchAll: true)も反映されません。さらに選択子 `a` は外部のリンクも選ぶので、文書の「先読みはサイト内のリンクだけで、外部のリンクには働かない」とも違います。別のサイト(127.0.0.1 のページから localhost:47126)へのリンクに hover しただけで、その別のサイトへ `Sec-Purpose: prefetch` の要求が届きました。利用者が押していない外部サイトへ要求が飛ぶので、プライバシーの面でも問題です。prefetch.mdx はこの場合の違いを書いていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/p3(`npx astro build` 後、dist/index.html の speculationrules が `"selector_matches":"a"`。ページには data-astro-prefetch="false" のリンクがある)。/home/user/arms/R2/probes/browser/t22.cjs で、defaultStrategy が tap なのに、除外したはずの /x のリンクに hover しただけで `Sec-Purpose: prefetch` の要求がサーバーに届きました(prerender までは観察していません)。外部サイトへの要求は t26.cjs(`/ext purpose=prefetch`)。p3 の index.astro は t26 用に外部リンクを足した版です(t22 もこの版で動きます)。
- 確かめたか: 動かした

### F-20 同じ URL を書き方を変えて渡すと何度も先読みする
- 場所: packages/astro/src/prefetch/index.ts 226 行と 276 行(`prefetchedUrls` を生の文字列で比べる)。
- 内容: 重複の判定を、正規化する前の文字列で行っています。`/z`、`http://host/z`、`./z`、`/z?` は同じ資源ですが、4 つの `<link rel="prefetch">` が作られました。リンクの戦略は `anchor.href`(絶対 URL)を渡すので、プログラムからの `prefetch('/z')` と組み合わせると二重になります。文書は「帯域を節約するよう調整されている」と書いています。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t5.cjs の後半(p2 を 47123 番で配信)。
- 確かめたか: 動かした

### F-21 キャッシュの見出しがないと、Chromium でも先読みした結果が使われない
- 場所: prefetch.mdx「Browser support」の「Chrome」と「Recommendations」。
- 内容: 文書は Chrome について「`<link rel="prefetch">` に対応し、意図どおりに動く」と書き、キャッシュの見出しが要るのは Firefox と Safari の注意として書いています。Playwright の Chromium(ヘッドレス)で、Cache-Control のないオンデマンドのページを先読みしてから遷移すると、ClientRouter の遷移でも、通常の遷移でも、サーバーへもう一度要求が届きました(先読み 1 回 + 遷移 1 回)。`Cache-Control: max-age=60` を付けると、どちらも再利用されました(対照)。ヘッドレス特有の可能性があり、通常の Chrome では見ていません。
- 種類: その他(文書の記述と観察の違い。Astro の実装の欠陥ではない)
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t9.cjs(p1 の /target。最初は見出しなしで「after hover 1 / after router click 2」、Cache-Control を足した版で「1 / 1」。現在の p1/src/pages/target.astro は Cache-Control を付けた版です)。
- 確かめたか: 動かした(Chromium ヘッドレスのみ)

## サーバーの島(server islands)

### F-22 文書が「使える」と書く props の型の多くが壊れる。BigInt はページ全体が 500 になる
- 場所: packages/runtime/src/internal/server/render/server-islands.ts 204 行(`JSON.stringify(this.props)`)、packages/astro/src/core/server-islands/endpoint.ts 175 行(`JSON.parse`)。文書は server-islands.mdx「Passing props to server islands」。
- 内容: 文書は使える型として plain object、number、string、Array、Map、Set、RegExp、Date、BigInt、URL、Uint8Array、Uint16Array、Uint32Array、Infinity を挙げています。実装は JSON で直列化しているため、島の側では Map は `{}`、Set は `{}`、RegExp は `{}`、Date は文字列、URL は文字列、Uint8Array は `{"0":1,"1":2}`、Infinity は `null` になりました。BigInt を渡すと `TypeError: Do not know how to serialize a BigInt` で、島ではなくページ全体が 500 になります。文書が「渡せない」と書く関数は、エラーも警告もなく黙って消えました(島には f の props が届かない)。循環参照のオブジェクトは、ページ全体が 500 になりました。既存のテストの島(test/fixtures/server-islands/ssr)は文字列の props だけを渡しているので、この違いを通りません。
- 種類: 文書と実装の違い
- 重さ: 高
- 再現: p1 の /island-props と /island-bigint。`curl localhost:4321/island-props` で島の URL を取り、その URL を curl すると `m=object:{};s=object:{};d=string:"1970-01-01T00:00:00.000Z";r=object:{};u=string:"http://e.com/";t=object:{"0":1,"1":2};inf=object:null;`。`curl -o /dev/null -w "%{http_code}" localhost:4321/island-bigint` は 500。関数と循環参照は /home/user/arms/R2/probes/island-fn.sh(関数は消えて x だけが届く、循環参照のページは 500)。
- 確かめたか: 動かした

### F-23 fallback の中に HTML のコメントがあると、コメントより前の fallback が残る
- 場所: packages/runtime/src/internal/server/render/server-islands.ts 278〜280 行(replaceServerIsland の while の条件)。
- 内容: 置き換えの処理は「目印のコメントに着くまで前の兄弟を消す」つもりですが、条件が `nodeType !== 8 && data !== 目印` なので、どんなコメントでも止まります。止まったコメントだけを消して、島の中身を差し込みます。fallback(またはその中のコンポーネントの最上位)に `<!-- … -->` があると、それより前の fallback が島の中身と並んで残り、目印のコメントも残ります。文書は「fallback は島の中身に置き換わる」と書いています。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t3.cjs(p1 の /island-fallback2。結果は `<!--目印--><span class="before">BEFORE-COMMENT</span><div id="island-out">…`)。
- 確かめたか: 動かした

### F-24 オンデマンドのページでは島の URL が毎回変わり、Cache-Control によるキャッシュが効かない
- 場所: packages/runtime/src/internal/core/encryption.ts 104〜114 行(毎回ランダムな IV)、server-islands.ts 195〜226 行。文書は server-islands.mdx「Caching」。
- 内容: 文書は「GET で props を暗号化した文字列として URL に入れるので、Cache-Control でキャッシュできる」と書いています。暗号化は毎回ランダムな IV を使うので、同じ props でも、ページを描画するたびに e と p の値が変わります。プリレンダーしたページなら URL は固定されますが、オンデマンドのページでは、ブラウザも CDN も前回の応答を再利用できません。文書はこの条件を書いていません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `curl -s localhost:4321/island-cache | grep -o 'fetch("[^"]*"'` を 2 回(e と p の値が毎回違う)。
- 確かめたか: 動かした

### F-25 島が失敗すると fallback が永久に残り、知らせる手段がない。島での Astro.redirect は 200 の壊れた応答になる
- 場所: server-islands.ts 266〜285 行(status が 200 以外、text() が失敗、などで黙って return)。文書は server-islands.mdx「Server island fallback content」「How it works」。
- 内容: 文書は「fallback は少しの間だけ見える」と書き、島は「オンデマンドのページでできることは何でもできる」と書いています。島のコンポーネントが例外を投げると 500 になり、fallback(読み込み中の表示など)が残り続けます。イベントもエラーも出ません。島で `Astro.redirect('/c')` を返すと、サーバーは `ResponseSentError` を記録し、200 と text/html の見出しのあと本文が途中で切れた応答を返します。ブラウザでは本文の読み取りが失敗し、やはり fallback が残ります。失敗したときの見え方を文書は決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t8.cjs(p1 の /island-misc。RedirIsl は 200、ErrIsl は 500、どちらも fallback のまま)、t8b.cjs(`200 text/html "TEXT THREW: Failed to fetch"`)。
- 確かめたか: 動かした

### F-26 GET と POST の切り替えの長さの判定が文書と違う
- 場所: server-islands.ts 39〜44 行。文書は server-islands.mdx「Caching」。
- 内容: 文書は「URL が 2048 バイトを超えると POST にする」と書いています。実装はオリジン(`https://example.com`)を含めず、パスとクエリだけの文字数が 2048 未満かで決めます。そのため、実際の URL が 2048 を超えていても GET になる範囲があります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

## セッション

### F-27 同じセッションへの同時の要求で、片方の更新が失われる
- 場所: packages/astro/src/core/session/runtime.ts 274〜315 行(要求の終わりに、まとめて setItem で上書き)。文書は sessions.mdx「API endpoints」「Actions」(カートの例)。
- 内容: 文書のカートの例は「get して push して set する」形です。セッションは要求の終わりに全体を上書きで保存するので、同じクッキーで 2 つの要求が重なると、後に終わった方が先の方の変更を消します。品目 A と B を同時に足すと、最後のカートは `["first","A"]` で、B が消えました。文書はこの制約を書いていません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: /home/user/arms/R2/probes/sess-race.sh(p1 の /api/cart、get と set の間に 200 ミリ秒の待ち)。
- 確かめたか: 動かした

### F-28 session.load() に UUID でない ID を渡すと、次の要求でセッションを見失う
- 場所: packages/astro/src/core/session/runtime.ts 328〜333 行(load は ID を検査せずクッキーに入れる)と 439〜450 行(クッキーは v4 UUID の形だけを受け付ける)。
- 内容: load() は「別の場所(データベースなど)に記録した ID でセッションを復元する」ための関数ですが、渡した ID の形を検査しません。`load('user-42-session')` と set() をすると、その ID でデータが保存され、クッキーにも入ります。しかし次の要求では、クッキーの値が UUID の形でないので捨てられ、新しい ID が作られて、データは取れません。v4 UUID を渡した場合は次の要求でも取れます(対照)。sessions.mdx は load() に触れておらず、ID の形の制約はどこにも書かれていません。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/sess2.sh の前半(独自 ID は `"loaded":null`、UUID は `"loaded":"v"`)。
- 確かめたか: 動かした

### F-29 プリレンダーのページで session を使っても止まらず、ビルドの機械にセッションが書かれる
- 場所: sessions.mdx の冒頭(「オンデマンドのページのため」)。実装は packages/astro/src/core/routing/handler.ts 145 行(sessionConfig があれば、プリレンダーかどうかを見ずに provideSession する、と読みました)。
- 内容: `export const prerender = true` のページで `Astro.session.get()` と `set()` を呼ぶと、エラーにならず、get は undefined を返し、set はビルド時にドライバーへ書き込みます(node アダプターの既定では node_modules/.astro/sessions に孤立したファイルが 1 つできました)。警告は `Astro.request.headers` についてのものだけで、セッションの誤用だとは分かりません。文書のミドルウェアの例(`context.session?.set('lastVisit', new Date())`)も、プリレンダーするページのビルドで動くので、同じことが起きると読めます(未確認)。文書はこの場合を決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: p1/src/pages/sess-pre.astro を入れて `npx astro build`(出力の HTML は `session=object v=undefined`、ビルドの時刻にセッションのファイルが 1 つ増える)。
- 確かめたか: 動かした

## 画面遷移(開発サーバーだけ)

### F-30 開発サーバーでは、client:only のある次のページを iframe でもう一度読み込む(POST の後でも GET が飛ぶ)
- 場所: packages/astro/src/transitions/router.ts 530〜535 行と 762〜817 行(prepareForClientOnlyComponents)。
- 内容: 開発時だけ、次のページに client:only の島があると、スタイルを集めるために隠した iframe で `toLocation.href` を開きます。そのため同じページがもう一度 GET で描画されます。フォームの POST の遷移でも、iframe は action の URL を GET で開きます。描画のたびに副作用のあるページ(カウンター、ログの記録など)は、開発時と本番でふるまいが変わります。文書はこの動作に触れていません。
- 種類: その他
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t13.cjs(p4 を `npx astro dev --port 47432 --host 127.0.0.1` で起動。/form から /co へ POST すると、/co への要求は `POST fetch frame=main` と `GET document frame=child` の 2 つ)。
- 確かめたか: 動かした(開発サーバー)

## 追加で見つけたもの(2 巡目)

### F-31 transition:persist の島は、props が変わると状態を失う(Preact で確認)
- 場所: packages/runtime/src/internal/transitions/swap-functions.ts 194〜202 行(新しい props を入れて `ssr` 属性を付け、島を再ハイドレートさせる)と、@astrojs/preact の描画側(@astrojs/preact-renderer 0.1.5 の client.js、`hydrate(child, element)`)。文書は view-transitions.mdx「Maintaining state」「`transition:persist-props`」。
- 内容: 文書は「transition:persist を付けた島は、既定で状態を保ったまま、新しい props で描き直す」と書いています。Preact の島(useState のカウンター)で、ページごとに label の props が違う場合、遷移後に label は新しい値になりましたが、カウンターは 2 から 0 に戻りました。props が同じページどうしでは状態が残りました(対照)。transition:persist-props を付けた島は状態が残りました(対照)。島の props が変わると、Astro は島をもう一度ハイドレートさせ、Preact の hydrate は前の木を引き継がないため、と読みました。React など他の統合では見ていません。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t12.cjs(p4 を `PORT=47431 HOST=127.0.0.1 node dist/server/entry.mjs` で起動。p1→p2 は `page1 n=2` → `page2 n=0`、p5→p6 は `same n=2` → `same n=2`)。p4 は astro@7.5.1、@astrojs/preact 6.1.7 を npm install しました。
- 確かめたか: 動かした

### F-32 本番ではセッションのクッキーが Secure 固定なので、HTTPS でない localhost 以外のホストではセッションが黙って働かない
- 場所: packages/astro/src/core/session/runtime.ts 111〜117 行(`secure: runtimeMode === 'production'`)。文書は sessions.mdx「Configuring sessions」。
- 内容: 本番のビルドでは、セッションのクッキーに Secure が付きます。HTTP で、localhost 以外の名前(社内の IP アドレスなど)で開くと、ブラウザはクッキーを捨てるので、毎回新しいセッションになり、set() した値は次の要求で読めません。エラーも警告も出ません。127.0.0.1 では動きます(対照。ブラウザが localhost を安全な文脈として扱うため)。設定の `session.cookie.secure` で変えられますが、sessions.mdx はこの前提を書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t14.cjs(p1 を `PORT=47433 HOST=0.0.0.0` でもう 1 つ起動。127.0.0.1 では `fromPage=yes`、192.0.2.2 では `fromPage=undefined` でクッキーなし)。
- 確かめたか: 動かした

### F-33 loader を差し替えて newDocument を設定しないと、URL だけ変わって中身は前のページのまま終わる
- 場所: packages/runtime/src/internal/transitions/events.ts 140〜151 行(newDocument の初期値が `window.document`)。文書は view-transitions.mdx「astro:before-preparation」、astro-transitions.mdx「`loader()`」。
- 内容: 文書は loader を「次の段階(次のページの読み込み)の実装。差し替えて振る舞いを足せる」と書き、「外の URL ではなくテンプレートの内容を読み込む」ことにも使えると書いています。しかし差し替えた loader が何をしなければならないか(newDocument を設定する)を書いていません。newDocument の初期値は今の document なので、設定しないと、今の document を自分自身と入れ替える形になり、エラーなしに、URL は /b、見出しは A のままで遷移が終わりました。また、差し替えた loader が例外を投げると、遷移はそこで止まり、全ページの遷移にも切り替わらず、利用者には何も起きないように見えます(クリックはすでに preventDefault 済み)。失敗したときにどうなるかも文書は書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t15.cjs の「L1」。例外の場合は t25.cjs(pageerror「my loader failed」、URL は /a のまま)。
- 確かめたか: 動かした

### F-34 before-swap で非同期の swap を設定すると、入れ替えの前に after-swap と page-load が発火する
- 場所: packages/runtime/src/internal/transitions/events.ts 174〜186 行(`event.swap()` を await しない)。文書は view-transitions.mdx「astro:before-swap」「Building a custom swap function」。
- 内容: 文書は swap を自分の実装に差し替えられると書き、型は `() => void` です。非同期の関数(Promise を返す)を設定しても、ルーターは待たずに履歴の更新、astro:after-swap、スクリプトの実行、astro:page-load に進みます。300 ミリ秒待ってから既定の swap を呼ぶ関数を設定すると、after-swap と page-load は前のページの見出し(A)を見て発火し、入れ替えはその後に起きました。非同期にしてはいけないことを文書は書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t15.cjs の「S1」(`after-swap h1=A url=/b`、`page-load h1=A`、`swapped` の順)。
- 確かめたか: 動かした

### F-35 SVG の `<a>` は先読みされない(ルーターの遷移は SVG の `<a>` も扱う)
- 場所: packages/astro/src/prefetch/index.ts 282〜285 行(`el?.tagName !== 'A'`)。
- 内容: SVG の中の `<a>` の tagName は小文字の `a` なので、`data-astro-prefetch` を付けても先読みの対象になりません。ClientRouter は SVG の `<a>` のクリックを遷移として扱うので、先読みだけが効かない状態です。文書は「どの `<a />` にも data-astro-prefetch を付けられる」と書いています。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t16.cjs(SVG の a を hover しても先読みなし、HTML の a は先読みあり)。
- 確かめたか: 動かした

### F-36 島の要求がリダイレクトされると、リダイレクト先のページ全体が島の位置に差し込まれる
- 場所: server-islands.ts 241〜242 行と 266〜285 行(fetch はリダイレクトを自動でたどり、最終の応答が 200 の text/html なら中身を差し込む)。文書は server-islands.mdx「Server island components」「How it works」。
- 内容: 認証のミドルウェアなどが島の要求(/_server-islands/…)を /login のようなページへリダイレクトすると、ブラウザの fetch はリダイレクトをたどり、そのページの HTML 全体を受け取ります。replaceServerIsland は状態が 200 で text/html なら中身を確かめずに差し込むので、リダイレクト先の `<title>`、`<meta>`、`<script>`、`<style>`、本文が、元のページの島の位置に入りました。ClientRouter のないページに、リダイレクト先の `<meta name="astro-view-transitions-enabled">` と ClientRouter のスクリプトまで入るので、そのページの遷移の判定(transitionEnabledOnThisPage)も変わります。文書は、島の要求にミドルウェアが働くことも、リダイレクトの扱いも書いていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t18.cjs(p1 の src/middleware.ts が /mw-page からの島の要求を /c へリダイレクト。島の位置に `<title>C</title><meta name="astro-view-transitions-enabled" …><script … ClientRouter…><h1>C</h1>` が入り、h1 が 2 つになる)。
- 確かめたか: 動かした

### F-37 セッションのない要求で session.delete() を呼ぶと、空のセッションが毎回ストレージに書かれる
- 場所: packages/astro/src/core/session/runtime.ts 166〜173 行(delete は dirty にする)と 283〜303 行(保存のとき ID がなければ新しく作って setItem)。
- 内容: クッキーのない要求で `session.delete('flash')` を呼ぶと、要求の終わりに新しい ID が作られ、空の Map(`[["Map"]]`)がストレージに保存されます。クッキーは返さないので、そのデータは二度と使われません。3 回呼ぶと、ストレージのファイルが 3 つ増えました。フラッシュメッセージを消す処理やログアウトの処理をミドルウェアに置くと、匿名の訪問のたびに孤立したデータが増え、KV ストアなどでは費用や容量の問題になります。文書は delete() の副作用を書いていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/sess-delete.sh(Set-Cookie は 0、ファイル数が 30 から 33 に増える)。
- 確かめたか: 動かした

### F-38 「対応する要素に自動で view-transition-name を付ける」と書かれているが、指示子のない要素には何も付かない
- 場所: view-transitions.mdx「Transition directives」の最初の段落。実装は packages/runtime/src/internal/server/transition.ts 88〜116 行(renderTransition は transition:* の指示子がある要素でだけ呼ばれる)。
- 内容: 文書は「古いページと新しいページの両方にある対応する要素に、Astro が自動で共通の一意な view-transition-name を付ける。組は要素の種類と DOM の位置から推定する」と書き、指示子は「より細かく制御するための任意のもの」としています。実際には、transition:name、transition:animate、transition:persist のどれも付けていない要素には `data-astro-transition-scope` も view-transition-name も付きません(/a の HTML に 0 個)。指示子のあるページ(/anim)では、要素ごとに付きました。文書を読んで指示子なしで要素ごとのアニメーションを期待すると、ページ全体のクロスフェードだけになります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `curl -s localhost:4321/a | grep -c data-astro-transition-scope` は 0。`curl -s localhost:4321/anim | grep -o '<div[^>]*>'` では 3 つの div に別々の scope。
- 確かめたか: 動かした

### F-39 load 戦略は「ページの読み込みの後」ではなく、スクリプトの実行時にすぐ先読みする
- 場所: packages/astro/src/prefetch/index.ts 183〜192 行と 323〜325 行(onPageLoad は最初に cb() をすぐ呼ぶ)。文書は prefetch.mdx「Prefetch strategies」(`load`: Prefetch all links on the page after the page is loaded)。
- 内容: 先読みのスクリプトはモジュールとして DOM の解析の後に実行され、その場で load 戦略のリンクを先読みします。window の load イベント(画像などの読み込みの完了)を待ちません。1.5 秒かかる画像のあるページで、先読みは 69 ミリ秒の時点で始まり、load イベントは 1565 ミリ秒でした。先読みがページ自身の資源と帯域を取り合います。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t21.cjs の最初の行(p1 の /loadpf と /api/slowimg)。
- 確かめたか: 動かした

### F-40 ClientRouter のページから ClientRouter のない同一オリジンのページへのリンクは、サーバーで 2 回描画される
- 場所: packages/astro/src/transitions/router.ts 517〜525 行(取得した HTML にルーターの meta がなければ preventDefault)と 451〜456 行(`location.href = to.href`)。文書は view-transitions.mdx「Preventing client-side navigation」。
- 内容: 文書は「両方のページが ClientRouter を使っていないと全ページの読み込みになる」と書いています。実装は、まず fetch で次のページを全部取得し、ルーターの meta がないと分かってから、改めて全ページの遷移をします。そのため 1 回のクリックで、サーバーは同じページを 2 回描画しました。ルーターを使っていない区画(管理画面、ドキュメントなど)へのリンクのたびに、サーバーの負荷と、描画のたびの副作用(アクセスの記録など)が 2 倍になります。data-astro-reload を付ければ避けられますが、文書は 2 回の取得になることを書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t23.cjs(/a から /plain-target を 1 回クリックして、描画の回数が 2。先読みの影響を除くため、リンクに data-astro-prefetch="false" を付けています)。
- 確かめたか: 動かした

### F-41 ほかのスクリプトが独自の state で pushState した履歴をたどると、ルーターの番号が NaN になり、以後の向きが逆になる
- 場所: packages/astro/src/transitions/router.ts 665〜709 行(onPopState は `ev.state` が null でなければ自分の履歴とみなし、`state.index` をそのまま `currentHistoryIndex` に入れる)と 248〜252 行(`++currentHistoryIndex`)。文書は astro-transitions.mdx「`Direction`」「`navigationType`」。
- 内容: モーダルのライブラリなどが `history.pushState({ modal: true }, '', '/a?modal=1')` をしたあと、戻る・進むでその履歴に来ると、ルーターはそれを自分の履歴として扱い、ページを取り直して入れ替えます。このとき `state.index` は undefined なので `currentHistoryIndex` が undefined になり、次のリンクの遷移で `++` によって NaN が履歴に保存されます。以後、NaN との比較は常に偽なので、「進む」の traverse も direction が `back` になりました。対照(ほかのスクリプトの pushState なし)では、同じ操作の最後は `traverse:forward` でした。逆向きのアニメーションになるほか、スクロール位置の記録も NaN の番号に集まると読めます(スクロールは未確認)。文書は、ほかのスクリプトが履歴を操作した場合を書いていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t24.cjs(`history.state.index after click to /b: NaN`、向きは `push:forward`、`traverse:back`、`traverse:back`)。対照は `THIRD=0 node t24.cjs`(`traverse:forward`)。
- 確かめたか: 動かした

### F-42 ネイティブの遷移が中断されると、処理されない Promise の拒否がページのエラーとして出る(transition:name の重複など)
- 場所: packages/astro/src/transitions/router.ts 570〜632 行(`viewTransition.ready` の拒否を、前の遷移を打ち切るとき以外は受け止めていない)。文書は view-transitions.mdx「Naming a transition」(同じ名前は 1 ページに 1 回だけ)。
- 内容: 同じ transition:name を 1 ページで 2 回使うと、ブラウザはスナップショットを取れず、遷移のアニメーションを中断します。DOM の入れ替えは進み、遷移自体は終わりますが、`Transition was aborted because of invalid state` が処理されない拒否としてページのエラー(window の unhandledrejection)に出ました。エラーの監視サービスを入れているサイトでは、利用者の操作のたびにエラーが記録されます。ほかの理由で中断される場合も同じ経路と読めます(未確認)。文書は「1 回だけ使える」とだけ書き、破ったときの結果を書いていません。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t27.cjs(console に `Unexpected duplicate view-transition-name: dup`、pageerror に `Transition was aborted because of invalid state`、遷移は /dup2 で完了)。
- 確かめたか: 動かした

### F-43 transition:persist の名前に `"` が入ると、入れ替えが途中で止まり、head だけ新しいページになる
- 場所: packages/runtime/src/internal/transitions/swap-functions.ts 172〜173 行と 310〜312 行(名前をエスケープせずに属性選択子へ埋め込む)、packages/astro/src/transitions/router.ts 303〜306 行(preloadStyleLinks も同じ)。
- 内容: `transition:persist={name}` の値は `data-astro-transition-persist` 属性にそのまま入り、入れ替えのときに `querySelector(\`[data-astro-transition-persist="${id}"]\`)` で探します。値に `"` があると選択子が不正になり、SyntaxError が投げられます。このとき root の属性と head はすでに入れ替わった後なので、URL は /q1、title は q2、本文は q1 という壊れた状態で止まりました。名前を記事の題などのデータから作ると起こりえます(transition:name の方は CSS 用にエスケープされています)。文書は名前に使える文字を書いていません。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t28.cjs(p1 の /q1 と /q2、名前は `He said "hi"`)。
- 確かめたか: 動かした

### F-44 `<html transition:animate="none">` は、transition:name を付けたほかの要素の既定のフェードを止めない
- 場所: view-transitions.mdx「Built-in animations」の `none` の説明。実装は packages/runtime/src/internal/server/transition.ts 97〜111 行(指示子のある要素ごとに、animate がなければ fade を既定にする)。
- 内容: 文書は none について「ページの `<html>` に付けると、ページのすべての要素の既定のフェードを止める」と書いています。実際には、html に付けた none は root の組にだけ効き、`<header transition:name="hdr">` のように名前だけを付けた要素には、Astro の fade(180ms の astroFadeOut / astroFadeIn)の規則が生成されました。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: p1 の /none1 の生成 CSS(`::view-transition-old(root) => animation: none` と並んで `::view-transition-old(hdr) => … animation-name: astroFadeOut`)。確認の手順は `curl -s localhost:4321/none1` で style を見る。
- 確かめたか: 動かした(生成された CSS を確認)

### F-45 before-preparation で `to` を変えたあと全ページの遷移に切り替わると、変える前の URL へ行く
- 場所: packages/astro/src/transitions/router.ts 451〜456 行(`location.href = to.href` は関数の引数の `to` で、`prepEvent.to` ではない)。文書は astro-transitions.mdx「`to`」(変更でき、ライフサイクルの最後の値が使われる)。
- 内容: listener が `e.to` を変えたあと、(1) 同じ listener が preventDefault() した場合、(2) 変えた先が ClientRouter のないページだった場合、(3) 取得に失敗した場合、ルーターは「ブラウザに任せる」として、変える前の URL へ全ページの遷移をします。`e.to` を /d にして preventDefault すると /b に着き、`e.to` を ClientRouter のない /plain-target にすると、/plain-target を取得したうえで /b に着きました。文書の「最後の値が使われる」と違い、利用者は意図しないページに着きます。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t29.cjs(どちらも `landed on http://127.0.0.1:4321/b`)。
- 確かめたか: 動かした

### F-46 初めての訪問で、同じページの 2 つのサーバーの島がそれぞれ session.set() すると、別々のセッションが作られ、片方の値が消える
- 場所: packages/astro/src/core/session/runtime.ts 210〜213 行と 439〜450 行(クッキーがなければ要求ごとに新しい ID を作る)。server-islands.ts(島は独立した要求で取得される)。文書は server-islands.mdx(島はクッキーなどオンデマンドの機能を使える、各島は独立に読み込まれる)と sessions.mdx。
- 内容: セッションのクッキーをまだ持たない訪問者が、2 つの島を持つページを開くと、2 つの島の要求が並行して届き、それぞれが新しいセッション ID を作って Set-Cookie を返します。ブラウザには後に届いたクッキーだけが残るので、もう片方の島が保存した値は二度と読めません。k1 と k2 を別々の島で保存すると、次の要求では `{"k1":null,"k2":"yes"}` でした。F-27(同時の要求での上書き)と似ていますが、こちらは同じセッションですらなく、初回の訪問で必ず起こりえます。文書は、島とセッションを組み合わせたときの注意を書いていません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t30.cjs(p1 の /two-isl。島の応答に別々の astro-session の Set-Cookie が 2 つ)。
- 確かめたか: 動かした

### F-47 type が "text/javascript" 以外の正しい JavaScript の MIME(application/javascript など)のスクリプトは、遷移後に実行されない
- 場所: packages/astro/src/transitions/router.ts 199〜200 行(`if (type && type !== 'module' && type !== 'text/javascript') continue;`)。文書は view-transitions.mdx「Script re-execution」「Script order」。
- 内容: ブラウザは `application/javascript`、`text/ecmascript` や大文字の `TEXT/JAVASCRIPT` なども JavaScript として実行します。ルーターは type が空、`module`、小文字の `text/javascript` のときだけ実行し、それ以外は黙って飛ばします。直接開くと 4 つとも実行されましたが、ClientRouter で遷移すると `text/javascript` の 1 つだけが実行されました。古いスニペットや外部サービスの埋め込みコードには `type="application/javascript"` がよくあります。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t32.cjs(p1 の /mime)。
- 確かめたか: 動かした

### F-48 clientPrerender と ClientRouter を併用すると、遷移で先読みの規則が消え、同じ URL はもう先読みできない
- 場所: packages/astro/src/prefetch/index.ts 10 行と 226 行(`prefetchedUrls` はページをまたいで残る)、386〜411 行(規則を head に足す)。packages/runtime/src/internal/transitions/swap-functions.ts 90〜143 行(新しいページにない head の要素を消す)。文書は prefetch.mdx「`eagerness`」「Using with view transitions」。
- 内容: clientPrerender のとき、prefetch() は URL ごとに `<script type="speculationrules">` を head に足します。ClientRouter の遷移は、新しいページにない head の要素を消すので、この規則も消え、ブラウザは対応する先読みや事前描画を捨てます。一方、「先読み済み」の記録は残るので、遷移後のページで同じ URL を prefetch() しても何も起きません。/a で prefetch('/c') すると規則が 1 つでき、/b へ遷移すると 0 になり、/b で prefetch('/c') しても 0 のままでした。文書は ClientRouter と clientPrerender を一緒に使ったときのふるまいを書いていません(ClientRouter の遷移は fetch を使うので、事前描画したページ自体も使われないと読めます。未確認)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t33.cjs(p7 を 47127 番で配信)。
- 確かめたか: 動かした

### F-49 ClientRouter で遷移した先の島では、Referer が前のページの URL になる
- 場所: packages/runtime/src/internal/transitions/swap-functions.ts 90〜143 行(head の入れ替えで、島の `<link rel="preload" as="fetch">` が足される)と packages/astro/src/transitions/router.ts 370〜375 行(入れ替え doSwap の後で moveToLocation が pushState する)、server-islands.ts 225〜232 行(GET の島は preload を head に足す)。文書は server-islands.mdx「Accessing the page URL in a server island」。
- 内容: 文書は「島の中でページの URL を知るには Referer を見る。島を読み込んでいるページのアドレスが入る」と書き、`?user=` を Referer から読む例を載せています。ClientRouter で /a?from=a から /il2?nav=1 へ遷移すると、head の入れ替えで島の preload が足された時点では、まだ URL が /a?from=a のままなので、preload の要求の Referer は前のページになります。島のスクリプトの fetch はその preload の応答を使うので、島は `referer=http://127.0.0.1:4321/a?from=a` を受け取りました。直接開いたときは正しく /il2?direct=1 でした(対照)。文書の例のとおり Referer の検索パラメーターで内容を変える島は、遷移後に前のページの値で描画されます。
- 種類: バグ
- 重さ: 中
- 再現: /home/user/arms/R2/probes/browser/t34.cjs(p1 の /il2 と components/UrlIsl.astro。島への要求は 1 回だけで、その Referer が /a?from=a)。
- 確かめたか: 動かした

### F-50 transition:persist の中にあるサーバーの島は、遷移のたびに使われない要求を 1 回出す
- 場所: server-islands.ts 225〜232 行(GET の島は head に preload を足す)と swap-functions.ts 145〜203 行(persist の要素は古い方が残り、新しいページの島のスクリプトは捨てられる)。
- 内容: 島を transition:persist の要素の中に置くと、遷移後は古い要素(読み込み済みの島)が残り、新しいページの島のスクリプトは使われません。しかし新しいページの head にある島の preload はそのまま足されるので、サーバーは島を描画し、ブラウザは「preload したが使わなかった」という警告を出しました。島が重い処理(データベースなど)をする場合、遷移のたびに無駄な処理が 1 回走ります。文書は persist と島の組み合わせを書いていません。
- 種類: その他
- 重さ: 低
- 再現: /home/user/arms/R2/probes/browser/t35.cjs(p1 の /pa → /pb。遷移後に島の要求が 1 回、console に preload が使われなかった旨の警告、箱の中身は /pa のまま)。
- 確かめたか: 動かした

### F-51 島の端点に本文 `null` の POST を送ると、400 ではなく 500 になり、エラーが記録される
- 場所: packages/astro/src/core/server-islands/endpoint.ts 88〜118 行(`JSON.parse` の結果を検査せず `Object.hasOwn(data, …)` を呼ぶ。SyntaxError 以外は投げ直す)。
- 内容: 端点は不正な要求に 400 を返すように作られていますが、本文が JSON の `null` のときは `Object.hasOwn(null, 'slots')` が TypeError を投げ、500 になり、サーバーのログに ERROR が出ます。`{}` や `"x"` は 400 でした(対照)。誰でも送れる要求でエラーのログと 500 を起こせるので、監視の誤報やログの量の問題になります。
- 種類: バグ
- 重さ: 低
- 再現: /home/user/arms/R2/probes/island-badpost.sh(`null` → 500、ほかは 400。ログに `TypeError: Cannot convert undefined or null to object`)。
- 確かめたか: 動かした

---

## 動かしたが問題がなかったもの(参考)

- prefetch: true と ClientRouter の併用では、prefetchAll は true になりました(t5.cjs)。
- 島での `Astro.url` と `Astro.request.url` は文書どおり `/_server-islands/<名前>` から作られ、Referer には元のページの URL が入りました(t8.cjs)。
- 島からのクッキーとセッションの設定は、島の応答の Set-Cookie で届きました(island-sess.sh)。
- destroy() の直後に set() しても、新しい ID でデータが保存されました(sess2.sh 後半)。
- ストリーミング中の子コンポーネントからの session.set() も保存されました(sess.sh)。
- before-preparation で `e.to` を変えると、取得先と履歴の URL の両方が変わりました(t6.cjs の E3)。
- before-swap の preventDefault() は文書どおり効きませんでした(t2.cjs の T10)。
- slide({ duration }) の後退方向は、前進の規則の長さを引き継いでいました(t4.cjs の A1)。
- 連続して 2 つのリンクを押すと、後のページで終わりました(t7.cjs)。
- data-astro-history="replace" の後に戻ると、置き換えたページを飛ばして前のページに戻り、スクロール位置も戻りました(t21.cjs)。
- 経路の案内(route announcer)は、title がないページで h1 の文字を読み上げ用の要素に入れました(t19.cjs)。
- 島の props が大きいときの POST の経路は動きました(t11.cjs)。
- Astro.rewrite() の前と後の session.set() は、両方とも保存されました(sess-rewrite.sh)。
- 島の中で設定した Cache-Control は、島の応答に付きました(p1 の /island-cc)。
- 遷移のイベントの順は文書どおりで、after-swap の時点で URL は新しいページになっていました(t36.cjs)。
- sessions.mdx のアクションの例(addToCart)は、HTTP で 2 回呼ぶとカートに 2 つ入りました(sess-action.sh)。設定の ttl と set() ごとの ttl は、期限の後に値が消え、期限内の値は残りました(p6、sess-ttl.sh)。
- prefers-reduced-motion のとき、ネイティブでも代替でも遷移はすぐ終わりました(t31.cjs)。データセーバーの状態では hover と viewport の先読みが止まり、mousedown で先読みしました(t11.cjs)。
- regenerate() は新しい ID でデータを保ち、古い ID のファイルは消えました(regen.sh)。
- セッションの値の Date、Map、Set、URL、BigInt、RegExp、Infinity は次の要求でも型が保たれました(sess-types.sh)。
- CSP と ClientRouter の組み合わせ(p5、t17.cjs)は、is:inline のスクリプトが直接開いても止まるため、遷移による違いは判定できませんでした。
