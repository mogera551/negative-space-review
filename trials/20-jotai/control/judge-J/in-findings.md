# 判定する指摘(群と順番を伏せて混ぜたもの)

### B-01 同じ listener 関数で 2 回 store.sub すると、1 回の unsubscribe で両方が外れ、onUnmount も走る
- 場所: internals.ts の storeSub(listener を Set で持つ)。文書は spec/core_store.mdx。
- 内容: 2 回目の購読はまだ有効なつもりでも、通知は止まり、atom はアンマウントされる。文書には購読の数え方の記述がない。
- 種類(書き手の申告): 文書が決めていない(バグ寄り)

### B-02 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-03 read が thenable(クエリビルダーなど)を返すと、その then が何度も呼ばれる
- 場所: internals.ts の readAtomState(settle 用の then と registerAbortHandler の then)。unwrap も then を呼ぶ。
- 内容: then を呼ぶたびに実行される thenable では、1 回の sub でクエリが 3 回走り、unwrap を通すとさらに 1 回走る。文書は「read can return a promise」とだけ書いている。
- 種類(書き手の申告): 文書が決めていない

### B-04 splitAtom の move で位置が変わらない場合でも、新しい配列を set して通知する
- 場所: splitAtom.ts の move。
- 内容: 中身が同じでも listener が呼ばれ、atomWithStorage なら書き込みが起きる。
- 種類(書き手の申告): その他

### B-05 文書の例の誤り(lazyAtom、再宣言、未定義の todosAtom)
- 場所: utilities_lazy.mdx「Using multiple stores」(例は `lazyAtom(randomRGB)` を呼ぶ)、utilities_storage.mdx「getOnInit true vs. false example」(symbolAtom と App を 2 回宣言)、utilities_family.mdx「Examples」(todosAtom が未定義)
- 内容: (題のとおり)
- 種類(書き手の申告): 文書どうしの矛盾(lazy は同じ文書の中の食い違い)

### B-06 family の文書の例が、__proto__ や constructor という名前で別の値を返す
- 場所: utilities_family.mdx「Examples」の 2 つ目(`get(todosAtom)[name]`)
- 内容: (題のとおり)
- 種類(書き手の申告): その他(文書の例)

### B-07 primitive atom に reject する Promise を set すると、未マウントなら未処理の reject になる(派生 atom では起きない)
- 場所: internals.ts の setAtomStateValueOrPromise(primitive への set では then を付けない)。readAtomState は read の結果に `then(settle, settle)` を付ける。guides_async.mdx「Async sometimes」、guides_using-store-outside-react.mdx。
- 内容: `store.set(prim, fetchPromise)` の Promise が reject すると、誰も購読していない場合は unhandledRejection になり、Node では既定でプロセスが落ちる。派生 atom の reject やマウント中なら落ちない。扱いが一貫せず、文書にもない。
- 種類(書き手の申告): 文書が決めていない

### B-08 atomFamily の getParams() が生きた iterator で、反復の中で作り直すと無限ループになる
- 場所: utilities_family.mdx「myFamily.getParams()」/ jotai-family dist/atomFamily.js(`atoms.keys()`)
- 内容: 反復の中で `remove(p); family(p)` とすると、p が末尾に入り直すので、反復が終わらない。
- 種類(書き手の申告): 文書が決めていない

### B-09 atomWithObservable を未マウントで読むと、subscription は生きていて値を受け取るのに、atom の値は最初の値のまま
- 場所: atomWithObservable.ts の listener(未マウントだと setResult が undefined)。文書は utilities_async.mdx「Its value will be last value emitted」。
- 内容: (別の指摘) と (別の指摘) に加え、読み取りの値も文書と違う。
- 種類(書き手の申告): 文書と実装の違い

### B-10 splitAtom は keyExtractor がないと atom を位置で使い回すので、文書の例で remove すると要素の state がずれる
- 場所: splitAtom.ts の `key = keyExtractor ? keyExtractor(item) : index`。utilities_split.mdx の「Key Extractor」(optional optimization と書いている)と「Example Usage」(TodoItem に key がない)。
- 内容: keyExtractor がないと要素の atom は添字に付く。atom を React の key にしても、remove の後は消した要素の React の state(入力中の下書きなど)が次の要素へ移る。文書は keyExtractor を性能のための任意の最適化と説明しているので、付けないと動きが変わることが読み取れない。
- 種類(書き手の申告): 文書が決めていない

### B-11 split.mdx の小さな不整合
- 場所: spec/utilities_split.mdx。
- 内容: (a) 冒頭は「It operates on read/write atoms」だが、2 つ目のシグネチャと実装は読み取り専用の配列 atom も受け付ける。(b) 例の `todoAtoms.map(...)` に React の key がない。(c) frontmatter の keywords が select。(d) keyExtractor のキーが重複すると、警告なしに別の要素の値を読む(確認: `read second: 1`)。
- 種類(書き手の申告): その他(文書の誤り)

### B-12 AsyncStorage の更新で文書が勧める `setCount(async p => (await p)+1)` を続けて呼ぶと、更新が失われる
- 場所: spec/utilities_storage.mdx「Notes with AsyncStorage」。実装は atomWithStorage.ts の write。
- 内容: 2 回連続で呼ぶと、どちらも同じ前の値を読むため、結果は 2 ではなく 1 になる。文書の勧める書き方で競合が起きることが書かれていない。
- 種類(書き手の申告): 文書が決めていない

### B-13 write が途中で例外を投げても、それより前の set は確定し、listener にも通知される
- 場所: internals.ts の storeSet。core_atom.mdx「you can set as many atoms as you want at the same time」。
- 内容: 複数の atom を一度に更新する write は、まとめて成功か失敗かが保証されない。文書は触れていない。
- 種類(書き手の申告): 文書が決めていない

### B-14 getOnInit: true はストレージを atom の定義時に 1 回だけ読み、その値を全 store が共有する
- 場所: atomWithStorage.ts の `atom(getOnInit ? storage.getItem(...) : initialValue)`。文書は storage.mdx の options.getOnInit(「on initialization」)。
- 内容: 「initialization」が atom の定義時を指すことが書かれていない。後から作った store で未マウントのまま get すると、定義時の古い値が返る(マウントすれば更新)。lazy.mdx の「store での最初の使用時」とも意味が違う。サーバーでは import しただけで getItem が走る。
- 種類(書き手の申告): 文書が決めていない

### B-15 options.signal の abort は「新しい計算の前」ではなく、新しい値を設定した後に起きる。新しい計算が同期で例外を投げると abort されない
- 場所: spec/core_atom.mdx「options.signal」。実装は internals.ts の setAtomStateValueOrPromise(L1145-1149)と readAtomState の catch(L864-872)。
- 内容: (a) 新しい read が始まった時点では、前の signal はまだ aborted=false。(b) 新しい計算が同期で例外を投げると、前の pending な Promise は abort されない。(c) アンマウントしたときに abort されるかは、文書に書かれていない。
- 種類(書き手の申告): 文書と実装の違い

### B-16 selectAtom と splitAtom が、一度エラーになると回復しない
- 場所: src/vanilla/utils/selectAtom.ts(read の中で `get(derivedAtom)` によって自分の前の値を読む)、src/vanilla/utils/splitAtom.ts(mappingAtom が同じ作り)。比較対象として unwrap.ts には「ignore previous errors to avoid getting stuck in error state」という try/catch がある。
- 内容: 自分の前の値を読む `get(self)` が、前回のエラーを再び投げる。元の atom(または selector)が一度例外を投げると、元の値が正常に戻ってもその store では永久に例外になる。マウント中でも未マウントでも起きる。文書(select.mdx、split.mdx)には記述がない。
- 種類(書き手の申告): バグ

### B-17 splitAtom は要素の数に対して二乗で遅い
- 場所: splitAtom.ts(要素ごとの keyList.indexOf。要素 atom はどれも arrAtom と mappingAtom に依存する)。
- 内容: 要素 atom をすべてマウントした状態で 1 件を編集すると、全部の要素 atom が再計算され、それぞれが O(n) の探索をする。文書は keyExtractor が「performance を高める」と書いている。
- 種類(書き手の申告): その他(性能)

### B-18 jotai-family の atomTree.remove が空の部分木を消さず(メモリリーク)、別のキーの部分木を消す
- 場所: jotai-family/src/atomTree.ts L70 `parentNode.children!.delete(path[i]!)`(dist も同じ)。正しくは `path[i - 1]`。spec/utilities_family.mdx の末尾、jotai-family の README の atomTree の節。
- 内容: 最初の反復の `path[i]` は常に undefined なので、空になったノードは親から外れない。作成と削除を繰り返すと中間のノードが際限なく残る。undefined をキーに持つ兄弟の部分木があると、関係のない remove でそれが消え、次の取得で別の atom が作られる(状態が初期値に戻る)。
- 種類(書き手の申告): バグ

### B-19 splitAtom で削除した要素の古い値を返す仕組みが、falsy な要素(0、""、false、null)では働かず例外になる
- 場所: src/vanilla/utils/splitAtom.ts の read 内の `if (prevItem) { return prevItem }`。
- 内容: 削除済みの要素 atom を読むと、truthy な要素は古い値を返すが、falsy な要素は `splitAtom: index out of bounds for read` を投げる。
- 種類(書き手の申告): バグ

### B-20 setItem が例外を投げても(BigInt、循環参照、容量超過)、atom の値は変わり、listener にも通知される
- 場所: atomWithStorage.ts の write(`set(baseAtom, nextValue)` の後に storage.setItem)。
- 内容: 保存できなかった値が画面には出て、再読み込みすると消える。例外は set の呼び出し元に投げられる。文書にはこの順序も、保存に失敗したときの扱いも書かれていない。
- 種類(書き手の申告): 文書が決めていない

### B-21 unwrap の fallback をインラインで渡すと無限再レンダリングになるが、文書に警告がない
- 場所: spec/utilities_async.mdx「unwrap」。実装は unwrap.ts の memo2(anAtom と fallback の参照でキャッシュ)。
- 内容: select.mdx は「Hold stable references」と警告しているが、unwrap の節にはない。`useAtomValue(unwrap(asyncA, p => p ?? -1))` を render の中で書くと、毎回新しい atom が作られて再レンダリングが止まらない。既定の fallback なら問題ない(2 回で終わる)。
- 種類(書き手の申告): 文書が決めていない

### B-22 withStorageValidator が、class で書いたストレージのメソッドを落とす
- 場所: src/vanilla/utils/atomWithStorage.ts の withStorageValidator(`{...unknownStorage, getItem}`)
- 内容: class のインスタンス(メソッドが prototype にある)を包むと、setItem、removeItem、subscribe が消える。set は TypeError になるが、atom の値は先に変わっているので、ストレージとずれる。タブ間の同期は黙って止まる。
- 種類(書き手の申告): バグ

### B-23 atomWithStorage の値とストレージがずれる(書き込みの失敗と順序)
- 場所: utilities_storage.mdx「Parameters」「Notes with AsyncStorage」/ atomWithStorage.ts の write(`set(baseAtom)` の後で setItem)
- 内容: setItem が例外を投げても(QuotaExceeded、BigInt など)、atom の値はすでに変わっていて、ストレージとずれたままになる。非同期の setItem の完了の順が入れ替わると、ストレージには古い値が残る。
- 種類(書き手の申告): 文書が決めていない

### B-24 文書の細かい誤りと抜け
- 場所: (内容の中に書かれている)
- 内容: (a) core_atom.mdx の write-only atom の例は、「or」と書いてある 2 つの set を両方実行するので、割引が 2 回かかる(10 → 6、動かした)。(b) family.mdx の TypeScript のコメントは v2 より前の 2 引数の型。(c) split.mdx の簡略化したシグネチャの戻り値が、直後の dispatch の説明と合わない。(d) 範囲の 4 本は frontmatter が `published: false` なのに、ほかの文書から参照されている。(e) core_store.mdx の getDefaultStore の節は、SSR でリクエストの間に store が共有される危険に触れていない(guides/nextjs.mdx には書かれている)。
- 種類(書き手の申告): その他(文書の誤り) / 文書が決めていない

### B-25 store の異常系(listener の例外、読み取り専用 atom への set、sub の中での同期通知)が文書にない
- 場所: spec/core_store.mdx。実装は internals.ts の flushCallbacks(L612-617 の AggregateError)など。
- 内容: listener や onMount の例外は、値の変更を終えた後に store.set や store.sub から AggregateError としてまとめて投げられる。読み取り専用 atom に store.set すると `TypeError: atom.write is not a function`。onMount の中で setAtom すると、listener が sub の呼び出し中に同期で呼ばれる。いずれも文書に書かれていない。
- 種類(書き手の申告): 文書が決めていない

### B-26 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-27 JSON で表せない値(undefined、NaN)を保存すると、再読み込みで別の値になる
- 場所: atomWithStorage.ts の createJSONStorage の setItem と getItem。文書は storage.mdx。
- 内容: undefined を set すると文字列 "undefined" が保存され、再マウントすると initialValue に戻る。NaN は null になる。文書の注意は「JSON.parse is not type safe」だけ。
- 種類(書き手の申告): 文書が決めていない

### B-28 options.signal を await の後で初めて読むと、置き換えられた計算でも signal が aborted にならない
- 場所: internals.ts の readAtomState(controller は options.signal を初めて読んだときに作られる。abort ハンドラーは `() => controller?.abort()` で、置き換えの時点で controller がなければ何もしない。その後に作られた controller は誰も abort しない)。core_atom.mdx「options.signal」。atomWithDefault と atomWithRefresh も同じ。
- 内容: await の後で signal を読むと、計算がすでに置き換えられていても `aborted=false` のまま。fetch は中断されず、文書どおりに `signal.aborted` を確かめても検出できない。引数で分割代入すれば正しく abort される。文書はこの違いを書いていない。
- 種類(書き手の申告): バグ

### B-29 派生 atom の依存の深さが 1000〜1500 段ほどで、get と sub が RangeError になる
- 場所: internals.ts の readAtomState と mountAtom(再帰で実装)。
- 内容: 深い連鎖で stack overflow になる。エラーはキャッシュされず、毎回同期で投げられる。文書に記述はない。
- 種類(書き手の申告): 文書が決めていない

### B-30 atomFamily に areEqual を渡すと、取得のたびに線形探索になり、全体では二乗で遅くなる
- 場所: jotai-family の src/atomFamily.ts の createAtom(`for (const [key, value] of atoms)`)。文書は utilities_family.mdx(deepEqual を勧める)。
- 内容: param が 16000 件で約 7.8 秒(既定では 5.7ms)。文書は「メモリリーク」の注意だけ。
- 種類(書き手の申告): 文書が決めていない

### B-31 localStorage.clear()(key が null の storage イベント)を無視する
- 場所: createJSONStorage の subscriber(`e.key === key`)
- 内容: 別のタブで clear されても、古い値のままになる。
- 種類(書き手の申告): 文書が決めていない

### B-32 atomWithObservable が "@@observable" による相互運用を認識しない
- 場所: atomWithObservable.ts の `getSymbolObservable() ?? 'undefined'`。utilities_async.mdx。
- 内容: Symbol.observable がない環境では rxjs や Redux は '@@observable' を相互運用のキーに使う。jotai はこれを見ずに `subscribe(observer)` を直接呼ぶので、Redux 風の object では失敗する。
- 種類(書き手の申告): 文書と実装の違い

### B-33 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-34 atomWithObservable を未マウントで読むと subscription が解除されない(資源リーク)
- 場所: src/vanilla/utils/atomWithObservable.ts の observableResultAtom の read(read の中で `start()` する。解除は onMount の戻り値か unstable_timeout だけ)。文書は spec/utilities_async.mdx「atomWithObservable」。
- 内容: store.get だけで使うと、Observable への subscribe が解除されない。getObservable が依存する atom が変わるたびに新しい subscribe が作られ、古いものも残る。interval であればプロセスは終了しない。マウントしている場合は正しく解除される(101 件 subscribe して 101 件 unsubscribe)。
- 種類(書き手の申告): バグ / 文書が決めていない

### B-35 非同期のストレージの getItem が決まらないと、atom はずっと pending になる
- 場所: utilities_storage.mdx「Notes with AsyncStorage」
- 内容: 出口は利用者の set だけ。suspend している画面からは set できないことがある。
- 種類(書き手の申告): 文書が決めていない

### B-36 atomFamily の remove と setShouldRemove が使用中の atom も消す。getParams は 1 回しか回せない。listener の例外が呼び出し元に漏れる
- 場所: jotai-family の atomFamily.ts。文書は family.mdx「setShouldRemove」「getParams」。
- 内容: (a) 購読中の atom を shouldRemove が消すと、次の family(1) は新しい atom を返し、状態は初期値に戻る(古い atom は 42)。(b) getParams は Map.keys() のイテレーターなので、2 回目の反復は空になる。(c) unstable_listen の listener が例外を投げると、family(x) が例外になり、atom はキャッシュされたまま残り、他の listener には CREATE が届かない。
- 種類(書き手の申告): 文書が決めていない

### B-37 Async forever の atom を、React の外や write の中で await すると、set しても決まらない
- 場所: guides_async.mdx「Async forever」、guides_using-store-outside-react.mdx
- 内容: hooks の経路は continuable promise で set に追いつくが、store.get や write の中の get が返すのは元の Promise なので、set しても決まらない。出口がない。
- 種類(書き手の申告): 文書が決めていない

### B-38 family.mdx の 2 つ目の例は、param に "constructor" や "toString" を渡すと、継承したメンバーを todo として返す
- 場所: spec/utilities_family.mdx「Examples」の `atom((get) => get(todosAtom)[name], …)`。
- 内容: 外部から受け取った名前を param にすると、存在しない todo のはずなのに関数が返る。prototype の汚染は起きない(書き手が確認)。例は Object.hasOwn か Map を使うべき。
- 種類(書き手の申告): その他(文書の例の不備)

### B-39 store.sub の listener は、非同期 atom の Promise が解決しても呼ばれない。文書はこれを決めていない
- 場所: spec/core_store.mdx、guides_using-store-outside-react.mdx。internals.ts。
- 内容: React の外で async atom を sub しても解決は通知されない。listener の中の store.get も Promise を返す。
- 種類(書き手の申告): 文書が決めていない

### B-40 getOnInit は atom を作るときに 1 回だけ読み、その値をすべての store が共有する
- 場所: utilities_storage.mdx「Parameters」(getOnInit の「on initialization」)/ atomWithStorage.ts の `atom(getOnInit ? storage.getItem(...) : initialValue)`
- 内容: 「initialization」が atom を作るときか、store ごとの初期化かを文書は決めていない。作った後にストレージが変わっても、新しい store は mount するまで古い値を返す。store.get だけの経路(React の外)では古いまま。オブジェクトは store の間で同じ参照になり、async のストレージでは同じ Promise を共有する((別の指摘) につながる)。
- 種類(書き手の申告): 文書が決めていない

### B-41 splitAtom の keyExtractor が重複した key を返すと、別の要素を読み書きする
- 場所: utilities_split.mdx「Key Extractor」/ splitAtom.ts の getMapping(`keyList.indexOf(key)`)
- 内容: 文書は「key が一意のときだけ使う」と書くが、一意でないときに何が起きるかは決めていない。実装では、2 番目の要素の atom が 1 番目の要素を読み、書き込みも 1 番目の要素に入る。保存されている配列(別のタブ)が 1 つあるだけで起き、書き換えた結果は保存される。
- 種類(書き手の申告): 文書が決めていない

### B-42 splitAtom で削除した要素の atom を読むと、値が偽のときだけ例外になる
- 場所: splitAtom.ts の read(`if (prevItem) return prevItem`)
- 内容: 古い値を返すかどうかを、値が truthy かどうかで決めている。
- 種類(書き手の申告): バグ

### B-43 resettable.mdx のリンク切れと、古い型シグネチャ
- 場所: spec/utilities_resettable.mdx の L18 `use-reset-atom.mdx`、L20 `reset.mdx`(alldocs/utilities にない)。L20、41、42、79 の「Resettable atoms」は自分自身を指している。atomWithReset の型 `WritableAtom<Value, SetStateAction<Value> | typeof RESET>` と useResetAtom の型 `WritableAtom<Value, typeof RESET>` は、v2 以降の 3 引数の形と合わない。
- 内容: (場所のとおり)
- 種類(書き手の申告): 文書と実装の違い

### B-44 atomWithLazy の makeInitial が一度でも例外を投げると、その store では永久にエラーのままになる
- 場所: src/vanilla/utils/atomWithLazy.ts と、internals.ts の readAtomState。文書は utilities_lazy.mdx。
- 内容: 一時的な失敗でも、その store では二度と makeInitial が呼ばれず、get も sub も同じ例外を投げ続ける。回復するには set するしかない。(別の指摘) と同じ型の問題。
- 種類(書き手の申告): バグ / 文書が決めていない

### B-45 atomWithStorage や atomWithReset に関数の initialValue を渡すと、read として扱われる
- 場所: atomWithStorage.ts と atomWithReset.ts(内部の `atom(initialValue)` で、関数は read と見なされる)
- 内容: atomWithStorage では保存値を読まない(read-only な atom の onMount は呼ばれない)。set は `atom.write is not a function`、atomWithReset の set は `atom not writable`。文書はこの場合を決めていない。
- 種類(書き手の申告): 文書が決めていない

### B-46 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-47 atomWithObservable の unstable_timeout で購読が解かれると、読んだ Promise が決まらない
- 場所: atomWithObservable.ts の start() と unsubscribe
- 内容: mount せずに読み、値が出る前に timeout が来ると、購読は解かれるが、pending の Promise はそのまま残る。
- 種類(書き手の申告): 文書が決めていない

### B-48 atomWithObservable が値を出さないと、Promise がいつまでも決まらない
- 場所: utilities_async.mdx「atomWithObservable」/ atomWithObservable.ts(complete は `() => {}`)
- 内容: initialValue がなく、値を出さずに complete した observable や、何も出さない observable では、読む側がずっと suspend したままになる。出口(reject、fallback)がない。
- 種類(書き手の申告): 文書が決めていない

### B-49 解決しない Promise を返す派生 atom が、依存先の保留集合 p に残り続ける(メモリリーク)
- 場所: src/vanilla/internals.ts の addPendingPromiseToDependency(L376-386。cleanup は promise の settle 時にしか走らない)と AtomState.p の TODO コメント(L36-41)。文書は spec/guides_async.mdx「Async forever」。
- 内容: 永久に pending の Promise を返す派生 atom は、依存先の `p` に入ったまま外れない。store が生きている間は GC されず、未マウントでも依存先が変わるたびに再計算される。文書は「Async forever」として `new Promise(() => {})` を勧めているが、このコストには触れていない。
- 種類(書き手の申告): バグ / 文書が決めていない

### B-50 atomWithRefresh に引数を渡すと、開発モードでは例外、本番では黙って無視される
- 場所: src/vanilla/utils/atomWithRefresh.ts L38-45。文書は resettable.mdx「atomWithRefresh」。
- 内容: write を渡さずに引数付きで set したとき、文書は振る舞いを決めていない。開発と本番で振る舞いが違う。
- 種類(書き手の申告): 文書が決めていない

### B-51 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-52 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-53 abort が Promise の参照で行われるため、変わっていない別の atom の signal まで abort される
- 場所: internals.ts の setAtomStateValueOrPromise(`abortPromise(prevValue)`)と abortHandlersMap(キーは Promise だけ)。文書は core_atom.mdx の options.signal。
- 内容: 2 つの atom が同じ Promise を返すとき、片方の依存先が変わると、もう片方の atom の signal も aborted になる。その atom は値も Promise も変わっていない。signal を fetch に渡していれば、その atom の通信が中断される。
- 種類(書き手の申告): バグ

### B-54 unstable_withStorageValidator がスプレッド構文で storage を写すため、クラスで書いた storage のメソッドが失われる
- 場所: atomWithStorage.ts の withStorageValidator(`{ ...unknownStorage, getItem }`)。
- 内容: プロトタイプにある setItem、removeItem、subscribe は写されない。クラスのインスタンスを渡すと set のたびに `storage.setItem is not a function` になる。例外の前に atom の値は変わっている。
- 種類(書き手の申告): バグ

### B-55 selectAtom の文書の「インラインで書くと無限ループになる」が、同期の値では再現しない
- 場所: spec/utilities_select.mdx「Hold stable references」の `useAtom(selectAtom(atom(0), (val) => val)) // So this will cause an infinite loop`。
- 内容: React 19 で動かすと、レンダリングは 1 回で終わった。「will」と断定しているのは不正確。本当に危ないのは (別の指摘) のような非同期の場合。
- 種類(書き手の申告): 文書と実装の違い

### B-56 unwrap は、すでに解決済みの Promise でも最初の読み取りで fallback を返す
- 場所: utilities_async.mdx の「While the promise is pending, it returns undefined or a configurable fallback」。実装は unwrap.ts。
- 内容: `atom(Promise.resolve(5))` を unwrap すると、最初は undefined が返り、次のマイクロタスクの後に 5 になる。文書の「pending の間」という書き方と違う。
- 種類(書き手の申告): 文書と実装の違い

### B-57 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-58 RESET を扱わない atom に RESET を set すると、symbol が値として入る
- 場所: atomWithLazy、splitAtom の要素の atom、普通の primitive atom
- 内容: (題のとおり)
- 種類(書き手の申告): その他(検査なし)

### B-59 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-60 splitAtom の更新が O(n²) で、大きな配列でページが止まる
- 場所: splitAtom.ts の getMapping(要素ごとに `prevMapping.keyList.indexOf(key)`)
- 内容: 配列が変わるたびに、要素ごとに前の key の一覧を線形に探す。10 万要素で 1 回の更新に 6 秒かかる。
- 種類(書き手の申告): バグ

### B-61 selectAtom と splitAtom が、一度エラーになると戻らない
- 場所: selectAtom.ts(`const prev = get(derivedAtom)`)、splitAtom.ts(`get(mappingAtom)`)。unwrap.ts には try/catch がある
- 内容: read の最初で自分自身を get するので、前の回のエラーを投げ直す。元の atom、selector、equalityFn、keyExtractor のどれかが一度でも投げると、その store の中では二度と値に戻らない。
- 種類(書き手の申告): バグ

### B-62 atomWithRefresh に write を渡すと、その write の中で自分を refresh できない
- 場所: src/vanilla/utils/atomWithRefresh.ts と internals.ts の writeAtomState の setter(`a === atom` で init がないと `atom not writable`)。resettable.mdx「atomWithRefresh」。
- 内容: write の中で `set(postsAtom)` と書くと `atom not writable` で失敗する。外部への書き込みは済んでいるのに refresh されない。ほかに refresh する方法もない。
- 種類(書き手の申告): 文書が決めていない(バグ寄り)

### B-63 非同期の storage の getItem が一度 reject すると、atom は reject されたままになり、文書の勧める updater も失敗する
- 場所: atomWithStorage.ts の onMount、storage.mdx「Notes with AsyncStorage」。
- 内容: 失敗からの回復の方法が書かれていない。
- 種類(書き手の申告): 文書が決めていない

### B-64 非同期の既定値を持つ atomWithDefault に updater を渡すと、prev が Promise になる
- 場所: atomWithDefault.ts の write、resettable.mdx。
- 内容: `set(d, p => p + 1)` の結果は `"[object Promise]1"`。storage の文書には「await してから更新する」という注意があるが、atomWithDefault の節にはない。
- 種類(書き手の申告): 文書が決めていない

### B-65 lazy.mdx のコード例が、存在しない lazyAtom を使っている
- 場所: spec/utilities_lazy.mdx「Using multiple stores」の `const colorAtom = lazyAtom(randomRGB)`。
- 内容: 正しくは atomWithLazy。例のとおりに書くと動かない。振る舞い自体(store ごとに 1 回だけ初期化)は確認した(呼び出し回数 1)。補足として、`atom.init` を読むたびに makeInitial が呼ばれる作り(`.init` を読むツールがあると余計に呼ばれる)。
- 種類(書き手の申告): その他(文書の誤り)

### B-66 unwrap に inline の fallback を渡すと、描画のループが止まらない
- 場所: utilities_async.mdx「unwrap」/ unwrap.ts の memo2(anAtom, fallback)
- 内容: render の中で `unwrap(a, () => 0)` と書くと、毎回新しい atom になり、ループが終わらない。文書の Usage にある `(prev) => prev ?? 0` を inline で書くと当てはまる。fallback を固定すべきことを、unwrap の節は書いていない。
- 種類(書き手の申告): 文書が決めていない

### B-67 置き換えられた古い非同期の計算が await の後で get すると、その依存がいまの atom に残る
- 場所: internals.ts の readAtomState の getter(`atomState.d.set(a, aState.n)` と、マウント中なら mountedMap への追加)。
- 内容: 依存先が変わって新しい計算が始まった後でも、古い(abort 済みの)計算が await の後に get(b) すると、b が依存として登録され、マウントされる(b の onMount が走る)。その後は b を変えるたびに atom が再計算される。
- 種類(書き手の申告): バグ

### B-68 selectAtom と splitAtom に非同期の atom を渡すと、黙って undefined になるか、分かりにくい例外になる
- 場所: selectAtom.ts、splitAtom.ts。utilities_select.mdx、utilities_split.mdx。
- 内容: selector は Promise を受け取るので `p => p.name` は undefined。splitAtom は `arr.forEach is not a function`。unwrap を挟む必要が書かれていない。
- 種類(書き手の申告): 文書が決めていない

### B-69 published:false の文書の効力と、unstable_ の API の約束が決まっていない
- 場所: guides_async.mdx、guides_using-store-outside-react.mdx、utilities_select.mdx、utilities_split.mdx の frontmatter。unstable_withStorageValidator と unstable_listen
- 内容: (題のとおり)
- 種類(書き手の申告): 文書が決めていない

### B-70 atomWithRefresh に引数を渡したとき、開発版と本番版で動きが違う
- 場所: atomWithRefresh.ts の write
- 内容: (題のとおり)
- 種類(書き手の申告): その他

### B-71 別タブの localStorage.clear()(key が null の storage イベント)が反映されない
- 場所: atomWithStorage.ts の既定の subscriber(`e.key === key`)。
- 内容: clear() による全削除は同期されず、atom は古い値のまま。文書は「cross-tab synchronization」とだけ書いている。
- 種類(書き手の申告): 文書が決めていない

### B-72 「read は読むたびに評価される」という文書と、実装のキャッシュが違う
- 場所: core_atom.mdx「Signatures」(`read`: a function that's evaluated whenever the atom is read)
- 内容: 依存が変わらなければ、read は 1 回しか呼ばれない。
- 種類(書き手の申告): 文書と実装の違い

### B-73 jotai/utils を import しただけで localStorage に触る。既定の storage のタブ間同期の有無が import の時点で決まる
- 場所: atomWithStorage.ts の `const defaultStorage = createJSONStorage()`。
- 内容: (a) localStorage を使えない環境では、atomWithStorage を使っていなくても、import しただけで console.warn が出る。(b) import の後に window が用意される環境では、getItem と setItem は動くのに、storage イベントの購読は黙って無効になる。
- 種類(書き手の申告): バグ / 文書が決めていない

### B-74 core_atom.mdx の記述の矛盾と古さ
- 場所: spec/core_atom.mdx。
- 内容: (a)「An atom config is an immutable object」と書く一方で、debugLabel や onMount をあとから代入する使い方を示している。(b) Signatures の read が `(get) => Value` のままで、第 2 引数の options(signal)が書かれていない。(c)「can't read unresolved async values in Jotai v1 API」という v1 の古い記述が残っている。(d) 引数なしの `atom()` の overload が書かれていない。(e) 関数を初期値として持つ primitive atom は作れないことが書かれていない。(f) read-only atom に onMount を付けても黙って無視される(確認済み: `read-only onMount called: false`)。
- 種類(書き手の申告): 文書どうしの矛盾 / 文書が決めていない

### B-75 mount しないで読んだ atomWithObservable の購読が解かれない
- 場所: atomWithObservable.ts(read の中で `start()`。解除は onUnmount と unstable_timeout だけ)
- 内容: store.get や write の中の get、useSetAtom だけの使い方では、購読が始まったまま解かれない。store を作るたびに増える。
- 種類(書き手の申告): 文書が決めていない

### B-76 createJSONStorage が文字列 storage の subscribe を this から外して呼ぶ
- 場所: src/vanilla/utils/atomWithStorage.ts の `subscriber = getStringStorage()?.subscribe`(メソッドを取り出して単独で呼ぶ)。
- 内容: getItem・setItem・removeItem はメソッドとして呼ばれるが、subscribe だけは this が undefined になる。クラスで書いた文字列 storage の subscribe は落ち、store.sub が AggregateError を投げる。文書は文字列 storage が subscribe を持てることにも触れていない。
- 種類(書き手の申告): バグ / 文書が決めていない

### B-77 atomFamily の既定の比較は文書では Object.is だが、実際は Map(SameValueZero)。areEqual があるとき shouldRemove に渡る param が一定しない
- 場所: spec/utilities_family.mdx「Usage」と「setShouldRemove」。実装は jotai-family/src/atomFamily.ts。
- 内容: (a) `family(0) === family(-0)` が true。(b) areEqual を使う場合、setShouldRemove の即時実行には保存済みの param が渡るが、取得時には要求された param が渡る。
- 種類(書き手の申告): 文書と実装の違い

### B-78 splitAtom のキーは === と indexOf で比べるため、NaN や、オブジェクトや配列の複合キーで壊れる
- 場所: splitAtom.ts の `keyList.indexOf(key)`。文書は split.mdx の Key Extractor。
- 内容: NaN をキーにすると、要素 atom は読みも書きも out of bounds。`x => [x.org, x.id]` のような複合キーにすると、どれか 1 つを編集しただけで全部の要素 atom が作り直され、古い atom に書くと例外。
- 種類(書き手の申告): 文書が決めていない

### B-79 atomWithObservable を未マウントのまま書くと値が古くなる。initialValue を渡しても Promise になる
- 場所: src/vanilla/utils/atomWithObservable.ts の write(`set(resultAtom, makePending()); start(); observable.next(data)`)。文書は spec/utilities_async.mdx の「Its value will be last value emitted」と「Initial value」の「will not suspend」。
- 内容: (a) BehaviorSubject を未マウントのまま `set(ab, 2)` すると、再 subscribe 時に同期で出る古い値 1 で pending の Promise が解決される。atom の値は 1 のまま。(b) initialValue を渡した atom でも、未マウントで書くと値が Promise に変わる。文書の「suspend しない」と、型 `WritableAtom<Data, …>` に反する。
- 種類(書き手の申告): 文書と実装の違い(バグ)

### B-80 非同期の storage で、書き込みの順序が保たれない。マウント時の読み込みが、書き込みの前の古い値で atom を上書きする
- 場所: atomWithStorage.ts の write(`nextValue.then(v => { set(baseAtom, v); setItem })`)と onMount(`setAtom(storage.getItem(...))`)。
- 内容: (a) `set(a, 遅いPromise)` の後に `set(a, 2)` を実行すると、後から解決した前者が勝ち、atom も storage も 1 になる。(b) 非同期の storage で set(42) を実行し、setItem が終わる前にマウントすると、onMount の getItem が古い値 1 を返し、atom は 1、storage は 42 と食い違う。(別の指摘) とは別の問題。
- 種類(書き手の申告): バグ

### B-81 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-82 atomFamily の既定の比較が Object.is ではない(+0 と -0)
- 場所: utilities_family.mdx「Usage」(defaults to Object.is)/ jotai-family dist/atomFamily.js(`Map.get` は SameValueZero)
- 内容: fam(0) と fam(-0) が同じ atom になる。fam(-0) の値は +0。
- 種類(書き手の申告): 文書と実装の違い

### B-83 同じ flush の中では、購読を解除した listener も呼ばれる
- 場所: internals.ts の flushCallbacks(呼ぶ前に listener を Set に写す)。
- 内容: L1 の中で L2 を unsubscribe しても、L2 はその回に呼ばれる。文書は購読の解除の意味を決めていない。
- 種類(書き手の申告): 文書が決めていない

### B-84 「inline の atom は無限ループになる」という文書の主張が、v3 の同期の atom では成り立たない
- 場所: utilities_select.mdx「Hold stable references」、alldocs/core/use-atom.mdx(46 行)
- 内容: `useAtom(selectAtom(atom(0),v=>v))` や `useAtom(atom(0))` は無限ループにならず、描画は 1 回。ループするのは async の atom だけ。文書の警告が実際より強すぎる。
- 種類(書き手の申告): 文書と実装の違い

### B-85 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-86 非同期の write の中で await の後に行う set はまとめて処理されず、途中の状態が通知される
- 場所: internals.ts の writeAtomState の setter。文書は core_atom.mdx の「you can set as many atoms as you want at the same time」と、guides_async の Async write atom。
- 内容: await の後で first と last を続けて set すると、派生 atom の listener は "Ann Smith" という途中の状態を受け取る。
- 種類(書き手の申告): 文書が決めていない

### B-87 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-88 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-89 atomWithStorage を未マウントのまま updater で書くと、保存済みのデータを初期値から計算した値で上書きする
- 場所: src/vanilla/utils/atomWithStorage.ts の write(`update(get(baseAtom))`。未マウントだと baseAtom は initialValue のまま)。文書は utilities_storage.mdx、guides_using-store-outside-react.mdx(React の外から `store.set(atom, prev => …)` を勧めている)。
- 内容: storage に count=5 や todos=[a,b] があっても、React の外での `store.set(a, c => c + 1)` や、useSetAtom しか使わないコンポーネントからの updater は、prev として initialValue を受け取る。その結果を storage に書くので、保存済みのデータが消える。
- 種類(書き手の申告): 文書が決めていない(バグ寄り)

### B-90 v3 移行ガイドが示す loadable の代わりは memo されず、render の中で使うと無限再レンダリングになる
- 場所: utilities_async.mdx の「loadable」から案内している alldocs/guides/migrating-to-v3.mdx#loadable(`unwrap(anAtom, () => LOADING)` を、呼ぶたびに新しい関数で作る)。
- 内容: v2 の loadable と違い、`loadable(a) !== loadable(a)`。v2 と同じつもりで `useAtomValue(loadable(a))` と書くと止まらなくなる。(別の指摘) と同じ原因だが、文書が自分で示しているコードで起きる。
- 種類(書き手の申告): 文書と実装の違い(文書の例の不備)

### B-91 atomWithReset と atomWithStorage に関数を初期値として渡すと壊れる
- 場所: atomWithReset.ts の `atom(initialValue, write)` と、atomWithStorage.ts の `atom(initialValue)`。文書は resettable.mdx「It works exactly the same way as primitive atom would」と storage.mdx。
- 内容: atomWithReset(fn) は、読むと fn(get) の結果を返し、RESET すると `atom not writable`。atomWithStorage(key, fn) は baseAtom が読み取り専用になり、storage を読まない。set すると `atom.write is not a function`。
- 種類(書き手の申告): 文書が決めていない(バグ寄り)

### B-92 値を 1 つも出さずに完了する Observable(EMPTY など)では、atom が永久に pending になる
- 場所: atomWithObservable.ts の `complete: () => {}`。
- 内容: Suspense がいつまでも解けない。文書にはこの場合の記述がない。
- 種類(書き手の申告): 文書が決めていない

### B-93 別の atom がある promise から離れると、その promise を作った atom の signal が abort される
- 場所: core_atom.mdx「options.signal」/ internals.ts の setAtomStateValueOrPromise → abortPromise、registerAbortHandler(promise を key にする)
- 内容: `atom(get => get(flag) ? get(asyncAtom) : 0)` で flag を false にする、または `atomWithDefault(get => get(asyncAtom))` を上書きすると、asyncAtom は計算し直されていないのに signal が abort される。fetch に signal を渡していると、asyncAtom は AbortError で reject したまま残り、計算し直しもされない。
- 種類(書き手の申告): 文書と実装の違い

### B-94 using-store-outside-react.mdx の「Jotai's state resides in React」が core の説明と矛盾する
- 場所: spec/guides_using-store-outside-react.mdx の冒頭と、spec/core_atom.mdx の「The atom value exists in a store」。
- 内容: 状態は store にあり、React の中にあるのではない。この文書の主題とも食い違っている。
- 種類(書き手の申告): 文書どうしの矛盾

### B-95 options.signal が同期の read と unmount では abort されない
- 場所: core_atom.mdx「options.signal」(Abort is triggered before new calculation)/ internals.ts(Promise のときだけ registerAbortHandler)
- 内容: 同期の read を計算し直しても、signal は abort されない。unmount したときも abort されない。
- 種類(書き手の申告): 文書と実装の違い

