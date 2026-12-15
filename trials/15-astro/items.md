# 照合で見つかった項目

対象は Astro 7.5.1(タグ astro@7.5.1、コミット cba07cc)と @astrojs/node 11.2.0 です。台帳は ledger-final.tsv で、固定した 224 行と、照合で足した「実装から」の 5 行があります。

- 項目は 43 件です。重さは中が 16 件、低が 27 件で、高はありません。
- 項目の番号 I-n は台帳の「項目」の列と同じです。F-番号は I-n の n と同じにしました。台帳の行の id(F-45 など、出どころ「自由」の行)とは別の番号なので、行を指すときは「行 F-45」と書きます。I-18 は欠番です(作業の途中で割り当てを取り消しました)。
- 再現のパスは /home/user/arms/L2/probes からの相対です。ブラウザは Playwright の Chromium だけを使いました。「本番」は astro build と @astrojs/node の standalone、「開発」は astro dev です。

## 先に読んでほしいもの

F-10 は、条件がそろうと別の利用者の内容が返りうる件です。CDN で試していないので、脆弱性かどうかは確かめていません。公開の場には書かず、リポジトリの持ち主に相談してください。

---

### F-01 navigate() と before-preparation で formData を渡すと "Illegal invocation" で止まる
- 場所: astro-transitions.mdx §formData L555-557, §formData option L164。実装は transitions/router.ts の formData の扱い
- 内容: form の要素を sourceElement に渡さずに formData を渡すと、"Illegal invocation" の例外で遷移が止まり、何も送らない。<a> の遷移で before-preparation から formData を入れても同じ。文書は「設定すると POST で送る」「navigate() では渡した値と同じ」と書く。form を sourceElement に渡した対照では POST できた(行 S-14, V-06)。
- 種類: 文書と実装の違い
- 重さ: 中(文書どおりに書くと動かない)
- 再現: vt2.mjs の「S-14 query + formData」「S-14 control」「V-06 formData on <a> navigation」。本番と開発
- 確かめたか: 動かした

### F-02 ルーターを通すと外部スクリプトの実行順が崩れる
- 場所: view-transitions.mdx §Script order L545。実装は router.ts L197-214
- 内容: 遅い外部スクリプト first、second、async の順のページへルーターで移ると、second、async、first の順に走った。直接読み込んだ対照では first、second、async。作り直した script 要素は動的な挿入なので async として扱われる(行 F-45)。
- 種類: 文書と実装の違い
- 重さ: 中(文書どおりに書くと動かない)
- 再現: vt3.mjs の「scripts s1->s2->s1」と「scripts order control」。本番と開発
- 確かめたか: 動かした

### F-03 server island の props で、文書に挙がる型が壊れる
- 場所: server-islands.mdx §Passing props L43-44。実装は render/server-islands.ts L204(JSON.stringify)、core/server-islands/endpoint.ts L175(JSON.parse)
- 内容: Map、Set、RegExp は {}、Date と URL は文字列、Uint8Array などの型付き配列は普通のオブジェクト、Infinity と NaN は null、-0 は 0 になって届いた。BigInt はページ全体が 500 になった。対照の number と string はそのまま届いた(行 X-03, S-24, S-25)。
- 種類: 文書と実装の違い
- 重さ: 中(黙って違う値を見せる)
- 再現: si1.mjs の「props types (GET)」「BigInt prop」。本番と開発
- 確かめたか: 動かした

### F-04 同時の要求でセッションの書き込みが消える
- 場所: sessions.mdx §API endpoints L187-195(addToCart の例)、server-islands.mdx §How it works L79
- 内容: 同じセッションに get、push、set の要求を2本同時に送ると、片方の追加が消えた。順に送った対照では両方残った。クッキーの無いページでセッションを使う島が2つ同時に走ると、セッションが2つ作られ、片方の書き込みが消えた(行 W-21, N-11)。
- 種類: 文書が決めていない
- 重さ: 中(書き込みが黙って消える)
- 再現: sess1.mjs の「W-21 concurrent get-push-set」と「W-21 control」、si1.mjs の「N-11」。本番と開発
- 確かめたか: 動かした

### F-05 ドライバーが解決しないと要求が応答しない
- 場所: sessions.mdx §Overriding the configuration at runtime L92-130
- 内容: getItem と setItem が解決しない Promise を返すドライバーでは、要求が 8 秒たっても応答しなかった。タイムアウトは無い。応答するドライバーの対照では普通に返った(行 W-22, C-19)。
- 種類: 文書が決めていない
- 重さ: 中(出口がない)
- 再現: sess1.mjs の「W-22/C-19 driver never resolves」。SESS_DRIVER=hang。本番と開発
- 確かめたか: 動かした

### F-06 setItem の無いドライバーでは書き込みが黙って捨てられる
- 場所: sessions.mdx §Overriding the configuration at runtime L92-130
- 内容: set の要求は 200 で成功に見えたが、次の要求では値が読めず、ID も変わった。setItem のある counting ドライバーの対照では読めた(行 C-17)。
- 種類: 文書が決めていない
- 重さ: 中(書き込みが黙って消える)
- 再現: sess1.mjs の「C-17 driver without setItem」。SESS_DRIVER=nosetitem。本番と開発
- 確かめたか: 動かした

### F-07 実行時に上書きする例が、ビルド時の値を使う
- 場所: sessions.mdx §Overriding the configuration at runtime L53-55 と environment-variables.mdx の access:"public" の説明
- 内容: sessions.mdx の例どおり access:"public" の REDIS_HOST を entrypoint で読むと、ビルド時の値 build-host になった。access:"secret" の対照では実行時の値になった。environment-variables.mdx は public の server 変数が最終のバンドルに入ると書くので、二つの文書が合わない(行 F-94)。
- 種類: 文書どうしの矛盾
- 重さ: 中(文書どおりに書くと動かない)
- 再現: misc.mjs の F-94 の節(ビルド時 REDIS_HOST=build-host、実行時 REDIS_HOST=runtime-host)。本番だけ
- 確かめたか: 動かした

### F-08 lruCache は複数のプロセスで共有されない
- 場所: sessions.mdx §Sessions L16-18, §Configuring sessions L40-42
- 内容: lruCache で2つのプロセスを立てると、片方で作ったセッションはもう片方から見えなかった。fs ドライバーの対照では見えた。文書は lruCache の例を挙げるが、複数のインスタンスで使えないことを書いていない(行 N-13)。
- 種類: 文書が決めていない
- 重さ: 中(黙って古い値を見せる、書き込みが消えたように見える)
- 再現: misc.mjs の N-13 の節。本番だけ
- 確かめたか: 動かした

### F-09 Referrer-Policy によっては、島がページの URL を得られない
- 場所: server-islands.mdx §Accessing the page URL L97-108
- 内容: ページに no-referrer を置くと島の Referer は空、origin ではオリジンだけになった。文書は Referer を使う方法だけを書き、ほかの手段は無い(行 S-27)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: si3.mjs(si/src/pages/noref.astro を使う)。開発だけ
- 確かめたか: 動かした

### F-10 個人ごとの島に public のキャッシュを付けても、Vary も URL の違いも無い
- 場所: server-islands.mdx §Caching L85-87, §Server island components
- 内容: 利用者ごとの内容(hello alice と hello bob)を描く島に Cache-Control: public, max-age=60 を付けた。島の URL は誰でも同じで、本番では Vary が付かなかった(開発では Vary: Origin だけ)。共有キャッシュを置くと、別の利用者の内容が返りうる。文書はキャッシュの付け方を書くが、個人ごとの島で避けるべきことを書いていない(行 N-10)。
- 種類: 文書が決めていない
- 重さ: 中。ただし共有キャッシュがあると、別の利用者の値が混ざる高に当たりうる。CDN では試していない
- 再現: si1.mjs の「N-10 cache headers / Vary on personalized island」。本番と開発
- 確かめたか: 動かした(共有キャッシュでの漏れは未確認)

### F-11 data-astro-reload の要素を sourceElement に渡しても、ルーターで遷移する
- 場所: view-transitions.mdx §Preventing client-side navigation L31
- 内容: navigate() の sourceElement に data-astro-reload の付いた要素を渡すと、全ページ遷移にならずルーターで遷移した(行 N-04)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt2.mjs の「N-04 navigate with sourceElement data-astro-reload」。本番と開発
- 確かめたか: 動かした

### F-12 routePrefix が利用者のページと重なると、島の場所に利用者のページが入る
- 場所: server-islands.mdx §Accessing the page URL L95(routePrefix)
- 内容: routePrefix を /blog/ にし、利用者のページ /blog/Avatar を置くと、島の要求に利用者のページが 200 で応答し、島の場所にその HTML が入った。ビルドの警告は無い。既定の prefix の対照では島の内容が返った(行 S-30)。
- 種類: 文書が決めていない
- 重さ: 中(黙って違うページを見せる)
- 再現: misc.mjs の S-30 の節(si2/src/pages/blog/Avatar.astro)。本番だけ
- 確かめたか: 動かした

### F-13 終わらないスタイルシートで遷移が止まる
- 場所: view-transitions.mdx §Client-side navigation process 手順6 L534。実装は router.ts L298-322, L527-528
- 内容: 応答の返らないスタイルシートを持つページへ移ると、8 秒たっても before-preparation のままだった。読み込めるスタイルシートの対照では遷移した(行 W-07)。
- 種類: 文書が決めていない
- 重さ: 中(出口がない。別のリンクを押せば抜けられる)
- 再現: vt1.mjs の「W-07 css never loads」、vt6.mjs の「W-07 control」。本番と開発(対照は本番だけ)
- 確かめたか: 動かした

### F-14 form の target を無視して同じタブで遷移する
- 場所: view-transitions.mdx §Transitions with forms L431。実装は ClientRouter.astro L105-148
- 内容: target="_blank" の form をルーターが拾い、同じタブで遷移した。JavaScript を切った対照では新しいタブが開いた(行 F-34)。
- 種類: 文書が決めていない
- 重さ: 中(黙って違うページを見せる)
- 再現: vt2.mjs の「F-34 form target=_blank」と「F-34 control」。本番と開発
- 確かめたか: 動かした

### F-15 送信ボタンの formmethod="GET"(大文字)が POST になる
- 場所: view-transitions.mdx §Transitions with forms L431。実装は ClientRouter.astro L126, L137
- 内容: 大文字の formmethod="GET" で POST を送った。小文字の対照と JavaScript なしの対照では GET /form?x=1(行 X-01)。
- 種類: バグ
- 重さ: 中(書いた方法と違う送り方をする)
- 再現: vt2.mjs の「X formmethod=GET uppercase」と対照、vt6.mjs。本番と開発
- 確かめたか: 動かした

### F-16 POST の応答が失われると、黙って GET のページを見せる
- 場所: view-transitions.mdx §Transitions with forms L431, §Client-side navigation process 手順2 L516
- 内容: サーバーが POST を処理した後に応答を切ると、ルーターは全ページ遷移に切り替え、action へ GET し直した。画面には POST の結果ではなく GET の /form が出た(行 P-03)。
- 種類: 文書が決めていない
- 重さ: 中(黙って違うページを見せる)
- 再現: vt2.mjs の「P-03 POST processed, response lost」。本番と開発
- 確かめたか: 動かした

### F-17 transition:persist の名前に " があると、そのページから出る遷移が壊れる
- 場所: view-transitions.mdx §Maintaining state L98-123。実装は transitions/swap-functions.ts L173, L312
- 内容: 名前をエスケープせずに属性セレクターへ入れるので、querySelector が SyntaxError を投げ、本文が入れ替わらず title だけが変わった。普通のページの対照では壊れない(行 X-04)。
- 種類: バグ
- 重さ: 中(黙って違うページを見せる)
- 再現: vt5.mjs。本番だけ
- 確かめたか: 動かした

### F-19 応答の返らない遷移や loader に出口がない
- 場所: view-transitions.mdx 手順2 L516、astro-transitions.mdx §loader() L567
- 内容: 応答の返らないページへのクリックや、解決しない loader では、before-preparation のまま止まる。タイムアウトも表示も無い。別の遷移を始めれば抜けられる(行 W-02, C-04)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt1.mjs の「W-02 hang」、vt3.mjs の「C-04 loader never resolves」。本番と開発
- 確かめたか: 動かした

### F-20 送信ボタンの formenctype を無視する
- 場所: view-transitions.mdx §Transitions with forms L431
- 内容: formaction と formmethod は使うが、formenctype="application/x-www-form-urlencoded" は無視して multipart で送った(行 F-33)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt2.mjs の「F-33 formenctype」。本番と開発
- 確かめたか: 動かした

### F-21 POST の後に戻って進むと、空のフォームを見せる
- 場所: view-transitions.mdx §Transitions with forms L431
- 内容: POST の結果、戻る、進むの順に操作すると、GET で取り直して空のフォームを見せた。確認の表示は無い(行 F-35)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt2.mjs の「F-35 POST then back/forward」。本番と開発
- 確かめたか: 動かした

### F-22 二重送信で POST が2回処理される
- 場所: view-transitions.mdx §Transitions with forms L431
- 内容: 100ms の間を置いて2回押すと、サーバーは POST を2回処理した(行 W-13)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt2.mjs の「W-13 double submit」。本番と開発
- 確かめたか: 動かした

### F-23 文書の history.getState は存在しない
- 場所: astro-transitions.mdx §state option L188
- 内容: state は history.state に入る。文書が言う history.getState は無い(行 F-57)。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: vt2.mjs の「F-57 state」。本番と開発
- 確かめたか: 動かした

### F-24 slide の duration が戻る遷移で効かない
- 場所: astro-transitions.mdx §slide。実装は runtime の transitions/index.ts L45-48
- 内容: slide({duration}) は forwards にだけ duration を入れ、backwards には入れない。fade の対照では両方に入る(行 X-02)。
- 種類: バグ
- 重さ: 低
- 再現: unit/x02.mjs(Node で関数を直接呼ぶ。ブラウザでの計測は取れなかった)
- 確かめたか: 動かした

### F-25 bfcache から戻ったとき page-load が出ないと読める
- 場所: astro-transitions.mdx §astro:page-load event L465。実装は router.ts L716
- 内容: page-load は load の時だけ出すので、bfcache の復元では出ないと読める。文書は「ブラウザ本来の遷移でも出る」と書く(行 F-53)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 未確認(Playwright の Chromium で bfcache の復元を起こせなかった。vt3.mjs と vt4.mjs に試みが残る)
- 確かめたか: 読んだだけ

### F-26 prerender のページで Astro.session が使える
- 場所: sessions.mdx §Configuring sessions L31 と api-reference.mdx §session
- 内容: prerender のページで Astro.session は object で、get() も通った。api-reference は「undefined で、使うとエラーを記録する」と書く(行 F-82)。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: sess1.mjs の「F-82 prerendered page uses Astro.session」。本番と開発
- 確かめたか: 動かした

### F-27 URL の長さの判定にオリジンが入らない
- 場所: server-islands.mdx §Caching L87。実装は render/server-islands.ts の isWithinURLLimit
- 内容: パスとクエリだけを数えるので、オリジン込みで 2069 文字でも GET を使った(行 S-26)。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: si1.mjs の props-pad のページ。本番
- 確かめたか: 動かした

### F-28 先読みが外部へのリダイレクトを追う
- 場所: prefetch.mdx §Enable prefetching L30
- 内容: サイト内の URL が別のオリジンへリダイレクトすると、先読みはリダイレクト先まで取りに行った(行 N-05)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: pf2.mjs の「N-05 redirect to other origin」。本番
- 確かめたか: 動かした

### F-29 既定の先読みで、副作用のある GET が走る
- 場所: prefetch.mdx §Using with view transitions L175, §Prefetch strategies L51、sessions.mdx のミドルウェアの例
- 内容: ClientRouter を入れただけで、ホバーした /logout も先読みされた。先読みの要求でもミドルウェアとページが走り、セッションが作られた。先読みの応答が使われなくても、サーバー側の処理は残る(行 N-06, N-07, P-10)。
- 種類: 文書が決めていない
- 重さ: 中(書き込みや状態の変化が利用者の操作なしに起きる)
- 再現: pf1.mjs の「[none] hover each link」、sess1.mjs の「N-07」。本番(pf1 の prefetch:true は開発も)
- 確かめたか: 動かした

### F-30 data-astro-reload のリンクも先読みされる
- 場所: view-transitions.mdx §Preventing client-side navigation L32
- 内容: ClientRouter のページで data-astro-reload の付いたリンクも先読みされた(行 N-03)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: pf1.mjs の「hover each link」(/t7)。本番
- 確かめたか: 動かした

### F-31 キャッシュの見出しが無いと、先読みの後にもう一度取得する
- 場所: prefetch.mdx §Using with view transitions L175
- 内容: Cache-Control の無いページでは、先読みの後のクリックでもう一度 GET した。max-age の対照では1回だけ(行 F-74)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: pf1.mjs の「W-14/F-74」と対照。本番
- 確かめたか: 動かした

### F-32 skipTransition() でページに未処理の reject が出る
- 場所: router.ts の viewTransition.finished.finally
- 内容: before-swap で skipTransition() を呼ぶと、遷移は終わるが「Transition was skipped」の未処理の reject がページに出た(行 X-05)。
- 種類: バグ
- 重さ: 低
- 再現: vt3.mjs の「W-09 skipTransition in before-swap」。本番と開発
- 確かめたか: 動かした

### F-33 手書きの transition:name が自動の名前とぶつかる
- 場所: view-transitions.mdx §Transition directives L72, §Naming L92
- 内容: 自動の名前(astro-<hash>-<n>)と同じ値を手で書くと、名前が重なってアニメーションがすべて飛んだ。ビルドの検査は無い(行 V-11)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt4.mjs の「V-11」。本番と開発
- 確かめたか: 動かした

### F-34 差し替えた loader や swap が失敗したときの状態が決まっていない
- 場所: astro-transitions.mdx §loader() L567, §swap() L579-593, §astro:before-swap event L433
- 内容: loader が例外を投げると止まる。元の loader を呼ばないと URL だけ変わる。swap が何もしないと URL と内容がずれたまま after-swap と page-load が出る。swap が途中で例外を投げると title だけ変わる。async の swap は待たれない(行 C-01, C-02, C-05, C-06, N-02)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt3.mjs の C-01, C-02, C-05, C-06, N-02 の各項。本番と開発
- 確かめたか: 動かした

### F-35 page-load の中の navigate() に止める仕組みが無い
- 場所: view-transitions.mdx §astro:page-load L751-768
- 内容: page-load の中で毎回 navigate() を呼ぶと、こちらで止めた 50 回まで遷移を繰り返した(行 W-23)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt3.mjs の「W-23 page-load navigate loop」。本番と開発
- 確かめたか: 動かした

### F-36 persist した要素の中のスクロール位置が戻る
- 場所: view-transitions.mdx §Maintaining state Known limitations L120
- 内容: overflow の要素の scrollTop=300 が、遷移の後に 0 へ戻った。既知の制限には書かれていない(行 F-11)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt3.mjs の「persist p1->p2」(boxScroll)。本番と開発
- 確かめたか: 動かした

### F-37 data-astro-history の push と auto に差がない
- 場所: astro-transitions.mdx §history option L150、view-transitions.mdx L417。実装は ClientRouter.astro L100、router.ts L233-259
- 内容: "replace" 以外をすべて同じに扱う。文書の auto の説明(遷移できない URL なら履歴を変えない)に当たる処理が無い(行 F-29)。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: vt1.mjs と vt2.mjs の history の項(S-12 の別オリジン)。本番と開発
- 確かめたか: 動かした

### F-38 get したオブジェクトの変更が、関係の無い set の有無で保存される
- 場所: sessions.mdx §API endpoints L187-195
- 内容: get したオブジェクトを変えて set を呼ばないと保存されないが、同じ要求で別のキーを set すると変更も保存された(行 V-16)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: sess1.mjs の「V-16 mutate without set」。本番と開発
- 確かめたか: 動かした

### F-39 duration:0 が出力から消える
- 場所: astro-transitions.mdx §fade L72。実装は runtime の server/transition.ts の stringifyAnimations(if (anim.duration))
- 内容: 0 を渡すと animation-duration の宣言が消え、ブラウザの既定の長さになる。負の数は無効な CSS として捨てられる(行 S-06)。
- 種類: バグ
- 重さ: 低
- 再現: unit/s06.mjs(Node で関数を直接呼ぶ)
- 確かめたか: 動かした

### F-40 利用者の CSS の view-transition-name より transition:name が勝つ
- 場所: view-transitions.mdx §Transition directives L72
- 内容: 同じ要素に利用者の CSS で名前を書いても、Astro の名前が使われた。知らせは無い(行 V-10)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: vt4.mjs の「V-10」。本番と開発
- 確かめたか: 動かした

### F-41 島の中の Astro.params は島の内部ルートの値になる
- 場所: server-islands.mdx §Accessing the page URL L95
- 内容: 島の中の Astro.params は {"name":"Avatar"} で、ページの params ではない(行 F-77)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: si1.mjs の「F-77 ...」。本番と開発
- 確かめたか: 動かした

### F-42 島の要求が終わらないと fallback のまま
- 場所: server-islands.mdx §How it works L77
- 内容: 島の要求に応答しないでおくと、fallback のまま残った。タイムアウトも知らせも無い(行 W-17)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: si1.mjs の「W-17 island response hangs」。本番
- 確かめたか: 動かした

### F-43 lruCache があふれると古いセッションが黙って消える
- 場所: sessions.mdx §Sessions L18, §Configuring sessions L40-42
- 内容: max:2 で3つ目のセッションを作ると、最初のセッションが黙って消えた(行 N-12)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: sess1.mjs の「N-12 lruCache max exceeded」。本番と開発
- 確かめたか: 動かした

### F-44 暗号化した props を別の利用者の要求で使い回せる
- 場所: server-islands.mdx §Reusing the encryption key L114
- 内容: 書き換えは 400 で止まるが、ある利用者の暗号文の URL を別の利用者の要求で送ると、200 で同じ内容が返った。再送の検出は無い(行 N-09)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: si1.mjs の「P-07/N-09 tampered and replayed props」。本番と開発
- 確かめたか: 動かした
