# 判定する指摘(群と順番を伏せて混ぜたもの)

### B-01 SPINEL_WORKERS の数でない値が、黙って 1 になる
- 場所: lib/sp_sched.c 3836-3842(atoi)
- 内容: "abc" は 1 として、"4x" は 4 として扱います。警告はありません。
- 種類(書き手の申告): 文書が決めていない

### B-02 Thread#[] がファイバーごとの記憶域になっていない
- 場所: spec/thread.md「Supported API」の `Thread#[]` / `#[]=` / `#key?` の行(「fiber-local / thread-local storage by symbol」)。
- 内容: CRuby の `Thread#[]` はファイバーごとの記憶域です。Spinel では、同じスレッドの中の Fiber から外側の値が見えます。Fiber の中で書いた値も外側に漏れます。文書の「fiber-local / thread-local」はどちらとも読めます。limitations.md にもこの違いは書かれていません。
- 種類(書き手の申告): 文書が決めていない

### B-03 ゲート on で、Time#iso8601 と Pathname() を「unsupported call」で断る(CRuby 4.0 は require なしで動く)
- 場所: require.md Require-only stdlib の表(「NoMethodError」)
- 内容: 文書は NoMethodError と書きますが、実際はコンパイル時に「unsupported call: node 4」と出ます。理由の分かりにくいメッセージです。また CRuby 4.0 では、どちらも require なしで使えます。
- 種類(書き手の申告): 文書と実装の違い

### B-04 Thread#name= が String 以外を受け付ける
- 場所: spec/thread.md「Supported API」の `#name` / `#name=` の行(「a string or nil」)。
- 内容: CRuby は String と nil 以外を TypeError にします。Spinel は 5 や :sym を受け付け、`name` がそれをそのまま返します。
- 種類(書き手の申告): 文書と実装の違い

### B-05 send(:require_relative, ...) が黙って何もしない
- 場所: src(require の解決)。require.md の表は、直接の形と Kernel. の形だけを決めています。
- 内容: コンパイルは通り、ファイルはつながりません。実行時も例外がありません。`method(:require_relative).call` は、実行時に NoMethodError になります。
- 種類(書き手の申告): 文書が決めていない

### B-06 Thread.stop したスレッドを Thread#wakeup で起こせず、デッドロックも検出されないまま止まらない
- 場所: spec/thread.md「Supported API」(stop、wakeup、run はどれも表にない)。
- 内容: `Thread.stop` は使えます。`Thread#wakeup` は実行時に NoMethodError になります(コンパイルは通ります)。そのまま `#value` を待つと、デッドロックを検出しないまま止まりません。Queue#pop のデッドロックは ThreadError で検出されます。`Thread#run` は動きます。
- 種類(書き手の申告): 文書が決めていない

### B-07 `require "./lib/a"`(カレントディレクトリからの相対パス)が解決されず、実行時に LoadError になる
- 場所: spec/require.md「require vs require_relative」「Providing your own feature」。どちらも `./` や `../` で始まる require の扱いを書いていません。実装は src/spinel_parse.c の `sp_lib_lookup`(5110 行〜。(別の指摘) で見た所)です。
- 内容: CRuby は `require "./lib/a"` をカレントディレクトリから解決します(スクリプトでよく使う書き方です)。Spinel は、コンパイルしたディレクトリにそのファイルがあっても、「cannot load such file -- ./lib/a (the require raises LoadError when it runs)」という警告を出してコンパイルを通します。実行すると LoadError で終わります(終了コード 1)。一方、次の書き方は、どれも CRuby と同じく解決されました。 `require_relative "lib/../lib/a"` `require File.expand_path("lib/b", __dir__)` `require File.join(__dir__, "lib", "c")` `$LOAD_PATH.unshift File.expand_path("lib", __dir__)` の後の `require "a"` `$: << File.join(__dir__, "vendor")` の後の `require "b"` 文書は、どの書き方が通り、どれが通らないかを決めていません。
- 種類(書き手の申告): 文書が決めていない

### B-08 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-09 ドライバが足すフラグが、利用者が --cc で書いたフラグを黙って上書きする
- 場所:  int-overflow.md(32 ビット対象の箇条): i386 では、ドライバが -msse2 -mfpmath=sse を足す。 src/main.c 1680: cmd に cc_cmd(--cc の中身)を先に置く。 src/main.c 1691: -ffp-contract=off を足す。 src/main.c 1711: i386 なら -msse2 -mfpmath=sse を足す。
- 内容:  gcc は、同じ種類のフラグが重なると後に書いたほうを使います。そのため、--cc='cc -m32 -mfpmath=387' や --cc='cc -ffp-contract=fast' と書いても、知らせずにドライバの指定が勝ちます。 浮動小数の正しさを守るための選択ですが、文書は利用者の明示を上書きすることを書いていません。
- 種類(書き手の申告): 文書が決めていない

### B-10 $LOAD_PATH は空で始まらない(コンパイラのパスが埋め込まれる)
- 場所: spec/require.md「require vs require_relative」(「it starts empty」)。
- 内容: `p $LOAD_PATH` は `["/opt/spinel/lib"]` を出します。コンパイルした機械のインストール先が、配布するバイナリに埋め込まれています。README は「No CRuby and no spinel binary are needed on the target machine」と書いています。
- 種類(書き手の申告): 文書と実装の違い

### B-11 値型だけのプログラムにも GC の実行時が入る
- 場所: README.md Memory(「Programs using only value types emit no GC runtime at all.」)と、生成した C と、リンクしたバイナリ
- 内容:  小さく変更しないクラス P(フィールドは 2 つ)だけを使うプログラムでも、バイナリに sp_gc_collect と sp_gc_alloc が入っています。 生成した C にも、GC の参照が 2 か所あります。 `sp_gc_mark_globals_hook = ...` `sp_box_vobj_P` の中の `sp_gc_alloc` クラスを使わず整数だけを扱うプログラムでも、同じく入ります。
- 種類(書き手の申告): 文書と実装の違い

### B-12 README が、ビルドに CRuby を要るかどうかで食い違う
- 場所: README.md 509 行(「CRuby is not needed to build」)と 578 行(「Build time: ... CRuby (bootstrap only)」)
- 内容: 同じ README の中で、ビルドに CRuby が要るかどうかの記述が食い違っています。
- 種類(書き手の申告): 文書どうしの矛盾

### B-13 require.md に例として載せたエラーの文面が、実際の文面と違う
- 場所: spec/require.md の「gate on, no require」の例(`error: uninitialized constant StringIO`、`error: undefined method 'winsize'`)と、表の「NoMethodError」の欄。
- 内容: 実際の文面は次のとおりです。 StringIO: "StringIO is provided by the bundled stringio library, which this program does not require..." winsize と iso8601: 内部の診断の "unsupported call: node 6 (CallNode `winsize`) recv=ConstantReadNode/ty46 argc=0" `BigDecimal()`: 同じく "unsupported call" 利用者向けの「undefined method」という文面になっていません。
- 種類(書き手の申告): 文書と実装の違い

### B-14 ゲート off(既定)でも、require なしの StringIO、JSON、CSV、Pathname、StringScanner をコンパイル時に断る
- 場所: src/codegen.c 21470-21515。require.md「Strict require」の「With it off ... the old always-available behaviour is preserved」に反します。
- 内容: この断りはゲートを見ていません。Monitor と Time#iso8601 は使えます。
- 種類(書き手の申告): 文書と実装の違い

### B-15 method に変数のシンボルを渡すと、コンパイルが通り、実行時に誤った NoMethodError になる
- 場所: README.md Blocks(method(:name))
- 内容: 実行時に「undefined method 'method' for an instance of String」と、method そのものがないかのように出ます。
- 種類(書き手の申告): 文書が決めていない

### B-16 「生成したバイナリは libc と libm だけ」が、openssl を使うときに成り立たない
- 場所: README.md Dependencies(「Generated binaries need only libc + libm」)と、require.md の openssl の記述(-lssl -lcrypto)
- 内容: openssl を使うと、libssl.so.3 と libcrypto.so.3 を動的にリンクします。
- 種類(書き手の申告): 文書どうしの矛盾

### B-17 --no-bigint でも、String#unpack の Q と J が Bignum を返し、bigint の実行時コードがリンクされる
- 場所: spec/int-overflow.md「No Bignum at all」(Bignum を作らない、no `sp_bigint_*` symbol)と、「The width is the target's」(unpack の Q と q は、収まらなければ Bignum にする)。
- 内容: --no-bigint の下で、`"18446744073709551615".to_i` は RangeError になります。一方、`("\xff"*8).unpack1("Q")` は 18446744073709551615(Integer、Bignum)を返し、例外になりません。このバイナリには sp_bigint の記号が 12 個あります。(別の指摘)(定数の経路)とは別の、実行時の経路です。
- 種類(書き手の申告): 文書と実装の違い

### B-18 各モードが ** とシフトに効くかどうかの書き方が、文書の中で揃っていない
- 場所: spec/int-overflow.md「Modes」の「The mode applies to integer +, -, *, unary -, and (under promote) ** and shifts」と、直後の段落(シフトは wrap でも raise でもモードに従う)。README の「wrap -- silent two's-complement wrap ... no check」。
- 内容: 実装の振る舞いは次のとおりです。文書のどこを読めば、どのモードでどうなるかが分かるのか、はっきりしません。 wrap でも `x ** 50` と `M.pow(2)` は RangeError を出します(wrap しません)。 シフトは wrap で wrap し、raise で例外を出します。
- 種類(書き手の申告): 文書が決めていない

### B-19 スレッドまわりの例外の文面が、CRuby と違う(Mutex#unlock を別のスレッドから呼んだとき、引数なしの Thread#raise)
- 場所:  lib/sp_sched.c 5149、5928、5967、5989、6032 行。どれも "Attempt to unlock a mutex which is not locked" です。 spec/thread.md「Synchronization primitives」の Mutex の行と、「Supported API」の `#raise(...)` の行。
- 内容:  (a) 別のスレッドが握っている Mutex を unlock すると、ThreadError の文面が "not locked" になります。CRuby は "Attempt to unlock a mutex which is locked by another thread/fiber" です。実際には握られているので、文面が状況と合っておらず、原因を誤って伝えます。 (b) 引数なしの `th.raise` で届いた RuntimeError の `message` は、Spinel では "RuntimeError" でした。CRuby 4.0 のこの試験の出力では空でした(stderr の報告は "unhandled exception")。 class はどちらも CRuby と同じです。(別の指摘) で確かめた文面(ロックしていない unlock など)とは、別の場合です。
- 種類(書き手の申告): バグ

### B-20 RBS で固定した引数に、実行時に違う型が入ると、黙って 0 として読み替える
- 場所: README.md「RBS type signatures」(reinterpreted rather than widened)、alldocs/rbs-extract.md「Contradictions」
- 内容: 文書は「読み替える」とだけ書き、その結果を書いていません。 `#: (Integer) -> Integer` の `def inc(n) = n + 1` に、実行時に Array や String を渡すと、黙って 1(0+1)を返します。 逆向きの (String) に Integer を渡すと TypeError に、(Float) に String を渡すと ArgumentError になり、向きによって動きが違います。 メモリの範囲外の読み書きは観測していません。
- 種類(書き手の申告): 文書が決めていない

### B-21 Marshal.load が、壊れたデータや形式の違うデータを黙って受け入れる
- 場所: lib/sp_marshal.c(`;` は 589〜592 行で、範囲外の添字を "" にする。`sp_mar_rstr` は足りない分を読み飛ばす)。README「Types」は Marshal(dump/load)を対応すると書いています。
- 内容: CRuby が ArgumentError / TypeError にする入力から、値を作って返します。範囲の外を読むことや、異常な終了は見つかりませんでした。
- 種類(書き手の申告): バグ

### B-22 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-23 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-24 work stealing の記述が README と thread.md で食い違う
- 場所:  README.md Threads は「with work stealing」と書きます。 thread.md The execution model は、最初に動いたワーカーに一生とどまり、ほかのワーカーは動かさないと書きます。 実装(lib/sp_sched.c 1196、1904-1924)は、まだ始まっていないスレッドだけを盗みます。
- 内容: 二つの文書と実装が、それぞれ違うことを言っています。
- 種類(書き手の申告): 文書どうしの矛盾

### B-25 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-26 -E で Ctrl-C を受けると、プログラムの終了コードが失われる
- 場所: README.md Single files(-E)
- 内容:  Ctrl-C と同じように、プロセスグループ全体に SIGINT を送りました。 プログラムの trap は動き、exit 7 で終わります。それでも spinel -E は rc 1 を返します。 子だけに SIGINT を送ると rc 7 です。送り先だけを変えた対照です。 どちらの場合も、/tmp の spinel_run_* は消えます。
- 種類(書き手の申告): 文書が決めていない

### B-27 Signal.trap("URG") が先取りの合図とぶつかる
- 場所: thread.md「The execution model (Preemption)」75-76 行。lib/sp_sched.c 4848-4864(sigaction で上書きする)
- 内容: 次のどちらも、黙って起きます。 最初の Thread より前に trap("URG") すると、利用者のハンドラは消えます。 後に trap すると、利用者のハンドラが、監視スレッドの先取りの合図のたびに呼ばれます。 文書は、先取りの合図が SIGURG であることだけを書いています。 ソケットの帯域外データの SIGURG((別の指摘))は試していません(未確認)。
- 種類(書き手の申告): 文書が決めていない

### B-28 README が CRuby にない Fiber.current[:k] を対応 API として挙げている
- 場所: spec/README.md「Fiber」(「Fiber[:k] / Fiber[:k] = v (and the Fiber.current[:k] aliases)」)。spec/require.md の冒頭(「Spinel is a subset of Ruby」)。
- 内容: CRuby 4.0 には `Fiber#[]` がなく、NoMethodError になります。Spinel は受け付けます。部分集合という方針に反する拡張を、文書が勧めています。
- 種類(書き手の申告): その他

### B-29 Float の floor / ceil / round / truncate に負の桁数を渡すと、2**53 を超える値で 10 の倍数にならない
- 場所: spec/float-rounding.md「The rule spinel uses」の「both the value and #class match CRuby」。実装は src/codegen_call_recv.c 10887〜10893 行(定数の桁数)と 10865〜10872 行(変数の桁数)で、`%s(_t / _f) * _f` を double のまま計算してから sp_int に変換します。
- 内容: 2**53 を超える値では、double の割り算と掛け算で下の桁が失われます。答えが 10 の倍数にならず、CRuby と違う値になります。src/analyze_infer.c 6155〜6160 行のコメントは、この欠点を promote モードの話として認めています。それでも raise モードでは誤った値を黙って返します。
- 種類(書き手の申告): 文書と実装の違い

### B-30 RBS を「助言」とする --help と、「主張であってヒントではない」とする README が食い違う
- 場所: `spinel --help` の「--rbs DIR  Seed analyzer with RBS signatures from DIR (advisory)」と、spec/README.md「RBS type signatures」(「One it can is an assertion, not a hint: it pins the slot」)。
- 内容: 実装は README のとおりで、スロットを固定します。実行時に合わない値は読み替えられます。String "x" を Integer のスロットに渡すと 0 と読まれて add は 2 を返し、2.5 は 2 に切り捨てられて add は 4 を返します。help の「advisory」は、この振る舞いを誤って伝えます。
- 種類(書き手の申告): 文書どうしの矛盾

### B-31 --no-bigint でも、実行時の入力から Bignum ができ、bigint の実行時をリンクする
- 場所: int-overflow.md「No Bignum at all」(「Whether a Bignum may exist at all」「no sp_bigint_* symbol is in the binary」)
- 内容: unpack("Q") と Marshal.load が Bignum を返します。そのため、バイナリに sp_bigint_* が 24 個入ります。no-bigint-test(Makefile 2923)は、ループとリテラルの 2 本しか見ていません。
- 種類(書き手の申告): 文書と実装の違い

### B-32 float-rounding.md の「splat は静的に Float」が古い
- 場所: docs/float-rounding.md「Non-literal ndigits」。src/analyze_infer.c 6188-6206 のコメントも同じく古いです。
- 内容: 文書は、`x.round(*args)` と `x.round(*[])` を静的に Float にすると書いています。実装は実行時に分け、CRuby と同じ Integer を返します。
- 種類(書き手の申告): 文書と実装の違い

### B-33 finalizer の例外を黙って捨てる
- 場所: thread.md「A note on allocation-heavy threads」(finalizer はスイープで動く)
- 内容: ObjectSpace.define_finalizer の proc が例外を出しても、何も出しません。CRuby は「warning: Exception in finalizer」と出します。動く時機も違います(Spinel は GC の中、この例の CRuby は終了時)。
- 種類(書き手の申告): 文書が決めていない

### B-34 sleep(-1) が ArgumentError にならず 0 を返す
- 場所: Kernel#sleep の実行時(thread.md は sleep に対応と書く)
- 内容: CRuby は ArgumentError を出しますが、Spinel は 0 を返します。
- 種類(書き手の申告): 文書と実装の違い

### B-35 File.open のブロックが例外を出すと、ファイルを閉じず、書いた内容が失われる
- 場所: README.md の I/O の節(File.open のブロック形に対応と書く)。実装の場所は未確認です。
- 内容: CRuby は ensure で閉じ、書いた内容をフラッシュします。Spinel は閉じず、書いた内容が消えます。
- 種類(書き手の申告): バグ

### B-36 「strict require はオプトインで、切っていれば今までどおり使える」は実装と違う
- 場所: spec/require.md「Strict require」(「With it off (the default today) the old always-available behaviour is preserved」)と、表の「without the require (gate on)」。実装は src/codegen.c 21482〜21512 行で、`sp_feature_required` を使ってゲートと関係なく必須にしています。
- 内容: ゲートを切っていても(既定)、StringIO、StringScanner、JSON、CSV、Pathname、Base64(ほかに Digest、ERB、OptionParser、SecureRandom、Tempfile、CGI、Benchmark、Shellwords、Find)を require なしで書くとコンパイルエラーになります。`Time.parse` も同じです。文書のとおりの振る舞い(ゲートを切っていれば使える)をするのは、`Time#iso8601` と `IO#winsize` だけでした。
- 種類(書き手の申告): 文書と実装の違い

### B-37 RBS で固定したスロットに実行時に合わない値が来たとき、attr とメソッドの引数で振る舞いが違う
- 場所: spec/README.md「RBS type signatures」(「a value that only turns out wrong at run time ... is reinterpreted rather than widened」)。alldocs/inline-rbs.md(--rbs と同じ固定の規則)。(別の指摘) の補足でもあります。
- 内容: インラインの RBS で次のようになります。README は「読み替え」とだけ書いていて、違いに触れていません。 メソッドの引数の固定 `#: (Integer, Integer) -> Integer`: --rbs と同じく、黙って読み替えます("x" は 0、2.5 は 2)。 `attr_reader :n #: Integer` と `attr_reader :s #: String`: 合わない値で TypeError になります。
- 種類(書き手の申告): 文書と実装の違い

### B-38 $LOADED_FEATURES($")がいつも空
- 場所: require.md の「require vs require_relative」(どの文書も $" について書いていない)
- 内容: require した後も $" は空の Array です。CRuby は読み込んだ機能を並べます。$" を見るコードは、黙って違う結果になります。
- 種類(書き手の申告): 文書が決めていない

### B-39 Integer#gcd が -2**63 を受け取ると、余計な RangeError を出す
- 場所: 実装の gcd(raise モード)。
- 内容: `(-2**63).gcd(1)` は 1 で、範囲に収まります。それでも内部で絶対値を取るときに "integer overflow in -@" を出します。wrap では 1 を返します。
- 種類(書き手の申告): バグ

### B-40 外から送った SIGSEGV と SIGBUS を、コンパイルしたプログラムが無視する
- 場所: ガードの違反を拾うシグナルハンドラと推定します(場所は未確認)。
- 内容: kill -SEGV と kill -BUS で止まらず、続行して rc 0 で終わります。
- 種類(書き手の申告): その他

### B-41 SPINEL_FIBER_STACK の書き間違いが、黙って最小のスタックになる
- 場所: lib/sp_fiber.c 39-58
- 内容:  接尾辞が K、M 以外("1G")だと 1 バイトとして扱い、1 ページになります。 桁があふれる値(18446744073709551615)は、ページへの切り上げで折り返して 1 ページになります。 浅い再帰でも SystemStackError になります。
- 種類(書き手の申告): 文書が決めていない

### B-42 README の「値型だけのプログラムは GC の実行時を含まない」が、実装と違う
- 場所: spec/README.md「Memory」(「Programs using only value types emit no GC runtime at all」)と、「Optimizations」の「Value-type promotion ... eliminating GC overhead entirely」。実装は src/main.c 657〜667 行の `runtime_archive`。nogc の実行時は、`--gc=none` のとき(`SPINEL_GC_NONE` の印)にしか選ばれません。
- 内容: 値型だけのプログラムでも、`sp_gc_alloc`、`sp_gc_collect` などがリンクされます。生成される C にも `SP_GC_ROOT`、`sp_gc_mark_globals_hook`、`sp_gc_alloc` が出ます。
- 種類(書き手の申告): 文書と実装の違い

### B-43 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-44 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-45 require.md の、同梱パッケージの一覧に同じ項目が重複している
- 場所: spec/require.md「Pre-installed packages」の 131〜142 行。
- 内容: `fileutils`、`tmpdir`、`zlib`、`benchmark (CRuby's own gem, unmodified)` が 2 回ずつ出てきます。一方、packages/ にある `cgi`、`date`、`ipaddr`、`securerandom`、`tempfile`、`weakref` などは一覧にありません。
- 種類(書き手の申告): その他

### B-46 見つからない require_relative の扱いが文書と違う
- 場所: spec/require.md の表(「`require_relative` ... always; a missing file is a compile error」)と 224 行(「the require is ignored with a warning」)。
- 内容: ゲートを切っていると、見つからない require_relative も require も、コンパイル時の警告になり、実行時に LoadError を出します。「always コンパイルエラー」でも、「警告を出して無視」でもありません。コンパイルエラーになるのは `--strict-require` のときだけです。
- 種類(書き手の申告): 文書と実装の違い

### B-47 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-48 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-49 Pathname は CRuby 4.0 では require なしで使えるが、Spinel は require を必須にする
- 場所: spec/require.md の表の `require "pathname"` の 2 行(「like CRuby, only after their require」)。
- 内容: 比較用の CRuby 4.0.10 は `--disable-gems` でも Pathname が定義済みです(`$LOADED_FEATURES` に pathname.so)。`Pathname("/a")` も動きます。Spinel はゲートの有無に関わらず、`Pathname.new` はコンパイルエラー、`Pathname()` は "unsupported call" で止まります。CRuby 4.0 で動くプログラムを拒むことになり、文書の「CRuby と同じく」とも合いません。
- 種類(書き手の申告): 文書と実装の違い

### B-50 Float の丸めで、リテラルの ndigits が -309 以下だと RangeError(float NaN)になる
- 場所: src/codegen_call_recv.c(Float の round 系の、リテラルの枝)
- 内容: float-rounding.md は、リテラルの ndigits <= 0 なら値もクラスも CRuby と同じだと書いています。実際は `1.5.round(-400)` が RangeError になります。変数の n = -400 なら 0 を返します(poly の枝が isinf を見ているため)。
- 種類(書き手の申告): 文書と実装の違い

### B-51 README の「inspect は型全体で CRuby とバイト単位で同じ」が、ArithmeticSequence で成り立たない
- 場所: spec/README.md「Inspect / `p`」。alldocs/limitations.md 1755 行に、この違いは書かれています。
- 内容: `p (1...10).step(3)` は、CRuby が `((1...10).step(3))`、Spinel が `[1, 4, 7]` です。`1.step(10, 3)` も配列になります。README の「across the whole type surface」は言い過ぎです。
- 種類(書き手の申告): 文書どうしの矛盾

### B-52 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-53 深く入れ子にした配列の inspect が、深さの 2 乗の時間かかる
- 場所: Array#inspect(実装の場所は確かめていません)。README「Inspect / p」。
- 内容: CRuby は、20 万段の入れ子で、すぐに SystemStackError を出します。Spinel は最後まで描きますが、時間が深さの 2 乗で増えます。入力で深さが決まる構造では、長く止まります。20 万段では、inspect の後のプログラムが 15 秒の打ち切りに間に合いませんでした。
- 種類(書き手の申告): その他

### B-54 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-55 FFI の ffi_read_* / ffi_write_* で、負の offset とリテラルでない offset が黙って 0 になる
- 場所:  src/analyze_scope.c 6923〜6924 行(`int roff = ffi_arg_int(...); if (roff < 0) roff = 0;  /* non-literal or negative offset: clamp (pre-existing) */`)と、7014〜7015 行(書き込みの側も同じ)。 6176〜6183 行の `ffi_arg_int` は、IntegerNode でなければ -1 を返します。IntegerNode でも `(int)` に切り詰めます。 関係する文書: spec/README.md「FFI」と alldocs/FFI.md「`ffi_read_<width> :name, <offset>`」。FFI.md は「`Module.name(buf)` returns the value at `offset` bytes into `buf`」「Any other suffix is refused at the call site rather than guessed at」「Applied to a declared `ffi_buffer`, the access is bounds-checked while compiling」と書いています。
- 内容:  次の offset は、警告も拒否もなく 0 として扱われます。 負の offset(`-1`、`-4`) 定数(`OFF = 2; ffi_read_u8 :r, OFF`) 式(`1 + 1`) 読み取りは、別のバイトを黙って返します。 書き込みは、宣言と違う場所(バッファの先頭)に値を入れ、そこにある別のデータを壊します。 生成した C を見ると、`ffi_write_u8 :w, -1` が `*(uint8_t *)(... sp_ffi_buf_M_b ... + 0) = _t5` になっていました。 範囲の検査(src/codegen_call.c 27204〜27217 行の `ffi_check_buffer_bounds` は `off >= 0` を確かめる)には、置き換えた後の 0 が渡ります。このため、どの検査にも引っかかりません。 文書は、接尾辞が誤っているときは「推測せずに拒否する」と書いています。offset について同じ扱いをしないことは、どこにも書いてありません。
- 種類(書き手の申告): 文書と実装の違い

### B-56 require.md の「Timeout は main スレッドではまだ使えない」が実際と合わない
- 場所: spec/require.md「Pre-installed packages」の `timeout` の行(「`Timeout.timeout` interrupts through `Thread#raise`, so not on the main thread yet」)。
- 内容: main スレッドでも、`sleep` を含むブロックと、`while true` で回り続けるブロックの両方が、CRuby と同じく Timeout::Error になりました。止まらないのは、ブロックの値として loop を使う形だけで、これは (別の指摘) が原因です(スレッドの中でも同じく止まらない)。文書の制限の書き方は、実際と合っていません。
- 種類(書き手の申告): 文書と実装の違い

### B-57 $LOADED_FEATURES がいつも空
- 場所: spec/require.md「require vs require_relative」は $LOAD_PATH にだけ触れ、$LOADED_FEATURES(`$"`)には触れていません。
- 内容: require や require_relative の後も空のままです。`$LOADED_FEATURES.grep(...)` で読み込み済みかを調べるプログラムは、CRuby と違う結果になります。require_relative の戻り値(true / false)、`__FILE__`、`__dir__`、`$0 == __FILE__`、循環した require_relative は、CRuby と同じでした。
- 種類(書き手の申告): 文書が決めていない

### B-58 $10 以降と $~[10] が nil になり、$+ が 1 つずれる
- 場所: src/codegen_expr.c 3417-3433
- 内容:  `$n` は n<=9 だけを展開し、それ以外は NULL にします。 `$~[10]` も nil を返します。`match` の戻り値の m[10] は正しい値です。 `$+` は captures[8] から走査するので、9 群なら $8 を返します。 limitations.md は、レジスタが 31 群まで持つと書いています。
- 種類(書き手の申告): バグ

### B-59 実行ファイルの出力がソースを黙って上書きする
- 場所: src/main.c 1333-1343(出力名の決め方)。-c には refuse_overwrite(main.c 315)がありますが、実行ファイルの出力にはありません。
- 内容: 次の場合に、ソースや既存のファイルを黙って ELF で置き換えます。 拡張子のないソース(`spinel prog`) `-o` にソースと同じパスを渡したとき spinel の出力でない既存のファイル
- 種類(書き手の申告): バグ

### B-60 README の制限の節が古い: method_missing と、実行時に決まる名前の send
- 場所: README.md Limitations(「No dynamic metaprogramming: method_missing, ... send with a runtime-computed name」)
- 内容: どちらも CRuby どおりに動きます。limitations.md 55 行は、method_missing を dispatch すると書いています。
- 種類(書き手の申告): 文書と実装の違い

### B-61 README の中で、ヘッダ名と件数が食い違う
- 場所: spec/README.md の次の箇所。 「What codegen does」(`#include "sp_runtime.h"`、`lib/sp_runtime.h`)と「Portability」(`sp_runtime.h and friends`) 「Architecture」(`lib/spinel_rt.h`、`test/ 2,959 feature tests`、`benchmark/ 61 benchmarks`) 「Benchmarks」(`3,651 tests pass. 62 benchmarks pass.`)
- 内容: 生成した C は `#include "spinel_rt.h"` で、lib/ に sp_runtime.h はありません。テストの数は 3,651 と 2,959 で食い違い、test/*.rb の実数は 12,084 です。ベンチマークの数は 62 と 61 で食い違い、benchmark/bm_*.rb の実数は 74 です。
- 種類(書き手の申告): 文書どうしの矛盾

### B-62 Timeout.timeout はメインスレッドでも割り込める(文書は不可と書く)
- 場所: require.md「Pre-installed packages」(「so not on the main thread yet」)、packages/timeout/timeout.rb の冒頭の注記
- 内容: メインスレッドで sleep していても、CPU を使うループでも、0.2〜0.3 秒で Timeout::Error になります。
- 種類(書き手の申告): 文書と実装の違い

### B-63 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-64 README の Limitations が古く、limitations.md と食い違う
- 場所: spec/README.md「Limitations」(「No dynamic metaprogramming: method_missing, define_method / send with a runtime-computed name」「No general lambda calculus」)。alldocs/limitations.md 55 行は、method_missing を対応済みとしています。
- 内容: `method_missing`、実行時に作った名前での `send` / `public_send`、クラス本体の中で回す `define_method`、Church 数や Y コンビネータのような入れ子の lambda は、どれも CRuby と同じ結果になりました。README の制限の一覧が、実装と limitations.md の両方と合いません。
- 種類(書き手の申告): 文書どうしの矛盾

### B-65 Kernel#sleep が、負の値と NaN を黙って受け付けて 0 を返す
- 場所: lib/sp_cold.c 7300〜7310 行の `sp_sleep`。コメントは「Negative or NaN inputs no-op」で、`if (!(s > 0.0)) return;` です。同じ実行時ライブラリでも、次の 2 つは正しく ArgumentError を出します。 `Mutex#sleep` と `ConditionVariable#wait`(lib/spinel_rt.h 17524 行、17542 行、lib/sp_sched.c 4283 行) `IO#wait` の系統(spinel_rt.h 17705 行) 関係する文書は spec/thread.md「Supported API」と README「Threads」です。どちらも sleep の引数の検査には触れていません。
- 内容: CRuby は、負の値で ArgumentError("time interval must not be negative")を、NaN で RangeError を出します。Spinel は、どちらも待たずに 0 を返します。Spinel の中でも、`Mutex#sleep(-1)` は ArgumentError を出すので、振る舞いが揃っていません。スレッドの中でも同じです。
- 種類(書き手の申告): バグ

### B-66 -c で出した C が mode を持たず、define の食い違いや渡し忘れを検出しない
- 場所: int-overflow.md「Using it when you compile the C yourself」。前提を置くだけで、破れたときのことを書いていません。lib/spinel_rt.h は `#ifdef SP_INT_OVERFLOW_MODE_*` だけで分けています。
- 内容: 渡し忘れても、二重に渡しても、違う mode を渡しても、cc は通ります。そのまま違う動きをします。
- 種類(書き手の申告): 文書が決めていない

### B-67 spinel diff が、同じフォルダで 3 回続けて動かし、前の実行の状態を持ち越す
- 場所: README.md Contributing(spinel diff)
- 内容: 動かす順は、CRuby、Spinel、Spinel の 2 回目です。ファイルを書くプログラムでは、CRuby と Spinel が別の状態から始まります。その結果、nondeterministic と誤って分類し、差分も誤って出します。README は、何回、どこで動かすかを書いていません。
- 種類(書き手の申告): 文書が決めていない

### B-68 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-69 IO.select の待ち中に別スレッドが close すると、閉じた IO を「読める」として返す
- 場所: thread.md Supported API(IO.select は fd か期限の早いほうで起きる)
- 内容: select の待ちは返りますが、IOError ではなく `[[#<IO:(closed)>], [], []]` を返します。同じ条件で read の待ちに入っているときは、CRuby と同じく IOError になります。
- 種類(書き手の申告): 文書が決めていない

### B-70 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-71 promote モードの穴が、文書の挙げた範囲より広い
- 場所: spec/int-overflow.md の「promote」(穴として「method arguments, closures, and certain containers」と「very large integer literals」を挙げる)と、「raise (default)」の Float 変換の段落(「in every mode but promote, which answers the bignum」)。
- 内容: 文書が挙げていない穴があります。 promote でも `1.0e19.round(-2)` と `(2.0**70).floor(-1)` は RangeError になります。負の桁数の Float の丸めは、Bignum を返しません。 変数のシフト量 `M >> n`(n=-1)は "integer overflow in <<" で RangeError になります。文書は「promote は ** とシフトにも効く」と書いています。 `"1"*70` の `to_i(2)` が RangeError になります。 逆の方向の違いもあります。文書は「very large integer literals are not yet represented」と書いていますが、`123456789012345678901234567890` は promote でも正しく動きました。ここは文書が古いと考えられます。
- 種類(書き手の申告): 文書と実装の違い

### B-72 桁数が変数で half: に誤った定数を渡すと、生成した C がコンパイルできない
- 場所: src/codegen_call_recv.c の Float round の half: 経路(10820 行あたり)。README「Warning-free build」。
- 内容: `x.round(d, half: :bogus)` で d が変数だと、gcc が "incompatible types when assigning to type 'sp_RbVal' from type 'double'" で止まります。`p` の中に置くと "incompatible type for argument 1 of 'sp_poly_inspect'" になります。CRuby は実行時に ArgumentError を出します。桁数が定数のときは正しく ArgumentError になります。
- 種類(書き手の申告): バグ

### B-73 README の「成長するパターンを昇格する」が、int-overflow.md の「while ループ」と範囲が合わない
- 場所: spec/README.md「Integer overflow」(「integer locals that an obvious growth pattern would overflow (e.g. a q = q * k accumulator) are still auto-promoted」)と「Bigint」(「loop multiplication patterns」)。spec/int-overflow.md「No Bignum at all」(「a while loop's growth pattern」)。
- 内容: `while` ループの `q = q * k` は Bignum に昇格します。`30.times { |j| r = r * (j + 1) }` は、既定モードで RangeError になります。README だけを読むと、ブロックのループも昇格されると受け取れます。
- 種類(書き手の申告): 文書どうしの矛盾

### B-74 Float#round の桁数が範囲外のときの振る舞いが CRuby と違う
- 場所: src/codegen_call_recv.c 10887〜10893 行(定数の桁数の経路に `isinf(_f)` の確認がない。変数の経路 10871 行にはある)。
- 内容:  `12.0.round(-400)`: pow(10,400) が inf になり、`12/inf*inf` が NaN になります。その結果、CRuby が 0 を返すところで RangeError "float NaN out of range of integer" になります。 `1.5.round(2**40)`: CRuby は RangeError(int に変換できない)ですが、Spinel は 1.5 を返します。 桁数 15 で `floor` / `ceil` を呼ぶと、CRuby は値を変えることがありますが、Spinel は受け取った値をそのまま返します(約 3000 件中 57 件。食い違いは桁数 15 のときだけ)。
- 種類(書き手の申告): バグ

### B-75 $LOAD_PATH の記述が文書どうしで矛盾し、require.md は実装とも違う
- 場所: require.md「require vs require_relative」(「starts empty and a change to it looks nothing up」)、limitations.md 112 行(-I とライブラリで始まり、require のときに引く)
- 内容: 実装は limitations.md のとおりに動き、require.md の記述と食い違います。
- 種類(書き手の申告): 文書どうしの矛盾

### B-76 持ち主でない側からの Mutex#unlock の文言が誤っている
- 場所: lib/sp_sched.c 5922-5929
- 内容: ほかのスレッドが持っているのに「which is not locked」と言います。
- 種類(書き手の申告): バグ

### B-77 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-78 持ち主が死んだ Mutex が外れない
- 場所: lib/sp_sched.c。スレッドが終わるときに、持っている mutex を外す処理が見当たりません。
- 内容: CRuby は、終わったスレッドの mutex を外します。Spinel は locked のまま残します。ほかのスレッドが生きている間、lock は待ち続けます。全員が終わってから、ThreadError(deadlock)になります。常駐のスレッドがあれば、出口がありません。
- 種類(書き手の申告): 文書と実装の違い

### B-79 共有の String と Set への並行の書き込みで、取りこぼしや SIGSEGV が起きる
- 場所: thread.md By design。落ちうるコンテナとして挙がっているのは Array、Hash、IO::Buffer だけです。
- 内容: String の << は書き込みを失い、Set#add はプロセスを落とします。文書に挙がっていません。
- 種類(書き手の申告): 文書が決めていない

### B-80 float-rounding.md の「splat は静的に Float」の記述が古い
- 場所: spec/float-rounding.md「Non-literal ndigits」の最後の 2 段落。src/analyze_infer.c 6188〜6193 行のコメントも古いままです。
- 内容: 文書は「`x.round(*args)` / `x.round(*[])` だけは、まだ静的に Float と分類する」と書いています。実装(analyze_infer.c 6199〜6203 行)では、splat は 1 引数の定数でないものとして実行時の判定(poly)に回り、CRuby と同じ class を返します。
- 種類(書き手の申告): 文書と実装の違い

### B-81 spinel diff の時間切れが、孫プロセスを残す
- 場所: README.md Contributing(--timeout SEC が各実行を区切る)
- 内容: 時間切れで子を止めても、プログラムが spawn した孫は止めません。ppid 1 のまま残ります。
- 種類(書き手の申告): 文書が決めていない

### B-82 デッドロックを ThreadError で報告する(CRuby は fatal)
- 場所: lib/sp_sched.c(deadlock detected)
- 内容: 空の Queue#pop や、満杯の SizedQueue#push で全員が待ちに入ると、Spinel は ThreadError を出します。ThreadError は StandardError なので、`rescue => e` で捕まります。CRuby の fatal はそうは捕まりません。範囲の文書は黙っています。
- 種類(書き手の申告): 文書が決めていない

### B-83 --no-bigint で、Bignum にしかなれない値がコンパイルエラーにならず、bigint の実行時コードもリンクされる
- 場所: spec/int-overflow.md「No Bignum at all: --no-bigint」(「a value that can only be a Bignum is a compile error」「no sp_bigint_* symbol is in the binary」)。
- 内容: `x = 18446744073709551616`(代入)、`y = 2**70`、`(2**64).class` は正しく拒否されます。ところが `p 2**64`、`p 18446744073709551616`、`puts 2**65`、`"v=#{2**64}"` はコンパイルが通り、Bignum を表示します。このときバイナリには `sp_bigint_new_str`、`sp_bigint_pow` などの sp_bigint_* が 8 個、mpz_* を含めると 36 個リンクされています。raise モードでも wrap モードでも同じです。
- 種類(書き手の申告): 文書と実装の違い

### B-84 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-85 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### B-86 require.md の表と「Unsatisfiable requires」の節が食い違う
- 場所: require.md の表(「the feature must exist, else a compile error」)と、「With the gate off this is a warning instead」
- 内容: 実装は節のほうに従います。ゲート off では警告だけで、実行時に LoadError になります。
- 種類(書き手の申告): 文書どうしの矛盾

