# L2 第 2 回の指摘と質問(担当の報告から Claude が写したもの)

担当の記録した時刻: 開始 07:05:51 UTC、書き出す直前 07:13:44 UTC。担当の注記:「時計で測ると約 8 分です。……時計の進みが実際の作業量より遅く見えます。」2 巡目で見つけたのは I-30。

## 冒頭: 脆弱性らしきもの(担当の見立て、新しいもの)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 新しい指摘

### F-21 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-22 withStorageValidator が、class で書いたストレージのメソッドを落とす
- 場所: src/vanilla/utils/atomWithStorage.ts の withStorageValidator(`{...unknownStorage, getItem}`)
- 内容: class のインスタンス(メソッドが prototype にある)を包むと、setItem、removeItem、subscribe が消える。set は TypeError になるが、atom の値は先に変わっているので、ストレージとずれる。タブ間の同期は黙って止まる。
- 種類: バグ
- 重さ: 中
- 再現: `class MemStore{getItem(k,i){..} setItem(k,v){..} removeItem(k){..} subscribe(k,cb){..}}` を `wsv(isNum)(ms)` で包む → `keys ['m','subs','getItem']`、`subs registered 0`、`set throws storage.setItem is not a function atom 7 storage 3`、`reset throws storage.removeItem is not a function`。対照として、包まなければ `set ok, storage 7`、`subs registered 1`。
- 確かめたか: 動かした

### F-23 getOnInit は atom を作るときに 1 回だけ読み、その値をすべての store が共有する
- 場所: utilities_storage.mdx「Parameters」(getOnInit の「on initialization」)/ atomWithStorage.ts の `atom(getOnInit ? storage.getItem(...) : initialValue)`
- 内容: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 種類: 文書が決めていない
- 重さ: 中(黙って古い値を返す)
- 再現: localStorage の g=1 で `atomWithStorage("g",0,undefined,{getOnInit:true})` を作り、g=2 に変えてから新しい store で get → 1。mount した後は 2。`sa.get(o)===sb.get(o)` → true。
- 確かめたか: 動かした

### F-24 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-25 unwrap に inline の fallback を渡すと、描画のループが止まらない
- 場所: utilities_async.mdx「unwrap」/ unwrap.ts の memo2(anAtom, fallback)
- 内容: render の中で `unwrap(a, () => 0)` と書くと、毎回新しい atom になり、ループが終わらない。文書の Usage にある `(prev) => prev ?? 0` を inline で書くと当てはまる。fallback を固定すべきことを、unwrap の節は書いていない。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `useAtomValue(unwrap(asyncA, ()=>0))` → 100ms で 318 回、500ms で 4584 回描画し、表示は `v=0` のまま。対照として、fallback を固定すると描画 2 回で `v=5`。
- 確かめたか: 動かした

### F-26 atomFamily の getParams() が生きた iterator で、反復の中で作り直すと無限ループになる
- 場所: utilities_family.mdx「myFamily.getParams()」/ jotai-family dist/atomFamily.js(`atoms.keys()`)
- 内容: 反復の中で `remove(p); family(p)` とすると、p が末尾に入り直すので、反復が終わらない。
- 種類: 文書が決めていない
- 重さ: 高(条件付き。止まるのはコードの書き方による)
- 再現: `for (const p of fam.getParams()){ fam.remove(p); fam(p) }` → 10 万回で打ち切るまで回った。対照として `Array.from(fam.getParams())` → 2 回で終わる。
- 確かめたか: 動かした

### F-27 別の atom がある promise から離れると、その promise を作った atom の signal が abort される
- 場所: core_atom.mdx「options.signal」/ internals.ts の setAtomStateValueOrPromise → abortPromise、registerAbortHandler(promise を key にする)
- 内容: `atom(get => get(flag) ? get(asyncAtom) : 0)` で flag を false にする、または `atomWithDefault(get => get(asyncAtom))` を上書きすると、asyncAtom は計算し直されていないのに signal が abort される。fetch に signal を渡していると、asyncAtom は AbortError で reject したまま残り、計算し直しもされない。
- 種類: 文書と実装の違い
- 重さ: 高(ある atom の操作で、別の atom の値がエラーに書き換わる)
- 再現: 両方を sub してから操作 → `default ... aborted: true value: rejected:AbortError read calls: 1`、`flag ... aborted: true rejected:AbortError`。対照として `atomWithDefault(async get => await get(asyncAtom))` → `aborted: false value: user-1`。
- 確かめたか: 動かした

### F-28 Async forever の atom を、React の外や write の中で await すると、set しても決まらない
- 場所: guides_async.mdx「Async forever」、guides_using-store-outside-react.mdx
- 内容: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 種類: 文書が決めていない
- 重さ: 中(出口がない)
- 再現: `fa=atom(new Promise(()=>{}))`、`w=atom(null, async get => await get(fa))`。`s.set(w)` の後で `s.set(fa,3)` → 10ms たっても pending。対照として、hooks で同じ atom を表示し、set すると値が出る。
- 確かめたか: 動かした

### F-29 atomWithObservable の unstable_timeout で購読が解かれると、読んだ Promise が決まらない
- 場所: atomWithObservable.ts の start() と unsubscribe
- 内容: mount せずに読み、値が出る前に timeout が来ると、購読は解かれるが、pending の Promise はそのまま残る。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: 50ms 後に値を出す Observable、`{unstable_timeout:10}` で store.get → 100ms 後も pending。対照として、timeout がなければ `resolved:1`。
- 確かめたか: 動かした

### F-30 selectAtom と splitAtom が、一度エラーになると戻らない
- 場所: selectAtom.ts(`const prev = get(derivedAtom)`)、splitAtom.ts(`get(mappingAtom)`)。unwrap.ts には try/catch がある
- 内容: read の最初で自分自身を get するので、前の回のエラーを投げ直す。元の atom、selector、equalityFn、keyExtractor のどれかが一度でも投げると、その store の中では二度と値に戻らない。
- 種類: バグ
- 重さ: 中(出口がない)
- 再現: base を投げる状態にしてから戻す → `selectAtom after recovery: still throws: boom | plain derived: 2`。splitAtom → `still throws: arr boom`。selector → `stuck: sel2`、equalityFn → `stuck: eq2`、keyExtractor → `stuck: key boom`。
- 確かめたか: 動かした

## 前の回の指摘への補足
- F-9(I-9): (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- F-6(I-6): P-07 を動かした。setItem が保存した後で reject すると、set の呼び出し側は reject を受ける。atom は 9、ストレージも 9。
- F-8(I-8): 同期の atom ではループしないが、unwrap に inline の fallback を渡すとループが止まらない(F-25)。
- F-10(I-10): signal は自分の計算し直しでは abort されないことがあり(F-10)、逆に別の atom の操作で abort されることがある(F-27)。
- F-3(I-3): (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 新しい質問
- Q-18 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-19(I-27): signal を abort するのは「その atom が計算し直すときだけ」に限るか。(a) atom ごとに登録する(未確認) (b) 今の動きを文書に書き、派生では await で包むよう案内する。
- Q-20(I-22): withStorageValidator は、class のインスタンスのストレージも受けるか。(a) メソッドを bind して写す(未確認) (b) プレーンなオブジェクトだけを受けると文書に書く。
- Q-21(I-23): getOnInit の「initialization」は、atom を作るときか、store ごとの最初の読み取りか(store ごとにした場合の影響は未確認)。
- Q-22 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-23(I-25): unwrap の fallback を固定する必要があることを文書に書くか。fallback を memo の key から外すか(影響は未確認)。
- Q-24(I-26): getParams() はスナップショットを返すか、生きた iterator を返すか。
- Q-25(I-28): React の外や write の中でも、Async forever の atom の待ちが set で解けるようにするか。
- Q-26(I-29): unstable_timeout で購読を解いたとき、pending の Promise を reject するか、pending のままにするか。
- Q-27(I-30): selectAtom と splitAtom も、unwrap と同じく前の回のエラーを無視して計算し直すか。

## 付記(担当)
-  (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
-  (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 文脈: 手法を説明する文書は入っていなかった。
