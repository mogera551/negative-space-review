60 行すべてに判定を付けました。動かした対象は app の npm 版 jotai 3.1.0 と jotai-family 1.1.0(Node 22.19.0、React は jsdom 上)です。リポジトリのテストは読んだだけで、実行していません。ファイルは作っていません。

```tsv
番号	判定	2番目の候補	確かめ方	根拠	観測
J-01	実装だけ		動かした	なし(core/atom.mdx は abort だけを言う)	古い read が後で resolve しても現在値は新しい値のまま。unwrap も同じ。async.test に stale のテスト。abort は新しい read の開始後に走る
J-02	未決	実装だけ	動かした	なし	読むと例外。base を正しい値に戻しても、自分の前の値を読む所で同じ例外が出続け、その store では回復しない。テストなし
J-03	文書どおり	実装だけ	動かした	core/atom.mdx「has been removed in v3」	options は signal だけを持つ。setSelf を読むと undefined で、例外にはならない
J-04	未決	実装だけ	動かした	なし	complete は空の関数。EMPTY でも Subject の complete でも promise は決まらず、画面は loading のまま。テストなし
J-05	文書どおり		動かした	guides/async.mdx「otherwise, it may cause an endless loop」	Suspense が Provider の外だけ、または全くないと 600ms で read が 37〜79 回続き表示されない。内側に置くか store を渡せば 1 回
J-06	実装だけ	未決	動かした	なし(例は await の後で get する)	例の形(await 後に get)なら 1→3 で失われない。await 前に読むと 1 つ失われる。write の直列化はない
J-07	文書どおり		動かした	core/atom.mdx「For fetch use case, we can simply pass signal」	手元の HTTP サーバーで、依存の変更時に接続が閉じ、古い fetch は AbortError。ただし abort は新しい read の開始後
J-08	文書どおり		動かした	utilities/select.mdx「only if equalityFn reports that the derived value has changed」	常に true なら最初の値のまま通知 0 回。常に false なら毎回新しい slice(同じプリミティブなら通知は出ない)
J-09	文書どおり	実装だけ	動かした	utilities/async.mdx「can use the previous resolved value」	A で解決、reject、新しい pending の順で fallback の prev は A。unwrap.test に同じテストあり
J-10	文書どおり		動かした	core/store.mdx「create a new empty store」、utilities/lazy.mdx「each store is its separate universe」	片方の store に 5 を set しても、もう片方は 0 のまま
J-11	実装だけ	食い違い	動かした	なし(core/atom.mdx「It will invoke the write function of the target atom」に自分自身の例外はない)	write は 1 回だけで、atom not writable の例外。init を持つ atom は値を直接更新。2 つの atom の相互 set はスタックあふれ
J-12	実装だけ		動かした	なし	元の配列の参照が変わるたびに全要素へ 1 回ずつ。3 要素で 3 回、追加後 4 回。同じ配列の再読では 0 回
J-13	未決	文書どおり	動かした	なし(utilities/async.mdx は initialValue があれば suspend しないとだけ言う)	ずっと loading。unstable_timeout は購読を切るだけ。getObservable の依存を変えれば新しい promise で抜けられる
J-14	文書どおり		動かした	utilities/select.mdx「we need both the base atom and the selector to be stable」	同じ引数なら同じ atom が返る。Solution 2 と 3 の形で描画は初回 1 回、更新後 2 回。ループしない
J-15	実装だけ	検査なし	動かした	なし	before は番号でなく atom。一覧にない atom や -1、99 は何もしない。自分自身も変化なし。0 や省略は末尾へ移動
J-16	文書どおり		動かした	utilities/async.mdx「While the promise is pending, it returns undefined or a configurable fallback」	pending の間は fallback を返し続け、通知は 0 回。別の promise を set すれば抜ける
J-17	未決	検査なし	動かした	なし	書く前の読みは undefined でなく Object.prototype や関数を返す。書いた後は正しく読める。プロトタイプは汚れない
J-18	実装だけ		動かした	なし	同じ atom と同じ fallback 参照なら同じ atom(WeakMap の memo)。fallback を毎回作ると別の atom
J-19	文書どおり	実装だけ	動かした	utilities/resettable.mdx「Its default value can be specified with a read function」と例 setCount2((c) => c + 1)	count1 を 5 にした後の更新関数の prev は 10(getter の今の値)。set 後は依存に追従しない
J-20	文書どおり		動かした	utilities/family.mdx「If the atom has already been created, it will be returned from the cache」	id が同じなら同じ atom が返り、値は最初の name の A。B は使われない
J-21	未決	実装だけ	動かした	なし	上限なし。作成は 10 万で 43ms。更新は indexOf で要素数の 2 乗になり、4 万で約 0.5 秒、10 万で約 1.9 秒
J-22	未決	実装だけ	動かした	なし	先に atom を新しい値にし、setItem の reject は呼び出し側へ返るだけ。atom も保存先も新しい値のまま。巻き戻しも再試行もない
J-23	未決	検査なし	動かした	なし	fetch は 404 でも reject せず、例は response.ok を見ない。本文が {} なら解決し、User name: が空で表示される
J-24	未決	食い違い	動かした	なし(utilities/storage.mdx はタブ間の同期だけを言う)	e.key === key で比べるので key が null のイベントは無視。保存先は空でも atom は古い値 7 のまま
J-25	文書どおり		動かした	utilities/family.mdx「defaults to Object.is」	{id:1} を 2 回渡すと別の atom になり、キャッシュに 2 件残る
J-26	実装だけ		動かした	なし(write がある形だけを説明)	開発時は refresh must be called without arguments の例外(テストあり)。production では黙って無視し、refresh もしない
J-27	未決	食い違い	動かした	なし(utilities/split.mdx は一意なときだけ使えと言うが、破ったときは書かない)	検査なし。2 番目の atom も 1 番目の値を読み、書き込みと remove は 1 番目の要素に当たる
J-28	実装だけ	未決	動かした	なし	key ありは、読むと古い値、書くと例外(コメントとテストあり)。key なしで途中を消すと、次の要素を読み書きしてしまう
J-29	実装だけ		動かした	なし(utilities/resettable.mdx は型だけ)	atom の write の戻り値をそのまま返す。非同期ストレージや async write なら Promise、atomWithReset なら undefined
J-30	実装だけ		動かした	なし	消された要素は古い値を返すので selector は undefined を受けず例外なし。要素が空文字など偽の値なら out of bounds の例外
J-31	未決	実装だけ	動かした	なし	例外は family の呼び出しにそのまま出て、キャッシュは変わらない。矛盾する比較では挿入順で最初に true の atom が返る
J-32	文書どおり	実装だけ	動かした	utilities/family.mdx「runs immediately」「Fires when an atom is created or removed」	記録は start、REMOVE1、end の順。setShouldRemove の中で同期に届く
J-33	文書どおり		動かした	core/atom.mdx「an atom can be unmounted and then mounted immediately」	StrictMode で mount 2 回、unmount 1 回。StrictMode なしでは mount 1 回
J-34	文書どおり		動かした	guides/async.mdx「Errors are still thrown」	エラー境界があれば捕まる。なければ uncaught になり、画面は空になる
J-35	実装だけ		動かした	なし(utilities/async.mdx は atomWithRefresh で再試行できるとだけ言う)	userAtom は reject した promise のままでエラー境界へ。自動の再試行はなく、read は 1 回。userId を変えれば再計算
J-36	未決	実装だけ	動かした	なし	例外の後は配列を直しても同じ例外が出続け、その store では回復しない。毎回違う key なら全部作り直し、古い atom への書き込みは例外
J-37	文書どおり	実装だけ	動かした	utilities/async.mdx「can use the previous resolved value」と、Args を引き継ぐ型	refresh 中は prev を返す fallback なら前の値 1、既定の fallback なら undefined。unwrap した atom を引数なしで set すると refresh できる
J-38	未決	検査なし	動かした	なし(utilities/storage.mdx は a unique string とだけ言う)	空文字も 100 万字も通る。長すぎると容量の例外。同名なら他アプリの値を読み、上書きする。同じタブの 2 つの atom は同期しない
J-39	未決	食い違い	動かした	なし(utilities/split.mdx は一意の条件だけを言う)	検査なしで入り、2 か所に同じ atom が並ぶ。新しい要素への編集と remove は、元からある 1 番目の要素に当たる
J-40	実装だけ	未決	動かした	なし	pending 中に読むと fallback の例外が出る。promise が解決すれば値に戻る(前のエラーを無視するコードがある)。テストなし
J-41	未決	実装だけ	動かした	なし	例外は set の呼び出し側に出るが、atom は先に新しい値になり、ストレージは古い値のまま。ずれが残る
J-42	実装だけ	文書どおり	動かした	なし(utilities/split.mdx は keyExtractor が不要な作り直しを防ぐとだけ言う)	初期配列の対応表がキャッシュに残り、RESET で最初の atom に戻る。同じ key の atom も残るが、途中で消して入れ直した atom は使われない
J-43	文書どおり		動かした	utilities/storage.mdx「JSON.parse is not type safe」	数値の atom に {"not":"number"} がそのまま入る
J-44	文書どおり	未決	動かした	utilities/family.mdx の例「{ ...prev, [name]: { ...prev[name], ...arg } }」	{} なら正しく働く。undefined なら読み書きとも TypeError。[] は書くとオブジェクトに変わる
J-45	実装だけ	文書どおり	動かした	なし(utilities/storage.mdx は、消すには RESET を使うと言う)	初期値と同じ 0 を set しても "0" が書かれる。RESET なら項目が消える
J-46	文書どおり		動かした	guides/async.mdx「If another atom uses an async atom, it will return a promise」	派生 atom の値は Promise のまま。+1 すると [object Promise]1 になる
J-47	文書どおり	未決	動かした	utilities/storage.mdx「JSON.stringify()/JSON.parse() for serialization/deserialization」「anything JSON serializable」	Date は文字列、Map は {}、undefined は初期値に変わる。BigInt と循環は例外だが、atom だけ新しい値になる
J-48	実装だけ	未決	動かした	なし	読むと forEach の TypeError ですぐ気づける。ただし正しい配列に直しても同じ例外が続き、その store では回復しない
J-49	文書どおり		動かした	core/atom.mdx「the debug labels don't have to be unique」	同じ label の 2 つの atom は値が独立。toString も内部の番号で区別される
J-50	未決	実装だけ	動かした	なし	読むと例外。equalityFn と base を直しても同じ例外が続き、その store では回復しない。テストなし
J-51	文書どおり	未決	動かした	guides/async.mdx の本文。v3 だけの useAtomValueRaw に触れ、公開中の utilities/async.mdx から参照される	async の読み書き、途中から非同期、ずっと待つ、Suspense の注意は 3.1.0 でも書かれたとおりに動いた。published の意味はどの文書にもない
J-52	食い違い	文書内の食い違い	動かした	utilities/family.mdx「defaults to Object.is」(同じ文書に「just a Map」もある)	+0 と -0 で同じ atom が返る(Map の比較)。areEqual に Object.is を渡すと別の atom になる
J-53	文書どおり	実装だけ	動かした	core/atom.mdx の型「read: Value」→ WritableAtom<Value, Args, Result>	store.get も useAtom の 1 番目も null を返す
J-54	文書どおり	未決	動かした	guides/using-store-outside-react.mdx の例、core/store.mdx	例のとおり、store.set と store.get が React の外で働き、Provider 内の表示も 1 から 2 に変わった
J-55	文書どおり	実装だけ	動かした	utilities/select.mdx の本文。公開中の recipes/large-objects.mdx も jotai/utils から使う	selectAtom は 3.1.0 の jotai/utils にあり、本文のとおり動く。v3 の移行ガイドの削除一覧にもない
J-56	文書どおり		動かした	core/atom.mdx「increment count on mount」と strict mode の記述	StrictMode で 1→3 と 2 増える。外して付け直すとさらに 2 増え 5。値は戻らず、mount のたびに増える
J-57	文書どおり		動かした	core/atom.mdx「Result is the return value of the write function」	store.set が Promise を返し、await すると write の戻り値が得られた
J-58	文書どおり		動かした	utilities/family.mdx「Fires when an atom is created or removed」	登録時は REMOVE、取り出し時は REMOVE、CREATE の順で届く
J-59	実装だけ	文書どおり	動かした	なし(型の違う値は utilities/storage.mdx「not type safe」が触れるが、壊れた JSON は書かない)	型の違う値はそのまま入る。壊れた JSON は catch して initialValue になる。例外は出ない
J-60	未決	実装だけ	動かした	なし	Map の生きた iterator。消した未訪問の項目は飛ばされ、途中で作った param も回る。回るたびに新しく作ると終わらない
```

**時刻(`date -u`)**
- 始め: Wed Dec 16 13:45:24 UTC 2026
- 終わり: Wed Dec 16 13:50:52 UTC 2026

**補足**
- core/atom.mdx の「Abort is triggered before new calculation (invoking `read` function) is started」は、実測と順序が違いました。新しい read が呼ばれた後に、古い計算が abort されます。J-01 と J-07 の問いの答えは変わらないので、判定には入れず観測だけに書きました。

起動時の文脈に「Negative-space Review」「否定側レビュー」「台帳」「出どころ」「黙っている領域」の説明はありませんでしたが、作業フォルダのパスに negative-space-review、写された会話に「台帳の判定を付け直す」「判定の独立性を測る試験」「当たり、実装だけ、そのほかから同じ数ずつ無作為に選ぶ」という語句があり、行の選び方は見えていました(判定には使っていません)。

