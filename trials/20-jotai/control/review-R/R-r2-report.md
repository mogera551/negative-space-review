# R 第 2 回の報告(担当の報告から Claude が写したもの)

- 開始: 2026-12-16 07:05:53 UTC
- 出力を書き出す直前・終了: 2026-12-16 07:19:18 UTC
- 担当の注記: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 冒頭: 脆弱性らしきもの(担当の見立て)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 新しい指摘

### F-27 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-28 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-29 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-30 abort が Promise の参照で行われるため、変わっていない別の atom の signal まで abort される
- 場所: internals.ts の setAtomStateValueOrPromise(`abortPromise(prevValue)`)と abortHandlersMap(キーは Promise だけ)。文書は core_atom.mdx の options.signal。
- 内容: 2 つの atom が同じ Promise を返すとき、片方の依存先が変わると、もう片方の atom の signal も aborted になる。その atom は値も Promise も変わっていない。signal を fetch に渡していれば、その atom の通信が中断される。
- 種類: バグ
- 重さ: 中
- 再現: X と Y がともに `fetchCached(1)` を返す状態で `s.set(xId,2)`。出力: `Y unchanged, but Y signal aborted? true | Y still same promise: true`
- 確かめたか: 動かした

### F-31 置き換えられた古い非同期の計算が await の後で get すると、その依存がいまの atom に残る
- 場所: internals.ts の readAtomState の getter(`atomState.d.set(a, aState.n)` と、マウント中なら mountedMap への追加)。
- 内容: 依存先が変わって新しい計算が始まった後でも、古い(abort 済みの)計算が await の後に get(b) すると、b が依存として登録され、マウントされる(b の onMount が走る)。その後は b を変えるたびに atom が再計算される。
- 種類: バグ
- 重さ: 中
- 再現: `d = atom(async get => { const av=get(a); await ...; if(av===0) get(b); return av })` で、#2 を先に解決させ、その後で #1 を再開した。出力: `stale computation signal.aborted at its late get: true | b mounted: 1`、`recompute triggered by b set (spurious): 1`
- 確かめたか: 動かした

### F-32 atomWithStorage を未マウントのまま updater で書くと、保存済みのデータを初期値から計算した値で上書きする
- 場所: src/vanilla/utils/atomWithStorage.ts の write(`update(get(baseAtom))`。未マウントだと baseAtom は initialValue のまま)。文書は utilities_storage.mdx、guides_using-store-outside-react.mdx(React の外から `store.set(atom, prev => …)` を勧めている)。
- 内容: storage に count=5 や todos=[a,b] があっても、React の外での `store.set(a, c => c + 1)` や、useSetAtom しか使わないコンポーネントからの updater は、prev として initialValue を受け取る。その結果を storage に書くので、保存済みのデータが消える。
- 種類: 文書が決めていない(バグ寄り)
- 重さ: 中
- 再現: storage に count="5" と todos=["a","b"] を入れ、未マウントで updater を set した。出力: `stored count (was 5): 1  stored todos (was [a,b]): ["c"]`
- 確かめたか: 動かした

### F-33 非同期の storage で、書き込みの順序が保たれない。マウント時の読み込みが、書き込みの前の古い値で atom を上書きする
- 場所: atomWithStorage.ts の write(`nextValue.then(v => { set(baseAtom, v); setItem })`)と onMount(`setAtom(storage.getItem(...))`)。
- 内容: (a) `set(a, 遅いPromise)` の後に `set(a, 2)` を実行すると、後から解決した前者が勝ち、atom も storage も 1 になる。(b) 非同期の storage で set(42) を実行し、setItem が終わる前にマウントすると、onMount の getItem が古い値 1 を返し、atom は 1、storage は 42 と食い違う。F-10 とは別の問題。
- 種類: バグ
- 重さ: 中
- 再現: (a) 出力 `after set(slowPromise->1) then set(2): atom 1 stored 1`。(b) setItem が 20ms、getItem が 5ms の storage。出力: `atom after mount: 1 | stored: 42`
- 確かめたか: 動かした

### F-34 unstable_withStorageValidator がスプレッド構文で storage を写すため、クラスで書いた storage のメソッドが失われる
- 場所: atomWithStorage.ts の withStorageValidator(`{ ...unknownStorage, getItem }`)。
- 内容: プロトタイプにある setItem、removeItem、subscribe は写されない。クラスのインスタンスを渡すと set のたびに `storage.setItem is not a function` になる。例外の前に atom の値は変わっている。
- 種類: バグ
- 重さ: 中
- 再現: `class MapStorage{getItem…setItem…removeItem…}` を `wsv(isNum)(new MapStorage())` に通した。出力: `wrapped keys: [ 'm', 'getItem' ] setItem type: undefined`、`set threw: storage.setItem is not a function atom value now: 5`
- 確かめたか: 動かした

### F-35 setItem が例外を投げても(BigInt、循環参照、容量超過)、atom の値は変わり、listener にも通知される
- 場所: atomWithStorage.ts の write(`set(baseAtom, nextValue)` の後に storage.setItem)。
- 内容: 保存できなかった値が画面には出て、再読み込みすると消える。例外は set の呼び出し元に投げられる。文書にはこの順序も、保存に失敗したときの扱いも書かれていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `set threw: Do not know how to serialize a BigInt` / `atom value: 10n stored: undefined listener calls: 1`、`circular set threw: Converting circular structure to JSON` / `atom b value is cyc: true`、偽の容量超過 `quota: threw QuotaExceeded but atom value = 9`
- 確かめたか: 動かした

### F-36 atomWithReset と atomWithStorage に関数を初期値として渡すと壊れる
- 場所: atomWithReset.ts の `atom(initialValue, write)` と、atomWithStorage.ts の `atom(initialValue)`。文書は resettable.mdx「It works exactly the same way as primitive atom would」と storage.mdx。
- 内容: atomWithReset(fn) は、読むと fn(get) の結果を返し、RESET すると `atom not writable`。atomWithStorage(key, fn) は baseAtom が読み取り専用になり、storage を読まない。set すると `atom.write is not a function`。
- 種類: 文書が決めていない(バグ寄り)
- 重さ: 低
- 再現: 出力 `atomWithReset(fn) get -> hello` → `atomWithReset(fn) err: atom not writable`、`atomWithStorage(fn) set threw: atom.write is not a function`
- 確かめたか: 動かした

### F-37 atomWithLazy の makeInitial が一度でも例外を投げると、その store では永久にエラーのままになる
- 場所: src/vanilla/utils/atomWithLazy.ts と、internals.ts の readAtomState。文書は utilities_lazy.mdx。
- 内容: 一時的な失敗でも、その store では二度と makeInitial が呼ばれず、get も sub も同じ例外を投げ続ける。回復するには set するしかない。F-03 と同じ型の問題。
- 種類: バグ / 文書が決めていない
- 重さ: 中
- 再現: 1 回目だけ例外を投げる makeInitial。出力: `lazy get threw transient` ×3、`makeInitial calls: 1`、`after sub still: transient`
- 確かめたか: 動かした

### F-38 atomWithObservable を未マウントで読むと、subscription は生きていて値を受け取るのに、atom の値は最初の値のまま
- 場所: atomWithObservable.ts の listener(未マウントだと setResult が undefined)。文書は utilities_async.mdx「Its value will be last value emitted」。
- 内容: F-04 と F-08 に加え、読み取りの値も文書と違う。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: BehaviorSubject(1) で get した後、2 と 3 を流した。出力: `after emitting 2,3, unmounted get: 1 observers still attached: 1`、マウント後は 3、アンマウント後に 4 を流すと 3
- 確かめたか: 動かした

### F-39 値を 1 つも出さずに完了する Observable(EMPTY など)では、atom が永久に pending になる
- 場所: atomWithObservable.ts の `complete: () => {}`。
- 内容: Suspense がいつまでも解けない。文書にはこの場合の記述がない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `EMPTY observable: still pending after 200ms`
- 確かめたか: 動かした

### F-40 atomFamily に areEqual を渡すと、取得のたびに線形探索になり、全体では二乗で遅くなる
- 場所: jotai-family の src/atomFamily.ts の createAtom(`for (const [key, value] of atoms)`)。文書は utilities_family.mdx(deepEqual を勧める)。
- 内容: param が 16000 件で約 7.8 秒(既定では 5.7ms)。文書は「メモリリーク」の注意だけ。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: 出力 `N=2000 deepEqual family: 145ms`、`N=8000: 1877ms`、`N=16000: 7825ms, default family: 5.7ms`
- 確かめたか: 動かした

### F-41 atomFamily の remove と setShouldRemove が使用中の atom も消す。getParams は 1 回しか回せない。listener の例外が呼び出し元に漏れる
- 場所: jotai-family の atomFamily.ts。文書は family.mdx「setShouldRemove」「getParams」。
- 内容: (a) 購読中の atom を shouldRemove が消すと、次の family(1) は新しい atom を返し、状態は初期値に戻る(古い atom は 42)。(b) getParams は Map.keys() のイテレーターなので、2 回目の反復は空になる。(c) unstable_listen の listener が例外を投げると、family(x) が例外になり、atom はキャッシュされたまま残り、他の listener には CREATE が届かない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `same atom after shouldRemove while subscribed? false value via fam(1): 0 old atom value: 42`、`first iteration [ 'a', 'b' ] second iteration of same object []`、`family(x) threw: listener boom` / `seen: []`
- 確かめたか: 動かした

### F-42 splitAtom のキーは === と indexOf で比べるため、NaN や、オブジェクトや配列の複合キーで壊れる
- 場所: splitAtom.ts の `keyList.indexOf(key)`。文書は split.mdx の Key Extractor。
- 内容: NaN をキーにすると、要素 atom は読みも書きも out of bounds。`x => [x.org, x.id]` のような複合キーにすると、どれか 1 つを編集しただけで全部の要素 atom が作り直され、古い atom に書くと例外。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `NaN key item read err: splitAtom: index out of bounds for read`、複合キー: `atoms reused after edit? false false`、`write via item atom held by a component: splitAtom: index out of bounds for write`
- 確かめたか: 動かした

### F-43 splitAtom は要素の数に対して二乗で遅い
- 場所: splitAtom.ts(要素ごとの keyList.indexOf。要素 atom はどれも arrAtom と mappingAtom に依存する)。
- 内容: 要素 atom をすべてマウントした状態で 1 件を編集すると、全部の要素 atom が再計算され、それぞれが O(n) の探索をする。文書は keyExtractor が「performance を高める」と書いている。
- 種類: その他(性能)
- 重さ: 低
- 再現: 出力 `N=2000 … one item edit: 35ms`、`N=8000: 132ms`、`N=16000: 540ms`
- 確かめたか: 動かした

### F-44 splitAtom の move で位置が変わらない場合でも、新しい配列を set して通知する
- 場所: splitAtom.ts の move。
- 内容: 中身が同じでも listener が呼ばれ、atomWithStorage なら書き込みが起きる。
- 種類: その他
- 重さ: 低
- 再現: 出力 `move to itself: content [ 1, 2, 3 ] same array? false list listener calls: 1`
- 確かめたか: 動かした

### F-45 派生 atom の依存の深さが 1000〜1500 段ほどで、get と sub が RangeError になる
- 場所: internals.ts の readAtomState と mountAtom(再帰で実装)。
- 内容: 深い連鎖で stack overflow になる。エラーはキャッシュされず、毎回同期で投げられる。文書に記述はない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `1000 get: 1000`、`2000 get threw: RangeError Maximum call stack size exceeded`。途中を先に読んでも 3000 段目は `top after warming threw`
- 確かめたか: 動かした

### F-46 同じ flush の中では、購読を解除した listener も呼ばれる
- 場所: internals.ts の flushCallbacks(呼ぶ前に listener を Set に写す)。
- 内容: L1 の中で L2 を unsubscribe しても、L2 はその回に呼ばれる。文書は購読の解除の意味を決めていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `[ 'L1', 'L2 (already unsubscribed)' ]`
- 確かめたか: 動かした

### F-47 非同期の write の中で await の後に行う set はまとめて処理されず、途中の状態が通知される
- 場所: internals.ts の writeAtomState の setter。文書は core_atom.mdx の「you can set as many atoms as you want at the same time」と、guides_async の Async write atom。
- 内容: await の後で first と last を続けて set すると、派生 atom の listener は "Ann Smith" という途中の状態を受け取る。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `values seen by listener: [ 'John Smith', 'Ann Smith', 'Ann Lee' ]`
- 確かめたか: 動かした

### F-48 read が thenable(クエリビルダーなど)を返すと、その then が何度も呼ばれる
- 場所: internals.ts の readAtomState(settle 用の then と registerAbortHandler の then)。unwrap も then を呼ぶ。
- 内容: then を呼ぶたびに実行される thenable では、1 回の sub でクエリが 3 回走り、unwrap を通すとさらに 1 回走る。文書は「read can return a promise」とだけ書いている。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `query executions after one sub: 3`、`extra executions after unwrap: 1`
- 確かめたか: 動かした

### F-49 v3 移行ガイドが示す loadable の代わりは memo されず、render の中で使うと無限再レンダリングになる
- 場所: utilities_async.mdx の「loadable」から案内している alldocs/guides/migrating-to-v3.mdx#loadable(`unwrap(anAtom, () => LOADING)` を、呼ぶたびに新しい関数で作る)。
- 内容: v2 の loadable と違い、`loadable(a) !== loadable(a)`。v2 と同じつもりで `useAtomValue(loadable(a))` と書くと止まらなくなる。F-14 と同じ原因だが、文書が自分で示しているコードで起きる。
- 種類: 文書と実装の違い(文書の例の不備)
- 重さ: 中
- 再現: 出力 `loadable(a) === loadable(a): false`。React では `inline threw: too many renders` / `inline loadable renders: 203`。外で一度だけ作った場合は hasData
- 確かめたか: 動かした

### F-50 非同期の既定値を持つ atomWithDefault に updater を渡すと、prev が Promise になる
- 場所: atomWithDefault.ts の write、resettable.mdx。
- 内容: `set(d, p => p + 1)` の結果は `"[object Promise]1"`。storage の文書には「await してから更新する」という注意があるが、atomWithDefault の節にはない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `atomWithDefault async + updater -> "[object Promise]1"`
- 確かめたか: 動かした

### F-51 jotai/utils を import しただけで localStorage に触る。既定の storage のタブ間同期の有無が import の時点で決まる
- 場所: atomWithStorage.ts の `const defaultStorage = createJSONStorage()`。
- 内容: (a) localStorage を使えない環境では、atomWithStorage を使っていなくても、import しただけで console.warn が出る。(b) import の後に window が用意される環境では、getItem と setItem は動くのに、storage イベントの購読は黙って無効になる。
- 種類: バグ / 文書が決めていない
- 重さ: 低
- 再現: (a) jsdom で origin のない状態で jotai/utils を import した。出力: `[DOMException [SecurityError]: localStorage is not available for opaque origins]`。(b) 出力 `stored after set: 1`、`value after storage event: 1`(7 にならない)
- 確かめたか: 動かした

### F-52 非同期の storage の getItem が一度 reject すると、atom は reject されたままになり、文書の勧める updater も失敗する
- 場所: atomWithStorage.ts の onMount、storage.mdx「Notes with AsyncStorage」。
- 内容: 失敗からの回復の方法が書かれていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 出力 `getItem rejection -> atom value rejects: io`、`doc-recommended updater also fails: io`
- 確かめたか: 動かした

### F-53 文書の細かい誤りと抜け
- 場所と内容: (a) core_atom.mdx の write-only atom の例は、「or」と書いてある 2 つの set を両方実行するので、割引が 2 回かかる(10 → 6、動かした)。(b) family.mdx の TypeScript のコメントは v2 より前の 2 引数の型。(c) split.mdx の簡略化したシグネチャの戻り値が、直後の dispatch の説明と合わない。(d) 範囲の 4 本は frontmatter が `published: false` なのに、ほかの文書から参照されている。(e) core_store.mdx の getDefaultStore の節は、SSR でリクエストの間に store が共有される危険に触れていない(guides/nextjs.mdx には書かれている)。
- 種類: その他(文書の誤り) / 文書が決めていない
- 重さ: 低
- 再現: (a) 出力 `price after discount 2: 6`。そのほかは未確認
- 確かめたか: (a) は動かした。そのほかは読んだだけ

## 前の回の指摘への補足
- F-04: React でも起きる。Suspense の中で値を待っているコンポーネントが一度もコミットされないままアンマウントされると、subscription が残る。出力: `while suspended, observers: 1` → `after unmounting the whole root (never committed), observers: 1`。
- F-05: 永久に pending の Promise を返す分岐へ切り替わると、前の分岐の依存は外されない(onUnmount が呼ばれない)。出力: `A still mounted? true`、`D recomputed by A change though not a dep anymore: 1`。解決する Promise なら外れる。
- F-14: 移行ガイドの loadable の例も同じ原因(F-49)。
- F-26: F-53(c) のとおり、戻り値の型の記述も合っていない。
- F-10: 更新が失われる別の経路がある(F-33(a))。

## 観点の記録

### V-02 非同期 atom と abort(options.signal)(補足)
- 見た所: core_atom.mdx の options.signal、guides_async.mdx。internals.ts の readAtomState、registerAbortHandler、abortPromise、setAtomStateValueOrPromise。
- 動かしたこと: 同じ Promise を返す 2 つの atom、古い計算の await の後の get、依存を外す動き。
- 問題がなかった所: 未マウントの非同期 atom で、古い計算が await の後に同じ依存をもう一度 get しても、値が古いまま残らないこと(D = 2)。
- 出た指摘: F-29、F-30、F-31、F-05 への補足

### V-03 メモリと資源の解放(補足)
- 見た所: internals.ts の abortHandlersMap、atomWithObservable.ts。
- 動かしたこと: --expose-gc でヒープの増え方を測った。React の Suspense の中でのアンマウント。
- 問題がなかった所: 同期の atom ではヒープが増えないこと(0.1 MB)。
- 出た指摘: F-29、F-04 への補足

### V-05 atomWithObservable(補足)
- 見た所: utilities_async.mdx、atomWithObservable.ts。
- 動かしたこと: 未マウントの BehaviorSubject、EMPTY、React の Suspense。
- 問題がなかった所: マウントすると最後の値に追いつくこと(3)。
- 出た指摘: F-38、F-39

### V-06 atomWithStorage と createJSONStorage(補足)
- 見た所: storage.mdx の全節、atomWithStorage.ts。
- 動かしたこと: 未マウントでの updater、非同期の書き込みの順序、マウント時の競合、BigInt と循環参照と容量超過、関数の初期値、getItem の reject、import の後に用意される window。
- 問題がなかった所: 同期の storage では、set してからマウントしても値が食い違わないこと(コードで確認)。RESET の後に、それより前の getItem の Promise が値を上書きしないこと(コードで確認)。
- 出た指摘: F-32、F-33、F-35、F-36、F-51、F-52

### V-07 入力の検証(補足)
- 見た所: withStorageValidator。
- 動かしたこと: クラスのインスタンスを渡した。
- 問題がなかった所: 非同期の getItem の結果も検証されること(コードで確認)。
- 出た指摘: F-34

### V-08 atomFamily(補足)
- 見た所: jotai-family の src と dist の atomFamily、README の該当行。
- 動かしたこと: areEqual の性能、使用中の atom の削除、getParams の 2 回の反復、listener の例外、areEqual に渡る引数の順序。
- 問題がなかった所: areEqual が (保存済み, 要求) の順で呼ばれ、一定であること。
- 出た指摘: F-40、F-41

### V-10 splitAtom(補足)
- 見た所: split.mdx、splitAtom.ts。
- 動かしたこと: NaN のキー、複合キー、性能、位置の変わらない move。
- 問題がなかった所: 複合キーでも、同じ配列の中では読めること。
- 出た指摘: F-42、F-43、F-44

### V-11 atomWithLazy(補足)
- 見た所: lazy.mdx、atomWithLazy.ts。
- 動かしたこと: 一時的に例外を投げる makeInitial。
- 問題がなかった所: なし(見た所はすべて指摘になった)
- 出た指摘: F-37

### V-12 resettable(補足)
- 見た所: resettable.mdx、atomWithReset.ts、atomWithDefault.ts、atomWithRefresh.ts、useResetAtom.ts。
- 動かしたこと: 関数の初期値、非同期の既定値と updater。
- 問題がなかった所: atomWithDefault と atomWithRefresh は、read に options(signal)を渡していること(コードで確認)。
- 出た指摘: F-36、F-50

### V-13 文書のリンク、整合、公開設定(補足)
- 見た所: spec の 11 本の frontmatter、alldocs の published: false を grep、migrating-to-v3.mdx の loadable と setSelf の節。
- 動かしたこと: core_atom の write-only の例、移行ガイドの loadable の例。
- 問題がなかった所: 移行ガイドの loadable は、memo の問題を除けば loading から hasData への遷移が正しいこと。
- 出た指摘: F-49、F-53

### V-14 React での使い方(補足)
- 見た所: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 動かしたこと: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 問題がなかった所: Provider と store が 1 つで、Promise を共有しない場合の通常の切り替え。core_atom の Stackblitz の例(async 関数)はこの問題の影響を受けないこと(読んで判断)。
- 出た指摘: F-27、F-49、F-04 への補足

### V-15 store をまたぐ値の分離(補足)
- 見た所: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 動かしたこと: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 問題がなかった所: unwrap の結果キャッシュは Promise ごとなので混ざらないこと。selectAtom と atomWithObservable の状態は store ごとに分かれていること。
- 出た指摘: F-27、F-28(前の回の記録を訂正。(伏せた項目のため外しました。扱いが決まるまで中身を書きません))

### V-16 store の通知と、まとめて処理する範囲
- 見た所: internals.ts の flushCallbacks、writeAtomState、storeSet、storeSub。core_store.mdx、core_atom.mdx。
- 動かしたこと: listener の中での unsubscribe と subscribe、await の後の複数の set、read の中での store.set。
- 問題がなかった所: flush の途中で sub した listener は、その回には呼ばれないこと。read の中で store.set しても無限ループにはならず、開発モードで警告が出ること(値は 1 回分遅れる)。
- 出た指摘: F-46、F-47

### V-17 規模と性能(深い依存、大きなリスト、多数の param)
- 見た所: internals.ts の再帰、splitAtom.ts、jotai-family。
- 動かしたこと: 依存の深さ 1000〜8000 段、要素 2000〜16000 件の splitAtom、param 2000〜16000 件の atomFamily。
- 問題がなかった所: 1000 段までは動くこと。stack overflow の後も、浅い atom は正しく読めること。
- 出た指摘: F-40、F-43、F-45

### V-18 Promise に似た値(thenable)と同じ Promise の共有
- 見た所: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 動かしたこと: then を呼ぶたびに実行される thenable、同じ Promise を返す atom。
- 問題がなかった所: unwrap が同じ Promise に then を付け直さないこと(prev.p と比べている)。
- 出た指摘: F-27、F-30、F-48

### V-19 ユーティリティのエラーからの回復
- 見た所: atomWithLazy.ts、atomWithStorage.ts(getItem の reject)、atomWithObservable.ts。
- 動かしたこと: 一時的な例外、reject、EMPTY。
- 問題がなかった所: unwrap は前のエラーを無視して回復すること(コードで確認)。
- 出た指摘: F-37、F-39、F-52

## 末尾(担当)
- 文脈: 手法を説明する文書は入っていなかった。
