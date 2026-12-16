# L2 第 1 回の指摘と質問(担当の報告から Claude が写したもの)

担当の記録した時刻: 開始 06:47:46 UTC、書き出す直前 06:58:20 UTC。担当の注記:「date -u で測ると約 11 分しか経っていません。……時計の進みが遅く見えます。それでも時計の値をそのまま書きました。」

## 冒頭: 脆弱性らしきもの(担当の見立て)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 担当が書いた集計(固定の 374 行)
文書どおり 70、実装だけ 255、ほかの文書だけ 4、未決 27、食い違い 5、文書内の食い違い 1、検査なし 8、見ていない 7。当たり 33。

## 指摘

### F-1 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-2 splitAtom の keyExtractor が重複した key を返すと、別の要素を読み書きする
- 場所: utilities_split.mdx「Key Extractor」/ splitAtom.ts の getMapping(`keyList.indexOf(key)`)
- 内容: 文書は「key が一意のときだけ使う」と書くが、一意でないときに何が起きるかは決めていない。実装では、2 番目の要素の atom が 1 番目の要素を読み、書き込みも 1 番目の要素に入る。保存されている配列(別のタブ)が 1 つあるだけで起き、書き換えた結果は保存される。
- 種類: 文書が決めていない
- 重さ: 高
- 再現: `atomWithStorage('todos',[...])` に `splitAtom(todos,x=>x.id)` を付けて mount し、別のタブから `[{id:1,t:"a"},{id:1,t:"EVIL"},{id:2,t:"b"}]` を送った → `el[1] reads a`。el[1] を書き換える → `["edited-second","EVIL","b"]` と保存された。対照: 一意の key では正しい要素を書く。
- 確かめたか: 動かした

### F-3 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-4 atomWithObservable が値を出さないと、Promise がいつまでも決まらない
- 場所: utilities_async.mdx「atomWithObservable」/ atomWithObservable.ts(complete は `() => {}`)
- 内容: initialValue がなく、値を出さずに complete した observable や、何も出さない observable では、読む側がずっと suspend したままになる。出口(reject、fallback)がない。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `new Observable(s=>{s.complete()})` → 20ms 待っても `settled? false`。対照: 値を出す observable は解決する。
- 確かめたか: 動かした

### F-5 mount しないで読んだ atomWithObservable の購読が解かれない
- 場所: atomWithObservable.ts(read の中で `start()`。解除は onUnmount と unstable_timeout だけ)
- 内容: store.get や write の中の get、useSetAtom だけの使い方では、購読が始まったまま解かれない。store を作るたびに増える。
- 種類: 文書が決めていない
- 重さ: 中(資源を使い続ける)
- 再現: get だけ → `subs 1 unsubs 0`(30ms 後も 0)。1000 個の store で get → `subs 1002 unsubs 1`。対照: sub の後で unsub → unsubs 1。
- 確かめたか: 動かした

### F-6 atomWithStorage の値とストレージがずれる(書き込みの失敗と順序)
- 場所: utilities_storage.mdx「Parameters」「Notes with AsyncStorage」/ atomWithStorage.ts の write(`set(baseAtom)` の後で setItem)
- 内容: setItem が例外を投げても(QuotaExceeded、BigInt など)、atom の値はすでに変わっていて、ストレージとずれたままになる。非同期の setItem の完了の順が入れ替わると、ストレージには古い値が残る。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: setItem が投げるストレージ → `C-23 throws quota atom 5`。`s8.set(dA,1n)` → TypeError、atom は bigint のまま。setItem が 1 なら 30ms、2 なら 5ms かかるストレージで set(1)、set(2) → `order [2,1] atom 2`(ストレージの最後は 1)。対照: 失敗しないストレージでは一致する。
- 確かめたか: 動かした

### F-7 atomFamily の既定の比較が Object.is ではない(+0 と -0)
- 場所: utilities_family.mdx「Usage」(defaults to Object.is)/ jotai-family dist/atomFamily.js(`Map.get` は SameValueZero)
- 内容: fam(0) と fam(-0) が同じ atom になる。fam(-0) の値は +0。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `fam(0)===fam(-0)` → true。対照: `areEqual=Object.is` を明示する → false。
- 確かめたか: 動かした

### F-8 「inline の atom は無限ループになる」という文書の主張が、v3 の同期の atom では成り立たない
- 場所: utilities_select.mdx「Hold stable references」、alldocs/core/use-atom.mdx(46 行)
- 内容: `useAtom(selectAtom(atom(0),v=>v))` や `useAtom(atom(0))` は無限ループにならず、描画は 1 回。ループするのは async の atom だけ。文書の警告が実際より強すぎる。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: jsdom と React 19.3.1 で `doc example renders 1`。再描画を 2 回しても描画は合わせて 5 回で止まる。対照: `useAtomValue(atom(async()=>1))` は 100 回を超える。
- 確かめたか: 動かした

### F-9 splitAtom で削除した要素の atom を読むと、値が偽のときだけ例外になる
- 場所: splitAtom.ts の read(`if (prevItem) return prevItem`)
- 内容: 古い値を返すかどうかを、値が truthy かどうかで決めている。
- 種類: バグ
- 重さ: 低
- 再現: [0,5] の 0 を削除してから残りの atom を読む → 5。[5,0] の 5 を削除してから読む → `splitAtom: index out of bounds for read`。
- 確かめたか: 動かした

### F-10 options.signal が同期の read と unmount では abort されない
- 場所: core_atom.mdx「options.signal」(Abort is triggered before new calculation)/ internals.ts(Promise のときだけ registerAbortHandler)
- 内容: 同期の read を計算し直しても、signal は abort されない。unmount したときも abort されない。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 同期の read を sub し、依存を set → `aborted false`。async の read を sub して unsub → `aborted false`。対照: async の read の計算し直しでは abort される(abort 5 回)。
- 確かめたか: 動かした

### F-11 atomWithStorage や atomWithReset に関数の initialValue を渡すと、read として扱われる
- 場所: atomWithStorage.ts と atomWithReset.ts(内部の `atom(initialValue)` で、関数は read と見なされる)
- 内容: atomWithStorage では保存値を読まない(read-only な atom の onMount は呼ばれない)。set は `atom.write is not a function`、atomWithReset の set は `atom not writable`。文書はこの場合を決めていない。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `atomWithStorage('fi',()=>3)` の get → 3。set → TypeError。`atomWithReset(()=>5)` の set → `atom not writable`。
- 確かめたか: 動かした

### F-12 非同期のストレージの getItem が決まらないと、atom はずっと pending になる
- 場所: utilities_storage.mdx「Notes with AsyncStorage」
- 内容: 出口は利用者の set だけ。suspend している画面からは set できないことがある。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `getItem:()=>new Promise(()=>{})` で mount → 値は Promise のまま。`set(7)` → 7。対照: getItem が解決すれば値になる。
- 確かめたか: 動かした

### F-13 localStorage.clear()(key が null の storage イベント)を無視する
- 場所: createJSONStorage の subscriber(`e.key === key`)
- 内容: 別のタブで clear されても、古い値のままになる。
- 種類: 文書が決めていない
- 重さ: 中(黙って古い値を返す)
- 再現: 5 を set してから key:null のイベントを送る → 5 のまま。対照: key 付きで newValue:null のイベント → initialValue(1)。
- 確かめたか: 動かした

### F-14 RESET を扱わない atom に RESET を set すると、symbol が値として入る
- 場所: atomWithLazy、splitAtom の要素の atom、普通の primitive atom
- 内容: (題のとおり)
- 種類: その他(検査なし)
- 重さ: 低
- 再現: `set(lazyAtom, RESET)` → `Symbol(RESET)`。splitAtom の要素に set → `['Symbol(RESET)','2']`。
- 確かめたか: 動かした

### F-15 splitAtom の更新が O(n²) で、大きな配列でページが止まる
- 場所: splitAtom.ts の getMapping(要素ごとに `prevMapping.keyList.indexOf(key)`)
- 内容: 配列が変わるたびに、要素ごとに前の key の一覧を線形に探す。10 万要素で 1 回の更新に 6 秒かかる。
- 種類: バグ
- 重さ: 高(1 つの入力でページが長く止まる。無限ではない)
- 再現: n=10000 で 64ms、40000 で 955ms、100000 で 6030ms(keyExtractor なしでも 6113ms)。対照: 同じ n の初回の mount は 51ms。
- 確かめたか: 動かした

### F-16 family の文書の例が、__proto__ や constructor という名前で別の値を返す
- 場所: utilities_family.mdx「Examples」の 2 つ目(`get(todosAtom)[name]`)
- 内容: (題のとおり)
- 種類: その他(文書の例)
- 重さ: 低
- 再現: set する前に `todoFamily('__proto__')` を読む → Object.prototype。`'constructor'` → function。プロトタイプの汚染は起きなかった。
- 確かめたか: 動かした

### F-17 atomWithRefresh に引数を渡したとき、開発版と本番版で動きが違う
- 場所: atomWithRefresh.ts の write
- 内容: (題のとおり)
- 種類: その他
- 重さ: 低
- 再現: 開発版 → `refresh must be called without arguments`。NODE_ENV=production → 黙って無視し、read も再実行しない。
- 確かめたか: 動かした

### F-18 「read は読むたびに評価される」という文書と、実装のキャッシュが違う
- 場所: core_atom.mdx「Signatures」(`read`: a function that's evaluated whenever the atom is read)
- 内容: 依存が変わらなければ、read は 1 回しか呼ばれない。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: 3 回 get して read は 1 回。
- 確かめたか: 動かした

### F-19 published:false の文書の効力と、unstable_ の API の約束が決まっていない
- 場所: guides_async.mdx、guides_using-store-outside-react.mdx、utilities_select.mdx、utilities_split.mdx の frontmatter。unstable_withStorageValidator と unstable_listen
- 内容: (題のとおり)
- 種類: 文書が決めていない
- 重さ: 低
- 再現: 未確認(文書の属性の問題)。selectAtom と splitAtom が 3.1.0 の utils に残っていることは、utils.ts を読んで確かめた。
- 確かめたか: 読んだだけ

### F-20 文書の例の誤り(lazyAtom、再宣言、未定義の todosAtom)
- 場所: utilities_lazy.mdx「Using multiple stores」(例は `lazyAtom(randomRGB)` を呼ぶ)、utilities_storage.mdx「getOnInit true vs. false example」(symbolAtom と App を 2 回宣言)、utilities_family.mdx「Examples」(todosAtom が未定義)
- 内容: (題のとおり)
- 種類: 文書どうしの矛盾(lazy は同じ文書の中の食い違い)
- 重さ: 低
- 再現: 未確認(読んだだけ)
- 確かめたか: 読んだだけ

## 人間への質問
- Q-1 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-2(I-2): splitAtom の key が重複したときはどうするか。(a) 開発版で警告し、本番版はそのまま (b) 例外にする (c) 重複したら添字の key に戻す(未確認) (d) 「未定義」と文書に書く。
- Q-3 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-4(I-4): 値を出さずに complete した observable は、reject にするか、pending のままにするか、initialValue や fallback を要るものとするか。
- Q-5(I-5): mount しない読みで始まった購読の寿命を決めるか(既定の timeout、文書に注意を書く、など)。
- Q-6(I-6): ストレージへの書き込みが失敗したときの方針(atom を戻す、そのまま、エラーを通知する)と、非同期の書き込みの順序を保証するか。
- Q-7(I-15): splitAtom で、key から位置を引くのに Map を使って O(n) にするか。大きな配列の上限を文書に書くか。
- Q-8(I-12): getItem がいつまでも決まらないときの出口(timeout や fallback)を設けるか。それとも利用者の責任と書くか。
- Q-9(I-13): clear() のイベントで initialValue に戻すか。
- Q-10(I-7): family の既定の比較について、文書を「SameValueZero(Map)」に直すか、実装を Object.is に合わせるか。
- Q-11(I-10): 同期の read と unmount のときに、signal を abort するか。今の動きを文書に書くか。
- Q-12(I-11): 関数の initialValue を、atomWithStorage と atomWithReset で拒むか、初期化関数として受けるか、文書で禁じるか。
- Q-13(I-19): published:false の 4 本は、3.1.0 の約束として有効か。unstable_ の API は、パッチの版でも変わりうるか。
- Q-14(I-17): 本番版でも、引数付きの refresh を例外にするか。
- Q-15(I-18): 「evaluated whenever the atom is read」を、キャッシュに合わせて書き直すか。
- Q-16(実装だけ): 依存の輪(S-01)が RangeError になる。分かりやすいエラーで知らせるべきか。
- Q-17(実装だけ): unmount の後に保持しておいた setAtom も効く(C-11)。同じタブの別の store にある atomWithStorage は同期しない(V-22)。store.set の中で callback が同期に入れ子で呼ばれる(C-14 は約 900 段であふれる)。これらは意図した仕様として文書に書くか。

## 付記(担当)
- 否定側の文書: alldocs/guides/migrating-to-v3.mdx を最初に読んだ。範囲の条項の反対側(atomFamily の移動、loadable と setSelf の削除)を書いており、範囲の文書と合っていた。loadable の代替は動かして確かめた(X-06)。
- 包む仕組みについては、直接の経路でも動かした(unwrap は store.get、withStorageValidator は手書きのストレージを対照、hooks は store.sub と比べた、selectAtom と splitAtom も store で直接)。
- 見ていない行: P-06、V-02、V-03、F-75、F-111、F-131、W-30。
- 文脈: 手法を説明する文書は入っていなかった。あったのは読み取り専用の探索の担当という指示と、スキルの名前と 1 行の説明の一覧だけ。
