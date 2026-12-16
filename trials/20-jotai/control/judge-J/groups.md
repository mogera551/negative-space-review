# J の報告(担当の報告から Claude が写したもの)

担当の記録した時刻: 始め 07:35:48 UTC、終わり 07:41:04 UTC。担当の注記: 時計の上では約 5 分だが、実際に 20 回ほどコマンドを動かした。持ち時間は 60 分。判定は judgments.tsv(J-judgments.tsv)。

## 脆弱性らしきもの(J の報告の冒頭)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません) J は 4 グループを脆弱性らしきもの、3 グループを境界のものとしました。

## グループ(題 — B-番号 — 重さ)

- G-01 同じ listener での二重購読が 1 回の解除で両方外れる — B-01 — 中
- G-02 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- G-03 thenable の then が何度も呼ばれる — B-03 — 低
- G-04 splitAtom の move で位置が変わらなくても通知する — B-04 — 低
- G-05 文書の例の誤り(lazyAtom、symbolAtom と App の再宣言、未定義の todosAtom) — B-05, B-65 — 低
- G-06 family の例が継承したメンバーを返す — B-06, B-38 — 低
- G-07 primitive に set した reject の Promise が unhandled になる — B-07 — 低
- G-08 getParams が生きた iterator で、反復の中で作り直すと無限ループ — B-08 — 低
- G-09 atomWithObservable を未マウントで読むと値が最初の値のまま — B-09 — 中
- G-10 keyExtractor がないと splitAtom の atom が添字に付く — B-10 — 低
- G-11 split.mdx の小さな不整合 — B-11 — 低
- G-12 文書が勧める async updater を続けて呼ぶと更新が失われる — B-12 — 中
- G-13 write の途中で例外が出ても、それまでの set は確定する — B-13 — 低
- G-14 getOnInit が atom の定義時に 1 回だけ読む — B-14, B-40 — 中
- G-15 options.signal の abort の時機と条件が文書と違う — B-15, B-95 — 低
- G-16 selectAtom と splitAtom が、一度エラーになると回復しない — B-16, B-61 — 中
- G-17 splitAtom が二乗で遅い — B-17, B-60 — 低
- G-18 atomTree.remove の添字の誤り — B-18 — 中
- G-19 削除した要素の古い値を truthy かどうかで判定している — B-19, B-42 — 低
- G-20 atomWithStorage が set の後で setItem する(失敗や完了の順で値とずれる) — B-20, B-23 — 中
- G-21 unwrap にインラインの fallback を渡すと描画が止まらない — B-21, B-66 — 中
- G-22 withStorageValidator のスプレッドで prototype のメソッドが落ちる — B-22, B-54 — 中
- G-23 文書の細かい誤り(or、シグネチャ、published など) — B-24 — 低
- G-24 store の異常系が文書にない — B-25 — 低
- G-25 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- G-26 JSON で表せない値を保存すると別の値になる — B-27 — 低
- G-27 signal を初めて読むのが遅いと abort されない — B-28 — 中
- G-28 依存が深いとスタックがあふれる — B-29 — 低
- G-29 areEqual があると取得のたびに線形探索 — B-30 — 低
- G-30 storage の clear イベントを無視する — B-31, B-71 — 中
- G-31 "@@observable" による相互運用を認識しない — B-32 — 低
- G-32 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- G-33 未マウントで読んだ observable の購読が解かれない — B-34, B-75 — 中
- G-34 非同期の getItem が決まらないと pending のまま — B-35 — 低
- G-35 atomFamily の remove、getParams、listener の雑多な問題 — B-36 — 低
- G-36 Async forever の Promise が、React の外では set の後も決まらない — B-37 — 中
- G-37 async atom が解決しても sub に通知が来ない — B-39 — 低
- G-38 splitAtom の key が重複すると別の要素を読み書きする — B-41 — 中
- G-39 resettable.mdx のリンク切れと古い型 — B-43 — 低
- G-40 atomWithLazy の初期化エラーがキャッシュされて戻らない — B-44 — 中
- G-41 関数の initialValue が read として扱われる — B-45, B-91 — 低
- G-42 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- G-43 unstable_timeout の後、Promise が決まらない — B-47 — 中
- G-44 値を出さない Observable で永久に pending — B-48, B-92 — 中
- G-45 pending の dependents 集合と、未マウントでの再計算 — B-49 — 低
- G-46 atomWithRefresh に引数を渡したとき、開発版と本番版で動きが違う — B-50, B-70 — 低
- G-47 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- G-48 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- G-49 abort を Promise の参照で行うため、変わっていない atom も abort される — B-53, B-93 — 中
- G-50 「inline の atom は無限ループ」という警告が v3 では言い過ぎ — B-55, B-84 — 低
- G-51 unwrap が解決済みの Promise でも最初に fallback を返す — B-56 — 低
- G-52 RESET を扱わない atom に RESET が値として入る — B-58 — 低
- G-53 atomWithRefresh の write の中で自分を refresh できない — B-62 — 低
- G-54 非同期 storage の reject から回復する方法が書かれていない — B-63 — 低
- G-55 非同期の既定値を持つ atomWithDefault の updater で prev が Promise になる — B-64 — 低
- G-56 置き換えられた古い計算の依存が残る — B-67 — 低
- G-57 async atom を select や split に渡すと失敗する — B-68 — 低
- G-58 published:false と unstable_ の約束が決まっていない — B-69 — 低
- G-59 「read は読むたびに評価される」という文書の表現 — B-72 — 低
- G-60 import の時点で既定の storage の有無が決まる — B-73 — 低
- G-61 core_atom.mdx の古さと抜け — B-74 — 低
- G-62 文字列 storage の subscribe を this から外して呼ぶ — B-76 — 低
- G-63 atomFamily の比較が SameValueZero で、shouldRemove に渡る param も一定しない — B-77, B-82 — 低
- G-64 NaN や複合 key で splitAtom が壊れる — B-78 — 低
- G-65 atomWithObservable を未マウントで書くと値が古くなる、initialValue があっても Promise になる — B-79 — 中
- G-66 非同期 storage で書き込みの順とマウント時の読み込みが競合する — B-80 — 中
- G-67 解除した listener が同じ flush の中で呼ばれる — B-83 — 低
- G-68 非同期の write の途中の状態が通知される — B-86 — 低
- G-69 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- G-70 未マウントの updater が保存済みのデータを上書きする — B-89 — 中
- G-71 移行ガイドの loadable が memo されず、描画が止まらない — B-90 — 中
- G-72 using-store-outside-react.mdx の「state resides in React」が core と矛盾する — B-94 — 低

## 確かめに使ったコードの要点(担当の申告)
- vanilla: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- storage: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- splitAtom: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- family: getParams の反復中の remove と再作成、atomTree の remove 後の getSubTree、undefined キー、0 と -0、areEqual で 8000 件。
- observable: rxjs の Subject、BehaviorSubject、EMPTY、subscribe と unsubscribe を数える Observable、"@@observable" だけを持つ object。
- React: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 末尾(担当の申告)
- 開いたファイル: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 起動時の文脈: 読み取り専用の探索の指示、スキルの一覧(名前と説明)、MCP サーバーの説明。レビューの手法を説明する文書の本文や見出しはなかった。スキルは使っていない。
