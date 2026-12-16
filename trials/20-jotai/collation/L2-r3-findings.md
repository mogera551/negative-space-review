# L2 第 3 回の指摘と質問(担当の報告から Claude が写したもの)

担当の記録した時刻: 開始 07:25:39 UTC、書き出す直前 07:29:21 UTC。担当の注記:「時計の進みが作業量に比べてかなり遅いです……時計の上では約 4 分ですが、実際には node のスクリプトを十数本動かしました。」

写すときの変更: 判定を変えた行のうち当たりでない行の「見逃した理由」の列に担当は「(当たりではない)」と書いていました。L2-r3-changes.tsv では空にしました。

## 冒頭: 脆弱性らしきもの(担当の見立て、新しいもの)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 指摘

### F-31 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-32 splitAtom は keyExtractor がないと atom を位置で使い回すので、文書の例で remove すると要素の state がずれる
- 場所: splitAtom.ts の `key = keyExtractor ? keyExtractor(item) : index`。utilities_split.mdx の「Key Extractor」(optional optimization と書いている)と「Example Usage」(TodoItem に key がない)。
- 内容: keyExtractor がないと要素の atom は添字に付く。atom を React の key にしても、remove の後は消した要素の React の state(入力中の下書きなど)が次の要素へ移る。文書は keyExtractor を性能のための任意の最適化と説明しているので、付けないと動きが変わることが読み取れない。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: 要素ごとに `useState("draft-of-"+t.task)` を持つ TodoItem で先頭の A を remove。key なし → `B/draft-of-A;C/draft-of-B;`。key=String(atom) → keys は `atom10,atom11,atom12` から `atom10,atom11`、結果は `B/draft-of-A;C/draft-of-B;`。対照(keyExtractor `t=>t.task` を足す) → `B/draft-of-B;C/draft-of-C;`
- 確かめたか: 動かした

## 前の回の指摘への補足
- F-23(I-23)の対照: getItem が g=1 を返す状態で atom を作り、その後ストレージを g=2 に変えた。getOnInit:true → mount 前の get は 1、mount 後は 2。getOnInit:false → mount 前 0、mount 後 2。対照(ストレージを 2 に変えてから atom を作る) → 新しい store の get は 2。原因は atom を作るときに 1 回だけ getItem を読むこと。withStorageValidator と getOnInit を組み合わせると検証は効く(不正なら 0、正しいなら 5)。
- F-4(I-4): W-15 を動かした。値を出さずに complete しても pending のまま。error なら reject(対照)。
- F-2(I-2): N-24 を動かした。insert で key が重複したときも同じ atom を共有して先頭を書き換える。
- 重さを変える項目はない。
- 第 2 回の F-30 は、第 2 回の再現にすでに対照(普通の派生 atom は戻る)がある。
- atomWithLazy は store ごとに初期化関数を呼ぶ(store1 は 1、store2 は 2、store1 をもう一度読むと 1。計 2 回)。文書どおりと見ており、行は足していない。

## 質問
- Q-28 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-29(I-32): splitAtom の keyExtractor は「最適化」か、要素を同一に保つための仕様か。(a) 文書を直し、要素ごとの state を持つなら keyExtractor が要ると書き、例に key と keyExtractor を足す。(b) keyExtractor がないときも要素の参照で atom を使い回す(未確認。プリミティブの重複で I-2 と同じ問題が起きうる)。
- Q-30(実装だけ、V-02): onMount の中の setAtom は、mount の前後に React の外から store.set した値を上書きする。これを意図した仕様として文書に書くか。

## 動かせなかった行
- 見ていないのまま: F-75(v2 の実装が手元にない)、P-06(アプリの終了を再現していない)、V-03(別タブとの同時書き込み)、F-111(jotai-scope がない)。
- 読んだだけのまま: F-16、F-33、F-35、F-55、N-21、C-25、F-96、F-132、S-22、F-100〜F-103、N-25、F-128、F-129(文書の効力か例の誤りに関する行で、動かす対象がない)。
- 「実装だけ・読んだだけ」の 117 行のうち、今回動かした行はない。

## 末尾(担当の申告)
- 開いたファイル: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 起動時の文脈: ファイル検索の担当(READ-ONLY)としての一般的な指示と、ツールやスキルの一覧(名前と短い説明)だけ。手法やレビューのやり方を説明する文書の本文は入っていなかった。
