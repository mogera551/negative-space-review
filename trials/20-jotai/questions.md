# 人間への質問(L2 が書いたもの)

L2 の 3 回の報告から写しました。AI は答えを埋めていません。決定はまだありません。伏せた項目に関わる質問は中身を外しています。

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
- Q-28 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-29(I-32): splitAtom の keyExtractor は「最適化」か、要素を同一に保つための仕様か。(a) 文書を直し、要素ごとの state を持つなら keyExtractor が要ると書き、例に key と keyExtractor を足す。(b) keyExtractor がないときも要素の参照で atom を使い回す(未確認。プリミティブの重複で I-2 と同じ問題が起きうる)。
- Q-30(実装だけ、V-02): onMount の中の setAtom は、mount の前後に React の外から store.set した値を上書きする。これを意図した仕様として文書に書くか。
