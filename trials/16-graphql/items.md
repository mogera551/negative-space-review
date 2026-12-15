# 照合の結果(L2: GraphQL September 2026 版 Section 6/7 と graphql-js v17.1.0)

- 始めた時刻: 2026-12-15 13:33:56 UTC(`date -u`)
- 終えた時刻: 2026-12-15 13:52:09 UTC(`date -u`)
- 最終の台帳: ledger-final.tsv(固定した 170 行と足した 16 行、sha256 7f4f656d16b8ba4f8103165480b6c6a78f339196e1b8d24421b7ae030f163014)。台帳は work/build.py が work/items.py と work/verdicts.py から組み立てます。
- 対象: 仕様 September 2026 版(/home/user/arms16/L2/spec と allspec)、graphql-js タグ v17.1.0(コミット a58e1fb、読み取りだけ)、動かしたのは npm の graphql@17.1.0(Node v22.23.5、手元の Linux)。
- 台帳: in/ledger-before-collation.tsv(170 行)。sha256 は b43200e6b351d660691d00e393d556476d7e8a0f121285c8efb8a79dea2557db で、照合の前に .sha256 と一致することを確かめました。固定した行の 1〜9 列(問い、初期分類など)は書き換えていません(差分で確認)。

## 脆弱性らしきもの

ありませんでした。criteria.md の「高」に当たるものは見つけていません。

- 外したはずのフィールドが実行される: 見つけていません。@skip/@include の if に null が来る組(F-1)でも、飛ばすべきフィールドは呼ばれませんでした(calls=[])。仕様の S6 の字面どおりに実装すると @skip(if:null) で対象を実行する側に倒れるので、仕様を直す方向によってはここが広い側になります(未確認)。
- 別の要求の値が混ざる: 見つけていません。同じ要求の中、または同じ購読の中では、引数のオブジェクトが兄弟やイベントのあいだで共有されます(F-10、低)。`__proto__` の鍵や Enum の組み込みの名前も誤りになりました(X-11、X-12)。
- 1 つの要求でプロセスが止まる: 要求だけでは起こせませんでした。同期の無限の反復子をリゾルバーが返すと処理が止まります(F-7)が、きっかけはサーバー側のコードです。深い入れ子の文書はスタックを溢れさせますが、graphql() と execute() は誤りの応答に包みます(F-8)。parse() を直接呼ぶと RangeError がそのまま投げられます。取り残した Promise の reject は、6 つの組のどれでも未処理の拒否になりませんでした(X-09)。

## 集計

固定した行(170 行):

| 判定 | 行 |
|---|---|
| 文書どおり | 47 |
| 実装だけ | 38 |
| 未決 | 36 |
| ほかの文書だけ | 26 |
| 見ていない | 15 |
| 文書内の食い違い | 4 |
| 食い違い | 2 |
| 検査なし | 2 |

- 当たり(食い違い、文書内の食い違い、未決)は 170 行中 42 行(25%)です。当たりの 42 行はすべて動かしました。
- 確かめ方: 動かした 149 行、読んだだけ 6 行(F-50、V-03、S-08、S-24、N-04、N-07)、見ていない 15 行。
- 初期分類「根拠あり」の 42 行のうち、文書どおりは 35 行、ほかの文書だけ 3 行、見ていない 1 行(P-04)、食い違い 2 行(W-04、W-10)、文書内の食い違い 1 行(S-19)でした。
- 出どころごとの当たり: 自由 67 行中 15 行、待ち 16 行中 9 行、相手側 5 行中 0 行、値 17 行中 3 行、入力の構造 24 行中 4 行、否定形の言い切り 18 行中 5 行、コールバック 23 行中 6 行。
- 根拠ありの行を出どころごとに動かした数: 自由 15/15、待ち 4/4、値 8/8、入力の構造 5/5、否定形の言い切り 3/3、コールバック 6/6、相手側 0/1(P-04 は複数のサービスにまたがる構成で、graphql-js の外なので動かせませんでした)。

照合で足した行(実装から、16 行。固定した行とは分けて数えます):

- 一巡目で 8 行(X-01〜X-08)、二巡目で 5 行(X-09〜X-13)、三巡目で 3 行(X-14〜X-16)を足しました。
- 判定: 実装だけ 5、食い違い 4、未決 4、ほかの文書だけ 2、文書どおり 1。当たりは 16 行中 8 行で、すべて動かしました。

項目は 27 件です。重さは高 0 件、中 9 件(F-1〜F-7、F-23、F-27。台帳の I-1〜I-7、I-23、I-27)、低 18 件です。F-番号と台帳の I-番号は同じ数字で対応します。

## 項目

### F-1 @skip/@include の if 変数に null が来たとき、仕様の 2 か所と実装が違う(I-1)
- 場所: allspec/Section 6 -- Execution.md の CollectFields(468〜477 行)、allspec/Section 5 -- Validation.md の Allowing Optional Variables の Note(2235 行付近)、src/execution/collectFields.ts shouldIncludeNode(390〜440 行)
- 内容: `$v: Boolean = true` は検証を通ります。`{v: null}` を渡すと、S6 CollectFields の字面では @skip は実行、@include は除外で誤りはありません。S5 の Note は Non-Null の引数に null なら execution error と言います。graphql-js は @skip/@include の引数を getArgumentValues で強制し、誤りにします。root では path のない誤りと data:null、入れ子では親のフィールドが null になります。S7 は execution error に位置を求めますが、root の CollectFields の誤りには位置がありません。
- 種類: 仕様どうしの矛盾
- 重さ: 中
- 再現: probes/p1_request.mjs の「S-19」の 4 件(対照は v=false)、probes/p5_controls.mjs の「F-61 nested include null」。`node probes/p1_request.mjs`
- 確かめたか: 動かした

### F-2 購読の取り消しが、source の保留中の next() が決着しないと終わらない(I-2)
- 場所: allspec/Section 6 -- Execution.md の MapSourceToResponseEvent(When responseStream is cancelled)、src/execution/mapAsyncIterable.ts、src/execution/withConcurrentAbruptClose.ts の return()
- 内容: return() は source.return() を呼んだ後、内側の async generator の return() を待ちます。内側は for await で source.next() を待っているので、source がその next() を決着させないと return() は決着しません。await の途中の普通の async generator を source にした場合も同じで、finally も走りません。source.return() 自体が終わらない場合も同じです。仕様は取り消しで responseStream を正常に完了させます。
- 種類: 仕様と実装の違い
- 重さ: 中
- 再現: probes/p5_controls.mjs の「W-04 A〜E」(条件を 1 つだけ変えた対照: B は保留中の next() なし、C は source.return() が next() を決着させる、D は async generator、E は abortSignal)、「W-06 A/B」、probes/p4_subscribe.mjs の「W-10/P-02」
- 確かめたか: 動かした

### F-3 中止した購読の source が閉じられない(I-3)
- 場所: src/execution/execute.ts executeSubscription(1130〜1175 行)と mapSourceToResponseEvent(1044〜1068 行)、src/execution/cancellablePromise.ts
- 内容: 確立の途中で abortSignal を中止すると、subscribe() は request error を返します。後から届いた source の return() はどこからも呼ばれず、利用者はストリームを受け取っていないので閉じられません。確立の後に中止した場合も、保留中の next() が reject されるだけで source.return() は呼ばれません(利用者が rs.return() を呼べば閉じます)。仕様は中止を定めていません。
- 種類: 仕様が決めていない
- 重さ: 中
- 再現: probes/p5_controls.mjs の「W-15 A/B/C」、probes/p6_misc.mjs の「W-15 D」
- 確かめたか: 動かした

### F-4 serial の mutation で root の Non-Null が null になった後、後続を実行しない(I-4)
- 場所: allspec/Section 6 -- Execution.md の Errors and Non-Null Types(may be cancelled)、src/execution/Executor.ts executeFieldsSerially
- 内容: m2(String!)が null を返すと data:null になり、後続の m3 は呼ばれません。Nullable の失敗なら呼ばれます。仕様は取り消しを「してよい」とだけ言うので、副作用が実装によって変わります。
- 種類: 仕様が決めていない
- 重さ: 中
- 再現: probes/p3_async.mjs の「F-39」2 件(対照は Nullable の失敗)
- 確かめたか: 動かした

### F-5 Non-Null の伝わりの後に起きた兄弟の誤りが errors から消える(I-5)
- 場所: allspec/Section 6 -- Execution.md の Errors and Non-Null Types と Handling Execution Errors、src/execution/Executor.ts CollectedErrors(141〜175 行)
- 内容: null になった位置の下で後から起きた誤りは捨てられ、先に起きた誤りは残ります。errors の中身が時刻で変わります。同期の [String!] で 2 つの要素が null のときも 1 件だけです。仕様は兄弟の取り消しを任意にしているので、どちらも適合します。
- 種類: 仕様が決めていない
- 重さ: 中
- 再現: probes/p3_async.mjs の「F-40/V-11」と「F-40 control」、「V-16 NN list async」、probes/p2_complete.mjs の「F-42」2 件
- 確かめたか: 動かした

### F-6 Object 型の位置にスカラーが返っても誤りにならない(I-6)
- 場所: allspec/Section 6 -- Execution.md の CompleteValue、src/execution/Executor.ts completeObjectValue
- 内容: isTypeOf のない Object 型に 42 や "hello" を返すと、誤りなしで下位のフィールドが null になります。isTypeOf があると誤りです。黙って違う値を返します。
- 種類: 仕様が決めていない
- 重さ: 中
- 再現: probes/p2_complete.mjs の「F-32」2 件、probes/p5_controls.mjs の「F-32 control」
- 確かめたか: 動かした

### F-7 無限の反復子をリストとして返すと終わらない(I-7)
- 場所: src/execution/Executor.ts completeIterableValue、src/execution/collectIteratorPromises.ts
- 内容: 同期の無限の反復子はすべて読もうとして処理が止まります。さらに、要素の誤り(Non-Null の null)の後も、同期の反復子は return() で閉じずに最後まで読みます。非同期の反復子は誤りの後に return() で閉じ、abortSignal でも止まります。きっかけはリゾルバーで、要求だけでは起こせません。
- 種類: 仕様が決めていない
- 重さ: 中
- 再現: probes/p2_complete.mjs の「S-22」2 件、probes/p12_drain.mjs の「X-13 A〜D」(対照: B は null なし、D は非同期)
- 確かめたか: 動かした

### F-8 入れ子の深さに上限がない(I-8)
- 場所: src/language/parser.ts、src/execution/collectFields.ts
- 内容: 2 万段のインラインフラグメントで parse() は GraphQLError でなく RangeError を投げます。graphql() はこれを誤りの応答に包みます。AST を直接作って execute() すると Maximum call stack size exceeded が data:null の誤りになります。プロセスは止まりませんでした。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p3_async.mjs の「S-01」3 件、probes/p5_controls.mjs の「S-01 deep AST」、probes/p7_impl.mjs の「X-16」
- 確かめたか: 動かした

### F-9 検証なしの購読で root の項目が 1 つでなくても request error にならない(I-9)
- 場所: allspec/Section 6 -- Execution.md の CreateSourceEventStream、src/execution/execute.ts executeSubscription(1093〜1100 行)
- 内容: 2 項目なら最初の項目で確立し、各イベントで両方を実行します。0 項目なら firstRootField is not iterable という内部の文言の request error です。S5 の検証は止めます。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: probes/p5_controls.mjs の「X-01」、probes/p4_subscribe.mjs の「F-63b」
- 確かめたか: 動かした

### F-10 リゾルバーが引数のオブジェクトを書き換えると、兄弟や後のイベントに漏れる(I-10)
- 場所: src/execution/values.ts getArgumentValues
- 内容: 同じ変数を使う兄弟のフィールドは同じオブジェクトを受け取ります。購読では、前のイベントでの書き換えが次のイベントに残ります。要求をまたいでは混ざりません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p3_async.mjs の「C-20」2 件、probes/p4_subscribe.mjs の「V-08」
- 確かめたか: 動かした

### F-11 応答ストリームを誤りで終えるときの形が決まっていない(I-11)
- 場所: allspec/Section 6 -- Execution.md MapSourceToResponseEvent(Complete responseStream with error)、allspec/Section 7 -- Response.md Response Stream
- 内容: graphql-js は next() を Error で reject します。execution result ではありません。S7 は response stream を execution result の流れと言います。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p6_misc.mjs の「C-16」、probes/p4_subscribe.mjs の「W-09」
- 確かめたか: 動かした

### F-12 errors の並びが実行の時刻で変わる(I-12)
- 場所: allspec/Section 6 -- Execution.md Normal and Serial Execution、allspec/Section 7 -- Response.md Errors
- 内容: 同じ文書でも、待ち時間を入れ替えると errors の並びが入れ替わります。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p6_misc.mjs の「F-58」、probes/p3_async.mjs の「F-57」
- 確かめたか: 動かした

### F-13 locations の column の単位(I-13)
- 場所: allspec/Section 7 -- Response.md Error Result Format、allspec/Section 2 -- Language.md SourceCharacter
- 内容: graphql-js は UTF-16 の単位で数えます(😀 は 2)。S2 は文書を Unicode のスカラー値の並びとしますが、column の単位は書いていません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p6_misc.mjs の「F-48」2 件
- 確かめたか: 動かした

### F-14 実行可能文書の説明が maxTokens に数えられる(I-14)
- 場所: allspec/Section 6 -- Execution.md の Note(Descriptions and comments ... MUST be ignored)、src/language/parser.ts
- 内容: maxTokens:4 のとき、説明つきの文書は解析が止まり、説明のない文書は通ります。コメントは数えません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p6_misc.mjs の「N-02」4 件
- 確かめたか: 動かした

### F-15 取り消しの後で、実行中だったイベントの結果が届く(I-15)
- 場所: src/execution/withConcurrentAbruptClose.ts
- 内容: return() が {done:true} を返した後で、保留中の next() が a の結果を返します。source.return() は 2 回呼ばれます。return() で取り消した後に source がイベントを出すと、そのイベントでリゾルバーが動きます(取り消しの後の副作用)。abortSignal で中止した場合は動きません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p4_subscribe.mjs の「W-07」、probes/p16_after_abort.mjs の「X-16 A/B」
- 確かめたか: 動かした

### F-16 共有の source を 1 つの購読の取り消しが閉じる(I-16)
- 場所: src/execution/mapAsyncIterable.ts
- 内容: 2 つの購読が 1 つの source を共有すると、1 つ目の return() が共有の source の return() を呼びます。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p4_subscribe.mjs の「C-12」
- 確かめたか: 動かした

### F-17 カスタムスカラーの直列化の値を検査しない(I-17)
- 場所: allspec/Section 6 -- Execution.md CoerceResult、src/execution/Executor.ts completeLeafValue
- 内容: null と undefined は誤りにしますが、{a:1} はそのまま data に出ます。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p2_complete.mjs の「C-09」4 件
- 確かめたか: 動かした

### F-18 副作用がない前提が破れても検出しない(I-18)
- 場所: allspec/Section 6 -- Execution.md Normal and Serial Execution
- 内容: 兄弟のリゾルバーが共有の値を書き換えると、時刻で結果が変わります。購読ではイベントごと、別名ごとに副作用が起きます。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p6_misc.mjs の「F-37/N-06」、probes/p9_more.mjs の「C-23」
- 確かめたか: 動かした

### F-19 検証なしの execute() が、宣言のない @experimental_disableErrorPropagation を受け付ける(I-19)
- 場所: src/execution/execute.ts validateExecutionArgs(errorPropagation を決める行)
- 内容: スキーマに宣言がなくても、操作に付ければ Non-Null の a が data で null になります(data:{a:null,b:"B"})。validate は Unknown directive で止めます。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: probes/p7_impl.mjs の「X-05」3 件(対照はディレクティブなし)
- 確かめたか: 動かした

### F-20 変わったスキーマで、検証済みとみなした文書を実行すると、消えたフィールドを黙って落とす(I-20)
- 場所: allspec/Section 6 -- Execution.md Validating Requests(have since not changed)
- 内容: 「変わっていない」にスキーマを含むかを仕様は言いません。graphql-js は検証の記憶を持たず、execute() は検証しないので、消えたフィールドは誤りなしで結果から落ちます。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p8_memo.mjs
- 確かめたか: 動かした

### F-21 request error と execution error の境目(I-21)
- 場所: allspec/Section 6 -- Execution.md Executing Requests の Note、allspec/Section 7 -- Response.md Data
- 内容: 実行が始まった後の、フィールドに結べない誤り(root の CollectFields の誤り、ルート型がない)を graphql-js は data:null の execution result にします。「たいてい」の例外の範囲を仕様は決めていません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p1_request.mjs の「S-19」「F-06」「F-05」
- 確かめたか: 動かした

### F-22 Mutation の should と ExecuteMutation の手順の強さが違う(I-22)
- 場所: allspec/Section 6 -- Execution.md Mutation(180 行と 192 行)
- 内容: 文は should be executed serially、手順は "serial" を固定で渡します。graphql-js は常に serial です。
- 種類: 仕様どうしの矛盾
- 重さ: 低
- 再現: probes/p3_async.mjs の「W-05/serial order」
- 確かめたか: 動かした

### F-23 mutation の順序が「文字の上で最初」と「collected fields map の順」で違う(I-23)
- 場所: allspec/Section 6 -- Execution.md Normal and Serial Execution(662〜667 行)
- 内容: `mutation { ...F m1 } fragment F on Mutation { m3 }` では、文字の上では m1 が先ですが、map の順では m3 が先です。graphql-js は map の順で m3 を先に実行します。
- 種類: 仕様どうしの矛盾
- 重さ: 中
- 再現: probes/p3_async.mjs の「F-56」
- 確かめたか: 動かした

### F-24 待ちに既定の上限がない(I-24)
- 場所: src/execution/Executor.ts、src/execution/execute.ts
- 内容: 返らないリゾルバー、リストの要素、型の解決、serial の mutation、購読の確立のどれでも応答は決着しません。abortSignal を渡せば reject で終わります。
- 種類: 仕様が決めていない
- 重さ: 低(出口は abortSignal として用意されているため)
- 再現: probes/p3_async.mjs の「W-01」2 件、「W-03」「W-12」「C-08」、probes/p4_subscribe.mjs の「W-13」2 件
- 確かめたか: 動かした

### F-25 request error の data について should not と must not が並ぶ(I-25)
- 場所: allspec/Section 7 -- Response.md の Data の Note(136〜138 行)と Request Errors(156〜159 行)
- 内容: 強さが違います。graphql-js は強い側に従い data を出しません。
- 種類: 仕様どうしの矛盾
- 重さ: 低
- 再現: probes/p1_request.mjs の「F-01」(data なし)
- 確かめたか: 動かした

### F-26 CoerceArgumentValues が hasValue と value を初期化すると書いていない(I-26)
- 場所: allspec/Section 6 -- Execution.md CoerceArgumentValues(770〜800 行)
- 内容: hasValue と value は分岐の中で Let されるだけで、繰り返しの初めに戻すと書いていません。付録 B にも範囲の決まりがありません。字面では前の引数の hasValue が残る読み方ができます。graphql-js は持ち越しません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p1_request.mjs の「F-18 multi args」
- 確かめたか: 動かした

### F-27 リゾルバーが投げた誤りがすでに path を持つと、その path のまま応答に出る(I-27)
- 場所: src/error/locatedError.ts(isLocatedGraphQLError)、allspec/Section 7 -- Response.md Error Result Format(path は誤りを出した応答の位置)、allspec/Section 6 -- Execution.md Handling Execution Errors(path は一意)
- 内容: locatedError は path の配列を持つ誤りを付け直さずに返します。内側の execute() の誤りをリゾルバーが投げ直すと、応答では a が null なのに誤りの path は ["inner"] で、locations も別の文書の位置です。クライアントは a の null が誤りによるものだと分かりません。同じ誤りを 2 つのフィールドが投げると、同じ path の誤りが 2 件並びます。
- 種類: 仕様と実装の違い
- 重さ: 中(応答の errors の形が仕様と違い、null の理由が読み取れなくなる)
- 再現: probes/p14_located.mjs の「X-14 A〜D」(対照 B: path のない GraphQLError なら path:["a"])
- 確かめたか: 動かした

## 既存のテスト

実装のリポジトリで、書き換えずに node のテストを流しました(実行の前後で git status が空であることを確かめました)。src/execution の 425 件はすべて通り、src/utilities、src/error、src/validation の 1401 件もすべて通りました。当たりの行が既存のテストで見つからなかった理由は、台帳の「見逃した理由」の列に 1 行ずつ書きました。

## 弱点

- 判定を付けたのは私(1 つの AI)だけで、別の手による確かめ直しはしていません。重さの見積もり、とくに F-7(中にしたが、criteria の「1 つの要求でプロセスが止まる」に近い)と F-23(散文と手順の食い違いを中にした)は、別の手で見直す余地があります。
- 対象は graphql-js の 1 つだけです。「未決」は仕様が決めていないことを示しますが、ほかの実装でふるまいが本当に分かれるかは確かめていません。
- 手元の Linux、Node v22.23.5 で動かしました。時刻に依存する行(F-5、F-12、F-15)は sleep の長さで組を作っているので、負荷の高い環境では結果が変わりえます。
- 検証を通らない文書を execute() に直接渡した行が多くあります。それらは原則「ほかの文書だけ」にしましたが、graphql-js の execute() が検証を呼び出し側に任せていること自体を問題とみなすかは人間の判断です。
- graphql-js v17 と GraphQL の仕様は、私の学習の範囲に一部入っている可能性があります。今回の 2026 年 9 月版の文書と v17.1.0 は学習より後の版かもしれませんが、確かめられません。
- 輸送や複数の機械にまたがる行(相手側の 5 行など)は、graphql-js の外なので見ていません。
- 既存のテストは流しましたが、新しいテストは書いていません。見逃した理由は読んだ範囲で書いたもので、一部は「未確認」です。
- 二巡目と三巡目で足した行(X-09〜X-16)は、一巡目の結果を見た後で選んだので、選び方に偏りがありえます。
- 重さの「中」は項目に付けたもので、台帳では項目に属する行すべてに同じ重さを写しています。
