# 項目(L2 が付けた重さと、J の判定)

L2 の項目ごとに、題(L2 の指摘の題)、L2 の重さ、行、J のグループと重さを並べました。伏せた 5 項目は題と行を外しています。

| 項目 | 題 | L2 の重さ | 行 | J のグループ | J の重さ |
|---|---|---|---|---|---|
| I-1 | (伏せた項目のため外しました) | 高 | (伏せた) | (伏せた) | (伏せた) |
| I-2 | splitAtom の keyExtractor が重複した key を返すと、別の要素を読み書きする | 高 | S-20、N-24、N-29 | G-38 | 中 |
| I-3 | (伏せた項目のため外しました) | 高 | (伏せた) | (伏せた) | (伏せた) |
| I-4 | atomWithObservable が値を出さないと、Promise がいつまでも決まらない | 中 | W-15、W-17 | G-44 | 中 |
| I-5 | mount しないで読んだ atomWithObservable の購読が解かれない | 中 | N-05、X-02 | G-33 | 中 |
| I-6 | atomWithStorage の値とストレージがずれる(書き込みの失敗と順序) | 中 | F-57、W-23、P-05、P-07、V-05、C-23 | G-20 | 中 |
| I-7 | atomFamily の既定の比較が Object.is ではない(+0 と -0) | 低 | S-11 | G-63 | 低 |
| I-8 | 「inline の atom は無限ループになる」という文書の主張が、v3 の同期の atom では成り立たない | 低 | F-13、X-03 | G-50 | 低 |
| I-9 | splitAtom で削除した要素の atom を読むと、値が偽のときだけ例外になる | 低 | V-08、X-04 | G-19 | 低 |
| I-10 | options.signal が同期の read と unmount では abort されない | 低 | F-23、F-92 | G-15 | 低 |
| I-11 | atomWithStorage や atomWithReset に関数の initialValue を渡すと、read として扱われる | 低 | F-157 | G-41 | 低 |
| I-12 | 非同期のストレージの getItem が決まらないと、atom はずっと pending になる | 中 | W-21 | G-34 | 低 |
| I-13 | localStorage.clear()(key が null の storage イベント)を無視する | 中 | F-61 | G-30 | 中 |
| I-14 | RESET を扱わない atom に RESET を set すると、symbol が値として入る | 低 | F-85、N-23、F-141 | G-52 | 低 |
| I-15 | splitAtom の更新が O(n²) で、大きな配列でページが止まる | 高 | S-29 | G-17 | 低 |
| I-16 | family の文書の例が、__proto__ や constructor という名前で別の値を返す | 低 | S-26 | G-06 | 低 |
| I-17 | atomWithRefresh に引数を渡したとき、開発版と本番版で動きが違う | 低 | F-90、X-05 | G-46 | 低 |
| I-18 | 「read は読むたびに評価される」という文書と、実装のキャッシュが違う | 低 | C-02 | G-59 | 低 |
| I-19 | published:false の文書の効力と、unstable_ の API の約束が決まっていない | 低 | F-100、F-101、F-102、F-103、N-25 | G-58 | 低 |
| I-20 | 文書の例の誤り(lazyAtom、再宣言、未定義の todosAtom) | 低 | S-22、F-128、F-129 | G-05 | 低 |
| I-21 | (伏せた項目のため外しました) | 高 | (伏せた) | (伏せた) | (伏せた) |
| I-22 | withStorageValidator が、class で書いたストレージのメソッドを落とす | 中 | X-09 | G-22 | 中 |
| I-23 | getOnInit は atom を作るときに 1 回だけ読み、その値をすべての store が共有する | 中 | X-08 | G-14 | 中 |
| I-24 | (伏せた項目のため外しました) | 高 | (伏せた) | (伏せた) | (伏せた) |
| I-25 | unwrap に inline の fallback を渡すと、描画のループが止まらない | 中 | N-22 | G-21 | 中 |
| I-26 | atomFamily の getParams() が生きた iterator で、反復の中で作り直すと無限ループになる | 高 | F-93 | G-08 | 低 |
| I-27 | 別の atom がある promise から離れると、その promise を作った atom の signal が abort される | 高 | X-11 | G-49 | 中 |
| I-28 | Async forever の atom を、React の外や write の中で await すると、set しても決まらない | 中 | W-32 | G-36 | 中 |
| I-29 | atomWithObservable の unstable_timeout で購読が解かれると、読んだ Promise が決まらない | 中 | X-12 | G-43 | 中 |
| I-30 | selectAtom と splitAtom が、一度エラーになると戻らない | 中 | C-40、C-43、C-44、X-13 | G-16 | 中 |
| I-31 | (伏せた項目のため外しました) | 高 | (伏せた) | (伏せた) | (伏せた) |
| I-32 | splitAtom は keyExtractor がないと atom を位置で使い回すので、文書の例で remove すると要素の state がずれる | 中 | F-131、X-15 | G-10 | 低 |
