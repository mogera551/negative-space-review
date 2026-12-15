# グループ(追加分 K-01〜K-51)

重さは、まとめた K の中で最も重いものです。妥当でない指摘のグループは「-」です。

## 新しいグループ

| グループ | 題 | K 番号 | 重さ | 説明 |
|---|---|---|---|---|
| N-01 | GET フォームの相対の formaction で例外になり、クライアント側の遷移にならない | K-05 | 低 | submitter の getAttribute('formaction') の生の値を基準なしで new URL に渡します。preventDefault の前に投げるので、ブラウザの全ページ遷移になり、ページエラーが出ます。 |
| N-02 | `<a href="#">` で今のページを取り直して入れ替える | K-07 | 低 | hash が空文字になるので、同じページの hash の分岐に入りません。ブラウザでは先頭へスクロールするだけです。 |
| N-03 | href の無い SVG の `<a>` で今のページを取り直す | K-08 | 低 | `!link.href` が SVGAnimatedString に対して常に偽です。 |
| N-04 | アニメーションの配列で一部だけに値を書くと、値が別のアニメーションにずれる | K-14 | 低 | 値のある性質だけを並べるので、animation-name と位置がそろいません。組み込みの slide の delay も両方にかかります。 |
| N-05 | 同じページの hash 遷移でライフサイクルのイベントが出ない | K-17 | 低 | 文書はこの例外を書いていません。 |
| N-06 | CSP と clientPrerender を併用したときの静的な先読みの規則が、除外や戦略や外部リンクを無視する | K-19 | 低 | data-astro-prefetch="false" も選ばれ、戦略は moderate にそろい、prefetchAll では外部のサイトへも先読みの要求が届きます。ClientRouter の既定の prefetchAll は反映されません。 |
| N-07 | オンデマンドのページでは島の URL が毎回変わり、Cache-Control のキャッシュが効かない | K-24 | 低 | 暗号化の IV が毎回ランダムです。文書の Caching の節に条件がありません。 |
| N-08 | session.load() に UUID でない ID を渡すと、次の要求でクッキーからセッションを見失う | K-28 | 中 | load() は ID を検査せずクッキーに入れ、読むときは v4 UUID の形だけを受け付けます。api-reference の例は UUID でない ID を使っています。 |
| N-09 | 開発時、client:only のある次のページを隠した iframe でもう一度 GET する | K-30 | 低 | POST の遷移でも GET が飛びます。本番では起きません。 |
| N-10 | transition:persist の島は props が変わると状態を失う(Preact で確認) | K-31 | 中 | 新しい props で島を再ハイドレートし、Preact の hydrate は前の木を引き継ぎません。文書は状態を保つと書いています。 |
| N-11 | SVG の `<a>` は先読みされない | K-35 | 低 | tagName === 'A' だけを見ます。ルーターの遷移は SVG の `<a>` も扱います。 |
| N-12 | 島の要求がリダイレクトされると、リダイレクト先のページ全体が島の位置に入る | K-36 | 中 | fetch がリダイレクトをたどり、200 の text/html なら中身を確かめずに差し込みます。スクリプトも実行され、meta も増えます。 |
| N-13 | セッションの無い要求で delete() を呼ぶと、空のセッションが毎回保存される | K-37 | 低 | クッキーは返さないので、そのデータは二度と使われません。 |
| N-14 | 指示子の無い要素には自動で view-transition-name が付かない | K-38 | 低 | 文書は対応する要素に自動で付けると書いています。 |
| N-15 | load 戦略が window の load を待たずに先読みする | K-39 | 低 | 文書は「ページの読み込みの後」と書いています。 |
| N-16 | ClientRouter の無い同一オリジンのページへのリンクで、サーバーが 2 回描画する | K-40 | 低 | fetch で全部取得してから全ページ遷移をし直します。 |
| N-17 | ほかのスクリプトの pushState の履歴をたどると、ルーターの番号が NaN になり向きが逆になる | K-41 | 低 | state.index の無い state も自分の履歴として扱います。 |
| N-18 | `<html transition:animate="none">` が transition:name だけの要素の既定のフェードを止めない | K-44 | 低 | 要素ごとに animate が無ければ fade を既定にします。 |
| N-19 | before-preparation で to を変えた後に全ページ遷移へ切り替わると、変える前の URL へ行く | K-45 | 中 | location.href = to.href の to が関数の引数で、prepEvent.to ではありません。 |
| N-20 | clientPrerender と ClientRouter の併用で、遷移すると先読みの規則が消え、同じ URL を先読みし直せない | K-48 | 低 | head の入れ替えで規則が消え、prefetchedUrls は残ります。 |
| N-21 | ClientRouter で遷移した先の島では Referer が前のページの URL になる | K-49 | 中 | head の入れ替えで島の preload が足されるのが pushState より先です。文書の Referer の例どおりの島は前のページの値で描画されます。 |
| N-22 | transition:persist の中の島が、遷移のたびに使われない要求を出す | K-50 | 低 | 新しいページの head の preload はそのまま足されます。 |
| N-23 | 島の端点に本文 null の POST を送ると 400 ではなく 500 になる | K-51 | 低 | JSON.parse の結果を検査せず Object.hasOwn を呼びます。 |
| N-24 | HTTP の localhost 以外のホストでセッションが働かない(問題ではない) | K-32 | - | configuration-reference が既定の secure: true を書いており、ブラウザの標準のふるまいです。 |

## 既存のグループに入れたもの

| K 番号 | グループ | 理由(短く) |
|---|---|---|
| K-01 | G-41 | form 要素の無い formData で Illegal invocation。 |
| K-02 | G-39 | fallback="none" で API が無いと navigate() が例外。 |
| K-03 | G-45 | form の target を無視。 |
| K-04 | G-34 | 大文字の formmethod を小文字にせずに比べる(DIALOG も同じ原因)。 |
| K-06 | G-14 | POST の応答が HTML でないと同じ URL へ GET し直す。 |
| K-09 | G-26 | 作り直した script の実行順が崩れる。 |
| K-10 | G-17 | インラインのスクリプトは二度と実行されない。 |
| K-11 | G-06 | 文書の history.getState は無い(文字列の state が展開される点も同じ節の問題)。 |
| K-12 | G-30 | 先読みのリスナーと MutationObserver が最初の body にだけ付く(フォーカスも同じ原因)。 |
| K-13 | G-33 | duration:0 が出力から消える。 |
| K-15 | G-37 | head のスクリプトは残るのではなく入れ替わる。 |
| K-16 | G-42 | before-swap の readonly の属性に代入できる。 |
| K-18 | G-09 | submitter の formenctype を無視する(GET の file も同じ submit の処理)。 |
| K-20 | G-48 | prefetch() が同じ URL を書き方ごとに足す。 |
| K-21 | G-28 | キャッシュの見出しが無いと先読みの後にもう一度取得する。 |
| K-22 | G-07 | 島の props を JSON で運ぶため型が壊れる。 |
| K-23 | G-50 | fallback のコメントで fallback の一部と目印が残る。 |
| K-25 | G-40 | 島の描画が失敗すると fallback が残る。 |
| K-26 | G-04 | 長さの判定にオリジンが入らない。 |
| K-27 | G-01 | 同じセッションへの同時の要求で書き込みが消える。 |
| K-29 | G-51 | prerender のページで Astro.session が使える。 |
| K-33 | G-23 | 差し替えた loader が失敗したときの状態が決まっていない。 |
| K-34 | G-23 | async の swap は待たれない。 |
| K-42 | G-22 | viewTransition.ready の拒否を受け止めていない(中断の理由が重複した名前)。 |
| K-43 | G-11 | transition:persist の名前をエスケープしない。 |
| K-46 | G-01 | クッキーの無いページで島が同時に走るとセッションが 2 つできる。 |
| K-47 | G-21 | type の判定が module と text/javascript だけ。 |
