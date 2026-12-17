# Spinel 2026.11.29 台帳の照合(L2、第 2 回の差分)

- 始めた時刻: 2026-12-17 11:55:57 UTC(`date -u`)
- 出力を書き出す直前の時刻: 12:06:25 UTC
- 報告の最後の時刻: 12:06:25 UTC(この直後に引き渡します)
- 使った時間は約 11 分です。持ち時間 25 分より短く終えました。

前の担当の判定は書き換えていません。下に載せたのは、これまで「見ていない」「読んだだけ」だった行のうち、今回判定を付けた 53 行と、足した X-08〜X-12 です。前の項目の重さは変えていません。

## 脆弱性らしきもの(criteria.md の「高」。公開の場ではなく持ち主に相談する扱いです)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 台帳の結果(差分)

(この表は同じフォルダの TSV に写しました。伏せた行は TSV の側で外しています)

## 足した行

(この表は同じフォルダの TSV に写しました。伏せた行は TSV の側で外しています)

## 指摘(findings)

### F-29 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-30 RBS で固定した引数に、実行時に違う型が入ると、黙って 0 として読み替える(I-30)
- 場所: README.md「RBS type signatures」(reinterpreted rather than widened)、alldocs/rbs-extract.md「Contradictions」
- 内容: 文書は「読み替える」とだけ書き、その結果を書いていません。
  - `#: (Integer) -> Integer` の `def inc(n) = n + 1` に、実行時に Array や String を渡すと、黙って 1(0+1)を返します。
  - 逆向きの (String) に Integer を渡すと TypeError に、(Float) に String を渡すと ArgumentError になり、向きによって動きが違います。
  - メモリの範囲外の読み書きは観測していません。
- 種類: 文書が決めていない
- 重さ: 中
- 再現:
  - プログラム: `class K; #: (Integer) -> Integer` を付けた `def inc(n) n + 1 end; end; v = ARGV.size > 0 ? [7, 8] : 5; p K.new.inc(v)`、引数は x
  - Spinel は 1 を出します。
  - 対照: 注記だけを外すと、Spinel も TypeError(no implicit conversion of Integer into Array)になります。CRuby も TypeError です(CRuby の実行は、String を渡す版で確かめました)。
- 確かめたか: 動かした

### F-31 spinel diff が、同じフォルダで 3 回続けて動かし、前の実行の状態を持ち越す(I-31)
- 場所: README.md Contributing(spinel diff)
- 内容: 動かす順は、CRuby、Spinel、Spinel の 2 回目です。ファイルを書くプログラムでは、CRuby と Spinel が別の状態から始まります。その結果、nondeterministic と誤って分類し、差分も誤って出します。README は、何回、どこで動かすかを書いていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現:
  - プログラム: cnt.txt を読んで 1 を足して書き、前の値を p する。
  - spinel diff は「nondeterministic」と出し、ruby の出力は 0、spinel の出力は 1 でした。終わった後の cnt.txt は 3 です。
- 確かめたか: 動かした

### F-32 $LOADED_FEATURES($")がいつも空(I-32)
- 場所: require.md の「require vs require_relative」(どの文書も $" について書いていない)
- 内容: require した後も $" は空の Array です。CRuby は読み込んだ機能を並べます。$" を見るコードは、黙って違う結果になります。
- 種類: 文書が決めていない
- 重さ: 中(criteria の「CRuby と違う値を黙って出す」に当てはめました。実際の影響は小さいと考えます)
- 再現:
  - プログラム: `require "json"; p $LOADED_FEATURES.size > 0; p $".grep(/json/).empty?`
  - CRuby は true と false、Spinel は false と true を出します。
  - 対照: `$".class` はどちらも Array で、違うのは中身だけです。
- 確かめたか: 動かした

### F-33 finalizer の例外を黙って捨てる(I-33)
- 場所: thread.md「A note on allocation-heavy threads」(finalizer はスイープで動く)
- 内容: ObjectSpace.define_finalizer の proc が例外を出しても、何も出しません。CRuby は「warning: Exception in finalizer」と出します。動く時機も違います(Spinel は GC の中、この例の CRuby は終了時)。
- 種類: 文書が決めていない
- 重さ: 低
- 再現:
  - プログラム: `ObjectSpace.define_finalizer(o, proc { puts "fin"; raise "x" })` の後に GC.start する。
  - CRuby は警告と例外の文を出し、end の後に fin を出します。Spinel は fin、end の順に出し、警告はありません。
- 確かめたか: 動かした

### F-34 Signal.trap("URG") が先取りの合図とぶつかる(I-34)
- 場所: thread.md「The execution model (Preemption)」75-76 行。lib/sp_sched.c 4848-4864(sigaction で上書きする)
- 内容: 次のどちらも、黙って起きます。
  - 最初の Thread より前に trap("URG") すると、利用者のハンドラは消えます。
  - 後に trap すると、利用者のハンドラが、監視スレッドの先取りの合図のたびに呼ばれます。
  - 文書は、先取りの合図が SIGURG であることだけを書いています。
  - ソケットの帯域外データの SIGURG(P-14)は試していません(未確認)。
- 種類: 文書が決めていない
- 重さ: 中(エラーが黙って消え、利用者のハンドラが勝手に呼ばれる)
- 再現:
  - 後に trap する場合: SPINEL_WORKERS=1 で、Thread を 1 つ join した後に `trap("URG"){hits+=1}` し、忙しいスレッドを 2 つ 0.5 秒動かす。CRuby は hits=0、Spinel は hits=17 です。
  - 前に trap する場合: trap した後に Thread を作り、自分に kill URG を送る。Spinel は hits>=1 が false です。
  - 対照 1: Thread を作らない(同じ kill)と true になります。
  - 対照 2: SPINEL_PREEMPT_SIGNAL=SIGUSR2 にすると true になります。
- 確かめたか: 動かした

### F-35 IO.select の待ち中に別スレッドが close すると、閉じた IO を「読める」として返す(I-35)
- 場所: thread.md Supported API(IO.select は fd か期限の早いほうで起きる)
- 内容: select の待ちは返りますが、IOError ではなく `[[#<IO:(closed)>], [], []]` を返します。同じ条件で read の待ちに入っているときは、CRuby と同じく IOError になります。
- 種類: 文書が決めていない
- 重さ: 中
- 再現:
  - プログラム: スレッドで `IO.select([r], nil, nil, 3)` し、主スレッドが 0.3 秒後に r.close する。
  - CRuby は IOError、Spinel は [[#<IO:(closed)>], [], []] です。
  - 対照: 先に close してから select すると、Spinel も IOError です(変えたのは close の時機だけです)。
- 確かめたか: 動かした

### F-36 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-37 spinel diff の時間切れが、孫プロセスを残す(I-37)
- 場所: README.md Contributing(--timeout SEC が各実行を区切る)
- 内容: 時間切れで子を止めても、プログラムが spawn した孫は止めません。ppid 1 のまま残ります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現:
  - プログラム: `spawn("sleep 47"); sleep 10` を `spinel diff --timeout 2` で動かす。
  - 終わった後に sleep 47 が 2 つ残っていました。
- 確かめたか: 動かした

## 人間への質問(questions)

- Q-14 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-15 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-16(I-30、F-18)RBS で固定した場所に、実行時に違う型の値が入ったとき、どうしますか。
  - 既定案: 読み替えた結果(Integer の場所なら 0 など)を rbs-extract.md に書き、-DSP_RBS_CHECK の使い方を README から案内する。
  - 別案: poly から固定した場所へ移す所で、型の検査をいつも行い TypeError にする。速さへの影響は未確認です。
- Q-17(I-34、P-13)利用者が先取りの合図(既定 SIGURG)を trap したとき、どうしますか。
  - 既定案: 実行時に警告して、SPINEL_PREEMPT_SIGNAL を変えるよう案内し、thread.md に書く。
  - 別案: 利用者のハンドラを先取りの合図と区別して呼ぶ。実現できるかは未確認です。
- Q-18(I-35)IO.select の待ち中に IO が閉じられたとき、CRuby と同じ IOError にしますか。
  - 既定案: IOError にそろえる。
- Q-19(I-32)$LOADED_FEATURES に、コンパイル時に解決した機能を入れますか。
  - 既定案: 解決したパスを入れる。
  - 別案: 「空」と limitations.md に書く。
- Q-20(I-31、I-37)spinel diff の各実行を、別の一時フォルダとプロセスグループで動かしますか。
  - 既定案: そうする。時間切れのときは、グループごと止める。
- Q-21(I-33)finalizer の例外を、CRuby と同じく警告として出しますか。
  - 既定案: stderr に警告を出す。

## まだ見ていない行(主なもの)

- F-01、F-02、W-35、P-24: ビルドとネットワーク。
- F-07: 実行が root なので、書き込めない場合を作れない。
- F-12、F-13: キャッシュの置き場所と --jobs。
- F-24: link-error のときの終了コード。
- W-24、W-25、P-10、P-11、C-26: FFI と名前の解決。
- P-14: 帯域外データ。
- S-46、S-47、S-48、V-03、V-08〜V-10、F-60、N-45、F-93、S-11: 32 ビットや別の CPU。
- F-87、P-18、P-19、F-89、V-27: GC とメモリの設定。
- N-07、N-19、N-32、N-37、F-79〜F-82、N-39、S-57、P-02、P-05〜P-09、P-16、P-21、F-49〜F-51、F-56、F-70、W-22、W-28、V-04。

## 開いたファイルの範囲

- 作業フォルダ d:\tmp\arms21\L2:
  - criteria.md
  - in\round1-added.tsv(全文)
  - in\round1-findings.md(1-29 行、381-398 行、653-720 行と見出しの grep)
  - in\round1-results.tsv と in\ledger-before-collation.tsv(awk で抜き出した行だけ)
  - spec\README.md(157-176 行、285-286 行、590-610 行の付近と grep)
  - spec\int-overflow.md(60-80 行)
  - spec\thread.md と spec\require.md(grep のみ)
  - alldocs\rbs-extract.md(66-110 行)
  - alldocs\inline-rbs.md(1-40 行と grep)
  - alldocs\limitations.md(grep のみ)
- 実装 d:\tmp\src21\spinel-2026.11.29(読み取りだけ):
  - lib\sp_core.c 645-700
  - lib\sp_gc.c 312-335、1100-1108
  - lib\sp_sched.c 2748-2762、2884-2888、4930-4940(ほかは grep のみ)
  - lib\spinel_rt.h(grep のみ。対象の一部を伏せた項目のため外しました)
  - src\analyze.c 57528-57538
  - tools\spin.rb 1385-1405
  - docs\spin.md 175-185
  - トップの一覧と tools\ の一覧
- コンテナ spinel21-L2:
  - spcmp、sprun、spmulti、spinel、spinel diff、spin new を使いました。
  - /work/r2 に試験用のファイルを作りました(コンテナの中だけです)。
  - 試験の後片付けで、コンテナの中の sleep プロセスを pkill しました。

## 起動時の文脈について

この依頼文の外に、手法やレビューのやり方を説明する文書は入っていませんでした。システムプロンプトにあったのは、ファイル検索の担当としての一般の指示(読み取りだけ)、ツールの説明、使えるスキルの名前と 1 行の説明の一覧(code-review、engineering:code-review など)だけです。スキルはどれも読み込んでおらず、使っていません。
