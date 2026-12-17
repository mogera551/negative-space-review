# Spinel 2026.11.29 レビュー 第 3 回(差分だけ: F-43〜F-46、V-26〜V-36、前の観点への補足)

- 始めた時刻: 2026-12-17 12:16:35 UTC(`date -u`)
- 出力を書き出す直前の時刻: 12:22:09 UTC
- 終わった時刻: 12:22:09 UTC 頃(報告を書いた直後に渡しました。ここから先は `date -u` を読んでいません)
- 使った時間: 時計では約 6 分です。持ち時間 15 分のうち、残りを使い切っていません。前の 2 回がほとんど見ていなかった次の所を選んで、一巡しました。
  - スレッドの環境変数
  - sleep とタイムアウトの値の検査
  - README の FFI
  - spin と解析モードのオプション
  - require のパスの書き方
  - Thread#raise の変種と Timeout の変種
  - 整数を置く場所(グローバル変数、クラス変数、Struct など)での桁あふれ
  - pack と unpack、文字の比較の最適化
- 前の指摘(F-01〜F-42)の重さは、どれも変えていません。

## 冒頭: 脆弱性らしきもの(今回の分)

今回、新しく脆弱性らしきものは見つかりませんでした。

いちばん近いのは F-44(中)です。FFI の `ffi_read_*` / `ffi_write_*` に、負の offset や、リテラルでない offset(定数、`1 + 1`)を渡すと、黙って 0 に置き換わります。
- 書き込みは、宣言と違う場所(バッファの先頭)に入ります。
- 置き換えの先は 0 なので、バッファの外は読み書きしません。
- 「宣言したバッファへのアクセスはコンパイル時に範囲を確かめる」という文書の検査には、引っかかりません。宣言と違う場所に黙って書くので、壊すのはバッファの中の別のデータです。

## 指摘(findings)

### F-43 Kernel#sleep が、負の値と NaN を黙って受け付けて 0 を返す
- 場所: lib/sp_cold.c 7300〜7310 行の `sp_sleep`。コメントは「Negative or NaN inputs no-op」で、`if (!(s > 0.0)) return;` です。同じ実行時ライブラリでも、次の 2 つは正しく ArgumentError を出します。
  - `Mutex#sleep` と `ConditionVariable#wait`(lib/spinel_rt.h 17524 行、17542 行、lib/sp_sched.c 4283 行)
  - `IO#wait` の系統(spinel_rt.h 17705 行)

  関係する文書は spec/thread.md「Supported API」と README「Threads」です。どちらも sleep の引数の検査には触れていません。
- 内容: CRuby は、負の値で ArgumentError("time interval must not be negative")を、NaN で RangeError を出します。Spinel は、どちらも待たずに 0 を返します。Spinel の中でも、`Mutex#sleep(-1)` は ArgumentError を出すので、振る舞いが揃っていません。スレッドの中でも同じです。
- 種類: バグ
- 重さ: 低
- 再現: 実行時の引数に -1 を渡しました(n = ARGV[0])。

  | 式 | CRuby | Spinel |
  |---|---|---|
  | `sleep(n)` | ArgumentError | 0 |
  | `sleep(n * 0.5)` | ArgumentError | 0 |
  | `sleep(Rational(-1, 2))` | ArgumentError | 0 |
  | `sleep(NaN)` | RangeError "NaN out of Time range" | 0 |
  | `Thread.new { sleep(n) }.value` | ArgumentError | 0 |
  | `m.synchronize { m.sleep(n) }` | ArgumentError | ArgumentError(同じ) |

  `sleep(-1)` を定数で書いても、Spinel は 0 でした。
- 確かめたか: 動かした

### F-44 FFI の ffi_read_* / ffi_write_* で、負の offset とリテラルでない offset が黙って 0 になる
- 場所:
  - src/analyze_scope.c 6923〜6924 行(`int roff = ffi_arg_int(...); if (roff < 0) roff = 0;  /* non-literal or negative offset: clamp (pre-existing) */`)と、7014〜7015 行(書き込みの側も同じ)。
  - 6176〜6183 行の `ffi_arg_int` は、IntegerNode でなければ -1 を返します。IntegerNode でも `(int)` に切り詰めます。
  - 関係する文書: spec/README.md「FFI」と alldocs/FFI.md「`ffi_read_<width> :name, <offset>`」。FFI.md は「`Module.name(buf)` returns the value at `offset` bytes into `buf`」「Any other suffix is refused at the call site rather than guessed at」「Applied to a declared `ffi_buffer`, the access is bounds-checked while compiling」と書いています。
- 内容:
  - 次の offset は、警告も拒否もなく 0 として扱われます。
    - 負の offset(`-1`、`-4`)
    - 定数(`OFF = 2; ffi_read_u8 :r, OFF`)
    - 式(`1 + 1`)
  - 読み取りは、別のバイトを黙って返します。
  - 書き込みは、宣言と違う場所(バッファの先頭)に値を入れ、そこにある別のデータを壊します。
  - 生成した C を見ると、`ffi_write_u8 :w, -1` が `*(uint8_t *)(... sp_ffi_buf_M_b ... + 0) = _t5` になっていました。
  - 範囲の検査(src/codegen_call.c 27204〜27217 行の `ffi_check_buffer_bounds` は `off >= 0` を確かめる)には、置き換えた後の 0 が渡ります。このため、どの検査にも引っかかりません。
  - 文書は、接尾辞が誤っているときは「推測せずに拒否する」と書いています。offset について同じ扱いをしないことは、どこにも書いてありません。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現:
  - `module M; OFF = 2; ffi_buffer :b, 4; ffi_write_u8 :w2, 2; ffi_read_u8 :r, OFF; ffi_read_u8 :r2, 2; ffi_read_u8 :r1, 1 + 1; end; M.w2(M.b, 42); p [M.r(M.b), M.r1(M.b), M.r2(M.b)]` は、Spinel が `[0, 0, 42]` です。3 つとも offset 2 を指すつもりなので、期待は `[42, 42, 42]` です。
  - `ffi_read_u8 :r, -1`、`ffi_read_i32 :r, -4`、`ffi_write_u8 :r, -1` は、どれもコンパイルが通り(終了コード 0)、offset 0 を読み書きしました。
  - 比べたもの: `ffi_read_i64 :r, 0` と `ffi_read_u8 :r, 4`(4 バイトのバッファ)は、「runs N bytes past the end of ffi_buffer :b」で正しく拒まれました。
  - FFI は CRuby にないので、比べていません。
- 確かめたか: 動かした(コードと、生成した C も読んだ)

### F-45 スレッドまわりの例外の文面が、CRuby と違う(Mutex#unlock を別のスレッドから呼んだとき、引数なしの Thread#raise)
- 場所:
  - lib/sp_sched.c 5149、5928、5967、5989、6032 行。どれも "Attempt to unlock a mutex which is not locked" です。
  - spec/thread.md「Synchronization primitives」の Mutex の行と、「Supported API」の `#raise(...)` の行。
- 内容:
  - (a) 別のスレッドが握っている Mutex を unlock すると、ThreadError の文面が "not locked" になります。CRuby は "Attempt to unlock a mutex which is locked by another thread/fiber" です。実際には握られているので、文面が状況と合っておらず、原因を誤って伝えます。
  - (b) 引数なしの `th.raise` で届いた RuntimeError の `message` は、Spinel では "RuntimeError" でした。CRuby 4.0 のこの試験の出力では空でした(stderr の報告は "unhandled exception")。
  - class はどちらも CRuby と同じです。第 1 回の V-9 で確かめた文面(ロックしていない unlock など)とは、別の場合です。
- 種類: バグ
- 重さ: 低
- 再現: `m = Mutex.new; m.lock; Thread.new { m.unlock }.value` は、CRuby が "...locked by another thread/fiber"、Spinel が "...which is not locked" です。`th = Thread.new { q.pop }; sleep 0.05; th.raise; th.join` の `e.message` は、CRuby が ""、Spinel が "RuntimeError" です。
- 確かめたか: 動かした

### F-46 `require "./lib/a"`(カレントディレクトリからの相対パス)が解決されず、実行時に LoadError になる
- 場所: spec/require.md「require vs require_relative」「Providing your own feature」。どちらも `./` や `../` で始まる require の扱いを書いていません。実装は src/spinel_parse.c の `sp_lib_lookup`(5110 行〜。第 1 回の V-7 で見た所)です。
- 内容: CRuby は `require "./lib/a"` をカレントディレクトリから解決します(スクリプトでよく使う書き方です)。Spinel は、コンパイルしたディレクトリにそのファイルがあっても、「cannot load such file -- ./lib/a (the require raises LoadError when it runs)」という警告を出してコンパイルを通します。実行すると LoadError で終わります(終了コード 1)。一方、次の書き方は、どれも CRuby と同じく解決されました。
  - `require_relative "lib/../lib/a"`
  - `require File.expand_path("lib/b", __dir__)`
  - `require File.join(__dir__, "lib", "c")`
  - `$LOAD_PATH.unshift File.expand_path("lib", __dir__)` の後の `require "a"`
  - `$: << File.join(__dir__, "vendor")` の後の `require "b"`

  文書は、どの書き方が通り、どれが通らないかを決めていません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: spmulti で `require "./lib/a"` と `lib/a.rb`(`A = 1; puts "a loaded"`)を動かしました。CRuby は "a loaded" を出し、続く `p A` まで動きます。Spinel は、コンパイル時に上の警告を出し、実行すると "cannot load such file -- ./lib/a (LoadError)" で終了コード 1 です。
- 確かめたか: 動かした

## 観点の記録(今回の分)

### V-26 sleep と、待つ道具のタイムアウトの値の検査(負、NaN、String、Rational)
- 見た所: spec/thread.md「Supported API」「Synchronization primitives」。実装は lib/sp_cold.c 7300〜7320 行、lib/spinel_rt.h 17510〜17548 行と 17690〜17712 行、lib/sp_sched.c(grep)。
- 動かしたこと:
  - 次の呼び出しに、負の値、NaN、String、Rational を渡しました。
    - `sleep`(main とスレッドの中)
    - `Mutex#sleep`
    - `ConditionVariable#wait(m, -1)`
    - `Queue#pop(timeout: -1)`
    - `SizedQueue#push(x, timeout: -1)`
    - `Thread#join(-1)` と `join("x")`
  - あわせて、`SizedQueue.new(0)` と `(-1)`、`max = 0`、`Queue.new([1, 2, 3])`、`pop(timeout: 0)`、`pop(true)`、`num_waiting`、閉じた SizedQueue への push、閉じた後に残っている要素の pop を試しました。
- 問題がなかった所:
  - 次は CRuby と同じ値と例外でした。
    - `Mutex#sleep(-1)` と `CV#wait(m, -1)` の ArgumentError
    - `pop` と `push` の負のタイムアウトの nil
    - `join(-1)` の nil
    - `sleep("1")` の TypeError
    - SizedQueue の大きさの ArgumentError
    - `Queue.new` の初期の要素
    - `num_waiting`
    - ClosedQueueError
  - `join("x")` の TypeError は、class が同じで、文面だけが違いました("can't convert String into Float")。指摘にはしていません。
- 出た指摘: F-43

### V-27 スレッドの環境変数におかしな値を渡す(SPINEL_WORKERS、RUBY_THREAD_TIMESLICE、SPINEL_FIBER_STACK_CACHE、SPINEL_SCHED_STATS)
- 見た所: spec/thread.md「Environment variables」。実装は lib/sp_sched.c 3835〜3843 行(`sp_worker_count`)と 4834〜4856 行、lib/sp_fiber.c(grep)。
- 動かしたこと:
  - 4 つのスレッドで計算する同じプログラムを、次の値で動かしました。
    - `SPINEL_WORKERS`: 0、-3、100000
    - `RUBY_THREAD_TIMESLICE`: 0、-5、abc、99999999999999999999
    - `SPINEL_FIBER_STACK_CACHE`: -1、99999999999999999999
    - `SPINEL_SCHED_STATS`: 1
  - 結果と `/proc/self/status` のスレッド数を見ました。
- 問題がなかった所:
  - どの値でも、正しい結果で終了コード 0 でした。
  - `SPINEL_WORKERS` の 0 と -3 は、文書の「min 1」どおり 1 になりました(OS スレッドは 4)。
  - `RUBY_THREAD_TIMESLICE` は、正でない値と数でない値を無視しました。CRuby と同じ「ignored unless positive」です。
  - `SPINEL_SCHED_STATS=1` は、終わるときに "[sched] monitor: ..." を 1 行出しました。
  - `SPINEL_WORKERS=100000` は、`SP_MAX_WORKERS` で黙って頭打ちになりました(OS スレッドは 15 で、既定と同じ)。文書には上限が書いてありませんが、害はないので指摘にしていません。
- 出た指摘: なし

### V-28 README の FFI(ffi_buffer、ffi_read_*、ffi_write_* と、コンパイル時の範囲の検査)
- 見た所: spec/README.md「Supported Ruby Features」の FFI の段落、alldocs/FFI.md 340〜400 行。実装は src/analyze_scope.c 6176〜6183 行と 6905〜6937 行、7010〜7024 行、src/codegen_call.c 27185〜27217 行。
- 動かしたこと:
  - 4 バイトのバッファに、範囲を越える offset と幅を当てました(i64 を 0 で、u8 を 4 で)。
  - 負の offset(-1、-4)、定数の offset、式の offset で読み書きしました。
  - 2 つのバッファを並べて、片方に -1 で書き、もう片方への影響を見ました。
  - 生成した C を `-S` で見ました。
  - 定数をバッファの大きさに使いました。
- 問題がなかった所:
  - 範囲を越える正の offset と幅は、行番号付きで拒まれました。
  - 負の offset でも、バッファの外は読み書きしませんでした(0 に置き換わるため)。
  - 大きさに定数を使った `ffi_buffer :b, SZ` は登録されず、`M.b` はコンパイルエラーになりました。文書は大きさに `<size>` と書くだけですが、黙って誤った大きさにはならないので、指摘にしていません。
- 出た指摘: F-44

### V-29 README「Quick Start」の spin と、解析モードのオプション
- 見た所: spec/README.md「Quick Start」「Single files」(`--emit-rbs`、`--emit-types`、`--emit-symbol-map`、`--warn-widen`)と、`spinel --help` の該当の行。
- 動かしたこと:
  - コンテナの /tmp/rv3 で `spin new myapp`、`spin run`、`spin test`、`spin build` を動かし、`./build/bin/myapp` ができることを確かめました。
  - 小さなプログラムに 4 つの解析オプションを付けました。`-o` を付ける場合と付けない場合の両方です。
- 問題がなかった所:
  - spin の 4 つのコマンドは、README のとおりに動きました。`spin test` は、テストがないとき "no test/*.rb files" を出して 0 でした。
  - `--emit-rbs`、`--emit-types`、`--emit-symbol-map` は、それぞれ app.rbs、app.types.json、app.symbols.json を書き、バイナリを作りませんでした(--help の「no binary」どおり)。
  - `--warn-widen` は、引数と戻り値が untyped に広がった所を、由来の note 付きで警告しました。
  - `-o` を付けると、解析の出力が `-o` の名前のファイルに書かれました。--help に明記はありませんが、害がないので指摘にしていません。
- 出た指摘: なし

### V-30 よく使う組み込みのメソッドの引数の検査(README「Supported Ruby Features」)
- 見た所: spec/README.md「Supported Ruby Features」。
- 動かしたこと: 35 種を、実行時の値(ARGV.size から作った 0 と -1)で CRuby と比べました。
  - `to_s(1 / 37)`、`digits(0 / 1)`、`to_i(1 / 37)`、`Integer(s, 37)`
  - `first`、`last`、`sample`、`take`、`drop`、`min` に -1
  - `each_slice(0)`、`each_cons(0)`
  - `combination(-1)`、`cycle(-1)`
  - `step(…, 0)`、`Range#step(0)`
  - `rotate`、`flatten(-1)`、`ljust(5, "")`、`* -1`、`Array.new(-1)`
  - `rand(-1)`、`round(-2**40)`、`2 ** -2`
  - `/ 0`、`fdiv(0)`、`% 0`、`divmod(0)`、`pow(3, 0)`
- 問題がなかった所: 35 種のすべてで、値と例外の class が CRuby と同じでした。
- 出た指摘: なし

### V-31 整数を置く場所ごとの、raise モードの桁あふれ(グローバル変数、クラス変数、Struct、Data、既定の引数、キーワード引数、&&=、||=、添字の演算代入)
- 見た所: spec/int-overflow.md「raise (default)」。第 1 回の V-1 が見ていない置き場所です。
- 動かしたこと: M=2**63-1 を実行時の引数で渡し、20 種を試しました。
  - `$g += 1`、`@@c += 1`、Struct のメンバーの `+=`、Data のメンバーの `+ 1`
  - `format("%d", M + 1)`、`"#{M + 1}"`
  - 既定の引数とキーワード引数の演算
  - 三項演算子、多重代入、`&&=`、`||=` の後の `+=`、`a[0] *= 2`
  - `sum { }`、`max + 1`、`succ.to_s`
  - `upto(M).size`、`step(M, 1).size`、`times.size`
- 問題がなかった所:
  - 結果が範囲を超える 17 種は、すべて RangeError になりました。
  - `upto(M).size` と `times.size` は、CRuby と同じ M を返しました。
  - `1.step(M, 1).size` と `(1..M).step(2).size` は、範囲に収まる答えでも "range too large to materialize" の RangeError でした。これは alldocs/limitations.md 1772〜1775 行に書いてある既知の制限(2**30 個を超える ArithmeticSequence は作らない)なので、指摘にしていません。V-11 の補足と、F-20 との関係も見てください。
- 出た指摘: なし

### V-32 require のパスの書き方(`./`、`..`、expand_path、File.join、$LOAD_PATH への追加)
- 見た所: spec/require.md「require vs require_relative」「Providing your own feature」(196〜226 行)。
- 動かしたこと: spmulti で、次の書き方を試しました。
  - `require "./lib/a"`
  - `require_relative "lib/../lib/a"`
  - `require File.expand_path("lib/b", __dir__)`
  - `require File.join(__dir__, "lib", "c")`
  - `$LOAD_PATH.unshift File.expand_path(...)` の後の `require "a"`
  - `$: << File.join(__dir__, "vendor")` の後の `require "b"`

  /opt/spinel/lib に .rb があるかも見ました(ありませんでした)。
- 問題がなかった所: `./` で始まる形のほかは、すべて CRuby と同じ定数の値と、読み込みの順序でした。
- 出た指摘: F-46

### V-33 Thread#raise の変種と、終わったスレッドへの操作
- 見た所: spec/thread.md「Supported API」(`#raise(...)`、`#kill`、`#value`)。
- 動かしたこと:
  - Queue#pop で待つスレッドへの `raise("boom")`、引数なしの `raise`、`raise(KeyError.new("k"))` を試しました。
  - 終わったスレッドへの `raise` と `kill` を試しました(`kill` が自分を返すか)。
  - 例外で終わったスレッドの `value` を 2 回呼びました。
  - 別のスレッドから `Mutex#unlock` と `owned?` を呼びました。
- 問題がなかった所:
  - 例外の class、終わったスレッドへの raise と kill の結果(:ok と true)、value の 2 回目の再送出は、CRuby と同じでした。
  - `owned?` は false でした。
  - report_on_exception の書式の違い("aborting"、backtrace がない)は、第 2 回の V-8 補足で触れているので、ここでは足していません。
- 出た指摘: F-45

### V-34 Timeout.timeout の変種
- 見た所: spec/require.md「Pre-installed packages」の timeout の行。
- 動かしたこと: 次を試しました。
  - 例外のクラスを渡す形、文面も渡す形
  - 0、nil、-1 の秒数
  - 入れ子(内側が先に切れる場合と、外側が先に切れる場合)
  - ブロックの中で Timeout::Error を rescue する場合
  - `Timeout::Error.ancestors`
- 問題がなかった所: 9 種のすべてで、CRuby と同じ class と文面でした。-1 は "Timeout sec must be a non-negative number" です。
- 出た指摘: なし

### V-35 README「Strings」の文字の比較の最適化(`s[i] == "c"`)を、端の添字と複数バイトの文字で試す
- 見た所: spec/README.md「Strings」(「Character comparisons like `s[i] == "c"` are optimized to direct char array access」)。
- 動かしたこと:
  - "abc" と "aé漢" に、i = 2**63-1、-2**63、5、-4、3、-3、-1、1(実行時の引数)を使い、`==`、`!=`、`<=>` を試しました。
  - `<<` で可変になった文字列でも試しました。
  - ループの中の添字の計算で桁あふれさせました。
- 問題がなかった所:
  - すべての添字で、CRuby と同じ結果でした。範囲の外は false または nil です。
  - 複数バイトの文字の比較も正しく働きました。
  - 範囲の外を読んだ様子はありませんでした。
  - 添字の計算の桁あふれでは、CRuby は String#[] の RangeError、Spinel は "integer overflow in +" の RangeError です。どちらも例外で止まるので、指摘にしていません。
- 出た指摘: なし

### V-36 整数の端での pack、unpack、書式、文字列から整数への変換
- 見た所: spec/int-overflow.md「raise (default)」「The width is the target's」。
- 動かしたこと: 13 種を試しました。
  - pack: `[-1].pack("Q")`、`[M].pack("w")`、`[-1].pack("w")`、`[M].pack("U")`、`[M].pack("C")`、`[M].pack("n")`
  - unpack: `unpack1("w")` で Bignum の大きさになる値
  - 書式: `format("%x", -2**63)`、`format("%b", M)`、`to_s(36)`
  - 変換: `Integer("9"*30)`、`("9"*30).to_i`、`M.to_f.to_i`
- 問題がなかった所:
  - pack と書式の 10 種は、CRuby と同じでした。`unpack1("w")` は CRuby と同じ Bignum を返しました。
  - `Integer("9"*30)` と `("9"*30).to_i` は、raise モードで "integer overflow parsing" の RangeError になりました。`M.to_f.to_i` は文書どおりの "Bignum promotion pending" でした。CRuby は Bignum を返しますが、文書が述べる raise モードの方針(64 ビットを超えたら例外)に合うので、指摘にしていません。
  - raise モードでは、unpack が Bignum を返す一方で、to_i は拒みます。経路によって揃っていませんが、文書の「The width is the target's」は unpack を明記しているので、指摘にしていません。
- 出た指摘: なし

## 前の観点への補足

### V-10 補足
- 動かしたこと: ジェネレータの Enumerator(`Enumerator.new { |y| y << deep(10_000_000) }`)と Fiber の中で、深い再帰をしました。
- 問題がなかった所: thread.md「A green thread's C stack is fixed」のとおり、Enumerator は `#next` で、Fiber は `#resume` で SystemStackError を出しました。rescue でき、プロセスは生きていました。CRuby と同じ出力です。lib/ の中で、ガード(256 KB)を一度に飛び越えそうな大きなスタックの配列を grep で探しましたが、該当するものはありませんでした。
- 出た指摘: なし(追加分)

### V-11 補足
- 動かしたこと: README「Limitations」の「`Integer#**` with a `Rational` exponent returns a `Float`」を確かめました。式は `2 ** Rational(2, 1)`、`4 ** Rational(1, 2)`、`2 ** Rational(-1, 1)`、`8 ** Rational(1, 3)`、`2 ** 2r` です。
- 問題がなかった所: Spinel は、文書どおり Float を返しました(4.0、2.0、0.5、2.0、4.0)。CRuby は `(4/1)`、2.0、`(1/2)`、2.0、`(4/1)` です。
- 補足: ArithmeticSequence の `size` が 2**30 個を超えると RangeError になることは、limitations.md 1772〜1775 行に書いてあります。README の「Limitations」と「Inspect / p」には書いてありません。F-20 と同じ根(ArithmeticSequence を配列として作る)から来る違いです。
- 出た指摘: なし(追加分)

### V-13 補足
- spin と解析モードのオプションは V-29 に書きました。

## 開いたファイルの範囲

- d:\tmp\arms21\R\in\round1-report.md、round2-report.md(全文)
- d:\tmp\arms21\R\spec\:
  - README.md(49〜140 行、252〜357 行、489〜574 行と、見出しの grep)
  - thread.md(140〜214 行と、API の行の grep)
  - int-overflow.md(40〜79 行と、見出しの grep)
  - require.md(196〜241 行と grep)
  - float-rounding.md(見出しの grep だけ)
- d:\tmp\arms21\R\alldocs\: FFI.md(340〜400 行と grep)、そのほかは grep だけ(limitations.md など。sleep、offset、`./` の require を探した)
- d:\tmp\src21\spinel-2026.11.29\(読み取りだけ):
  - lib/: sp_sched.c(3834〜3849 行、4834〜4858 行と grep)、spinel_rt.h(17515〜17548 行、17690〜17712 行)、sp_cold.c(7300〜7320 行)、sp_array.c と sp_fiber.c と regexp/(grep)
  - src/: analyze_scope.c(6176〜6187 行、6905〜6944 行と grep)、codegen_call.c(27185〜27219 行)、codegen_call_kernel.c と spinel_parse.c と codegen_fold.c(grep)
  - docs/limitations.md(grep の出力だけ)
- コンテナ spinel21-R の中:
  - /opt/spinel/lib の一覧を見ました。
  - 作業用に /tmp/rv3 を作り、次を置きました。spin new で作った myapp/ とその build、w.rb と、そこから書き出した w.rbs、w.types.json、w.symbols.json、w_bin、ffi.rb と ffi_bin。
  - 手元にはファイルを作っていません。
- git の履歴、ウェブ、ほかの担当のフォルダとコンテナ、メモリーのツールは使っていません。サブエージェントも使っていません。

## 起動時の文脈に、手法やレビューのやり方を説明する文書があったか

起動時の文脈(システムプロンプト)は、Claude Code の汎用のファイル探索のエージェント(「file search specialist」、読み取りだけの約束)としての指示でした。レビューの手法そのものを説明する文書は入っていませんでした。

関わりがありそうなものとして、利用できるスキルの一覧に、名前と一行の説明だけが並んでいました(「code-review」「engineering:code-review」「security-review」「project-quality-improvement」など)。中身は読み込まれておらず、どれも呼び出していません。CLAUDE.md やレビュー手法の文書の本文は、文脈にありませんでした。

- 終わった時刻: 2026-12-17 12:22:09 UTC 頃(出力を書き出す直前に読んだ時刻。報告はその直後に渡しました)
