# R 第 1 回の報告(担当の報告から Claude が写したもの)

- 開始: 2026-12-16 06:47:46 UTC
- 終了: 2026-12-16 06:57:42 UTC(出力を書き出す直前)
- 担当の注記: 経過は約 10 分。一巡したあとに二巡目(splitAtom の move/insert、atomWithDefault/atomWithRefresh の通知、selectAtom の prevSlice、循環依存、Suspense と Provider の位置)を行い、そこで打ち切った。60 分を使い切ってはいないので、見落としが残っている可能性がある。

## 冒頭: 脆弱性らしきもの(担当の見立て)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 指摘

### F-01 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-02 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-03 selectAtom と splitAtom が、一度エラーになると回復しない
- 場所: src/vanilla/utils/selectAtom.ts(read の中で `get(derivedAtom)` によって自分の前の値を読む)、src/vanilla/utils/splitAtom.ts(mappingAtom が同じ作り)。比較対象として unwrap.ts には「ignore previous errors to avoid getting stuck in error state」という try/catch がある。
- 内容: 自分の前の値を読む `get(self)` が、前回のエラーを再び投げる。元の atom(または selector)が一度例外を投げると、元の値が正常に戻ってもその store では永久に例外になる。マウント中でも未マウントでも起きる。文書(select.mdx、split.mdx)には記述がない。
- 種類: バグ
- 重さ: 高
- 再現: `selectAtom(base, v => v.user.name)` を sub して、`{user:null}` を set したあと `{user:{name:"b"}}` に戻した。出力: `a` → `THROW TypeError` → `after valid value again: THROW TypeError`(新しい store では `a`)。splitAtom で配列を null にしてから戻した場合も `split recovered? THROW no arr`。
- 確かめたか: 動かした

### F-04 atomWithObservable を未マウントで読むと subscription が解除されない(資源リーク)
- 場所: src/vanilla/utils/atomWithObservable.ts の observableResultAtom の read(read の中で `start()` する。解除は onMount の戻り値か unstable_timeout だけ)。文書は spec/utilities_async.mdx「atomWithObservable」。
- 内容: store.get だけで使うと、Observable への subscribe が解除されない。getObservable が依存する atom が変わるたびに新しい subscribe が作られ、古いものも残る。interval であればプロセスは終了しない。マウントしている場合は正しく解除される(101 件 subscribe して 101 件 unsubscribe)。
- 種類: バグ / 文書が決めていない
- 重さ: 中
- 再現: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 確かめたか: 動かした

### F-05 解決しない Promise を返す派生 atom が、依存先の保留集合 p に残り続ける(メモリリーク)
- 場所: src/vanilla/internals.ts の addPendingPromiseToDependency(L376-386。cleanup は promise の settle 時にしか走らない)と AtomState.p の TODO コメント(L36-41)。文書は spec/guides_async.mdx「Async forever」。
- 内容: 永久に pending の Promise を返す派生 atom は、依存先の `p` に入ったまま外れない。store が生きている間は GC されず、未マウントでも依存先が変わるたびに再計算される。文書は「Async forever」として `new Promise(() => {})` を勧めているが、このコストには触れていない。
- 種類: バグ / 文書が決めていない
- 重さ: 中
- 再現: `node --expose-gc` で、`atom(async g => { g(base); return new Promise(()=>{}) })` を 1000 個作って `s.get` し、WeakRef と gc で調べた。出力: `never-settling derived alive: 1000 /1000`、`sync derived alive: 1 /1000`、`unmounted pending atom recomputed on each base set: reads= 3`
- 確かめたか: 動かした

### F-06 splitAtom で削除した要素の古い値を返す仕組みが、falsy な要素(0、""、false、null)では働かず例外になる
- 場所: src/vanilla/utils/splitAtom.ts の read 内の `if (prevItem) { return prevItem }`。
- 内容: 削除済みの要素 atom を読むと、truthy な要素は古い値を返すが、falsy な要素は `splitAtom: index out of bounds for read` を投げる。
- 種類: バグ
- 重さ: 中
- 再現: 最後の要素を remove してから、その atom を get した。出力: `[1,2,3] -> read stale: 3`、`[1,2,0] -> throws`、`["a",""] -> throws`、`[true,false] -> throws`、`[1,null] -> throws`
- 確かめたか: 動かした

### F-07 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-08 atomWithObservable を未マウントのまま書くと値が古くなる。initialValue を渡しても Promise になる
- 場所: src/vanilla/utils/atomWithObservable.ts の write(`set(resultAtom, makePending()); start(); observable.next(data)`)。文書は spec/utilities_async.mdx の「Its value will be last value emitted」と「Initial value」の「will not suspend」。
- 内容: (a) BehaviorSubject を未マウントのまま `set(ab, 2)` すると、再 subscribe 時に同期で出る古い値 1 で pending の Promise が解決される。atom の値は 1 のまま。(b) initialValue を渡した atom でも、未マウントで書くと値が Promise に変わる。文書の「suspend しない」と、型 `WritableAtom<Data, …>` に反する。
- 種類: 文書と実装の違い(バグ)
- 重さ: 中
- 再現: (a) 出力 `awaited after unmounted set(2): 1 subject: 2`。(b) 出力 `Subject+initialValue after unmounted set: is promise? true`
- 確かめたか: 動かした

### F-09 createJSONStorage が文字列 storage の subscribe を this から外して呼ぶ
- 場所: src/vanilla/utils/atomWithStorage.ts の `subscriber = getStringStorage()?.subscribe`(メソッドを取り出して単独で呼ぶ)。
- 内容: getItem・setItem・removeItem はメソッドとして呼ばれるが、subscribe だけは this が undefined になる。クラスで書いた文字列 storage の subscribe は落ち、store.sub が AggregateError を投げる。文書は文字列 storage が subscribe を持てることにも触れていない。
- 種類: バグ / 文書が決めていない
- 重さ: 中
- 再現: `class MyStore{… subscribe(k,cb){ this.ls.add(cb) …}}` を createJSONStorage に渡して sub した。出力: `sub threw: AggregateError ["Cannot read properties of undefined (reading 'ls')"]`
- 確かめたか: 動かした

### F-10 AsyncStorage の更新で文書が勧める `setCount(async p => (await p)+1)` を続けて呼ぶと、更新が失われる
- 場所: spec/utilities_storage.mdx「Notes with AsyncStorage」。実装は atomWithStorage.ts の write。
- 内容: 2 回連続で呼ぶと、どちらも同じ前の値を読むため、結果は 2 ではなく 1 になる。文書の勧める書き方で競合が起きることが書かれていない。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: 非同期の偽 storage と createJSONStorage を使い、`p1=s.set(c, async p=>(await p)+1); p2=…; await Promise.all`。出力: `two increments -> 1 stored: 1`
- 確かめたか: 動かした

### F-11 getOnInit: true はストレージを atom の定義時に 1 回だけ読み、その値を全 store が共有する
- 場所: atomWithStorage.ts の `atom(getOnInit ? storage.getItem(...) : initialValue)`。文書は storage.mdx の options.getOnInit(「on initialization」)。
- 内容: 「initialization」が atom の定義時を指すことが書かれていない。後から作った store で未マウントのまま get すると、定義時の古い値が返る(マウントすれば更新)。lazy.mdx の「store での最初の使用時」とも意味が違う。サーバーでは import しただけで getItem が走る。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: localStorage を "1" にして atom を定義し、"2" に変えてから createStore した。出力: `getOnInit store.get after storage changed (unmounted): 1`、`mounted: 2`
- 確かめたか: 動かした

### F-12 JSON で表せない値(undefined、NaN)を保存すると、再読み込みで別の値になる
- 場所: atomWithStorage.ts の createJSONStorage の setItem と getItem。文書は storage.mdx。
- 内容: undefined を set すると文字列 "undefined" が保存され、再マウントすると initialValue に戻る。NaN は null になる。文書の注意は「JSON.parse is not type safe」だけ。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `stored raw: "undefined"` → `after remount: init`、`NaN after reload: null`
- 確かめたか: 動かした

### F-13 別タブの localStorage.clear()(key が null の storage イベント)が反映されない
- 場所: atomWithStorage.ts の既定の subscriber(`e.key === key`)。
- 内容: clear() による全削除は同期されず、atom は古い値のまま。文書は「cross-tab synchronization」とだけ書いている。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `fire(null, null)` 後の出力 `after clear event (key null): 7`
- 確かめたか: 動かした

### F-14 unwrap の fallback をインラインで渡すと無限再レンダリングになるが、文書に警告がない
- 場所: spec/utilities_async.mdx「unwrap」。実装は unwrap.ts の memo2(anAtom と fallback の参照でキャッシュ)。
- 内容: select.mdx は「Hold stable references」と警告しているが、unwrap の節にはない。`useAtomValue(unwrap(asyncA, p => p ?? -1))` を render の中で書くと、毎回新しい atom が作られて再レンダリングが止まらない。既定の fallback なら問題ない(2 回で終わる)。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: jsdom と React 19 の createRoot・act で実行した。出力: `unwrap inline fallback renders: 203 … THROWN too many renders`、`unwrap default fallback renders: 2 dom: 0`
- 確かめたか: 動かした

### F-15 unwrap は、すでに解決済みの Promise でも最初の読み取りで fallback を返す
- 場所: utilities_async.mdx の「While the promise is pending, it returns undefined or a configurable fallback」。実装は unwrap.ts。
- 内容: `atom(Promise.resolve(5))` を unwrap すると、最初は undefined が返り、次のマイクロタスクの後に 5 になる。文書の「pending の間」という書き方と違う。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 出力 `prim undefined` → `prim later 5`
- 確かめたか: 動かした

### F-16 options.signal の abort は「新しい計算の前」ではなく、新しい値を設定した後に起きる。新しい計算が同期で例外を投げると abort されない
- 場所: spec/core_atom.mdx「options.signal」。実装は internals.ts の setAtomStateValueOrPromise(L1145-1149)と readAtomState の catch(L864-872)。
- 内容: (a) 新しい read が始まった時点では、前の signal はまだ aborted=false。(b) 新しい計算が同期で例外を投げると、前の pending な Promise は abort されない。(c) アンマウントしたときに abort されるかは、文書に書かれていない。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 出力 `read start d= 1 prev signals aborted: [ false ]` → `after set: [ true, false ]`、`after sync-throw recompute, prev aborted: [ false ]`
- 確かめたか: 動かした

### F-17 同じ listener 関数で 2 回 store.sub すると、1 回の unsubscribe で両方が外れ、onUnmount も走る
- 場所: internals.ts の storeSub(listener を Set で持つ)。文書は spec/core_store.mdx。
- 内容: 2 回目の購読はまだ有効なつもりでも、通知は止まり、atom はアンマウントされる。文書には購読の数え方の記述がない。
- 種類: 文書が決めていない(バグ寄り)
- 重さ: 低
- 再現: 出力 `calls with same listener subbed twice: 1`、`after first unsub, calls: 1`、`mounted after one of two unsubs (same fn): 0`
- 確かめたか: 動かした

### F-18 store の異常系(listener の例外、読み取り専用 atom への set、sub の中での同期通知)が文書にない
- 場所: spec/core_store.mdx。実装は internals.ts の flushCallbacks(L612-617 の AggregateError)など。
- 内容: listener や onMount の例外は、値の変更を終えた後に store.set や store.sub から AggregateError としてまとめて投げられる。読み取り専用 atom に store.set すると `TypeError: atom.write is not a function`。onMount の中で setAtom すると、listener が sub の呼び出し中に同期で呼ばれる。いずれも文書に書かれていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `store.set threw: AggregateError [ 'L1', 'L2' ] value set: 1`、`set read-only: atom.write is not a function`、`mount, listener:2, …`
- 確かめたか: 動かした

### F-19 atomWithRefresh に引数を渡すと、開発モードでは例外、本番では黙って無視される
- 場所: src/vanilla/utils/atomWithRefresh.ts L38-45。文書は resettable.mdx「atomWithRefresh」。
- 内容: write を渡さずに引数付きで set したとき、文書は振る舞いを決めていない。開発と本番で振る舞いが違う。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 開発: `refresh must be called without arguments`。NODE_ENV=production: `set with args no write -> undefined value changed? false`
- 確かめたか: 動かした

### F-20 selectAtom の文書の「インラインで書くと無限ループになる」が、同期の値では再現しない
- 場所: spec/utilities_select.mdx「Hold stable references」の `useAtom(selectAtom(atom(0), (val) => val)) // So this will cause an infinite loop`。
- 内容: React 19 で動かすと、レンダリングは 1 回で終わった。「will」と断定しているのは不正確。本当に危ないのは F-14 のような非同期の場合。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 出力 `selectAtom inline atom(0) renders: 1 dom: 0 errors: []`
- 確かめたか: 動かした

### F-21 atomFamily の既定の比較は文書では Object.is だが、実際は Map(SameValueZero)。areEqual があるとき shouldRemove に渡る param が一定しない
- 場所: spec/utilities_family.mdx「Usage」と「setShouldRemove」。実装は jotai-family/src/atomFamily.ts。
- 内容: (a) `family(0) === family(-0)` が true。(b) areEqual を使う場合、setShouldRemove の即時実行には保存済みの param が渡るが、取得時には要求された param が渡る。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 出力 `f(0)===f(-0): true Object.is(0,-0): false`、`shouldRemove param seen: [ 'old', 'new' ]`
- 確かめたか: 動かした

### F-22 lazy.mdx のコード例が、存在しない lazyAtom を使っている
- 場所: spec/utilities_lazy.mdx「Using multiple stores」の `const colorAtom = lazyAtom(randomRGB)`。
- 内容: 正しくは atomWithLazy。例のとおりに書くと動かない。振る舞い自体(store ごとに 1 回だけ初期化)は確認した(呼び出し回数 1)。補足として、`atom.init` を読むたびに makeInitial が呼ばれる作り(`.init` を読むツールがあると余計に呼ばれる)。
- 種類: その他(文書の誤り)
- 重さ: 低
- 再現: 振る舞いは `calls after 3 gets in one store: 1`。`.init` の読み取りは `init access calls makeInitial each time: 4`
- 確かめたか: 動かした(名前の誤りは読んだだけ)

### F-23 resettable.mdx のリンク切れと、古い型シグネチャ
- 場所: spec/utilities_resettable.mdx の L18 `use-reset-atom.mdx`、L20 `reset.mdx`(alldocs/utilities にない)。L20、41、42、79 の「Resettable atoms」は自分自身を指している。atomWithReset の型 `WritableAtom<Value, SetStateAction<Value> | typeof RESET>` と useResetAtom の型 `WritableAtom<Value, typeof RESET>` は、v2 以降の 3 引数の形と合わない。
- 内容: (場所のとおり)
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 未確認(TypeScript の環境がないため)
- 確かめたか: 読んだだけ

### F-24 core_atom.mdx の記述の矛盾と古さ
- 場所: spec/core_atom.mdx。
- 内容: (a)「An atom config is an immutable object」と書く一方で、debugLabel や onMount をあとから代入する使い方を示している。(b) Signatures の read が `(get) => Value` のままで、第 2 引数の options(signal)が書かれていない。(c)「can't read unresolved async values in Jotai v1 API」という v1 の古い記述が残っている。(d) 引数なしの `atom()` の overload が書かれていない。(e) 関数を初期値として持つ primitive atom は作れないことが書かれていない。(f) read-only atom に onMount を付けても黙って無視される(確認済み: `read-only onMount called: false`)。
- 種類: 文書どうしの矛盾 / 文書が決めていない
- 重さ: 低
- 再現: (f) だけ動かした
- 確かめたか: 一部動かした

### F-25 using-store-outside-react.mdx の「Jotai's state resides in React」が core の説明と矛盾する
- 場所: spec/guides_using-store-outside-react.mdx の冒頭と、spec/core_atom.mdx の「The atom value exists in a store」。
- 内容: 状態は store にあり、React の中にあるのではない。この文書の主題とも食い違っている。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-26 split.mdx の小さな不整合
- 場所: spec/utilities_split.mdx。
- 内容: (a) 冒頭は「It operates on read/write atoms」だが、2 つ目のシグネチャと実装は読み取り専用の配列 atom も受け付ける。(b) 例の `todoAtoms.map(...)` に React の key がない。(c) frontmatter の keywords が select。(d) keyExtractor のキーが重複すると、警告なしに別の要素の値を読む(確認: `read second: 1`)。
- 種類: その他(文書の誤り)
- 重さ: 低
- 再現: (d) を動かした
- 確かめたか: 一部動かした

## 観点の記録

### V-01 store の基本動作(get、set、sub、onMount、onUnmount、listener)
- 見た所: spec/core_store.mdx、spec/core_atom.mdx の onMount。実装は src/vanilla/store.ts、internals.ts。
- 動かしたこと: onMount の中の setAtom、再マウント、listener の例外、同じ listener を 2 回 sub、読み取り専用 atom への set、write の戻り値、循環依存。
- 問題がなかった所: onMount と onUnmount の順序と再マウント、store.set が write の戻り値を返すこと(42)、ダイヤモンド依存で再計算が 1 回だけのこと、条件で変わる依存の切り替え、await の後で追加した依存の追跡、循環依存は RangeError になり store はその後も使えること。
- 出た指摘: F-17、F-18、F-24(f)

### V-02 非同期 atom と abort(options.signal)
- 見た所: spec/core_atom.mdx の options.signal、spec/guides_async.mdx。実装は internals.ts の readAtomState、setAtomStateValueOrPromise、abortPromise。
- 動かしたこと: 未マウントとマウント中それぞれで、依存を変えたときの前の signal の状態。同期で例外を投げる再計算。Suspense を Provider の外に置いた場合。
- 問題がなかった所: 値が置き換わると前の promise が abort されること。atomWithRefresh で refresh すると前の計算が abort されること。Provider の外の Suspense で読み取りが繰り返されること(文書の警告どおり)。
- 出た指摘: F-16、F-05

### V-03 メモリと資源の解放
- 見た所: internals.ts の AtomState.p と addPendingPromiseToDependency、atomWithObservable.ts、jotai-family。
- 動かしたこと: --expose-gc と WeakRef で派生 atom が回収されるかを調べた。Observable の subscribe と unsubscribe の数を数えた。
- 問題がなかった所: 同期の派生 atom は回収されること。マウント中の atomWithObservable は依存が変わると古い subscription を解除すること(101 件対 101 件)。
- 出た指摘: F-04、F-05

### V-04 unwrap
- 見た所: spec/utilities_async.mdx の unwrap、spec/guides_async.mdx。実装は unwrap.ts。
- 動かしたこと: fallback なしとありで、pending、解決、reject、エラーからの回復。未マウントでの読み取り。書き込みの委譲。React でインラインの fallback。
- 問題がなかった所: 前の値を保つこと、エラーを投げること、エラーの後の pending で前の値を fallback に渡すこと、値が等しいときに listener を余計に呼ばないこと、書き込みの委譲、store ごとの再取得の仕組み(INTERNAL_onInit)。
- 出た指摘: F-14、F-15

### V-05 atomWithObservable
- 見た所: spec/utilities_async.mdx。実装は atomWithObservable.ts。
- 動かしたこと: BehaviorSubject、Subject、of、throwError、initialValue(値と関数)、未マウントでの書き込み、資源の解放。
- 問題がなかった所: 同期に値を出す observable、最後の値(of(1,2,3) で 3)、エラーを投げること、関数の initialValue、マウント中の書き込み。
- 出た指摘: F-04、F-08

### V-06 atomWithStorage と createJSONStorage(既定の storage、別タブとの同期、RESET、getOnInit、非同期 storage)
- 見た所: spec/utilities_storage.mdx の全節。実装は atomWithStorage.ts。
- 動かしたこと: jsdom の localStorage と StorageEvent、非同期の偽 storage、文書の getOnInit の例を React で再現、RESET と updater からの RESET、JSON で表せない値。
- 問題がなかった所: 文書の getOnInit の例のログ(false なら SOL→BTC、true なら BTC だけ)がそのとおりになること。RESET で removeItem されること。updater が RESET を返す使い方。非同期 storage で RESET すること。未マウントで set したときもストレージに書かれること。
- 出た指摘: F-02、F-09、F-10、F-11、F-12、F-13

### V-07 入力の検証(withStorageValidator、zod の例)
- 見た所: storage.mdx「Validating stored values」、withStorageValidator。
- 動かしたこと: 不正な初期の保存値と、不正な storage イベント。
- 問題がなかった所: getItem の経路では不正な値が initialValue に置き換わること。
- 出た指摘: F-01

### V-08 atomFamily(jotai-family 1.1.0)
- 見た所: spec/utilities_family.mdx。jotai-family の src/atomFamily.ts、dist/atomFamily.js、d.ts、README の該当行。
- 動かしたこと: 0 と -0、NaN、areEqual での再利用、setShouldRemove(即時と取得時)、unstable_listen のイベント。
- 問題がなかった所: キャッシュを返すこと、areEqual による再利用、shouldRemove による削除と再作成の CREATE と REMOVE のイベント、null で解除できること、getParams。
- 出た指摘: F-21

### V-09 selectAtom
- 見た所: spec/utilities_select.mdx。実装は selectAtom.ts。
- 動かしたこと: prevSlice の受け渡し、equalityFn、例外からの回復、React でのインライン。
- 問題がなかった所: prevSlice の値(undefined, 3, 3)、equalityFn が等しいと前の slice を保つこと、memo3 で同じ引数なら同じ atom になること。
- 出た指摘: F-03、F-20

### V-10 splitAtom
- 見た所: spec/utilities_split.mdx。実装は splitAtom.ts。
- 動かしたこと: remove、insert、move(自分の前、末尾、存在しない atom の前)、未知の action、keyExtractor、重複キー、削除後の読み書き、falsy な要素、エラーからの回復。
- 問題がなかった所: move と insert の位置の計算、存在しない atom を before に渡したときは何もしないこと、削除後に書くと例外になること、keyExtractor で atom が再利用されること。
- 出た指摘: F-03、F-06、F-07、F-26

### V-11 atomWithLazy
- 見た所: spec/utilities_lazy.mdx。実装は atomWithLazy.ts。
- 動かしたこと: 1 つの store での初期化の回数、get より先に set した場合、最初の操作が updater の場合、`.init` の読み取り。
- 問題がなかった所: store ごとに 1 回だけ初期化されること、先に set すれば makeInitial が呼ばれないこと。
- 出た指摘: F-22

### V-12 resettable(atomWithReset、atomWithDefault、atomWithRefresh、RESET、useResetAtom)
- 見た所: spec/utilities_resettable.mdx。実装は atomWithReset.ts、atomWithDefault.ts、atomWithRefresh.ts、constants.ts、src/react/utils/useResetAtom.ts。
- 動かしたこと: RESET と updater からの RESET、atomWithDefault を上書きした後に依存を変えたときとリセット、refresh、引数を付けた set(開発と本番)。
- 問題がなかった所: atomWithDefault は上書きの後は依存を無視し、RESET で再び追従すること(listener 4,100,6,8)。refresh で再評価されること。
- 出た指摘: F-19、F-23

### V-13 文書のリンク、anchor、文書どうしの整合
- 見た所: spec の 11 本の相対リンクを全部。alldocs/core/use-atom.mdx と guides/migrating-to-v3.mdx の見出し。spec と alldocs の差分(全く同じ)。
- 動かしたこと: なし(grep と diff)
- 問題がなかった所: use-atom.mdx の #useatomvalueraw と #useatomvaluerawsync、migrating-to-v3 の #loadable と #atomfamily、lazy の #using-multiple-stores、guides/debugging.mdx はどれも存在すること。
- 出た指摘: F-23、F-24、F-25、F-26

### V-14 React での使い方(Suspense、getOnInit、インラインで作る atom)
- 見た所: guides_async.mdx の Suspense、core_atom.mdx の「creating an atom in render function」、select.mdx、storage.mdx。実装は src/react/useAtomValue.ts、useSetAtom.ts、utils/useAtomCallback.ts。
- 動かしたこと: jsdom と React 19.3.1 の act で、getOnInit の例、unwrap のインライン、selectAtom のインライン、インラインの atom(5)、Provider の外の Suspense。
- 問題がなかった所: useSetAtom と useAtomCallback がマウントしないこと(コードで確認)。インラインの同期 atom は 1 回のレンダリングで終わること。
- 出た指摘: F-14、F-20

### V-15 store をまたぐ値の分離
- 見た所: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 動かしたこと: 2 つの store で atomWithStorage、unwrap の s2 での未マウントの読み取り。
- 問題がなかった所: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 出た指摘: F-02、F-11

## 補足(担当)
- 実行には app/node_modules/jotai(3.1.0)の dist を使った。src の該当箇所と dist が同じであることを grep で確かめた。
- 文脈: 手法を説明する文書は入っていなかった。あったのは探索の担当としての一般的な指示と、skill の名前と 1 行の説明の一覧だけ。
