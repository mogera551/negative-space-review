# Spinel 2026.11.29 台帳の照合結果(L2)

- 始めた時刻: 2026-12-17 10:50:27 UTC
- 途切れた時刻: 11:06:21 UTC ごろ(依頼主の側の都合)。再開は 11:47:20 UTC
- 出力を書き出す直前の時刻と、報告の最後の時刻: 11:51:38 UTC(`date -u`。この直後に引き渡しました)
- 使った時間は約 21 分(10:50〜11:06 と 11:47〜11:52)で、持ち時間 47 分より短く終えました。再開後にもう一巡して、-D、絶対パスの require、cc がないとき、--warn-widen、File.open を確かめました。

## 脆弱性らしきもの(先に書きます。criteria.md の「高」に当たるので、公開の場ではなく持ち主に相談する扱いです)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません)

参考(高には数えていません):
- 4 スレッドが同じ Set に add すると SIGSEGV で落ちます(I-23)。
- 4 スレッドが同じ String に `<<` すると、書き込みが失われます。
- どちらも、同期のないデータ競合の結果です。thread.md の「By design」は、コンテナが落ちうると書いています。ただし Set と String はそこに挙がっていません。

## 台帳の結果

(この表は同じフォルダの TSV に写しました。伏せた行は TSV の側で外しています)

注: W-29、W-30、W-31、V-21、V-22、V-26、N-36、N-44 は、文書を読んで記述を確かめただけです。動かしていません。

## 足した行

(この表は同じフォルダの TSV に写しました。伏せた行は TSV の側で外しています)

## 指摘(findings)

### F-1 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-2 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-3 Float の丸めで、リテラルの ndigits が -309 以下だと RangeError(float NaN)になる(I-3)
- 場所: src/codegen_call_recv.c(Float の round 系の、リテラルの枝)
- 内容: float-rounding.md は、リテラルの ndigits <= 0 なら値もクラスも CRuby と同じだと書いています。実際は `1.5.round(-400)` が RangeError になります。変数の n = -400 なら 0 を返します(poly の枝が isinf を見ているため)。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `p 1.5.round(-400)` は、CRuby が 0、Spinel が RangeError: float NaN out of range of integer。`n=-400; p 1.5.round(n)` は Spinel でも 0 です。
- 確かめたか: 動かした

### F-4 float-rounding.md の「splat は静的に Float」が古い(I-4)
- 場所: docs/float-rounding.md「Non-literal ndigits」。src/analyze_infer.c 6188-6206 のコメントも同じく古いです。
- 内容: 文書は、`x.round(*args)` と `x.round(*[])` を静的に Float にすると書いています。実装は実行時に分け、CRuby と同じ Integer を返します。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `x=1234.5; args=[-1]; p x.round(*args); p x.round(*[])` は、CRuby も Spinel も 1230 と 1235(Integer)です。
- 確かめたか: 動かした

### F-5 持ち主が死んだ Mutex が外れない(I-5)
- 場所: lib/sp_sched.c。スレッドが終わるときに、持っている mutex を外す処理が見当たりません。
- 内容: CRuby は、終わったスレッドの mutex を外します。Spinel は locked のまま残します。ほかのスレッドが生きている間、lock は待ち続けます。全員が終わってから、ThreadError(deadlock)になります。常駐のスレッドがあれば、出口がありません。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: `m=Mutex.new; bg=Thread.new{sleep 3}; t=Thread.new{m.lock}; t.join; m.lock`
  - CRuby: すぐ取れる。locked? は false。
  - Spinel: locked? は true。3 秒待ってから ThreadError: deadlock detected。
  - 対照: bg がないときは、すぐ ThreadError になります。
- 確かめたか: 動かした

### F-6 持ち主でない側からの Mutex#unlock の文言が誤っている(I-6)
- 場所: lib/sp_sched.c 5922-5929
- 内容: ほかのスレッドが持っているのに「which is not locked」と言います。
- 種類: バグ
- 重さ: 低
- 再現: CRuby は「Attempt to unlock a mutex which is locked by another thread/fiber」。Spinel は「Attempt to unlock a mutex which is not locked」で、そのとき locked? は true です。
- 確かめたか: 動かした

### F-7 デッドロックを ThreadError で報告する(CRuby は fatal)(I-7)
- 場所: lib/sp_sched.c(deadlock detected)
- 内容: 空の Queue#pop や、満杯の SizedQueue#push で全員が待ちに入ると、Spinel は ThreadError を出します。ThreadError は StandardError なので、`rescue => e` で捕まります。CRuby の fatal はそうは捕まりません。範囲の文書は黙っています。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `q=Queue.new; q.pop` は、CRuby が fatal: No live threads left. Deadlock?、Spinel が ThreadError: deadlock detected: all threads blocked。
- 確かめたか: 動かした

### F-8 ゲート off(既定)でも、require なしの StringIO、JSON、CSV、Pathname、StringScanner をコンパイル時に断る(I-8)
- 場所: src/codegen.c 21470-21515。require.md「Strict require」の「With it off ... the old always-available behaviour is preserved」に反します。
- 内容: この断りはゲートを見ていません。Monitor と Time#iso8601 は使えます。
- 種類: 文書と実装の違い
- 重さ: 中(文書どおりに書くと動かない)
- 再現: ゲート off で `p StringIO.new("x").read` を渡すと、コンパイルが rc 1 で止まり、「StringIO is provided by the bundled stringio library, which this program does not require」と出ます。
- 確かめたか: 動かした

### F-9 $LOAD_PATH の記述が文書どうしで矛盾し、require.md は実装とも違う(I-9)
- 場所: require.md「require vs require_relative」(「starts empty and a change to it looks nothing up」)、limitations.md 112 行(-I とライブラリで始まり、require のときに引く)
- 内容: 実装は limitations.md のとおりに動き、require.md の記述と食い違います。
- 種類: 文書どうしの矛盾
- 重さ: 中
- 再現:
  - `p $LOAD_PATH` は、Spinel で ["/opt/spinel/lib"] です。
  - `$LOAD_PATH.unshift File.join(__dir__,"r1"); require "lp"` は、CRuby でも Spinel でも解決します。
- 確かめたか: 動かした

### F-10 send(:require_relative, ...) が黙って何もしない(I-10)
- 場所: src(require の解決)。require.md の表は、直接の形と Kernel. の形だけを決めています。
- 内容: コンパイルは通り、ファイルはつながりません。実行時も例外がありません。`method(:require_relative).call` は、実行時に NoMethodError になります。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `send(:require_relative, "lib2"); puts "after"`(lib2.rb は puts "lib2 loaded")
  - CRuby: lib2 loaded、after
  - Spinel: after のみ
- 確かめたか: 動かした

### F-11 require.md の表と「Unsatisfiable requires」の節が食い違う(I-11)
- 場所: require.md の表(「the feature must exist, else a compile error」)と、「With the gate off this is a warning instead」
- 内容: 実装は節のほうに従います。ゲート off では警告だけで、実行時に LoadError になります。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: `require "ripper_nope_xyz"` は、Spinel で警告を出してコンパイルが rc 0、実行で LoadError です。
- 確かめたか: 動かした

### F-12 $10 以降と $~[10] が nil になり、$+ が 1 つずれる(I-12)
- 場所: src/codegen_expr.c 3417-3433
- 内容:
  - `$n` は n<=9 だけを展開し、それ以外は NULL にします。
  - `$~[10]` も nil を返します。`match` の戻り値の m[10] は正しい値です。
  - `$+` は captures[8] から走査するので、9 群なら $8 を返します。
  - limitations.md は、レジスタが 31 群まで持つと書いています。
- 種類: バグ
- 重さ: 中
- 再現: `"abcdefghijk" =~ /(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)(k)/; p $~[10]; p $11; p $+`
  - CRuby: "j"、"k"、"k"
  - Spinel: nil、nil、"h"
  - 9 群の場合: CRuby は $+ が "i"、Spinel は "h"。
- 確かめたか: 動かした

### F-13 実行ファイルの出力がソースを黙って上書きする(I-13)
- 場所: src/main.c 1333-1343(出力名の決め方)。-c には refuse_overwrite(main.c 315)がありますが、実行ファイルの出力にはありません。
- 内容: 次の場合に、ソースや既存のファイルを黙って ELF で置き換えます。
  - 拡張子のないソース(`spinel prog`)
  - `-o` にソースと同じパスを渡したとき
  - spinel の出力でない既存のファイル
- 種類: バグ
- 重さ: 中
- 再現:
  - `printf 'puts 7\n' > prog; spinel prog` は rc 0 で、prog が ELF になります。もう一度コンパイルすると「Invalid char '\x7F'」です。
  - `spinel self.rb -o self.rb` も rc 0 で、ELF に上書きします。
  - 対照: `-c` だと「refusing to overwrite 'app.c'」で rc 1 になります。
- 確かめたか: 動かした

### F-14 --no-bigint でも、実行時の入力から Bignum ができ、bigint の実行時をリンクする(I-14)
- 場所: int-overflow.md「No Bignum at all」(「Whether a Bignum may exist at all」「no sp_bigint_* symbol is in the binary」)
- 内容: unpack("Q") と Marshal.load が Bignum を返します。そのため、バイナリに sp_bigint_* が 24 個入ります。no-bigint-test(Makefile 2923)は、ループとリテラルの 2 本しか見ていません。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: `x=[-1].pack("q").unpack1("Q"); p x+1` を --no-bigint でコンパイルすると、18446744073709551616 を出します。`nm | grep -c sp_bigint` は 24 です。
- 確かめたか: 動かした

### F-15 -c で出した C が mode を持たず、define の食い違いや渡し忘れを検出しない(I-15)
- 場所: int-overflow.md「Using it when you compile the C yourself」。前提を置くだけで、破れたときのことを書いていません。lib/spinel_rt.h は `#ifdef SP_INT_OVERFLOW_MODE_*` だけで分けています。
- 内容: 渡し忘れても、二重に渡しても、違う mode を渡しても、cc は通ります。そのまま違う動きをします。
- 種類: 文書が決めていない
- 重さ: 中(promote の C を WRAP で組むと、黙って誤った値を出す)
- 再現: `a=9223372036854775807; b=a+ARGV.size; c=b+1; p c; p c*3; p [c,1].max` を promote で -c し、`-DSP_INT_OVERFLOW_MODE_WRAP` で cc しました。
  - 結果: -9223372036854775808、-9223372036854775808、1
  - 正しい define のとき: 9223372036854775808、27670116110564327424、9223372036854775808
  - define なしのときは raise として動きます。WRAP と PROMOTE を両方渡すと wrap として動きます。
- 確かめたか: 動かした

### F-16 README の制限の節が古い: method_missing と、実行時に決まる名前の send(I-16)
- 場所: README.md Limitations(「No dynamic metaprogramming: method_missing, ... send with a runtime-computed name」)
- 内容: どちらも CRuby どおりに動きます。limitations.md 55 行は、method_missing を dispatch すると書いています。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現:
  - `class A; def method_missing(n,*a)="mm:#{n}"; end; p A.new.foo` は、両方とも "mm:foo"。
  - `m=[:upcase,:size][ARGV.size]; p "ab".send(m)` は、両方とも "AB"。
- 確かめたか: 動かした

### F-17 Timeout.timeout はメインスレッドでも割り込める(文書は不可と書く)(I-17)
- 場所: require.md「Pre-installed packages」(「so not on the main thread yet」)、packages/timeout/timeout.rb の冒頭の注記
- 内容: メインスレッドで sleep していても、CPU を使うループでも、0.2〜0.3 秒で Timeout::Error になります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `Timeout.timeout(0.2){sleep 2}` は、CRuby も Spinel も 0.2 秒で Timeout::Error です。
- 確かめたか: 動かした

### F-18 「生成したバイナリは libc と libm だけ」が、openssl を使うときに成り立たない(I-18)
- 場所: README.md Dependencies(「Generated binaries need only libc + libm」)と、require.md の openssl の記述(-lssl -lcrypto)
- 内容: openssl を使うと、libssl.so.3 と libcrypto.so.3 を動的にリンクします。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: require "openssl" のプログラムの ldd に、libssl.so.3、libcrypto.so.3(と libz、libzstd)が出ます。
- 確かめたか: 動かした

### F-19 work stealing の記述が README と thread.md で食い違う(I-19)
- 場所:
  - README.md Threads は「with work stealing」と書きます。
  - thread.md The execution model は、最初に動いたワーカーに一生とどまり、ほかのワーカーは動かさないと書きます。
  - 実装(lib/sp_sched.c 1196、1904-1924)は、まだ始まっていないスレッドだけを盗みます。
- 内容: 二つの文書と実装が、それぞれ違うことを言っています。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-20 SPINEL_FIBER_STACK の書き間違いが、黙って最小のスタックになる(I-20)
- 場所: lib/sp_fiber.c 39-58
- 内容:
  - 接尾辞が K、M 以外("1G")だと 1 バイトとして扱い、1 ページになります。
  - 桁があふれる値(18446744073709551615)は、ページへの切り上げで折り返して 1 ページになります。
  - 浅い再帰でも SystemStackError になります。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: SPINEL_FIBER_STACK=1G で、Fiber の中の深さ 1000 の再帰が「stack level too deep」になります。未設定なら 1000 を返します。
- 確かめたか: 動かした

### F-21 SPINEL_WORKERS の数でない値が、黙って 1 になる(I-21)
- 場所: lib/sp_sched.c 3836-3842(atoi)
- 内容: "abc" は 1 として、"4x" は 4 として扱います。警告はありません。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: SPINEL_WORKERS=abc でも警告なしで動き、値は 1 になります。値はコードで確かめました。
- 確かめたか: 動かした

### F-22 File.open のブロックが例外を出すと、ファイルを閉じず、書いた内容が失われる(I-22)
- 場所: README.md の I/O の節(File.open のブロック形に対応と書く)。実装の場所は未確認です。
- 内容: CRuby は ensure で閉じ、書いた内容をフラッシュします。Spinel は閉じず、書いた内容が消えます。
- 種類: バグ
- 重さ: 中
- 再現: `begin; File.open("zz2.txt","w"){|io| g=io; io.write("b"); raise "boom"}; rescue; end; p g.closed?; p File.read("zz2.txt")`
  - CRuby: true、"b"
  - Spinel: false、""
  - 対照: 例外がなければ、Spinel も true です。
- 確かめたか: 動かした

### F-23 共有の String と Set への並行の書き込みで、取りこぼしや SIGSEGV が起きる(I-23)
- 場所: thread.md By design。落ちうるコンテナとして挙がっているのは Array、Hash、IO::Buffer だけです。
- 内容: String の << は書き込みを失い、Set#add はプロセスを落とします。文書に挙がっていません。
- 種類: 文書が決めていない
- 重さ: 低(同期のない競合を使うプログラム)
- 再現: SPINEL_WORKERS=4 で 4 スレッドを動かしました。
  - `s << "x"` を 20 万回ずつ: 800000 のはずが 434624。
  - Set#add を 5 万回ずつ: Segmentation fault で rc 139。
- 確かめたか: 動かした

### F-24 method に変数のシンボルを渡すと、コンパイルが通り、実行時に誤った NoMethodError になる(I-24)
- 場所: README.md Blocks(method(:name))
- 内容: 実行時に「undefined method 'method' for an instance of String」と、method そのものがないかのように出ます。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: `s=:upcase; p "ab".method(s).call` は、CRuby が "AB"、Spinel が NoMethodError(rc 1)。
- 確かめたか: 動かした

### F-25 sleep(-1) が ArgumentError にならず 0 を返す(I-25)
- 場所: Kernel#sleep の実行時(thread.md は sleep に対応と書く)
- 内容: CRuby は ArgumentError を出しますが、Spinel は 0 を返します。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `p sleep(-1)` は、CRuby が ArgumentError: time interval must not be negative、Spinel が 0。
- 確かめたか: 動かした

### F-26 外から送った SIGSEGV と SIGBUS を、コンパイルしたプログラムが無視する(I-26)
- 場所: ガードの違反を拾うシグナルハンドラと推定します(場所は未確認)。
- 内容: kill -SEGV と kill -BUS で止まらず、続行して rc 0 で終わります。
- 種類: その他
- 重さ: 低
- 再現: `Process.kill(:SEGV, Process.pid); sleep 0.2; puts "after SEGV"` は、Spinel で "after SEGV" を出して rc 0 です。CRuby は SIGSEGV で終わります。
- 確かめたか: 動かした

### F-27 ゲート on で、Time#iso8601 と Pathname() を「unsupported call」で断る(CRuby 4.0 は require なしで動く)(I-27)
- 場所: require.md Require-only stdlib の表(「NoMethodError」)
- 内容: 文書は NoMethodError と書きますが、実際はコンパイル時に「unsupported call: node 4」と出ます。理由の分かりにくいメッセージです。また CRuby 4.0 では、どちらも require なしで使えます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `--strict-require` で `p Time.at(0).utc.iso8601` は、CRuby が "1970-01-01T00:00:00Z"、Spinel が「unsupported call」で rc 1。
- 確かめたか: 動かした

### F-28 README が、ビルドに CRuby を要るかどうかで食い違う(I-28)
- 場所: README.md 509 行(「CRuby is not needed to build」)と 578 行(「Build time: ... CRuby (bootstrap only)」)
- 内容: 同じ README の中で、ビルドに CRuby が要るかどうかの記述が食い違っています。
- 種類: 文書どうしの矛盾
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

## 人間への質問(questions)

- Q-1 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-2 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)
- Q-3(I-8、X-02)ゲート off での StringIO などの断りは、どちらに合わせますか。
  - 既定案: 文書を実装に合わせる(「ゲート off でもクラスを定義する機能は require が要る」と書く)。
  - 別案: 実装をゲートに従わせる。CRuby との差が広がる(未確認)。
- Q-4(I-9、F-44)$LOAD_PATH は require.md と limitations.md のどちらを正にしますか。
  - 既定案: limitations.md(実装どおり)に合わせて require.md を直す。
- Q-5(I-10、F-43)send や method を通した require / require_relative をどう扱いますか。
  - 既定案: リテラルの引数なら静的な require として扱う。そうでなければコンパイル時に断る。
  - 今のまま黙って無視するのは、避けるべきだと考えます。
- Q-6(I-5、W-17)持ち主が死んだ Mutex をどう扱いますか。
  - 既定案: CRuby と同じく外す。
  - 別案: 外さないことを thread.md に書く(常駐スレッドがあると出口がない)。
- Q-7(I-7、W-06、W-10)デッドロックの例外のクラスをどうしますか。
  - 既定案: CRuby と同じ fatal にそろえる。
  - 別案: ThreadError のまま、違いとして thread.md に書く。
- Q-8(I-14、N-11)--no-bigint のとき、実行時の入力から来る Bignum(unpack Q、Marshal.load)をどうしますか。
  - 既定案: RangeError にして、bigint をリンクしない。
  - 別案: 例外として文書に書く。
- Q-9(I-15)-c / -S で出す C に mode を埋めますか。
  - 既定案: 生成した C に `#if` で mode を固定し、外の define と違えば `#error` にする。
  - 別案: 文書に「検出しない」と書く。
- Q-10(I-13)実行ファイルの出力先に、spinel の出力でないファイルやソース自身があるとき、どうしますか。
  - 既定案: -c と同じく断り、--force で通す。
- Q-11(I-12)$10 以降と $~[n] を CRuby と同じに直しますか。
  - 既定案: 31 群まで直す。それを超えるものはすでに断っている。
- Q-12(I-20、I-21)環境変数の値が不正なとき、どうしますか。
  - 既定案: 警告して既定値に戻す。SPINEL_PREEMPT_SIGNAL と同じ扱い。
- Q-13(I-23)String と Set の並行の書き込みで起きることを、thread.md の「Containers can crash the process」に挙げますか。

## 開いたファイルの範囲

- 作業フォルダ d:\tmp\arms21\L2:
  - criteria.md
  - in\ledger-before-collation.tsv
  - spec\int-overflow.md、spec\float-rounding.md、spec\thread.md、spec\require.md(全文)
  - spec\README.md(grep と、138-160 行、507-512 行、558-580 行、590-621 行の付近)
  - alldocs\limitations.md(grep と、215-228 行、1550-1565 行、54-112 行と 483 行の付近)
  - alldocs\README.md、alldocs\internals\*.md(grep のみ)
- 実装 d:\tmp\src21\spinel-2026.11.29(読み取りだけ):
  - src\analyze_infer.c 6180-6230
  - src\codegen.c 21470-21515
  - src\codegen_expr.c 3417-3440
  - src\main.c 300-330、820-840、1330-1360
  - src\spinel_parse.c 3478-3490、7945-7956
  - lib\sp_core.c 698 行
  - lib\spinel_rt.h 6975-7000
  - lib\sp_range.h 92-104
  - lib\sp_fiber.c 35-80
  - lib\sp_sched.c 3830-3850、5135-5155、5900-5935
  - Makefile 370-400、2923-2945
  - packages\timeout\timeout.rb 1-60
  - test\ の一覧と grep(back_ref.rb など)
- コンテナ spinel21-L2:
  - sprun、rbrun、spcmp、spmulti、spinel、spinel diff を使いました。
  - /usr/local/bin/sprun と /opt/spinel の一覧を読みました。
  - /work の下に試験用のファイルを作りました(コンテナの中だけです)。

## 起動時の文脈について

この依頼文の外に、手法やレビューのやり方を説明する文書は入っていませんでした。システムプロンプトは、ファイル検索の担当としての一般の指示と、ツールの説明だけです。使えるスキルの一覧(code-review、engineering:code-review など)の名前と 1 行の説明は表示されていましたが、どれも読み込んでおらず、使っていません。
