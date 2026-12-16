開始時刻(date -u): Wed Dec 16 13:45:24 UTC 2026
終了時刻(date -u): Wed Dec 16 13:52:25 UTC 2026(判定を書き始める直前に測った時刻です。この後に TSV を書いています)

```tsv
番号	判定	2番目の候補	確かめ方	根拠	観測
J-01	実装だけ		動かした	なし(core/atom.mdx は abort の発火だけ。古い結果の扱いは書かれていない)	古い read が後で resolve しても store の値は新しい方(v1)。古い側は abort 済み
J-02	未決	実装だけ	動かした	なし	selector が例外を投げると、以後 base が変わっても例外を投げ続ける(自分の前の値を読むため)
J-03	実装だけ	文書どおり	動かした	core/atom.mdx「removed in v3」。undefined か例外かは書かれていない	options.setSelf は undefined が返る。例外にはならない
J-04	未決	実装だけ	動かした	なし(utilities/async.mdx は「最初の値を待つ」まで)	値なしで complete しても pending のまま。complete は空の関数
J-05	文書どおり		動かした	guides/async.mdx「at least one <Suspense> inside said <Provider>」	Suspense なしの Provider で再描画が増え続け(32→52)、表示は空。ほかの組は 3 回で止まる
J-06	実装だけ	未決	動かした	なし	get を await の前で読むと 1(更新が失われる)。await の後で読むと 2
J-07	文書どおり		動かした	core/atom.mdx「For fetch use case, we can simply pass signal」	依存が変わると古い signal が abort される。サーバー側の処理は止まらない
J-08	文書どおり		動かした	utilities/select.mdx「updates the derived atom only if equalityFn reports that the derived value has changed」	常に false なら毎回更新、常に true なら最初の値のまま
J-09	文書どおり		動かした	utilities/async.mdx「fallback, which can use the previous resolved value」	reject の後の pending の fallback の prev は、reject 前に最後に解決した値(ok0)
J-10	文書どおり		動かした	core/atom.mdx「The atom value exists in a store」	store ごとに別の値(5 と 0)
J-11	食い違い	実装だけ	動かした	core/atom.mdx「set ... will invoke the write function of the target atom」	自分自身への set は write を呼ばず値を直接書く。write は 1 回だけ呼ばれた
J-12	実装だけ	未決	動かした	なし(split.mdx は任意の最適化としか書かない)	配列が変わるたびに全要素へ 1 回ずつ呼ぶ(3→追加後 4→要素 set でも 4)
J-13	未決		動かした	なし	NEVER の observable は pending のまま。時間切れはなく、出口は initialValue か依存の変化のみ
J-14	文書どおり		動かした	utilities/select.mdx「Solution 2 and 3」(安定した参照)	selector が安定なら同じ atom。インラインの selector は別の atom になる
J-15	実装だけ		動かした	なし	自分自身、store 外の atom、before が次の要素のとき、変化なし。例外もなし(index 引数はない)
J-16	文書どおり		動かした	utilities/async.mdx「While the promise is pending, it returns undefined or a configurable fallback」	永遠に pending なら fallback を返し続ける
J-17	検査なし	未決	動かした	なし(family.mdx の例は todosAtom[name] を直接使う)	__proto__/constructor 等で書き込みは正しいが、未設定の読みで継承された値が返る。他の atom は壊れない
J-18	実装だけ		動かした	なし	同じ atom と同じ fallback 関数なら同じ atom。fallback が別のアロー関数なら別の atom
J-19	実装だけ		動かした	なし(resettable.mdx は getter の役割だけ)	未 set の更新関数の prev は getter の今の値(10)
J-20	文書どおり		動かした	utilities/family.mdx「If the atom has already been created, it will be returned from the cache」と areEqual の説明	最初の name の atom が返り、新しい name は使われない
J-21	未決		動かした	なし	keyed でも 5 万要素の追加で約 0.8 秒。indexOf により要素数の 2 乗で増え、上限の記述はない
J-22	未決		動かした	なし(storage.mdx は AsyncStorage の値の更新だけ)	setItem が reject しても atom は新しい値、保存も済み。set の promise だけ reject
J-23	未決		動かした	なし	404 で {} を返す模擬では atom は {} になり例外にならない(実ネットワークは使っていない)
J-24	未決	食い違い	動かした	utilities/storage.mdx「subscribes to storage events for cross-tab synchronization」	key が null のイベントは無視され、atom は古い値のまま
J-25	文書どおり		動かした	utilities/family.mdx「defaults to Object.is」	新しいオブジェクトごとに別の atom が作られ、キャッシュが増える
J-26	実装だけ	検査なし	動かした	utilities/resettable.mdx「Passing one or more arguments to set will call write」	read のみの重ね定義に引数付きで set。開発では例外(テストあり)、production では黙って何もしない
J-27	未決		動かした	utilities/split.mdx「guaranteed unique」(一意でないときの動作は書かれていない)	key 重複で後ろの要素の atom も先頭の値を読み、set は先頭の要素を書き換える
J-28	未決	実装だけ	動かした	なし	key なしは後続の要素を読み書きする。key ありは古い値を読み、書くと例外
J-29	実装だけ		動かした	utilities/resettable.mdx の型 () => void | Promise<void>(いつかは書かれていない)	write の戻り値をそのまま返す。非同期ストレージの RESET で Promise が返る
J-30	実装だけ		動かした	なし	key ありで remove すると要素の atom が古い値を返す。selector は undefined を受け取らず、例外も出ない
J-31	未決		動かした	なし	areEqual が例外なら呼び出しがそのまま例外。非対称なら挿入順の最初の一致を返す
J-32	文書どおり		動かした	utilities/family.mdx「runs immediately」と「Fires when an atom is ... removed」	setShouldRemove の呼び出し中に REMOVE が同期で届く
J-33	文書どおり		動かした	core/atom.mdx「an atom can be unmounted and then mounted immediately」	strict mode で mount→unmount→mount と 2 回呼ばれる
J-34	文書どおり		動かした	guides/async.mdx「Errors are still thrown」	unwrap しても read は例外を投げる。境界なしだとレンダーが落ちる
J-35	実装だけ	文書どおり	動かした	なし	reject は保持され、再試行はない。依存が変わったときだけ再計算して回復
J-36	未決	実装だけ	動かした	なし(split.mdx は stable function としか書かない)	keyExtractor の例外は read の例外になる。key が毎回違うと atom が毎回作り直される
J-37	文書どおり	実装だけ	動かした	utilities/async.mdx「fallback ... can use the previous resolved value」と unwrap の型(Args を保つ)	refresh 中の fallback の prev は前の解決値(fb:v1)。unwrap した atom から引数なしで refresh できる
J-38	未決	検査なし	動かした	utilities/storage.mdx「a unique string」	空文字・長い key・undefined は通る。同名の key は同じ項目を共有し、storage イベントで両方が更新される
J-39	未決		動かした	utilities/split.mdx「guaranteed unique」	同じ key の要素を insert すると、新しい atom は先頭の値を読み、set は先頭を書く
J-40	未決	実装だけ	動かした	なし	pending の間 fallback の例外が read の例外になる。resolve 後は元に戻る
J-41	未決		動かした	なし	QuotaExceededError が set の呼び出し元に例外として出る。atom は新しい値で、ストレージは未保存
J-42	実装だけ		動かした	なし	RESET 後も要素の atom は同一(キーの有無によらず)。配列の同一性で mapping を再利用する
J-43	文書どおり		動かした	utilities/storage.mdx「JSON.parse is not type safe ... validation would be necessary」	型の違う値(文字列)がそのまま atom に入る
J-44	未決	文書どおり	読んだだけ	utilities/family.mdx の例は todosAtom を定義していない	name をキーに持つオブジェクトの atom を前提とする。ほかの文書にも定義はない
J-45	文書どおり		動かした	utilities/storage.mdx「setItem ... Saves an item to storage」	initialValue と同じ値でもストレージに書く(5 が保存された)
J-46	文書どおり		動かした	guides/async.mdx「If another atom uses an async atom, it will return a promise」	await しなければ Promise のまま(get(a)+1 は文字列連結になる)
J-47	文書どおり	実装だけ	動かした	utilities/storage.mdx「JSON.stringify() / JSON.parse()」	Date は文字列に、Map は {} に、undefined は初期値に戻る。BigInt と循環は例外(atom は先に更新済み)
J-48	実装だけ		動かした	なし	null や非配列は読んだ時点で TypeError(forEach)。すぐ気づける
J-49	文書どおり		動かした	core/atom.mdx「debug labels don't have to be unique」	同じ debugLabel でも動作は変わらない(key は別)
J-50	未決	実装だけ	動かした	なし	equalityFn が例外を投げると以後ずっと例外を投げ続ける(J-02 と同じ原因)
J-51	文書どおり	文書内の食い違い	動かした	guides/async.mdx の各約束(Suspense、unwrap、非同期 write)	published: false でも記載の動作は 3.1.0 で成り立つ。ほかの文書は参照している
J-52	食い違い		動かした	utilities/family.mdx、jotai-family README「defaults to Object.is」	fam(0) と fam(-0) は同じ atom(Map は SameValueZero)。Object.is なら別のはず
J-53	文書どおり		動かした	core/atom.mdx「it's a convention to pass null for the first argument」	読むと第 1 引数の値(null)がそのまま返る
J-54	文書どおり		動かした	guides/using-store-outside-react.mdx の get/set/Provider の例	store.get/set/sub は 3.1.0 で記載どおり動く
J-55	文書どおり		動かした	utilities/select.mdx のシグネチャ	selectAtom は jotai/utils に残り動く。ほかの文書(performance、recipes)も使っている
J-56	文書どおり		動かした	core/atom.mdx「an atom can be unmounted and then mounted immediately」	strict mode で値は 0 から 2 になり、mount のたびに +1(再 mount で 3)
J-57	文書どおり		動かした	core/atom.mdx「Result is the return value of the write function」	非同期 write の promise は呼び出し側に返る('done7')
J-58	文書どおり		動かした	utilities/family.mdx「Fires when an atom is created or removed」	shouldRemove で自動に消えたときも REMOVE が届く
J-59	検査なし	文書どおり	動かした	utilities/storage.mdx「JSON.parse is not type safe」	型違いの値はそのまま受け取る。壊れた JSON と null は初期値に戻る。ほかの atom は無影響
J-60	未決		動かした	なし	反復中の remove は飛ばされ、新しい param は反復に現れる。追加し続けると終わらない
```

最後の 1 行の回答: 起動時の文脈には、この依頼文のほかに「Negative-space Review」「否定側レビュー」「台帳」「出どころ」「黙っている領域」の説明は入っていませんでした。

補足(TSV の外)
- 動かした環境: app ディレクトリ(jotai 3.1.0、jotai-family 1.1.0)、jsdom、react-dom。最初の実行は stdin の誤りで止まり、停止して再実行しました。
- J-23 は外部ネットワークを使わず、404 と {} を返す模擬で確かめました。
- J-15 は move に index 引数がなく、atom で指定する API でした。問いの「範囲外、負」には当たらないため、別の atom を渡す場合に読み替えました。
- J-51、J-54、J-55 は、問いの立て方(公開されていない文書の約束が有効か)がやや広いと感じました。記載された約束を動かして確かめ、成り立つことを見て判定しました。
