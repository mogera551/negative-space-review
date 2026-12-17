# Spinel 2026.11.29 レビュー報告(README / require / Thread / int-overflow / float-rounding)

- 始めた時刻: 2026-12-17 10:50:27 UTC
- 中断: 11:06:21 から 11:47:20 UTC まで(依頼主の側の都合。持ち時間には数えない)。再開は 11:47:20 UTC。
- 出力を書き出す直前の時刻: 11:52:49 UTC
- 実際に使った時間: 約 21.5 分(中断前に約 16 分、再開後に約 5.5 分)。時計は `date -u` で読みました。中断の後、見落としを探す二巡目を、ほかの区切りより短く済ませています。

## 冒頭: 脆弱性らしきもの

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 指摘(findings)

### F-01 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-02 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-03 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-04 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-05 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-06 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-07 Float の floor / ceil / round / truncate に負の桁数を渡すと、2**53 を超える値で 10 の倍数にならない
- 場所: spec/float-rounding.md「The rule spinel uses」の「both the value and #class match CRuby」。実装は src/codegen_call_recv.c 10887〜10893 行(定数の桁数)と 10865〜10872 行(変数の桁数)で、`%s(_t / _f) * _f` を double のまま計算してから sp_int に変換します。
- 内容: 2**53 を超える値では、double の割り算と掛け算で下の桁が失われます。答えが 10 の倍数にならず、CRuby と違う値になります。src/analyze_infer.c 6155〜6160 行のコメントは、この欠点を promote モードの話として認めています。それでも raise モードでは誤った値を黙って返します。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現:

  | 式 | CRuby | Spinel |
  |---|---|---|
  | `(2.0**60).floor(-1)` | 1152921504606846970 | 1152921504606846976 |
  | `(2.0**60).truncate(-2)` | 1152921504606846900 | 1152921504606846976 |
  | `(2.0**62).round(-5)` | 4611686018427400000 | 4611686018427400192 |

  決まった手順で作った 400 個の値 × 桁数 4 種で比べると、2**53 を超える値に限って 98 件が食い違いました。-O0 と --incremental でも同じでした。
- 確かめたか: 動かした

### F-08 Float#round の桁数が範囲外のときの振る舞いが CRuby と違う
- 場所: src/codegen_call_recv.c 10887〜10893 行(定数の桁数の経路に `isinf(_f)` の確認がない。変数の経路 10871 行にはある)。
- 内容:
  - `12.0.round(-400)`: pow(10,400) が inf になり、`12/inf*inf` が NaN になります。その結果、CRuby が 0 を返すところで RangeError "float NaN out of range of integer" になります。
  - `1.5.round(2**40)`: CRuby は RangeError(int に変換できない)ですが、Spinel は 1.5 を返します。
  - 桁数 15 で `floor` / `ceil` を呼ぶと、CRuby は値を変えることがありますが、Spinel は受け取った値をそのまま返します(約 3000 件中 57 件。食い違いは桁数 15 のときだけ)。
- 種類: バグ
- 重さ: 低
- 再現:

  | 式 | CRuby | Spinel |
  |---|---|---|
  | `12.0.round(-400)` | 0 | RangeError |
  | `1.5.round(2**40)` | RangeError | 1.5 |
  | `-3.386753140948713.ceil(15)` | -3.386753140948712 | -3.386753140948713 |

- 確かめたか: 動かした

### F-09 float-rounding.md の「splat は静的に Float」の記述が古い
- 場所: spec/float-rounding.md「Non-literal ndigits」の最後の 2 段落。src/analyze_infer.c 6188〜6193 行のコメントも古いままです。
- 内容: 文書は「`x.round(*args)` / `x.round(*[])` だけは、まだ静的に Float と分類する」と書いています。実装(analyze_infer.c 6199〜6203 行)では、splat は 1 引数の定数でないものとして実行時の判定(poly)に回り、CRuby と同じ class を返します。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `args = [-1]; r = 1234.5.round(*args); p r, r.class` は、CRuby も Spinel も 1230 と Integer です。`1234.5.round(*[])` は両方とも 1235 と Integer です。
- 確かめたか: 動かした

### F-10 桁数が変数で half: に誤った定数を渡すと、生成した C がコンパイルできない
- 場所: src/codegen_call_recv.c の Float round の half: 経路(10820 行あたり)。README「Warning-free build」。
- 内容: `x.round(d, half: :bogus)` で d が変数だと、gcc が "incompatible types when assigning to type 'sp_RbVal' from type 'double'" で止まります。`p` の中に置くと "incompatible type for argument 1 of 'sp_poly_inspect'" になります。CRuby は実行時に ArgumentError を出します。桁数が定数のときは正しく ArgumentError になります。
- 種類: バグ
- 重さ: 低
- 再現: `d = 1; begin; p 12.35.round(d, half: :bogus); rescue => e; p e; end` は、CRuby が `#<ArgumentError: invalid rounding mode: bogus>`、Spinel は "C compilation failed" です。
- 確かめたか: 動かした

### F-11 --no-bigint で、Bignum にしかなれない値がコンパイルエラーにならず、bigint の実行時コードもリンクされる
- 場所: spec/int-overflow.md「No Bignum at all: --no-bigint」(「a value that can only be a Bignum is a compile error」「no sp_bigint_* symbol is in the binary」)。
- 内容: `x = 18446744073709551616`(代入)、`y = 2**70`、`(2**64).class` は正しく拒否されます。ところが `p 2**64`、`p 18446744073709551616`、`puts 2**65`、`"v=#{2**64}"` はコンパイルが通り、Bignum を表示します。このときバイナリには `sp_bigint_new_str`、`sp_bigint_pow` などの sp_bigint_* が 8 個、mpz_* を含めると 36 個リンクされています。raise モードでも wrap モードでも同じです。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: `p 2**64; p 18446744073709551616; puts 2**65; puts "v=#{2**64}"` を `--no-bigint` でビルドします。4 行とも値が表示され、`nm` で sp_bigint を数えると 8 でした。`p 1` だけのバイナリでは 0 です。
- 確かめたか: 動かした

### F-12 「strict require はオプトインで、切っていれば今までどおり使える」は実装と違う
- 場所: spec/require.md「Strict require」(「With it off (the default today) the old always-available behaviour is preserved」)と、表の「without the require (gate on)」。実装は src/codegen.c 21482〜21512 行で、`sp_feature_required` を使ってゲートと関係なく必須にしています。
- 内容: ゲートを切っていても(既定)、StringIO、StringScanner、JSON、CSV、Pathname、Base64(ほかに Digest、ERB、OptionParser、SecureRandom、Tempfile、CGI、Benchmark、Shellwords、Find)を require なしで書くとコンパイルエラーになります。`Time.parse` も同じです。文書のとおりの振る舞い(ゲートを切っていれば使える)をするのは、`Time#iso8601` と `IO#winsize` だけでした。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: オプションなしで `s = StringIO.new("x"); p s.read` をコンパイルすると、"StringIO is provided by the bundled stringio library, which this program does not require" で終了コード 1 です。`p Time.parse(...)` も "not supported without `require "time"`" で止まります。
- 確かめたか: 動かした

### F-13 Pathname は CRuby 4.0 では require なしで使えるが、Spinel は require を必須にする
- 場所: spec/require.md の表の `require "pathname"` の 2 行(「like CRuby, only after their require」)。
- 内容: 比較用の CRuby 4.0.10 は `--disable-gems` でも Pathname が定義済みです(`$LOADED_FEATURES` に pathname.so)。`Pathname("/a")` も動きます。Spinel はゲートの有無に関わらず、`Pathname.new` はコンパイルエラー、`Pathname()` は "unsupported call" で止まります。CRuby 4.0 で動くプログラムを拒むことになり、文書の「CRuby と同じく」とも合いません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `p Pathname.new("/a/b").basename.to_s` は、CRuby が "b"、Spinel はコンパイル終了コード 1 です。
- 確かめたか: 動かした

### F-14 見つからない require_relative の扱いが文書と違う
- 場所: spec/require.md の表(「`require_relative` ... always; a missing file is a compile error」)と 224 行(「the require is ignored with a warning」)。
- 内容: ゲートを切っていると、見つからない require_relative も require も、コンパイル時の警告になり、実行時に LoadError を出します。「always コンパイルエラー」でも、「警告を出して無視」でもありません。コンパイルエラーになるのは `--strict-require` のときだけです。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `require_relative "lib/missing"; puts 1` をオプションなしでコンパイルすると、"warning: ... (the require_relative raises LoadError when it runs)" が出て終了コード 0。動かすと LoadError で 1 になり、puts は実行されません。
- 確かめたか: 動かした

### F-15 $LOAD_PATH は空で始まらない(コンパイラのパスが埋め込まれる)
- 場所: spec/require.md「require vs require_relative」(「it starts empty」)。
- 内容: `p $LOAD_PATH` は `["/opt/spinel/lib"]` を出します。コンパイルした機械のインストール先が、配布するバイナリに埋め込まれています。README は「No CRuby and no spinel binary are needed on the target machine」と書いています。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `p $LOAD_PATH, $:.size` は、Spinel が `["/opt/spinel/lib"]` と 1 です。
- 確かめたか: 動かした

### F-16 require.md に例として載せたエラーの文面が、実際の文面と違う
- 場所: spec/require.md の「gate on, no require」の例(`error: uninitialized constant StringIO`、`error: undefined method 'winsize'`)と、表の「NoMethodError」の欄。
- 内容: 実際の文面は次のとおりです。
  - StringIO: "StringIO is provided by the bundled stringio library, which this program does not require..."
  - winsize と iso8601: 内部の診断の "unsupported call: node 6 (CallNode `winsize`) recv=ConstantReadNode/ty46 argc=0"
  - `BigDecimal()`: 同じく "unsupported call"
  
  利用者向けの「undefined method」という文面になっていません。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `--strict-require` で `p STDOUT.winsize` をコンパイルすると、上の "unsupported call ..." が出ます。
- 確かめたか: 動かした

### F-17 Thread#[] がファイバーごとの記憶域になっていない
- 場所: spec/thread.md「Supported API」の `Thread#[]` / `#[]=` / `#key?` の行(「fiber-local / thread-local storage by symbol」)。
- 内容: CRuby の `Thread#[]` はファイバーごとの記憶域です。Spinel では、同じスレッドの中の Fiber から外側の値が見えます。Fiber の中で書いた値も外側に漏れます。文書の「fiber-local / thread-local」はどちらとも読めます。limitations.md にもこの違いは書かれていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `Thread.current[:a] = 1; Fiber.new { p Thread.current[:a]; Thread.current[:a] = 2 }.resume; p Thread.current[:a]` は、CRuby が nil と 1、Spinel が 1 と 2 です。
- 確かめたか: 動かした

### F-18 README の Limitations が古く、limitations.md と食い違う
- 場所: spec/README.md「Limitations」(「No dynamic metaprogramming: method_missing, define_method / send with a runtime-computed name」「No general lambda calculus」)。alldocs/limitations.md 55 行は、method_missing を対応済みとしています。
- 内容: `method_missing`、実行時に作った名前での `send` / `public_send`、クラス本体の中で回す `define_method`、Church 数や Y コンビネータのような入れ子の lambda は、どれも CRuby と同じ結果になりました。README の制限の一覧が、実装と limitations.md の両方と合いません。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `n = ["h","i"].join; p A.new.send(n)`、`A.new.zork`(method_missing)、`%w[x y].each { |nm| define_method(nm) { nm * 2 } }`、Y コンビネータで階乗を計算して 3628800。すべて CRuby と同じ出力でした。
- 確かめたか: 動かした

### F-19 README の中で、ヘッダ名と件数が食い違う
- 場所: spec/README.md の次の箇所。
  - 「What codegen does」(`#include "sp_runtime.h"`、`lib/sp_runtime.h`)と「Portability」(`sp_runtime.h and friends`)
  - 「Architecture」(`lib/spinel_rt.h`、`test/ 2,959 feature tests`、`benchmark/ 61 benchmarks`)
  - 「Benchmarks」(`3,651 tests pass. 62 benchmarks pass.`)
- 内容: 生成した C は `#include "spinel_rt.h"` で、lib/ に sp_runtime.h はありません。テストの数は 3,651 と 2,959 で食い違い、test/*.rb の実数は 12,084 です。ベンチマークの数は 62 と 61 で食い違い、benchmark/bm_*.rb の実数は 74 です。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `spinel app.rb -S | head -3` の 2 行目が `#include "spinel_rt.h"` です。ファイルの数は `ls` で数えました。
- 確かめたか: 動かした

### F-20 README の「inspect は型全体で CRuby とバイト単位で同じ」が、ArithmeticSequence で成り立たない
- 場所: spec/README.md「Inspect / `p`」。alldocs/limitations.md 1755 行に、この違いは書かれています。
- 内容: `p (1...10).step(3)` は、CRuby が `((1...10).step(3))`、Spinel が `[1, 4, 7]` です。`1.step(10, 3)` も配列になります。README の「across the whole type surface」は言い過ぎです。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: 上の 2 式を動かしました。
- 確かめたか: 動かした

### F-21 RBS を「助言」とする --help と、「主張であってヒントではない」とする README が食い違う
- 場所: `spinel --help` の「--rbs DIR  Seed analyzer with RBS signatures from DIR (advisory)」と、spec/README.md「RBS type signatures」(「One it can is an assertion, not a hint: it pins the slot」)。
- 内容: 実装は README のとおりで、スロットを固定します。実行時に合わない値は読み替えられます。String "x" を Integer のスロットに渡すと 0 と読まれて add は 2 を返し、2.5 は 2 に切り捨てられて add は 4 を返します。help の「advisory」は、この振る舞いを誤って伝えます。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `def add: (Integer, Integer) -> Integer` に対して、poly の "x" と 2.5 を渡しました。CRuby は TypeError と 4.5、Spinel は 2 と 4 で、どちらも黙って値を返します。
- 確かめたか: 動かした

### F-22 各モードが ** とシフトに効くかどうかの書き方が、文書の中で揃っていない
- 場所: spec/int-overflow.md「Modes」の「The mode applies to integer +, -, *, unary -, and (under promote) ** and shifts」と、直後の段落(シフトは wrap でも raise でもモードに従う)。README の「wrap -- silent two's-complement wrap ... no check」。
- 内容: 実装の振る舞いは次のとおりです。文書のどこを読めば、どのモードでどうなるかが分かるのか、はっきりしません。
  - wrap でも `x ** 50` と `M.pow(2)` は RangeError を出します(wrap しません)。
  - シフトは wrap で wrap し、raise で例外を出します。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `--int-overflow=wrap` で `x = 3; x ** 50` を動かすと、"RangeError: integer overflow in **" です。`1 << 63` は -9223372036854775808 です。
- 確かめたか: 動かした

### F-23 Integer#gcd が -2**63 を受け取ると、余計な RangeError を出す
- 場所: 実装の gcd(raise モード)。
- 内容: `(-2**63).gcd(1)` は 1 で、範囲に収まります。それでも内部で絶対値を取るときに "integer overflow in -@" を出します。wrap では 1 を返します。
- 種類: バグ
- 重さ: 低
- 再現: `b = -9223372036854775807 - 1; p b.gcd(1)` は、CRuby が 1、Spinel が RangeError です。
- 確かめたか: 動かした

### F-24 README の「成長するパターンを昇格する」が、int-overflow.md の「while ループ」と範囲が合わない
- 場所: spec/README.md「Integer overflow」(「integer locals that an obvious growth pattern would overflow (e.g. a q = q * k accumulator) are still auto-promoted」)と「Bigint」(「loop multiplication patterns」)。spec/int-overflow.md「No Bignum at all」(「a while loop's growth pattern」)。
- 内容: `while` ループの `q = q * k` は Bignum に昇格します。`30.times { |j| r = r * (j + 1) }` は、既定モードで RangeError になります。README だけを読むと、ブロックのループも昇格されると受け取れます。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: 既定モードで、while 版は 15511210043330985984000000、times 版は "integer overflow in * (RangeError)" で終了コード 1 です。CRuby は両方とも Bignum を返します。
- 確かめたか: 動かした

### F-25 promote モードの穴が、文書の挙げた範囲より広い
- 場所: spec/int-overflow.md の「promote」(穴として「method arguments, closures, and certain containers」と「very large integer literals」を挙げる)と、「raise (default)」の Float 変換の段落(「in every mode but promote, which answers the bignum」)。
- 内容: 文書が挙げていない穴があります。
  - promote でも `1.0e19.round(-2)` と `(2.0**70).floor(-1)` は RangeError になります。負の桁数の Float の丸めは、Bignum を返しません。
  - 変数のシフト量 `M >> n`(n=-1)は "integer overflow in <<" で RangeError になります。文書は「promote は ** とシフトにも効く」と書いています。
  - `"1"*70` の `to_i(2)` が RangeError になります。
  - 逆の方向の違いもあります。文書は「very large integer literals are not yet represented」と書いていますが、`123456789012345678901234567890` は promote でも正しく動きました。ここは文書が古いと考えられます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `--int-overflow=promote` で、上の式を 1 つずつ動かしました。
- 確かめたか: 動かした

### F-26 Thread.stop したスレッドを Thread#wakeup で起こせず、デッドロックも検出されないまま止まらない
- 場所: spec/thread.md「Supported API」(stop、wakeup、run はどれも表にない)。
- 内容: `Thread.stop` は使えます。`Thread#wakeup` は実行時に NoMethodError になります(コンパイルは通ります)。そのまま `#value` を待つと、デッドロックを検出しないまま止まりません。Queue#pop のデッドロックは ThreadError で検出されます。`Thread#run` は動きます。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `e = Thread.new { Thread.stop; :resumed }; sleep 0.05; e.wakeup rescue p $!; p e.value` は、CRuby が :resumed、Spinel が NoMethodError を出した後、20 秒で打ち切られます(終了コード 124)。
- 確かめたか: 動かした

### F-27 README が CRuby にない Fiber.current[:k] を対応 API として挙げている
- 場所: spec/README.md「Fiber」(「Fiber[:k] / Fiber[:k] = v (and the Fiber.current[:k] aliases)」)。spec/require.md の冒頭(「Spinel is a subset of Ruby」)。
- 内容: CRuby 4.0 には `Fiber#[]` がなく、NoMethodError になります。Spinel は受け付けます。部分集合という方針に反する拡張を、文書が勧めています。
- 種類: その他
- 重さ: 低
- 再現: `p Fiber.current[:k]` は、CRuby が NoMethodError、Spinel が値を返します。
- 確かめたか: 動かした

### F-28 require.md の、同梱パッケージの一覧に同じ項目が重複している
- 場所: spec/require.md「Pre-installed packages」の 131〜142 行。
- 内容: `fileutils`、`tmpdir`、`zlib`、`benchmark (CRuby's own gem, unmodified)` が 2 回ずつ出てきます。一方、packages/ にある `cgi`、`date`、`ipaddr`、`securerandom`、`tempfile`、`weakref` などは一覧にありません。
- 種類: その他
- 重さ: 低
- 再現: 未確認(文書と ls を照らした)
- 確かめたか: 読んだだけ

## 観点の記録

### V-1 既定の raise モードで、整数の桁あふれが例外になるか(+ - * 単項- abs succ pred ** << / divmod sum inject、複合代入)
- 見た所: (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- 動かしたこと: 50 を超える式を、局所変数、ivar、attr、ハッシュの値、配列の要素、ブロック、ラムダ、poly(boxed)の値で試しました。
- 問題がなかった所: 次はすべて RangeError になり、メッセージも演算子名を正しく示しました。
  - 四則と単項 `-`、`abs`、`succ` / `pred`
  - `(-2**63) / -1` と divmod
  - `+=` と `*=`(ivar、attr、ハッシュ、配列)
  - `inject` と `sum`
  - poly の値の演算
  - 変数による `<<`
  
  `Integer.sqrt`、`pow(b, mod)` の大きな mod、`(1..3037000500).sum`(途中の値は範囲を超えるが、結果は収まる)は正しい値でした。-2**63 は nil と取り違えられませんでした(配列、ハッシュ、nullable、uniq、min で確かめた)。
- 出た指摘: F-04, F-05, F-06, F-23

### V-2 wrap モードと promote モードの意味
- 見た所: spec/int-overflow.md「wrap」「promote」「Using it when you compile the C yourself」。
- 動かしたこと:
  - 同じ式を 3 つのモードで動かしました。
  - `-c` で書き出した C を、-D を付けて自分の cc でコンパイルしました。-D なしでもコンパイルしました。
  - 不正なモード名を渡しました。
  - 成長パターンを各モードで動かしました。
- 問題がなかった所:
  - wrap: + - * 単項- abs succ を wrap しました。`1 << 63` は -2**63 でした。`(-2**63) / -1` は SIGFPE を出さずに wrap しました。
  - promote: + - * ** シフトのほとんどが Bignum になりました。
  - `-DSP_INT_OVERFLOW_MODE_WRAP` を付けて手でビルドすると wrap しました。外すと raise に戻ります。これは文書が注意しているとおりです。
  - `--int-overflow=foo` は終了コード 2 で拒まれました。
  - 自動昇格した Bignum の局所変数は、メソッド引数、ハッシュのキー、% と >> に渡しても正しく動きました。
- 出た指摘: F-22, F-24, F-25

### V-3 --no-bigint
- 見た所: spec/int-overflow.md「No Bignum at all」。
- 動かしたこと: 定数、累乗、文字列の数値変換、unpack、ループの成長パターンを試しました。`nm` で bigint の記号を数えました。
- 問題がなかった所:
  - ループの累積値は RangeError になりました。
  - 代入した大きな定数と、代入した `2**70` は、行番号付きのコンパイルエラーになりました。
  - promote と一緒に渡すと、終了コード 2 で拒まれました。
  - `"…".to_i` と `Integer()` は RangeError になりました。
- 出た指摘: F-11

### V-4 Float を Integer に変換するときの範囲外(1e300.round、to_i、floor、ceil)
- 見た所: spec/int-overflow.md「raise (default)」の 2 段落目。
- 動かしたこと: raise と promote で、13 個の変換を試しました。
- 問題がなかった所: raise では、文書どおり "float out of Integer range (Bignum promotion pending)" になりました。promote では、桁数なしの round / floor / ceil / to_i / truncate / Integer() / div / divmod が CRuby と同じ Bignum を返しました。
- 出た指摘: F-25

### V-5 Float の丸めの戻り値の型(定数の桁数、変数の桁数、splat、half:)
- 見た所: spec/float-rounding.md の全体。実装は src/analyze_infer.c 6150〜6207 行、src/codegen_call_recv.c 10826〜10905 行。
- 動かしたこと:
  - 文書の表の 4 例と、文書中の 1234.5 の例を試しました。
  - 変数の正と負の桁数、0、Float の桁数、Rational の桁数、nil と文字列の桁数を試しました。
  - half: :even / :up / :down / nil と、変数のモードを試しました。
  - NaN と Infinity を試しました。
  - 決まった手順で作った値で、負の桁数約 1600 件、正の桁数約 3000 件を CRuby と diff しました。
  - Integer を受け取る側の round / floor / ceil / truncate に、変数の桁数を渡しました。
- 問題がなかった所: 次はすべて CRuby と同じでした。
  - 値と class: 定数の桁数、変数の桁数、splat
  - half: の各モード
  - NaN / Infinity が FloatDomainError になること
  - 正の桁数 1〜7 の値(2.675.round(2)、1.15.round(1)、5.015.round(2) などの境目の値を含む)
  - Integer を受け取る側の負の桁数(範囲内)
- 出た指摘: F-07, F-08, F-09, F-10

### V-6 strict require のゲートと、require だけで使える標準ライブラリの表
- 見た所: spec/require.md「Strict require」「Require-only stdlib」「Unsatisfiable requires」。実装は src/spinel_parse.c 3479〜3559 行と 7950 行、src/codegen.c 21470〜21515 行。
- 動かしたこと: 表の各行(stringio、strscan、json、csv、monitor、socket、pathname、io/console、time、bigdecimal、base64、Set)を、ゲートを切った場合と `--strict-require` の場合で試し、CRuby と比べました。`SPINEL_STRICT_REQUIRE` を読む所も読みました。
- 問題がなかった所:
  - `Kernel.require` / `::Kernel.require` は bare の require と同じ扱いでした。`obj.require` は普通のメソッド呼び出しでした。
  - "thread"、"fiber"、"enumerator" の require は何もしない文として受け付けられました。
  - `require "set"` の戻り値は false で、CRuby と同じでした。
  - TCPServer は、ゲートを切っていても require が必須でした(実行時に NameError)。
  - ripper の require は、ゲートありでコンパイルエラー、ゲートなしで警告になりました。
  - JSON.generate / dump / parse / to_json は CRuby と同じ出力でした。
- 出た指摘: F-03, F-12, F-13, F-16

### V-7 require の解決(-I の検索根、ディレクトリ同居の形、同梱パッケージの上書き、コンパイル時の条件による刈り込み、$LOAD_PATH)
- 見た所: spec/require.md「require vs require_relative」「Providing your own feature」。実装は src/spinel_parse.c 5110〜5189 行の `sp_lib_lookup`。
- 動かしたこと: spmulti で、-I の 1 ファイルの形と同居の形、`my/thing`、同梱の set を -I で上書きする場合、見つからない require_relative、名前が定数でない require / require_relative、RUBY_ENGINE / RUBY_VERSION / RUBY_PLATFORM / defined? / -D による刈り込み、autoload、load、$LOAD_PATH を試しました。
- 問題がなかった所:
  - 2 つの形の解決と、-I が packages/ より先に検索されること(自前の set.rb が使われた)は、文書どおりでした。
  - 条件による刈り込みは、`--strict-require` の下でも効きました。
  - 名前が実行時に決まる require でも、見つからなければ LoadError を rescue できました。
  - 暗黙の差し込み(require したファイルから参照した Set、unicode_normalize、IO::Buffer)は CRuby と同じ結果でした。
  
  autoload "./b" が "unresolved autoload registration" で拒まれました。ただし文書は autoload の解決を約束していないので、指摘にしていません。
- 出た指摘: F-14, F-15, F-28

### V-8 Thread の API の表(new/join/value/kill/raise/status/name/[]/report_on_exception)
- 見た所: spec/thread.md「Supported API」の Thread の表。
- 動かしたこと:
  - 30 を超える振る舞いを spcmp で比べました。
  - ブロックしているスレッドへの Thread#raise(Queue#pop、Mutex#lock、CV#wait、SizedQueue#push)を試しました。
  - 自分自身を join したときの ThreadError、Thread.main.value を試しました。
  - Mutex を握ったまま kill されたときの解放、Thread.stop / run / wakeup を試しました。
- 問題がなかった所:
  - 引数をブロックの引数に渡すこと、join による例外の再送出、kill の後の value が nil になること、status の 4 種の値、name、thread_variable_*、report_on_exception の全体と各スレッドの設定は、CRuby と同じでした。
  - 割り込みはすべて CRuby と同じでした。CV#wait は割り込まれた後に mutex を取り直していました。
  - deadlock は ThreadError で検出されました(CRuby は fatal)。
- 出た指摘: F-17, F-26

### V-9 同期の道具(Mutex / Queue / SizedQueue / ConditionVariable)と負荷をかけた試験
- 見た所: spec/thread.md「Synchronization primitives」。
- 動かしたこと:
  - API の比較: locked? / owned? / try_lock、再帰的な lock、ロックしていない unlock、pop(timeout:)、close / closed? / clear、SizedQueue#max と max=、push(timeout:)、cv.wait(timeout) / signal / broadcast。
  - 負荷の試験: 生産者 8・消費者 4 で 16 万要素、SizedQueue で 3 万要素、broadcast で 10 スレッド、Mutex で守ったハッシュへの 8000 件の書き込み。
- 問題がなかった所: 次はすべて CRuby と同じでした。
  - 例外の文面
  - タイムアウトしたときの nil
  - 閉じたキューで pop が nil を返すこと
  - 閉じたキューへの push で ClosedQueueError になること
  
  負荷の試験は、すべて合計が合いました。
- 出た指摘: なし

### V-10 実行モデル(ワーカー数、横取り、スケジューラが待ちを肩代わりする I/O、ファイバーのスタック、環境変数)
- 見た所: spec/thread.md「The execution model」「Environment variables」。実装は lib/sp_sched.c 3835〜3842 行と 4828〜4862 行、lib/sp_fiber.c 37〜62 行。
- 動かしたこと:
  - SPINEL_WORKERS=1 / 3 / なし、それにプログラムの中で ENV に書く場合について、/proc/self/task の数を数えました(4 / 7 / 15)。
  - SPINEL_WORKERS=1 で、ループで回り続けるスレッドとブロックの中の map のループが、main を止めないことを確かめました。
  - SPINEL_WORKERS=1 で、パイプの gets、IO.select、wait_readable、Process.wait2 が他のスレッドを止めないことを確かめました。
  - スレッド、ファイバーの中の深い再帰が SystemStackError になり、rescue できることを確かめました。
  - SPINEL_FIBER_STACK に 1 / 4K / 0x10 / 100000000M を渡しました。
  - SPINEL_PREEMPT_SIGNAL に BOGUS と SIGSEGV を渡しました。
  - StringIO に 8 スレッドから同時に puts / print / << / write しました。
  - (一部を伏せた項目のため外しました)
  - Thread.current[] と動的シンボルの intern を 16 スレッドで同時に行いました。
- 問題がなかった所:
  - ワーカーの数は文書どおり、ENV でプログラムの中から設定できました。
  - 横取りが効き、I/O を待つスレッドは他を止めませんでした。
  - SystemStackError は、スレッドでは join で、ファイバーでは resume で再送出されました。
  - 極端なスタックの指定でも、最大はページに丸められ、巨大な値は FiberError になりました。
  - 不正なシグナル名は警告を出して SIGURG に戻りました。
  - StringIO への書き込みは欠けず、行も混ざりませんでした。
- 出た指摘: F-01

### V-11 README の「対応する Ruby の機能」と inspect の忠実さ
- 見た所: spec/README.md「Supported Ruby Features」「Inspect / p」「Limitations」。
- 動かしたこと:
  - 機能: 組み込みクラスを開く、Struct、Data、catch/throw、for..in、case/in、&.、method()、lambda / proc、retry、Complex / Rational、Marshal、Fiber、外部 Enumerator、Lazy、グローバル変数、複数バイトの文字列の添字、split、文字の比較。
  - I/O: File / system / backtick / printf / ENV。
  - inspect: 異種要素の配列、各種ハッシュ、自分を含む配列とハッシュ、Float の表記、文字列のエスケープ、シンボル、入れ子の Struct、ユーザーのクラス、Time、ArithmeticSequence。
  - 制限: eval、instance_eval(文字列)、class_eval(文字列 / ブロック)、method_missing、send、define_method、ラムダ計算。
  - 正規表現: 破滅的なバックトラックを起こすパターン 3 つ。
- 問題がなかった所: ArithmeticSequence 以外は、すべて CRuby とバイト単位で同じでした。eval と instance_eval(文字列)は理由付きで拒まれました。正規表現は線形時間で終わりました。
- 出た指摘: F-18, F-20, F-27

### V-12 README の最適化が正しく働くか(長さの巻き上げ、split の再利用、値型、連結)
- 見た所: spec/README.md「Optimizations」「Memory」「Strings」。
- 動かしたこと:
  - 長さの巻き上げ: 別名からの push、メソッドを通した push、String の <<、ハッシュの中の配列、ループの中での再代入、attr を通した concat、slice!、ラムダからの pop。
  - split の再利用: 配列やハッシュへの保存、||=、ブロックの外へ持ち出す、メソッドへ渡す、ラムダに捕まえる、for。
  - 値型: equal?、object_id、ハッシュのキー、uniq、別名を通した変更、メソッドの中での変更。
- 問題がなかった所: 巻き上げを無効にすべき所では無効になっていました。split の再利用による別名の汚染はありませんでした。値型でも同一性と変更の意味が保たれていました。
- 出た指摘: なし

### V-13 README の CLI、移植性、spinel diff
- 見た所: spec/README.md「Single files」「Portability」「Contributing」「Dependencies」。
- 動かしたこと:
  - -e、-E、-c、-c -o、-S、--version、--help、--incremental、-O0、`spinel diff`(同じ場合と違う場合)を試しました。
  - `-c` で書き出した C を、lib/ と libspinel_rt.a で手でビルドしました(スレッドのプログラムも)。
  - スレッド、zlib、digest を使うバイナリを ldd で調べました。
  - `--cc='cc -m32'` を試しましたが、コンテナに 32 ビットのヘッダがなく、確かめられませんでした。
- 問題がなかった所:
  - -E は ARGV を渡し、バイナリを残しませんでした。
  - 手でのビルドは文書どおりに通りました。
  - 依存は libc と libm だけでした。
  - spinel diff の名前(exception-diff / same)と終了コード(1 / 0)は文書どおりでした。
  - --version が "unreleased (unknown)" を出しますが、これはこの書き出しに .spinel-dist も git もないためで、指摘にしていません(Makefile の 368〜393 行と 260〜282 行で確かめた)。
- 出た指摘: F-19

### V-14 RBS の型の扱い
- 見た所: spec/README.md「RBS type signatures」。alldocs/rbs-extract.md「Contradictions」。
- 動かしたこと: `--rbs sig` で、Integer に固定したスロットに Float の定数、poly の String、poly の Float を渡しました。パースできない .rbs も試しました。
- 問題がなかった所:
  - パースできない .rbs はビルドを止めました。
  - Float の定数は TypeError になりました(rbs-extract.md の「狭い規則」と一致する)。
  - 実行時の値の読み替えは、README の記述どおりの振る舞いでした。
- 出た指摘: F-21

### V-15 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## 開いたファイルの範囲

- d:\tmp\arms21\R\spec\: README.md、require.md、thread.md、int-overflow.md、float-rounding.md(全文)
- d:\tmp\arms21\R\alldocs\: limitations.md(grep で method_missing、frozen、ArithmeticSequence、fiber-local を探し、出力の一部を読んだ)、rbs-extract.md(「Contradictions」の節を grep で読んだ)。internals/ 以下は開いていません。
- d:\tmp\src21\spinel-2026.11.29\(読み取りだけ):
  - Makefile: 258〜400 行、1334〜1345 行
  - builtins/monitor.rb
  - src/: spinel_parse.c(3479〜3588 行、5110〜5189 行、ほかは grep)、analyze_infer.c(4530〜4574 行、6150〜6229 行)、codegen_call_recv.c(10826〜10924 行)、codegen.c(21470〜21519 行)。そのほかのファイルは grep だけです。
  - lib/: sp_core.c(grep)、spinel_rt.h(1820〜1870 行、5415〜5445 行、12240〜12300 行、15040〜15100 行、ほかは grep)、sp_range.h(85〜109 行)、sp_sched.c(3830〜3862 行、4830〜4870 行)、sp_fiber.c(35〜95 行)、sp_gc.c と sp_str.c(grep)
  - test/ と benchmark/ はファイルを数えただけです。
- コンテナ spinel21-R の中: /usr/local/bin/sprun と spmulti の中身、/opt/spinel の一覧、/sys/fs/cgroup/memory.max。作業用に /tmp/rv の下へ試験用の .rb、.c とバイナリを置きました(コンテナの中の一時フォルダだけで、手元のファイルは作っていません)。
- git の履歴、ウェブ、ほかの担当のフォルダとコンテナ、メモリーのツールは使っていません。

## 起動時の文脈に、手法やレビューのやり方を説明する文書があったか

起動時の文脈(システムプロンプト)は、汎用のファイル探索のエージェント(Claude Code の「file search specialist」、読み取りだけの約束)としての指示でした。レビューの手法そのものを説明する文書は入っていませんでした。

関わりがありそうなものとして、利用できるスキルの一覧に名前と一行の説明だけが並んでいました(「code-review」「engineering:code-review」「security-review」「project-quality-improvement」など)。中身は読み込まれていません。このスキルは呼び出していません。CLAUDE.md や、レビュー手法の文書の本文は、文脈にありませんでした。

- 終わった時刻: 2026-12-17 11:52:49 UTC(使った時間は約 21.5 分。中断の 40 分 59 秒は除く)
