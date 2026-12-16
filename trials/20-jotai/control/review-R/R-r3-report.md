# R 第 3 回の報告(担当の報告から Claude が写したもの)

- 開始: 07:25:39 UTC、出力を書き出す直前: 07:31:57 UTC。担当の注記: 経過は約 6 分で、持ち時間の 33 分は使い切っていない。前の 2 回で触れていなかった所(jotai-family の atomTree、未処理の reject、遅れて読む signal、atomWithRefresh の write、Observable の相互運用、文書の例)を一巡し、二巡目として unwrap を write の中で初めて読む場合、Observable のエラーからの回復、ESM と CJS の RESET を調べて止めた。

## 冒頭: 脆弱性らしきもの(今回の分、担当の見立て)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 新しい指摘

### F-54 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-55 primitive atom に reject する Promise を set すると、未マウントなら未処理の reject になる(派生 atom では起きない)
- 場所: internals.ts の setAtomStateValueOrPromise(primitive への set では then を付けない)。readAtomState は read の結果に `then(settle, settle)` を付ける。guides_async.mdx「Async sometimes」、guides_using-store-outside-react.mdx。
- 内容: `store.set(prim, fetchPromise)` の Promise が reject すると、誰も購読していない場合は unhandledRejection になり、Node では既定でプロセスが落ちる。派生 atom の reject やマウント中なら落ちない。扱いが一貫せず、文書にもない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `s.set(p, Promise.reject(new Error("rej-primitive")))` と `s.get(atom(async()=>{throw …}))`。出力: `UNHANDLED: Error: rej-primitive` だけ。`s.sub(p,…)` してから set すると `survived`。
- 確かめたか: 動かした

### F-56 options.signal を await の後で初めて読むと、置き換えられた計算でも signal が aborted にならない
- 場所: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 内容: await の後で signal を読むと、計算がすでに置き換えられていても `aborted=false` のまま。fetch は中断されず、文書どおりに `signal.aborted` を確かめても検出できない。引数で分割代入すれば正しく abort される。文書はこの違いを書いていない。
- 種類: バグ
- 重さ: 中
- 再現: マウントした状態で id を 1 から 2 に変え、計算 1 が signal を読む前に置き換えた。出力: `computation 1 signal.aborted=false | computation 2 signal.aborted=false`。分割代入: `eager: computation 1 aborted=true | computation 2 aborted=false`
- 確かめたか: 動かした

### F-57 atomWithRefresh に write を渡すと、その write の中で自分を refresh できない
- 場所: src/vanilla/utils/atomWithRefresh.ts と internals.ts の writeAtomState の setter(`a === atom` で init がないと `atom not writable`)。resettable.mdx「atomWithRefresh」。
- 内容: write の中で `set(postsAtom)` と書くと `atom not writable` で失敗する。外部への書き込みは済んでいるのに refresh されない。ほかに refresh する方法もない。
- 種類: 文書が決めていない(バグ寄り)
- 重さ: 低
- 再現: 出力 `write+self refresh threw: atom not writable | value: [ 'a' ] server: [ 'a', 'b' ] fetches: 1`
- 確かめたか: 動かした

### F-58 jotai-family の atomTree.remove が空の部分木を消さず(メモリリーク)、別のキーの部分木を消す
- 場所: jotai-family/src/atomTree.ts L70 `parentNode.children!.delete(path[i]!)`(dist も同じ)。正しくは `path[i - 1]`。spec/utilities_family.mdx の末尾、jotai-family の README の atomTree の節。
- 内容: 最初の反復の `path[i]` は常に undefined なので、空になったノードは親から外れない。作成と削除を繰り返すと中間のノードが際限なく残る。undefined をキーに持つ兄弟の部分木があると、関係のない remove でそれが消え、次の取得で別の atom が作られる(状態が初期値に戻る)。
- 種類: バグ
- 重さ: 中
- 再現: `tree(["users",i,"profile"]); tree.remove(["users",i,"profile"])` を 1 万回。出力: `children left under users after 10000 create+remove: 10000`。`t2([undefined]); t2(["k"]); t2.remove(["k"])` の後: `[undefined] subtree still exists after remove(["k"])? false new atom? true`
- 確かめたか: 動かした

### F-59 atomWithObservable が "@@observable" による相互運用を認識しない
- 場所: atomWithObservable.ts の `getSymbolObservable() ?? 'undefined'`。utilities_async.mdx。
- 内容: Symbol.observable がない環境では rxjs や Redux は '@@observable' を相互運用のキーに使う。jotai はこれを見ずに `subscribe(observer)` を直接呼ぶので、Redux 風の object では失敗する。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 出力 `rxjs from() interop works: 1`、`jotai threw: Expected the listener to be a function`
- 確かめたか: 動かした

### F-60 store.sub の listener は、非同期 atom の Promise が解決しても呼ばれない。文書はこれを決めていない
- 場所: spec/core_store.mdx、guides_using-store-outside-react.mdx。internals.ts。
- 内容: React の外で async atom を sub しても解決は通知されない。listener の中の store.get も Promise を返す。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 解決の後 `T2 after resolve calls: []`、依存先を set した後 `[ 'as', 'dd' ]`
- 確かめたか: 動かした

### F-61 write が途中で例外を投げても、それより前の set は確定し、listener にも通知される
- 場所: internals.ts の storeSet。core_atom.mdx「you can set as many atoms as you want at the same time」。
- 内容: 複数の atom を一度に更新する write は、まとめて成功か失敗かが保証されない。文書は触れていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: amt=80 で `threw limit` / `from: 20 to: 0 listener: [ 'from=20' ]`
- 確かめたか: 動かした

### F-62 selectAtom と splitAtom に非同期の atom を渡すと、黙って undefined になるか、分かりにくい例外になる
- 場所: selectAtom.ts、splitAtom.ts。utilities_select.mdx、utilities_split.mdx。
- 内容: selector は Promise を受け取るので `p => p.name` は undefined。splitAtom は `arr.forEach is not a function`。unwrap を挟む必要が書かれていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `selectAtom on async: undefined`、`splitAtom async threw: arr.forEach is not a function`
- 確かめたか: 動かした

### F-63 family.mdx の 2 つ目の例は、param に "constructor" や "toString" を渡すと、継承したメンバーを todo として返す
- 場所: spec/utilities_family.mdx「Examples」の `atom((get) => get(todosAtom)[name], …)`。
- 内容: 外部から受け取った名前を param にすると、存在しない todo のはずなのに関数が返る。prototype の汚染は起きない(担当が確認)。例は Object.hasOwn か Map を使うべき。
- 種類: その他(文書の例の不備)
- 重さ: 低
- 再現: `constructor: function | toString: function | missing: undefined`、`own keys: [ 'a', '__proto__' ] proto polluted? undefined`
- 確かめたか: 動かした

## 前の指摘への補足
- F-16: (d) として、signal を遅れて読むと abort されない問題を F-56 に分けた。F-16 の重さ(低)は変えない。
- F-52: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 重さの変更はない。

## 観点の記録

### V-02 非同期 atom と abort(options.signal)(補足)
- 見た所: core_atom.mdx の options.signal。internals.ts の readAtomState。
- 動かしたこと: signal を await の後で初めて読む場合と、分割代入する場合を比べた。
- 問題がなかった所: 分割代入すれば、置き換えられた計算は abort される。
- 出た指摘: F-56

### V-05 atomWithObservable(補足)
- 見た所: atomWithObservable.ts の全体。
- 動かしたこと: 最初の subscribe でエラー、次から値を出す Observable で再マウント。'@@observable' の相互運用。
- 問題がなかった所: アンマウントで解除され、再マウントで subscribe し直してエラーから回復する(`after remount: val ok2`)。
- 出た指摘: F-59

### V-06 atomWithStorage と createJSONStorage(補足)
- 見た所: storage.mdx の Parameters、createJSONStorage、Server-side rendering、React-Native。atomWithStorage.ts の全体。
- 動かしたこと: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 問題がなかった所: storage イベントの newValue が null なら initialValue に戻る、壊れた JSON なら initialValue(コードで確認)。Next.js の sessionStorage の例は、サーバーでは購読を作らずクライアントでは購読する(コードで確認)。
- 出た指摘: F-54

### V-08 atomFamily(補足)
- 見た所: family.mdx の Examples と Migration。jotai-family の package.json と index。
- 動かしたこと: 2 つ目の例に "constructor"、"toString"、"__proto__" を渡した。
- 問題がなかった所: prototype の汚染は起きない。atomTree が export されている。
- 出た指摘: F-63

### V-12 resettable(補足)
- 見た所: atomWithRefresh.ts、atomWithReset.ts、atomWithDefault.ts、constants.ts、useResetAtom.ts。
- 動かしたこと: atomWithRefresh の write の中での自分の refresh。ESM と CJS の RESET。
- 問題がなかった所: ESM と CJS で RESET が同じ symbol で、CJS の RESET でもリセットされる。
- 出た指摘: F-57

### V-16 store の通知と、まとめて処理する範囲(補足)
- 見た所: internals.ts の storeSet、storeSub、writeAtomState。core_store.mdx、core_atom.mdx。
- 動かしたこと: 非同期 atom の解決と listener、途中で例外を投げる write、write の中で unwrap の atom を初めて読む場合。古い unsubscribe を再購読の後に呼ぶ場合(読んで確認)。
- 問題がなかった所: write の中で unwrap を初めて読んでも途中の状態は通知されない(`[ 'Ann Lee' ]`)。read の中で unwrap を初めて読んでも警告は出ない。古い unsubscribe は新しい購読を外さない。
- 出た指摘: F-60、F-61

### V-19 ユーティリティのエラーからの回復(補足)
- 見た所: atomWithObservable.ts、selectAtom.ts、splitAtom.ts。
- 動かしたこと: Observable のエラーの後の再マウント。非同期の元 atom。
- 問題がなかった所: Observable はアンマウントと再マウントで回復する。
- 出た指摘: F-62

### V-20 jotai-family の atomTree
- 見た所: family.mdx の末尾、jotai-family の README の atomTree の節、src/atomTree.ts、dist/atomTree.js。
- 動かしたこと: 子を削除した後の親の atom、作成と削除の繰り返しで残るノード数、undefined のキーを持つ兄弟、引数の配列を変更した場合。
- 問題がなかった所: 同じパスで同じ atom を返す。子を削除しても親の atom は残る(ただし F-58 の誤りでたまたまそうなっている)。
- 出た指摘: F-58

### V-21 未処理の reject とプロセスの停止
- 見た所: internals.ts の setAtomStateValueOrPromise、readAtomState、addPendingPromiseToDependency。atomWithStorage.ts の getOnInit。guides_async.mdx の「Async sometimes」。
- 動かしたこと: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 問題がなかった所: 派生 atom の reject と、マウント中の primitive の reject では落ちない。
- 出た指摘: F-54、F-55

### V-22 文書のコード例をそのまま動かす(続き)
- 見た所: utilities_async.mdx の unwrap の Usage、utilities_lazy.mdx、utilities_family.mdx の Examples、core_atom.mdx の onMount と signal の例。
- 動かしたこと: unwrap の例をマウントと未マウントで。atomWithLazy で関数を初期値にした。
- 問題がなかった所: unwrap の例はコメントのとおり(`init undefined 0` → `resolved 0 0` → `pending after set undefined 0` → `final 1 1`)。atomWithLazy は関数の値も保持できる。
- 出た指摘: F-63
- 参考(指摘にしていない): jotai/vanilla は `INTERNAL_overrideCreateStore` を公開しており、どの module からでもすべての createStore を差し替えられる。core_store.mdx に記述はない。INTERNAL_ という名前なので指摘にしなかった。

## 末尾(担当の申告)
- 終了時刻: 07:31:57 UTC
- 開いたファイル: round1/round2 の報告、spec/ の core_store、core_atom、guides_using-store-outside-react、guides_async、utilities_async、utilities_select、utilities_storage(1〜200 行)、utilities_resettable(85〜207 行)、utilities_family、utilities_lazy、utilities_split(1〜60 行)。実装の src/vanilla/ の atom.ts、store.ts、internals.ts(一部)、vanilla.ts、utils.ts、utils/ の selectAtom、unwrap、atomWithDefault、atomWithRefresh、atomWithReset、atomWithStorage、atomWithObservable、atomWithLazy、splitAtom、constants、src/react/useAtomValue.ts、useAtomValueRaw.ts(一部)、useResetAtom.ts。jotai-family の dist/atomFamily.js、dist/atomTree.js、src/atomTree.ts(grep)、package.json、README.md(atomTree の節)。alldocs は grep 1 回。禁止の場所、git の履歴、ウェブ、メモリーのツールは使っていない。
- 起動時の文脈: 手法やレビューのやり方を説明する文書は入っていなかった。読み取り専用のファイル探索の担当としての一般的な指示と、skill の名前と 1 行の説明の一覧だけ。
