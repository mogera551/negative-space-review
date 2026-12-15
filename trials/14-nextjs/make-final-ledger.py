#!/usr/bin/env python3
"""照合前の台帳に、判定、確かめ方、観測、項目、重さ、見逃した理由を書き足して最終の台帳を作る。

使い方: python3 make-final-ledger.py ledger-before-collation.tsv > ledger-final.tsv

観測の出典は probes/results/ の *-prod.json と *-dev.json、variants/*.log、server-*.log。
「本番」は next build + next start、「開発」は next dev。dev≠prod は二つの版でふるまいが違った行
(エラーの文が伏せられるだけの違いは数えない)。
"""
import csv
import sys

D = "文書どおり"; I = "実装だけ"; U = "未決"; X = "食い違い"; O = "ほかの文書だけ"; N = "検査なし"; Z = "見ていない"
RUN = "動かした"; READ = "読んだだけ"; NOT = "見ていない"
V = {}


def v(i, verdict, obs, *rest):
    rest = list(rest)
    how = rest.pop(0) if rest and rest[0] in (RUN, READ, NOT) else RUN
    item, weight, why = (rest + ["", "", ""])[:3]
    V[i] = [verdict, how, obs, item, weight, why]


MISS_UNIT = "単体テストは関数ごとで、この組み合わせを本物のサーバーで通す場面がない(探した範囲)"

# ---- 自由 ----
v("F-01", I, "ビルドが明快なエラーで止まる(variants/F-01.log)")
v("F-02", I, "ビルドが明快なエラーで止まる(variants/F-02.log)")
v("F-03", I, "ビルドが明快なエラーで止まる(variants/F-03.log)")
v("F-04", I, "鍵の順番が違うと別の項目になる(2 回とも本体が走る)")
v("F-05", I, "取り込んだクラスのインスタンスのフィールドを読めて 7 が返る。エラーなし")
v("F-07", I, "例外は保存されない。2 回とも本体が走る(calls 2)")
v("F-08", D, "本番は一般の文と digest に置き換わる")
v("F-09", D, "開発では元の message のまま届く")
v("F-10", D, "本番では自分のエラーの型でなくなる(instanceof が false)")
v("F-12", D, "Date は Date のまま届く")
v("F-13", U, "URL のインスタンスが黙って文字列になる。エラーも警告もない。開発と本番で同じ", "U-12", "中",
  "直列化の単体テストは許す型の往復を見ており、許さない型を渡す場面がない")
v("F-14", X, "エラーにならない。受け手では typeof が 'function' の不透明な参照になり、u.name は undefined。"
  "名前の違う 2 つのインスタンス(alice、bob)が同じ項目に当たり、2 回目は本体が走らない(n=1 のまま)。"
  "普通のオブジェクトの対照では別の項目になり名前も読める。文書の例は Error: Cannot serialize class instance。開発と本番で同じ。p1、p9",
  "U-4", "中", "許さない型を渡したときにエラーになるかを、use cache の端から見るテストがない(探した範囲)")
v("F-15", I, "クラスのインスタンスを返すとエラー(開発は Only plain objects…、本番は一般の文)")
v("F-16", D, "Map を返すと Map で届く")
v("F-19", D, "cookies() はエラー(開発では理由の文、本番は一般の文)")
v("F-20", D, "headers() はエラー")
v("F-21", D, "ビルドが明快なエラーで止まる(variants/F-21.log)")
v("F-22", D, "Draft Mode の要求ではキャッシュした関数が毎回走る")
v("F-23", D, "draftMode().enable() はエラー")
v("F-24", D, "外で書いた React.cache の値は中から見えない(初期値)")
v("F-25", Z, "動かしていない", NOT)
v("F-26", D, "既定の profile で x-nextjs-stale-time は 300(Playwright で確認)")
v("F-27", D, "cacheLife を省いた関数は数秒の間は再実行されない(15 分までは見ていない)")
v("F-28", D, "ビルドが明快なエラーで止まる(variants/F-28.log)")
v("F-29", O, "外の明示した寿命が勝つ。cacheLife.mdx(範囲外)が決めている")
v("F-30", I, "後に呼んだ cacheLife が効く。本番は 2.5 秒で再実行、開発は再実行しない。dev≠prod", "U-2", "中")
v("F-31", D, "2 回付けたタグも 1 回と同じく無効になる")
v("F-32", Z, "動かしていない", NOT)
v("F-33", D, "例外になる")
v("F-34", D, "Proxy から呼ぶと毎回本体が走る")
v("F-35", D, "Client Component から呼ぶとサーバーで走り、結果が返る(2 回目は同じ値)")
v("F-36", D, "ビルドが明快なエラーで止まる(variants/F-36.log)")
v("F-38", D, "layout はキャッシュされ、page の値は毎回変わる")
v("F-39", Z, "動かしていない", NOT)
v("F-44", N, "cacheTag() を引数なしで呼んでもエラーも警告もなく、何も付かない", "U-23", "低")
v("F-46", D, "257 文字のタグは警告を出して落とす")
v("F-47", X, "129 個目のタグも付いて無効化に効く。130 個では 129 番目(添字 128)まで効き、130 個目が落ちる。"
  "警告は 129 個目以降を落としたと書く。patch-fetch.ts の validateTags が上限との比較の前に push している。p2b",
  "U-9", "低", "上限ちょうどと 1 つ超えの境目を、警告の文と実際の数で突き合わせるテストがない")
v("F-48", I, "2 回の cacheTag の合計で 128 個を超えた分は警告して落とす")
v("F-49", D, "await の後に呼んだ cacheTag も効く")
v("F-51", D, "大文字と小文字は区別される")
v("F-52", U, "例外も警告もなく呼び出しは通るが、何も無効にならない(3 回とも同じ値)。p4b", "U-13", "中",
  "Proxy の中から呼ぶ場面のテストがない(探した範囲)")
v("F-53", D, "'max' の直後の最初の要求は古い値")
v("F-54", D, "裏の再検証の後は新しい値")
v("F-55", D, "{ expire: 0 } の直後の要求は新しい値")
v("F-56", I, "引数 1 つでは非推奨の警告が出る")
v("F-59", I, "描画の途中の revalidateTag はエラー")
v("F-60", D, "'max' だけでは応答に描き直した画面が入らない")
v("F-61", Z, "動かしていない", NOT)
v("F-62", D, "fetch の next.tags のタグで値が新しくなる")
v("F-64", D, "Route Handler の updateTag は例外")
v("F-65", I, "描画の途中の updateTag はエラー")
v("F-66", I, "action の after の中の updateTag は効く")
v("F-67", D, "updateTag の後の次の要求は新しい値")
v("F-68", D, "今の経路がタグを使わなくても応答に描き直した画面が入る")
v("F-70", Z, "動かしていない", NOT)
v("F-72", I, "updateTag の後に action が例外を投げても、無効化は残る。応答は 500")
v("F-73", I, "type なしのパターンは警告を出して何もしない")
v("F-74", N, "'/blog/x' と 'page' のように実際の path に type を付けると、黙って何もしない", "U-23", "低")
v("F-75", D, "動的な経路のパターンと 'page' で page が新しくなる")
v("F-76", D, "'layout' で下の page も新しくなる")
v("F-78", D, "revalidatePath('/news') で page が新しくなる")
v("F-79", Z, "動かしていない", NOT)
v("F-80", D, "revalidatePath('/', 'layout') ですべてが新しくなる")
v("F-81", D, "文書の例と同じ形の Route Handler(force-cache の fetch)は、revalidatePath の後の要求で新しくなる"
  "(cacheComponents あり、なしの両方)。ただし同じ app の別の Route Handler(/api/data、自分自身へ fetch)は"
  "新しくならなかった。原因は確かめていない。p9、手作業の対照")
v("F-82", I, "存在しない path は黙って何もしない")
v("F-84", D, "今見ている path の revalidatePath で応答に描き直した画面が入る")
v("F-86", U, "例外も警告もなく通るが、何も無効にならない。p4b", "U-13", "中", "同上(F-52)")
v("F-87", D, "Route Handler の refresh() は例外")
v("F-88", D, "refresh() の後も 'use cache' の値は古いまま")
v("F-89", I, "描画の途中の refresh() はエラー")
v("F-90", I, "refresh() を 2 回呼んでもエラーなく 1 回分の画面が返る")
v("F-91", D, "ビルドが明快なエラーで止まる(variants/F-91.log)")
v("F-92", D, "ビルドは通る(variants/F-92.log)")
v("F-93", I, "async の矢印関数の const の export は使える")
v("F-94", I, "ビルドが明快なエラーで止まる(variants/F-94.log)")
v("F-95", O, "本番は Error('Unauthorized') の message がクライアントに届かず、"
  "Minified React error #441 と digest になる。開発では届く。本番で message を伏せることはエラー処理の文書(範囲外)が書いている")
v("F-96", I, "クラスのインスタンスや関数を返すとエラー(本番は一般の文)")
v("F-98", I, "取り込んだ値は暗号化してクライアントに渡る(encryption.ts を読んだ)", READ)
v("F-99", D, "after は本文を送り終えた後に走る")
v("F-100", D, "静的なページと Route Handler の after はビルドの時に走り、最初の next start の要求では走らない。"
  "再検証で描き直すときには走る。ビルドの時に 2 回走る件は X-01")
v("F-101", D, "page が例外を投げても after は走る")
v("F-104", D, "after の中の cookies() は例外(記録に出る)")
v("F-105", D, "Route Handler の after の中で headers() を読める")
v("F-106", I, "setTimeout の中の after はエラー")
v("F-108", D, "Proxy の after は応答の後に走る")
v("F-109", U, "'use cache' の中の after は、項目がないとき(本体が走ったとき)だけ走り、項目に当たったときは黙って走らない。"
  "Route Handler と page の両方で同じ", "U-20", "中", "after とキャッシュの組み合わせのテストがない(探した範囲)")
v("F-110", D, "React.cache の本体は 1 回")
v("F-111", I, "手元の next start では maxDuration を超えても after は止まらない(3 秒走る)")
v("F-112", I, "2 つの after は同時に走る")
v("F-113", Z, "default と proxy の両方を export してもビルドは通る。どちらが使われるかは見ていない", NOT)
v("F-114", I, "ビルドが明快なエラーで止まる(variants/F-114.log)")
v("F-115", I, "ビルドが明快なエラーで止まる(variants/F-115.log)")
v("F-116", I, "ビルドは通り、非推奨の警告が出る")
v("F-117", X, "matcher に変数を使うとビルドが止まる(need to be static strings)。文書は「変数は無視される」と書く。"
  "止まる側なので害は小さい。初期分類は黙っているだったが、Good to know に根拠があった", "U-11", "低",
  "文書の Good to know と実際のビルドの挙動を突き合わせるテストがない")
v("F-119", D, "'/m/:path' は /m/a に当たり、/m/a/c に当たらない")
WITHHOLD = "--withhold" in sys.argv
if WITHHOLD:
    v("F-120", X, "伏せた項目(リポジトリの持ち主と相談中)。観測と対照は書かない", "U-5", "高", "")
    v("F-121", X, "伏せた項目(リポジトリの持ち主と相談中)。観測と対照は書かない", "U-5", "高", "")
else:
    v("F-120", X, "matcher '/about' のとき /about では Proxy が走り、/about/team では走らない。"
      "文書の Matcher 5 番目は「/about は /about と /about/team に当たる」と書く。開発と本番で同じ。"
      "cacheComponents なし、matcher を 1 つの文字列にした小さなアプリの対照でも同じ。p4、p4b、p10",
      "U-5", "高", "文書の例の文をそのまま照合する仕組みがない。実装のテストは実装のふるまいに合わせてある")
    v("F-121", X, "matcher '/public/:path' は /public に当たらない(/public/x には当たる)。"
      "文書は後方互換で当たると書く。p10 の対照でも同じ", "U-5", "高", "同上")
v("F-123", D, "Server Action の POST でも matcher の外の経路では Proxy は走らない")
v("F-124", D, "Proxy に route segment config を書くとビルドが止まる")
v("F-125", D, "RSC の要求でも request.headers に rsc などは出ない")
v("F-126", U, "NextResponse.next({ headers }) で付けたヘッダーは応答に出て、page の headers() にも出る。"
  "文書は request: { headers } と対比して書くが、上流に出ないとは言っていない", "U-17", "低",
  "応答のヘッダーが上流の要求のヘッダーにも入るかを見るテストがない(探した範囲)")
v("F-129", D, "undefined を返すと経路まで進む")
v("F-131", I, "文字列や普通のオブジェクトを返すと 500(記録に Expected an instance of Response)")
v("F-132", I, "外の origin への rewrite は外へ取りに行く")
v("F-133", I, "相対の URL の redirect は 500(記録に URL is malformed)")
v("F-134", Z, "matcher のない Proxy が 401 を返す版はビルドが通った。_next/static への要求は見ていない", NOT)
v("F-135", I, "Proxy が自分で返した応答にも next.config の headers が付く")
v("F-136", D, "redirects に一致すると Proxy は走らない")
v("F-137", I, "Proxy が rewrite した先に beforeFiles の rewrite は当たらない")
v("F-140", D, "waitUntil の promise は応答の後も走る")
v("F-144", D, "Proxy で node:fs を使える")
v("F-145", I, "Proxy のモジュールの変数は要求をまたいで残る")
v("F-147", D, "layout が遅いと loading は出ず全体が待つ")
v("F-148", D, "page の例外で同じ部分の error.js が出る")
v("F-149", D, "流した後の notFound は 200 と noindex")
v("F-150", D, "loading がなければ 404")
v("F-151", D, "流した後の redirect は 200 と meta refresh(1 秒)")
v("F-152", D, "noindex の meta が入る")
v("F-154", U, "loading.js が例外を投げると状態は 500 になるが、本文には page の中身も入る", "U-18", "低",
  "loading 自身が失敗する場面のテストがない(探した範囲)")
v("F-155", U, "async の loading は page の中身より後に届き、待ちの表示として働かない。エラーも警告もない", "U-18", "低", "同上")
v("F-156", D, "Twitterbot の UA では最初の head に metadata が入る")
v("F-157", D, "'use client' の loading も表示される")

# ---- 待ち ----
v("W-01", I, "要求の時に終わらないキャッシュした関数は、要求を開いたままにする(130 秒で確認用のコードが止めた)。"
  "use-cache-wrapper.ts の canCacheFillTimeOut が、本番の要求の描画では期限を置かないと決めている")
v("W-02", D, "ビルドの時は期限のエラーでビルドが止まる(variants/W-02.log)")
v("W-03", I, "期限の後、ビルドは失敗して止まる(W-02 と同じ記録)")
v("W-04", I, "同じ引数の重なった呼び出しでは本体は 1 回")
v("W-05", I, "重なった呼び出しは 1 回目の例外を共有し、例外は保存されない(3 回目で本体が再び走る)")
v("W-06", I, "裏の再検証が例外で終わると、古い値を返し続け、成功すると新しくなる")
v("W-07", U, "裏の再検証が終わらないと、その項目の後の再検証はすべて始まらず、古い値を返し続ける"
  "(70 秒、4 回の要求で n=1 のまま)。use-cache-wrapper.ts の backgroundRevalidations は鍵が残っている間は新しい再検証を始めず、期限がない。p7",
  "U-1", "中", "裏の再検証が終わらない場面のテストがない(探した範囲)")
v("W-08", I, "'max' の後の同時の 2 つの要求で再検証は 1 回")
v("W-09", X, "本番は revalidate を過ぎた最初の要求が待って新しい値を返す(b=2、約 2.6 秒)。開発は古い値を返して裏で再検証する(b=1)。"
  "cacheLife.mdx(範囲外)は古い値をすぐ返して裏で作り直すと書く。本番のメモリーの cache handler(default.ts)は"
  "revalidate を過ぎた項目を「ない」として扱い、冒頭の注で SWR を使わないと書いている。dev≠prod。p2c",
  "U-2", "中", "開発と本番で cache handler の時間の扱いが違い、文書の SWR を本番で確かめるテストがない(探した範囲)")
v("W-10", I, "expire を過ぎた後、本番は待って新しい値。開発は古い値を返す(開発は expire に下限を置く)。dev≠prod", "U-2", "中")
v("W-12", I, "action の途中で別の経路へ移ると、移った先が表示され、返り値は捨てられる")
v("W-13", I, "同じクライアントの 2 つの action は順に走る")
v("W-14", U, "終わらない action の後に別の action を押すと、後の action も始まらない(10 秒後も出力なし)。"
  "クライアントの action は順に並び、期限がない(W-13 で順番を確認)。p5", "U-3", "中",
  "action が終わらない場面のテストがない(探した範囲)")
v("W-15", I, "終わらない after の promise は応答を止めず、残り続ける")
v("W-16", D, "after は流し終えた後に走る")
v("W-17", I, "流している途中で切っても after は走る")
v("W-18", D, "終わらない waitUntil でも応答は返る")
v("W-19", U, "Proxy が終わらない fetch を待つと、要求は 130 秒を過ぎても返らない。期限の決定は見つけていない", "U-19", "中",
  "終わらない Proxy のテストがない(探した範囲)")
v("W-20", U, "Suspense の中身が終わらないと、流れは 130 秒を過ぎても開いたまま。期限の決定は見つけていない", "U-19", "中", "同上")
v("W-21", Z, "動かしていない", NOT)
v("W-22", Z, "動かしていない", NOT)
v("W-26", D, "action の after は action の応答の後に走る")
v("W-29", I, "走っている再検証があると、もう一度の revalidateTag で 2 つ目の再検証は始まらない")

# ---- 相手側 ----
v("P-01", I, "応答だけが失われると、書き込みは 1 回、クライアントは Failed to fetch。自動の再試行はない")
v("P-02", I, "サーバーに届かないと Failed to fetch")
v("P-03", Z, "動かしていない", NOT)

# ---- 値 ----
v("V-01", I, "cookies().set の後の updateTag で、描き直しに新しい cookie が見える")
v("V-02", I, "Proxy で付けた request ヘッダーは action の中の headers() に見える")
v("V-03", I, "request ヘッダーを渡さないと request.cookies.delete は page に届かない(a=1 のまま)")
v("V-04", I, "Proxy の response.cookies.set は同じ要求の page の cookies() に見える")
v("V-05", D, "片方の経路の revalidatePath で、もう片方の経路の値は古いまま。"
  "初期分類は黙っているだったが、RP の Relationship が答えていた")
v("V-06", Z, "動かしていない", NOT)
v("V-07", I, "内の fetch の next.tags で外の 'use cache' の項目も新しくなる")
v("V-08", I, "内で付けたタグで外の項目も無効になる")
v("V-09", D, "Draft Mode を切った後の最初の要求はキャッシュの値")
v("V-10", Z, "動かしていない", NOT)

# ---- 入力の構造 ----
v("S-01", I, "空の文字列のタグも付き、revalidateTag('') が効く")
v("S-02", D, "256 文字のタグは付き、効く")
v("S-05", I, "上限は文字の数で数える")
v("S-06", I, "',' を含むタグは 1 つのタグとして扱う")
v("S-07", U, "{ expire: -1 } は通り、古い値を 1 回返す(stale の窓のように働く)。{ expire: 0 } は待って新しい値。"
  "NaN(JSON では null)は The expire option must be a number of seconds で止まる", "U-15", "低",
  "profile の値の端のテストがない(探した範囲)")
v("S-08", U, "{ expire: 2**31 } は通り、'max' と同じく古い値を 1 回返す", "U-15", "低", "同上")
v("S-09", U, "{} は通り、古い値を 1 回返す", "U-15", "低", "同上")
v("S-10", U, "定義していない 'mx' は呼び出しの時は通り、何も無効にならない。応答の後に Invalid profile provided の例外が記録に出る。"
  "同じ要求で 'mx' の後に呼んだ正しい revalidateTag(tag, 'max') も効かなくなる(単独の 'max' の対照では効く)。"
  "前に呼んだ { expire: 0 } は効く。開発と本番で同じ。p2、p9", "U-6", "中",
  "1 つの要求で複数の profile をまとめて実行する場面に、失敗する profile を混ぜるテストがない(探した範囲)")
v("S-11", N, "問い合わせ文字列の付いた path は黙って何もしない", "U-23", "低")
v("S-12", I, "末尾の / は取り除かれ、'/blog' と同じく効く")
v("S-13", I, "1025 文字の path は警告を出して何もしない")
v("S-14", N, "'/' で始まらない path は黙って何もしない", "U-23", "低")
v("S-15", Z, "日本語の経路はビルドが止まるため(X-02)、確かめられなかった", NOT)
v("S-16", D, "group の中の page も無効になる")
v("S-17", N, "type の 'Page'(大文字)は黙って何もしない", "U-23", "低")
v("S-19", I, "閉じていない括弧はビルドのエラー")
v("S-21", Z, "matcher: [] でもビルドは通り、Proxy として登録される。どこで走るかは見ていない", NOT)
v("S-22", I, "/ で始まらない matcher はビルドのエラー")
v("S-23", I, "/%61bout では Proxy が走り、その後 page は 404")
v("S-24", I, "/ABOUT では Proxy は走らない(404)")
v("S-26", I, "revalidate: 2**31 は通り、キャッシュに残る")
v("S-27", I, "revalidate: 0 は本番では毎回再実行、開発ではキャッシュに残る。dev≠prod", "U-2", "中")
v("S-28", I, "revalidate: -1 は本番では毎回再実行、開発ではキャッシュに残る。dev≠prod", "U-2", "中")
v("S-30", I, "{ a: undefined } と {} は別の項目")
v("S-31", I, "0 と -0 は別の項目")
v("S-33", I, "輪のあるオブジェクトも渡せて、中では輪のまま")
v("S-35", I, "知らない種類はビルドのエラー")
v("S-36", I, "書き間違いはビルドのエラー(Did you mean)")
v("S-37", I, "ビルドのエラー")
v("S-38", I, "ビルドのエラー")
v("S-39", U, "app/ の中の proxy.ts はビルドが通り、警告もなく、Proxy として登録されない(ビルドの出力に Proxy の行がない)。"
  "variants/S-39.log", "U-21", "中", "置き場所を間違えた場面のテストがない(探した範囲)")
v("S-44", I, "after に promise を渡すと、その promise を待つ")
v("S-45", D, "catch-all の page も無効になる")

# ---- 否定形の言い切り ----
v("N-01", I, "connection() はエラー")
v("N-02", I, "中で書いた React.cache の値は外から見えない")
v("N-03", I, "layout は params ごとに別の項目")
v("N-04", I, "Proxy から使っても、page の側ではキャッシュが効く")
v("N-05", D, "Proxy から呼ぶ Server Function は普通の関数として走る")
v("N-06", I, "action から呼んだ 'use cache' の中の updateTag はエラー")
v("N-08", D, "'max' と refresh() を両方呼ぶと画面は描き直すが、'use cache' の値は古いまま")
v("N-09", D, "Server Action の POST の matcher は呼んだ経路で判定する")
v("N-10", I, "has の next-router-prefetch で prefetch だけに当たる")
v("N-11", D, "after だけの page は静的になる")
v("N-12", I, "after の中の headers() の例外は記録に出るだけで、応答と次の要求に影響しない")
v("N-13", D, "Draft Mode では入れ子のキャッシュも走る")
v("N-14", D, "ビルドの時の cookies() はすぐにエラー")
v("N-16", I, "notFound と redirect はキャッシュした関数の中でもそのまま伝わる")
v("N-17", U, "キャッシュした component の中で React.Children.count(children) は黙って 0 を返す。エラーも警告もない", "U-16", "中",
  "通すだけの値を調べる場面のテストがない(探した範囲)")
v("N-18", I, "通すだけの Server Function を中で呼ぶとエラー(temporary Client Reference)")
v("N-20", D, "after の例外の後、もう一度は走らない")
v("N-22", Z, "動かしていない", NOT)
v("N-25", Z, "動かしていない", NOT)
v("N-26", I, "257 文字のタグは警告して落とし、ほかのタグは効く")

# ---- コールバック ----
v("C-01", I, "after の同期の例外は記録に出るだけ")
v("C-02", I, "after の reject は記録に出るだけ")
v("C-03", D, "after の中の after も走る")
v("C-04", I, "Route Handler の after の中の revalidateTag は効く")
v("C-06", I, "Proxy の同期の例外は 500(本番は Internal Server Error、開発はエラーの画面)")
v("C-07", I, "Proxy の reject は 500")
v("C-09", I, "waitUntil の reject は記録に出るだけ")
v("C-10", I, "Proxy が返った後の waitUntil はエラー")
v("C-11", I, "開発では action の Error の message がクライアントに届く")
v("C-12", I, "Map は Map で届く")
v("C-13", I, "Server Component から直接 await すると普通の関数として走る")
v("C-16", U, "返った後(setTimeout の中)の cacheTag はエラーも警告もなく、タグは付かない", "U-14", "中",
  "スコープの外で呼ぶ場面のテストがない(探した範囲)")
v("C-17", I, "'use cache' の中の revalidateTag はエラー")
v("C-19", O, "try の中の redirect は catch に捕まり、移らない。redirect を try の外で呼ぶことは redirect の文書(範囲外)が書いている")
v("C-21", I, "promise を中に持つオブジェクトも返せて、then を持ったまま届く")

ADDED = [
    ["X-01", "実装から", "AF Good to know(冒頭)", "静的なページでは build の時に走る",
     "cacheComponents の静的な page と Route Handler で、after はビルドの時に何回走るか", "黙っている", "",
     "照合(手順 5)", "F-100 を動かしたとき、ビルドの記録に同じ pid と時刻の行が 2 つあった",
     U, RUN, "cacheComponents ありの静的な page と Route Handler では、after がビルドの時に 2 回走る。"
     "再検証で描き直すときも 2 回走る(本番の /afterduration)。cacheComponents なしの force-static の Route Handler の対照では 1 回。"
     "variants/F-100-nocc.log", "U-8", "中", "after が何回走るかを数えるテストがない(探した範囲)"],
    ["X-02", "実装から", "RP Parameters", "path は文字列で渡す",
     "日本語などの非 ASCII の名前のフォルダの経路は、ビルドできるか", "黙っている", "",
     "照合(手順 5)", "S-15 を動かすために /ブログ を作ったら、next build が止まった",
     U, RUN, "app/ブログ/page.tsx があると、next build が prerender の段で InvalidCharacterError: Invalid character を出して止まる。"
     "'use cache' なし、cacheComponents なしでも同じ。名前を blog にした対照では通る。"
     "segment-value-encoding.ts の encodeToFilesystemAndURLSafeString が Latin-1 の外の文字を btoa に渡している(読んだ)。"
     "variants/JA-*.log", "U-7", "中", "既存のテストの非 ASCII の経路名は Latin-1 の範囲(café、é の並び)だけで、btoa が通る"],
    ["X-03", "実装から", "US 冒頭、PX Matcher", "Server Action は使われる経路への POST",
     "Server Action を使わない経路に action の POST を送ると、Proxy はどの path で何回走るか", "黙っている", "",
     "照合(手順 5)", "V-02 で action を使わない経路に POST したら、内部で /act に回された",
     U, RUN, "その経路で使われていない action を /px/hdr に POST すると、内部で action を使う経路(/act)に回され、"
     "1 つの要求で Proxy が /px/hdr と /act の 2 回走る(記録に proxy POST /px/hdr と proxy POST /act)。"
     "回した先の経路の page や Proxy から見た path が、利用者が送った path と違う",
     "U-22", "低", "action の転送と Proxy の組み合わせのテストがない(探した範囲)"],
]

rows = list(csv.reader(open([a for a in sys.argv[1:] if not a.startswith("--")][0], encoding="utf-8"), delimiter="\t"))
w = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
w.writerow(rows[0])
missing = []
for r in rows[1:]:
    if r[0] not in V:
        missing.append(r[0])
        continue
    w.writerow(r[:7] + ["", ""] + V[r[0]])
for a in ADDED:
    w.writerow(a)
if missing:
    sys.exit("判定のない行: " + ", ".join(missing))
extra = set(V) - {r[0] for r in rows[1:]}
if extra:
    sys.exit("台帳にない id: " + ", ".join(sorted(extra)))
