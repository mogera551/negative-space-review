# Spinel 2026.11.29 レビュー 第 2 回(差分だけ: F-29〜F-42、V-16〜V-25、前の観点への補足)

- 始めた時刻: 2026-12-17 11:56:34 UTC(`date -u`)
- 出力を書き出す直前の時刻: 12:13:58 UTC
- 終わった時刻: 12:14:01 UTC(使った時間は約 17.5 分で、持ち時間 35 分の半分ほどです。一巡した後に二巡目として、Marshal、JSON、深い入れ子などを足して見ました(一部は伏せた項目のため外しました)。)
- 前の指摘(F-01〜F-28)の重さは、どれも変えていません。(この文の残りは、伏せた項目のため外しました)

## 冒頭: 脆弱性らしきもの(今回の分)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 指摘(findings)

### F-29 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-30 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-31 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-32 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-33 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-34 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-35 --no-bigint でも、String#unpack の Q と J が Bignum を返し、bigint の実行時コードがリンクされる
- 場所: spec/int-overflow.md「No Bignum at all」(Bignum を作らない、no `sp_bigint_*` symbol)と、「The width is the target's」(unpack の Q と q は、収まらなければ Bignum にする)。
- 内容: --no-bigint の下で、`"18446744073709551615".to_i` は RangeError になります。一方、`("\xff"*8).unpack1("Q")` は 18446744073709551615(Integer、Bignum)を返し、例外になりません。このバイナリには sp_bigint の記号が 12 個あります。F-11(定数の経路)とは別の、実行時の経路です。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `--no-bigint` でビルドして動かしました。`v = s.unpack1("Q"); p v, v.class` は 18446744073709551615 と Integer、`p s.unpack("Q")` は [18446744073709551615]、`nm | grep -c sp_bigint` は 12 です。オプションなしの場合は、CRuby と同じ値でした。
- 確かめたか: 動かした

### F-36 README の「値型だけのプログラムは GC の実行時を含まない」が、実装と違う
- 場所: spec/README.md「Memory」(「Programs using only value types emit no GC runtime at all」)と、「Optimizations」の「Value-type promotion ... eliminating GC overhead entirely」。実装は src/main.c 657〜667 行の `runtime_archive`。nogc の実行時は、`--gc=none` のとき(`SPINEL_GC_NONE` の印)にしか選ばれません。
- 内容: 値型だけのプログラムでも、`sp_gc_alloc`、`sp_gc_collect` などがリンクされます。生成される C にも `SP_GC_ROOT`、`sp_gc_mark_globals_hook`、`sp_gc_alloc` が出ます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `class V; attr_reader :a; def initialize(a); @a = a; end; end; exit(V.new(3).a)` を確かめました(`sp_V_new` は値を返す形で、値型になっている)。バイナリの `nm | grep -c " [Tt] sp_gc"` は 38、`-S` の C に GC への参照が 9 行ありました。5 フィールドの値型の例でも同じでした(161)。
- 確かめたか: 動かした

### F-37 RBS で固定したスロットに実行時に合わない値が来たとき、attr とメソッドの引数で振る舞いが違う
- 場所: spec/README.md「RBS type signatures」(「a value that only turns out wrong at run time ... is reinterpreted rather than widened」)。alldocs/inline-rbs.md(--rbs と同じ固定の規則)。F-21 の補足でもあります。
- 内容: インラインの RBS で次のようになります。README は「読み替え」とだけ書いていて、違いに触れていません。
  - メソッドの引数の固定 `#: (Integer, Integer) -> Integer`: --rbs と同じく、黙って読み替えます("x" は 0、2.5 は 2)。
  - `attr_reader :n #: Integer` と `attr_reader :s #: String`: 合わない値で TypeError になります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: クラスの中で `#: (Integer, Integer) -> Integer` の `self.add` に、poly の "x" と 2.5 を渡しました。CRuby は TypeError と 4.5、Spinel は 1 と 4 です。attr の版では、CRuby が "x"、2.9、:sym をそのまま返し、Spinel は `TypeError: wrong argument type String (expected Integer)` などを出します。
- 確かめたか: 動かした

### F-38 Thread#name= が String 以外を受け付ける
- 場所: spec/thread.md「Supported API」の `#name` / `#name=` の行(「a string or nil」)。
- 内容: CRuby は String と nil 以外を TypeError にします。Spinel は 5 や :sym を受け付け、`name` がそれをそのまま返します。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `t = Thread.current; t.name = 5; p t.name`。CRuby は TypeError、Spinel は 5 です。`:sym` も、CRuby が TypeError、Spinel が :sym です。
- 確かめたか: 動かした

### F-39 $LOADED_FEATURES がいつも空
- 場所: spec/require.md「require vs require_relative」は $LOAD_PATH にだけ触れ、$LOADED_FEATURES(`$"`)には触れていません。
- 内容: require や require_relative の後も空のままです。`$LOADED_FEATURES.grep(...)` で読み込み済みかを調べるプログラムは、CRuby と違う結果になります。require_relative の戻り値(true / false)、`__FILE__`、`__dir__`、`$0 == __FILE__`、循環した require_relative は、CRuby と同じでした。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `require_relative "lib/a"` などの後で `p $LOADED_FEATURES.grep(/lib\/(a|b)/).size` を動かすと、CRuby が 2、Spinel が 0 です。`require "set"` の後の `$LOADED_FEATURES.any? { \|f\| f.include?("set") }` は、CRuby が true、Spinel が false です。
- 確かめたか: 動かした

### F-40 Marshal.load が、壊れたデータや形式の違うデータを黙って受け入れる
- 場所: lib/sp_marshal.c(`;` は 589〜592 行で、範囲外の添字を "" にする。`sp_mar_rstr` は足りない分を読み飛ばす)。README「Types」は Marshal(dump/load)を対応すると書いています。
- 内容: CRuby が ArgumentError / TypeError にする入力から、値を作って返します。範囲の外を読むことや、異常な終了は見つかりませんでした。
- 種類: バグ
- 重さ: 低
- 再現: 16 個の入力を比べました。食い違ったのは次の 7 個です。

  | 入力 | CRuby | Spinel |
  |---|---|---|
  | `"\x04\x08["`(切れた配列) | ArgumentError | [] |
  | `"\x04\x08:\x7fab"`(長さが足りない Symbol) | ArgumentError | :ab |
  | `"\x04\x08;\x7f"`(ない Symbol への参照) | ArgumentError | :"" |
  | `"\x04\x08@\x7f"`(ないオブジェクトへの参照) | ArgumentError | nil |
  | `"\x04\x08l+\x7f\x01\x00"`(切れた Bignum) | ArgumentError | 1 |
  | `"\x04\x08f\x7f1.5"`(長さが合わない Float) | ArgumentError | 1.5 |
  | `"\x04\x09i\x06"`(版 4.9) | TypeError | 1 |

- 確かめたか: 動かした

### F-41 require.md の「Timeout は main スレッドではまだ使えない」が実際と合わない
- 場所: spec/require.md「Pre-installed packages」の `timeout` の行(「`Timeout.timeout` interrupts through `Thread#raise`, so not on the main thread yet」)。
- 内容: main スレッドでも、`sleep` を含むブロックと、`while true` で回り続けるブロックの両方が、CRuby と同じく Timeout::Error になりました。(この文は、伏せた項目のため外しました)文書の制限の書き方は、実際と合っていません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: main で `Timeout.timeout(0.1) { sleep 2 }` は `[:main_timeout, "execution expired"]` を返しました。`y = 0; Timeout.timeout(0.2) { while true; y += 1; y = 0 if y > 9; end; :x }` は :main_while_timeout になりました。
- 確かめたか: 動かした

### F-42 深く入れ子にした配列の inspect が、深さの 2 乗の時間かかる
- 場所: Array#inspect(実装の場所は確かめていません)。README「Inspect / p」。
- 内容: CRuby は、20 万段の入れ子で、すぐに SystemStackError を出します。Spinel は最後まで描きますが、時間が深さの 2 乗で増えます。入力で深さが決まる構造では、長く止まります。20 万段では、inspect の後のプログラムが 15 秒の打ち切りに間に合いませんでした。
- 種類: その他
- 重さ: 低
- 再現: `n.times { a = [a] }; a.inspect` の時間は、n=25000 で 0.27 秒、50000 で 1.14 秒、100000 で 5.15 秒でした。n=200000 では "inspect secs<5: false" を出した後、124 で打ち切られました。CRuby は SystemStackError をすぐに出します。
- 確かめたか: 動かした

## 観点の記録(今回の分)

### V-16 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### V-17 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### V-18 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### V-19 --no-bigint と「The width is the target's」の節(64 ビットで確かめられる部分)
- 見た所: spec/int-overflow.md「The width is the target's」「No Bignum at all」。
- 動かしたこと:
  - `unpack` / `unpack1` を Q、q、J、Q> で試しました。`pack("Q")` も試しました。
  - `Integer#size`、`bit_length`(-2**63 と 2**63-1)を試しました。
  - poly に入れた Bignum を試しました。
  - --no-bigint の下で、unpack と to_i を試し、nm で bigint の記号を数えました。32 ビットのターゲットは、コンテナにヘッダがないので試していません(前回と同じ)。
- 問題がなかった所:
  - unpack の Q と J は、64 ビットで収まらない値を CRuby と同じ Bignum で返しました。q は -1 でした。
  - size は 8、bit_length は 63 で、CRuby と同じでした。
  - --no-bigint の下で、定数の `2**64-1` は行番号付きで拒まれました。`"18446744073709551615".to_i` は RangeError でした。
- 出た指摘: F-35

### V-20 README の、リンクと実行時に関する主張(スレッドの実行時は別のアーカイブ、値型のときの GC)
- 見た所: spec/README.md「Threads」(「The threaded runtime is a separate archive linked only when a program actually uses Thread」)、「Memory」、「Optimizations」。実装は src/main.c 640〜668 行。
- 動かしたこと: Thread を使わないプログラム、使うプログラム、値型だけのプログラムを 2 つ、ビルドしました。nm で sp_sched、pthread_create、sp_gc の記号を数えました。/opt/spinel/lib の .a の一覧も見ました。
- 問題がなかった所: Thread を使わないプログラムは、sp_sched と pthread_create を含みませんでした(0 個)。使うプログラムだけが含みました(22 個)。これは文書どおりです。
- 出た指摘: F-36

### V-21 インラインの RBS
- 見た所: spec/README.md「RBS type signatures」の後半、alldocs/inline-rbs.md(冒頭の例、「Where an annotation attaches」)。
- 動かしたこと:
  - トップレベルの def とクラスの中の def に、先頭の `#:` を付けました。endless def にも付けました。
  - `attr_reader ... #: T` を試しました。
  - 合わない値を実行時に渡しました。
- 問題がなかった所: トップレベルの def への注釈は、「not applied」の警告を出して無視されました。inline-rbs.md の「Methods must belong to a static class or module」と合っています。
- 出た指摘: F-37

### V-22 外から来るデータの読み込み(Marshal.load、JSON.parse)
- 見た所: README「Types」(Marshal)、spec/require.md の json の行。実装は lib/sp_marshal.c 576〜600 行と `sp_mar_rstr`。
- 動かしたこと:
  - Marshal.load に、壊れた入力 16 種と、長さに 2**31-1 を書いた Symbol(1 個と 10 個)を渡しました。
  - JSON.parse に、20 万段の配列(既定、`max_nesting: false`)と 1000 段のハッシュを渡しました。
- 問題がなかった所:
  - 巨大な長さの Symbol は、すぐに返り、メモリも使い切りませんでした。
  - 負の長さと巨大な配列の長さは、ArgumentError になりました。
  - JSON の入れ子は、NestingError と SystemStackError を CRuby と同じ文面で出しました。
- 出た指摘: F-40

### V-23 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### V-24 require の細部(戻り値、`__FILE__`、循環、$LOADED_FEATURES、同梱の timeout)
- 見た所: spec/require.md「require vs require_relative」「Pre-installed packages」「Providing your own feature」。
- 動かしたこと:
  - spmulti で、require_relative を 3 通りの書き方で 2 回ずつ呼びました。
  - メソッドの中で遅れて require_relative しました。
  - 互いに require_relative し合う 2 ファイルを試しました。
  - `__FILE__`、`__dir__`、`$0 == __FILE__`、`defined?` を試しました。
  - `Timeout.timeout` を、main とスレッド、sleep と CPU のループで試しました。
- 問題がなかった所: 次は CRuby と同じでした。
  - 戻り値(true、false、false)
  - 読み込む順序と、循環での `defined?(A)` が nil になること
  - `__FILE__`、`__dir__`、`$0` の判定
  - メソッドの中で遅れて行う require_relative
- 出た指摘: F-39, F-41

### V-25 深い入れ子の構造(inspect、==、hash、Marshal.dump、スレッドの中)
- 見た所: README「Inspect / p」、spec/thread.md「A green thread's C stack is fixed」。
- 動かしたこと: 2.5 万、5 万、10 万、20 万段の入れ子の配列について、inspect の時間を測りました。== も測りました。
- 問題がなかった所: 落ちたり、範囲の外を読み書きしたりはしませんでした。`a == a.dup` はすぐに終わりました。
- 出た指摘: F-42

## 前の観点への補足

### V-1 補足
- 動かしたこと: b=2**63-1 と m=-2**63 を実行時の引数で渡し、33 種を比べました。`lcm`、`ceildiv(-1)`、`remainder(-1)`、`% -1`、`div(-1)`、`fdiv`、`digits`、`pow(b, mod)`、`2**-1`、`abs2`、`sum`(Integer と Float)、`inject(:+)`、`minmax`、`to_s(2)`、ビット演算、`~`、`clamp`、`succ`、`next`、`pred`、`times.sum`、`each_with_index`、Hash の `sum`、単項 `-`、`abs`、`Integer("0x8000…")`、`divmod`、`Rational` です。
- 問題がなかった所: 範囲を超える結果は、すべて RangeError になりました。範囲内の結果(`remainder`、`% -1`、`fdiv`、`2**-1`、`minmax`、`~m` など)は、CRuby と同じ値でした。`m.ceildiv(-1)` の文面は "integer overflow in -@" で、内部の演算名が出ます。指摘にはしていません。
- 出た指摘: なし(追加分)

### V-5 補足
- 動かしたこと:
  - poly の受け手(Float と Integer が混ざった配列、ハッシュの値)に、`round(-1)`、`floor(-1)`、`ceil(-1)`、`truncate(-1)`、`round`、`round(1)`、`round(-1, half: :even)`、`round(half: :down)` を当てました。
  - Integer の受け手の `round(-1, half: :even / :down / :up / nil)` を試しました。
  - 変数の桁数 0 に `half:` を付けました。
- 問題がなかった所: 値と class が、すべて CRuby と同じでした。
- 出た指摘: なし(追加分)

### V-8 補足
- 動かしたこと: 次の振る舞いを比べました。
  - `Thread.list` の数と中身
  - `join(0.05)` が nil を返すこと、`join(1)` が自分を返すこと
  - ブロックなしの `Thread.new`
  - `raise(ArgumentError, "boom")`
  - `exit` と `terminate` の後の value と status
  - `key?` を Symbol と String で、`Thread.current["x"]`
  - kill の後の status と alive?
  - splat の引数
  - `name=` に String 以外を渡す
- 問題がなかった所: `name=` 以外は CRuby と同じでした。report_on_exception の文面は、状態が "aborting"(CRuby は "run")で、backtrace の行がありません。stderr の書式だけの違いなので、指摘にはしていません。Fiber のストレージ(`Fiber[:k]`)は、Fiber.new とスレッドの作成のときに写され、子での書き込みが親に漏れないことが、CRuby と同じでした。
- 出た指摘: F-38

### V-14 補足
- 見た所と出た指摘は、V-21 と F-37 に書きました。README の「--rbs は spinel_rbs_extract を走らせる」と、「chained helper binaries を使わない」の関係は、/opt/spinel に spinel_rbs_extract と librbs.a があることだけを確かめました。深くは見ていません。

### V-15 補足 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 開いたファイルの範囲

- d:\tmp\arms21\R\in\round1-report.md(全文)
- d:\tmp\arms21\R\spec\: int-overflow.md(17〜151 行)、thread.md(83〜334 行)、require.md(1〜130 行、143〜241 行)、README.md(93〜177 行、252〜399 行)。見出しは grep で一覧にしました。
- d:\tmp\arms21\R\alldocs\: ファイルの一覧、inline-rbs.md(5〜30 行、140〜160 行と grep)、LOADED_FEATURES の grep(見つからず)
- d:\tmp\src21\spinel-2026.11.29\(読み取りだけ):
  - lib/: sp_sched.c(2748〜2785 行、2884〜2888 行、3834〜3850 行、4850〜4860 行)、sp_fiber.c(840〜850 行)、sp_alloc.c(111〜128 行)、sp_gc.c(grep)、sp_array.c(1167〜1181 行と grep)、spinel_rt.h(10159〜10170 行)、sp_cold.c(1865〜1890 行)、sp_marshal.c(576〜600 行と `sp_mar_rstr`)、sp_bigint.c(4108〜4118 行と grep)、mruby_shim.h(44〜66 行)
  - src/: codegen_stmt.c(14656〜14720 行と grep)、codegen_iter.c(4255〜4275 行、7808〜7816 行、7890〜7905 行、8000〜8030 行、8225〜8250 行)、codegen_call_kernel.c(1255〜1300 行)、codegen_call.c(4858〜4872 行)、codegen_call_recv.c(3875〜3890 行)、main.c(560〜572 行、640〜668 行)、そのほかは grep だけ
- コンテナ spinel21-R の中: /opt/spinel と /opt/spinel/lib の一覧。前の担当が作った /tmp/rv の下に、試験用の .rb、.c とバイナリを足しました(for1.rb、nb.rb、nt.rb、vt.rb、vt2.rb、th.rb、lp.rb、lp2.rb とそのバイナリ)。手元にはファイルを作っていません。ただし、背景で走らせたコマンドの出力を、ツールが一時フォルダ((ツールの一時フォルダの出力ファイル))に書き、私はそれを読みました。
- 私が動かした ruby のプロセスが 1 つ、SIGTERM で止まらなかったので、そのプロセス(コンテナの中の pid 7636)だけを kill -9 しました。
- git の履歴、ウェブ、ほかの担当のフォルダとコンテナ、メモリーのツールは使っていません。サブエージェントも使っていません。

## 起動時の文脈に、手法やレビューのやり方を説明する文書があったか

起動時の文脈(システムプロンプト)は、Claude Code の汎用のファイル探索のエージェント(「file search specialist」、読み取りだけの約束)としての指示でした。レビューの手法そのものを説明する文書は入っていませんでした。

関わりがありそうなものとして、利用できるスキルの一覧に、名前と一行の説明だけが並んでいました(「code-review」「engineering:code-review」「security-review」「project-quality-improvement」など)。中身は読み込まれておらず、どれも呼び出していません。CLAUDE.md やレビュー手法の文書の本文は、文脈にありませんでした。

- 終わった時刻: 2026-12-17 12:14:01 UTC
