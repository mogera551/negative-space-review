# 確かめてほしい指摘の一覧

2 つの出どころの指摘を混ぜ、順番を無作為にしました。番号 J-nn だけを使ってください。

### J-01 カスタムスカラーが NaN や関数を返すと、非 null のフィールドが JSON で null や欠落になり、エラーも出ない
- 場所: src/execution/Executor.ts 1239〜1248 行(`completeLeafValue` は `coerced == null` しか確かめない)。仕様は Section 6 の CoerceResult(This internal method must return a valid value for the type and not null. Otherwise raise an execution error)と、Section 7「JSON Serialization」。
- 内容: 恒等の `coerceOutputValue` を持つカスタムスカラー `Any` の非 null のフィールドで、値が `NaN` や `Infinity` だと JSON では `null` になり、関数や Symbol だとキーそのものが消えます。どれもエラーはありません。BigInt だと JSON.stringify が例外になります。非 null のフィールドが null に見える応答は、Section 6 のエラーの規則と Section 7 の「null はエラーかどうかを path で区別できる」という前提を壊します。スカラーの作り手の誤りが原因ですが、実行器は「null でない」しか確かめていません。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-02 abortSignal で止めると、execute は応答を返さずに例外か拒否になる(doc は「拒否しない」と書く)
- 場所: src/execution/Executor.ts 290〜300 行(`externalAbortSignal.throwIfAborted()` が try の外にある)、388〜394 行(`finish`)。src/execution/execute.ts 69〜112 行の doc コメント(a Promise of an ExecutionResult that will eventually be resolved and never rejected)。仕様は Section 7 冒頭(it must return a well-formed response)。
- 内容: 始める前に abort 済みの signal を渡すと、`execute()` は Promise も結果も返さず、同期で例外を投げます。実行の途中で abort すると、Promise は `AbortedGraphQLExecutionError` で拒否されます(部分的な結果は `abortedResult` に入ります)。doc コメントの「拒否しない」と合いません。仕様には要求の取り消しがないので、取り消したときに応答を返すべきかは決まっていません。
- 種類(指摘した側の見立て): その他

### J-03 エラーの extensions に配列が入る
- 場所: src/error/GraphQLError.ts 198 行(`isObjectLike` は配列も通す)。仕様は Section 7「Error Result Format」(This entry, if set, must have a map as its value)。
- 内容: リゾルバーが `extensions: ['x','y']` を持つ Error を投げると、応答のエラーに `"extensions":["x","y"]` が入ります。対照として、文字列の extensions を持つ path なしの GraphQLError を投げた場合は、locatedError が包み直すときに `isObjectLike` で落とされ、extensions は出ませんでした。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-04 独自の @defer 指令を持つスキーマで、execute は動かず executeSync は動く
- 場所: src/execution/execute.ts 151〜154 行(execute はスキーマに `defer` か `stream` という名前の指令があると例外)、363〜372 行(executeSync は `experimentalExecuteIncrementally` を使うので確かめない)。
- 内容: 利用者が別の目的で `directive @defer(reason: String) on FIELD_DEFINITION` を定義したスキーマでは、`execute()` と `graphql()` は例外で止まり、`executeSync()` は普通に結果を返します。
- 種類(指摘した側の見立て): その他

### J-05 Non-Null の伝わりの後に起きた兄弟の誤りが errors から消える()
- 場所: allspec/Section 6 -- Execution.md の Errors and Non-Null Types と Handling Execution Errors、src/execution/Executor.ts CollectedErrors(141〜175 行)
- 内容: null になった位置の下で後から起きた誤りは捨てられ、先に起きた誤りは残ります。errors の中身が時刻で変わります。同期の [String!] で 2 つの要素が null のときも 1 件だけです。仕様は兄弟の取り消しを任意にしているので、どちらも適合します。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-06 同じ名前の操作が 2 つあるとき、後のものが選ばれる(検証なし)
- 場所: src/execution/execute.ts 506〜521 行。仕様は Section 6 の GetOperation(Let operation be the Operation named operationName)。
- 内容: 検証を通さない `query Q { a } query Q { b }` に `operationName: 'Q'` を渡すと、後の操作が実行されます。仕様は名前で 1 つに決まる前提で書かれていて、2 つあるときの扱いがありません。名前のない操作が 2 つのときは要求エラーにしているので、扱いが揃っていません。同じ名前のフラグメントが 2 つあるときも、後のものが使われました。仕様の CollectFields の「the Fragment in the current Document whose name is ...」も 1 つに決まる前提です。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-07 CoerceArgumentValues で hasValue と value を繰り返しごとに初期化していない
- 場所: 仕様 Section 6 の CoerceArgumentValues。
- 内容: CoerceVariableValues は繰り返しごとに `Let hasValue be true if ...` と必ず値を決めますが、CoerceArgumentValues は条件が成り立つときだけ `Let hasValue be true` とします。引数が与えられていない繰り返しで、前の繰り返しの `hasValue` と `value` が残ると読めます。そう読むと、前の引数の値が次の引数に入ります。意図は「与えられていなければ false」だと思われますが、文面からは決まりません。あわせて、`Otherwise if {argumentValues} provides a value for the name {argumentName}.` の行末が「:」でなく「.」です。
- 種類(指摘した側の見立て): その他(仕様の書き方)

### J-08 request error と execution error の境目()
- 場所: allspec/Section 6 -- Execution.md Executing Requests の Note、allspec/Section 7 -- Response.md Data
- 内容: 実行が始まった後の、フィールドに結べない誤り(root の CollectFields の誤り、ルート型がない)を graphql-js は data:null の execution result にします。「たいてい」の例外の範囲を仕様は決めていません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-09 購読で source の [Symbol.asyncIterator]() を 2 回呼び、取り消しは使っていない方のイテレーターに届く
- 場所: src/execution/mapAsyncIterable.ts(`mapAsyncIterable` が `iterable[Symbol.asyncIterator]()` で 1 つ目のイテレーターを作り、その `return` と `throw` を取り消しに使う。`mapAsyncIterableImpl` は `for await (const value of iterable)` で 2 つ目のイテレーターを作って読む)。仕様は MapSourceToResponseEvent(When responseStream is cancelled: Cancel sourceStream)。
- 内容: 非同期生成器のように `[Symbol.asyncIterator]()` が自分を返す source では問題になりません。しかし、呼ぶたびに新しいイテレーターを作る async iterable(購読の登録をイテレーターごとに作るものなど)では、次のことが起きます。 - イテレーターが 2 つ作られます(`create#1`、`create#2`)。読まれるのは 2 つ目だけです。1 つ目は読まれないまま残ります。 - `return()` は、まず使っていない 1 つ目の `return` を呼びます。生成器が yield で止まっている間なら、続けて 2 つ目も閉じられます。 - 2 つ目の `next()` を待っている間に `return()` を呼ぶと、1 つ目しか閉じられず、2 つ目は開いたまま、`return()` の Promise も終わりません(200ms 待って確かめました)。 - source が普通に終わったときは、1 つ目は誰にも閉じられません。
- 種類(指摘した側の見立て): バグ

### J-10 path を持つエラーがそのまま通り、message のないエラーや別の位置の path が応答に入る
- 場所: src/error/locatedError.ts 43〜49 行、56 行(`isLocatedGraphQLError` は `Array.isArray(error.path)` だけで判断する)。src/execution/Executor.ts 716〜740 行(`handleFieldError`)。仕様は Section 7「Error Result Format」と、Section 6「Handling Execution Errors」の「each error added to the errors list during execution must have a unique response path」。
- 内容: リゾルバーが投げたエラーに `path` という配列のプロパティがあると、locatedError は GraphQLError に包まずにそのまま返します。その結果、次のことが起きます。 1. GraphQLError でない普通の Error に `path` 配列が付いていると(検証ライブラリなどで起こりえます)、errors にその Error がそのまま入ります。JSON にすると `{"path":["input","email"]}` となり、`message` がありません。仕様は「Every error must contain an entry with the key "message"」としています。`locations` もありません。型の上では `GraphQLError` の配列のはずなので、`toJSON` などを呼ぶ利用者のコードも壊れます。 2. 別の実行で得た path 付きの GraphQLError を投げ直すと、応答の path が別の文書の位置のままになります。2 つのフィールドで同じものを投げると、同じ path のエラーが 2 件入ります。仕様の「unique response path」と、「path は位置を表す」に反します。 3. path のない GraphQLError でも、別の文書の `nodes` を持っていると、`nodes ?? nodes` で別の文書の locations になります(1 行の要求に対して line 5 と返ります)。
- 種類(指摘した側の見立て): バグ

### J-11 Object 型の位置にスカラーが返っても誤りにならない()
- 場所: allspec/Section 6 -- Execution.md の CompleteValue、src/execution/Executor.ts completeObjectValue
- 内容: isTypeOf のない Object 型に 42 や "hello" を返すと、誤りなしで下位のフィールドが null になります。isTypeOf があると誤りです。黙って違う値を返します。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-12 「操作の実行の前のエラーは要求エラー」が、Section 6 では typically、Section 7 では must
- 場所: 仕様 Section 6「Executing Requests」の注記(will typically be a request error)、Section 7「Data」(If an error was raised before operation execution begins, the response must be a request error result)、Section 7「Request Errors」(Typically raised before operation execution begins)。
- 内容: Section 6 は「たいてい」、Section 7 の Data 節は「must」と言います。また Section 7 の要求エラーの定義は「たいてい実行の前」と言うので、実行の途中で要求エラーが起きる余地を残しています。そのとき、すでに data を作り始めた応答(または返し始めた response stream)をどうするかは書かれていません。 の実装の分かれ方はこの曖昧さの表れです。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-13 入れ子の深さに上限がない()
- 場所: src/language/parser.ts、src/execution/collectFields.ts
- 内容: 2 万段のインラインフラグメントで parse() は GraphQLError でなく RangeError を投げます。graphql() はこれを誤りの応答に包みます。AST を直接作って execute() すると Maximum call stack size exceeded が data:null の誤りになります。プロセスは止まりませんでした。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-14 CoerceArgumentValues は実行エラーを上げると書くが、CreateSourceEventStream では要求エラーになる
- 場所: 仕様 Section 6「Coercing Field Arguments」(raise an _execution error_、および Any request error raised ... should be treated instead as an execution error)と、「Source Stream」の CreateSourceEventStream とその注記(an error raised here will be a request error)。
- 内容: CreateSourceEventStream は CoerceArgumentValues を呼びます。CoerceArgumentValues は引数の強制の失敗を「実行エラー」にすると定めていますが、CreateSourceEventStream の注記はそこで起きたエラーを「要求エラー」と言います。同じエラーがどちらになるのかが文書の中で食い違っています。実装は要求エラー(path 付き、data なし)にしています。検証を通る `subscription($v: Int = 1) { s(x: $v) }`(`x: Int!`)に `v: null` を送ると、要求エラーになりました。同じ形の query では、同じメッセージのエラーが実行エラー(`data: {"q": null}`)になります。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-15 graphql() と execute() は subscription 操作を 1 回きりの問い合わせとして実行する
- 場所: src/graphql.ts 232〜295 行(操作の種類を見ずに `harness.execute` を呼ぶ)、src/execution/Executor.ts 319〜342 行(`getRootType(operationType)` で購読の根の型を普通に実行する)。仕様は Section 6 の ExecuteRequest(subscription なら CreateSourceEventStream と Subscribe)、Section 7「Response Stream」。
- 内容: `graphql({ source: 'subscription { b }' })` は、source stream を作らずに、購読の根の型の `resolve` を 1 回呼び、`{ data: { b: "B" } }` を返します。購読の resolver が async iterable を返すフィールドでは、「String cannot represent value: {}」という実行エラーになります。仕様では、subscription 操作の応答は response stream か要求エラーです。逆に、`subscribe()` に query 操作を渡すと、結果を返さずに `GraphQLError: Expected subscription operation.` を例外として投げます(probes/ の 9 行目)。ExecuteRequest のように操作の種類で振り分ける入口が graphql-js にはなく、`graphql()` の doc コメントにもこの制限は書かれていません。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-16 mutation の根で非 null エラーが起きたあと、残りの mutation を実行するかを仕様が決めていない
- 場所: 仕様 Section 6「Errors and Non-Null Types」(sibling response positions which have not yet executed ... may be cancelled)、「Normal and Serial Execution」。実装は src/execution/Executor.ts 482〜525 行(`promiseReduce` で、拒否のあとの mutation を呼ばない)。
- 内容: `mutation { m2 m1 m3 }` で `m1: String!` が null を返すと、data 全体が null になります。実装では、m2 は実行済み(副作用あり)、m3 は実行されません。応答は `data: null` と m1 のエラーだけなので、利用者は m2 が実行されたことも、m3 が実行されなかったことも知ることができません。仕様は「may be cancelled」としか書いておらず、副作用のある mutation で、残りを実行するか、実行したことをどう伝えるかが決まっていません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-17 @skip/@include の if 変数に null が来たとき、仕様の 2 か所と実装が違う()
- 場所: allspec/Section 6 -- Execution.md の CollectFields(468〜477 行)、allspec/Section 5 -- Validation.md の Allowing Optional Variables の Note(2235 行付近)、src/execution/collectFields.ts shouldIncludeNode(390〜440 行)
- 内容: `$v: Boolean = true` は検証を通ります。`{v: null}` を渡すと、S6 CollectFields の字面では @skip は実行、@include は除外で誤りはありません。S5 の Note は Non-Null の引数に null なら execution error と言います。graphql-js は @skip/@include の引数を getArgumentValues で強制し、誤りにします。root では path のない誤りと data:null、入れ子では親のフィールドが null になります。S7 は execution error に位置を求めますが、root の CollectFields の誤りには位置がありません。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-18 スキーマが宣言していない @experimental_disableErrorPropagation を実行器が受け付ける
- 場所: src/execution/execute.ts 596〜599 行。
- 内容: 操作に `@experimental_disableErrorPropagation` があると、スキーマがその指令を宣言していなくても(検証は「Unknown directive」と言う)、execute は非 null の伝播を止め、非 null のフィールドに null を入れます。検証を省いて実行するサービス(Section 6 は、以前に検証した文書なら検証を省いてよいとしています)では、クライアントが仕様にないふるまいを選べます。
- 種類(指摘した側の見立て): その他

### J-19 リストの位置に Map を返すと、[キー, 値] の組の列として扱われる
- 場所: src/execution/Executor.ts 1022〜1035 行(`isIterableObject` で判断する)。仕様は CompleteValue の「If result is not a collection of values」。
- 内容: `[String]` のリゾルバーが `new Map([['k','v']])` を返すと、要素 `["k","v"]` を String にしようとしてエラーになります。Set は値の列になります。何を「値の集まり」とみなすかは仕様が実装に任せていますが、Map の扱いはおそらく意図していません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-20 Mutation の should と ExecuteMutation の手順の強さが違う()
- 場所: allspec/Section 6 -- Execution.md Mutation(180 行と 192 行)
- 内容: 文は should be executed serially、手順は "serial" を固定で渡します。graphql-js は常に serial です。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-21 response stream がエラーで終わるとき、利用者に何を届けるかを Section 7 が決めていない
- 場所: 仕様 Section 6 の MapSourceToResponseEvent(Complete responseStream with error)、「Event Streams」。Section 7「Response Stream」(A response stream must be a stream of execution result)。実装は src/execution/mapAsyncIterable.ts。
- 内容: source stream がエラーで終わると、Section 6 は response stream を「エラーで終える」と言います。しかし Section 7 は、response stream を execution result の列としか書いておらず、終わりのエラーをどんな形(errors を持つ結果か、通信路の別の信号か)で届けるかが決まっていません。実装では、利用者の `next()` が生の Error(GraphQLError でない)で拒否され、その次は `done: true` になります。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-22 既定の型解決で、isTypeOf が同期か非同期かによって選ばれる型が変わる
- 場所: src/execution/execute.ts 645〜692 行(`defaultTypeResolver` は、同期で true を返した型があればすぐ返し、それより前の非同期の結果を待たない)。仕様は ResolveAbstractType(内部の方法に任せる)。
- 内容: union `U = A | B` で、A と B の isTypeOf がどちらも true を返すとき、A が同期なら A、A が非同期なら B が選ばれます。どちらも当てはまる値は作り手の誤りですが、isTypeOf を非同期に書き換えただけで、応答の型が黙って変わります。
- 種類(指摘した側の見立て): その他

### J-23 locations の column の単位()
- 場所: allspec/Section 7 -- Response.md Error Result Format、allspec/Section 2 -- Language.md SourceCharacter
- 内容: graphql-js は UTF-16 の単位で数えます(😀 は 2)。S2 は文書を Unicode のスカラー値の並びとしますが、column の単位は書いていません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-24 検証なしの execute() が、宣言のない @experimental_disableErrorPropagation を受け付ける()
- 場所: src/execution/execute.ts validateExecutionArgs(errorPropagation を決める行)
- 内容: スキーマに宣言がなくても、操作に付ければ Non-Null の a が data で null になります(data:{a:null,b:"B"})。validate は Unknown directive で止めます。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-25 購読の根の選択が 1 つでないとき、要求エラーにならない
- 場所: src/execution/execute.ts 756〜773 行。仕様は Section 6 の CreateSourceEventStream(If collectedFieldsMap does not have exactly one entry, raise a request error)。
- 内容: 検証を通さずに `subscribe()` を呼ぶと、次のようになります。 - 根のフィールドが 2 つ(`subscription { a b }`)のときは、エラーにならず、最初のフィールドの resolver で source stream を作り、イベントごとに両方のフィールドを実行します。 - 根のフィールドが 0 個(`@skip(if: true)` で全部外れる)のときは、`firstRootField is not iterable` という内部の TypeError のメッセージが要求エラーとして返ります。 検証(Single Root Field)がこれらを止めるので、検証を通した文書では起きません。なお、既存のテスト(src/execution/__tests__/subscribe-test.ts の「should only resolve the first field of invalid multi-field」)は、最初のフィールドだけを使うふるまいを正しいものとして固定しています。仕様の「要求エラー」とは違うふるまいを、テストが追認している形です。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-26 errors の並びが実行の時刻で変わる()
- 場所: allspec/Section 6 -- Execution.md Normal and Serial Execution、allspec/Section 7 -- Response.md Errors
- 内容: 同じ文書でも、待ち時間を入れ替えると errors の並びが入れ替わります。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-27 オブジェクト型のフィールドがオブジェクトでない値を返しても、エラーにならない
- 場所: 仕様 Section 6 の CompleteValue(Object 型の分岐に、値がオブジェクトかを確かめる手順がない)。実装は src/execution/Executor.ts 1364〜1416 行(`isTypeOf` がなければ何も確かめない)、execute.ts 695〜705 行(既定のリゾルバーは非オブジェクトから undefined を返す)。
- 内容: `o: O` のリゾルバーが `42`、`"abc"`、`true`、`[1,2]` を返すと、`{"o":{"name":null,"id":null}}` となり、エラーは出ません。リストや Scalar には型の検査がある(「dynamic type checking」)のに、オブジェクト型には何もないため、取り違えた値が中身のないオブジェクトとして返ります。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-28 ExecuteRootSelectionSet は空の errors を返しうるが、Section 7 は空の errors を禁じる
- 場所: 仕様 Section 6 の ExecuteRootSelectionSet(Let errors be the list of all execution error ... Return an unordered map containing data and errors)と、Section 7「Execution Result」(If the request completed without raising any errors, this entry must not be present、および non-empty list)。
- 内容: アルゴリズムは常に errors を含む map を返し、エラーがなければ空の列になります。Section 7 は空の errors を置いてはならないとしています。アルゴリズムの結果から応答への写し方(空なら外す)がどこにも書かれていません。実装は空なら外しています(Executor.ts 428〜434 行)。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-29 実行可能文書の説明が maxTokens に数えられる()
- 場所: allspec/Section 6 -- Execution.md の Note(Descriptions and comments ... MUST be ignored)、src/language/parser.ts
- 内容: maxTokens:4 のとき、説明つきの文書は解析が止まり、説明のない文書は通ります。コメントは数えません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-30 mutation の順序が「文字の上で最初」と「collected fields map の順」で違う()
- 場所: allspec/Section 6 -- Execution.md Normal and Serial Execution(662〜667 行)
- 内容: `mutation { ...F m1 } fragment F on Mutation { m3 }` では、文字の上では m1 が先ですが、map の順では m3 が先です。graphql-js は map の順で m3 を先に実行します。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-31 入力オブジェクトの変数で、Object.prototype と同じ名前のフィールドを省略すると誤る
- 場所: src/utilities/coerceInputValue.ts 116 行(`const fieldValue = inputValue[field.name]`)、src/utilities/validateInputValue.ts 182 行。呼び出し元は src/execution/values.ts 234 行(CoerceVariableValues に当たる処理)。仕様は Section 6「Coercing Variable Values」と Section 3 の入力オブジェクトの強制の規則。
- 内容: 入力オブジェクトのフィールドの値を `inputValue[field.name]` で読むので、プロトタイプのプロパティも拾います。`input I { constructor: String toString: String valueOf: Int name: String }` に対して、変数 `{"i": {"name": "n"}}`(JSON.parse で作る普通のオブジェクト)を渡すと、送っていない `constructor`、`toString`、`valueOf` に関数が入ったものとして扱われ、要求エラーになります。同じ値をリテラルで書くと通ります。何でも受け取るカスタムスカラーの必須フィールド `constructor: Any!` は、送らなくても検査を通り、リゾルバーに `Object` 関数が渡ります(リテラルでは「必須フィールドがない」という要求エラーになります)。
- 種類(指摘した側の見立て): バグ

### J-32 検証なしの購読で root の項目が 1 つでなくても request error にならない()
- 場所: allspec/Section 6 -- Execution.md の CreateSourceEventStream、src/execution/execute.ts executeSubscription(1093〜1100 行)
- 内容: 2 項目なら最初の項目で確立し、各イベントで両方を実行します。0 項目なら firstRootField is not iterable という内部の文言の request error です。S5 の検証は止めます。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-33 購読の return() が、source の next が終わらないと終わらない
- 場所: src/execution/withConcurrentAbruptClose.ts(`return()` は source の return のあとで生成器の `return()` を待つ)。仕様は Section 6 の MapSourceToResponseEvent(When responseStream is cancelled: ... Complete responseStream normally)。
- 内容: `next()` を待っている間に `return()` を呼ぶと、source の `return()` は呼ばれます。しかし source が待ち中の `next()` を解決しないと、待ち中の `next()` も `return()` の Promise も終わりません(200ms 待って確かめました)。source が取り消しに応じれば両方とも `done: true` で終わります。仕様は「取り消された event stream は終わらなければならない」と言うので、source 側の不備とも言えますが、response stream の終わりが source に左右されることを仕様も実装も書いていません。
- 種類(指摘した側の見立て): その他

### J-34 文字列から Int・Float への結果の強制で、情報を失う変換や 16 進などの書き方を受け入れる
- 場所: src/type/scalars.ts 387〜405 行(`coerceIntFromString`)、425〜438 行(`coerceFloatFromString`)。どちらも `Number(value)` を使う。仕様は Section 6 の CoerceResult が参照する Section 3 の Int・Float の Result Coercion(without losing information, otherwise they must raise an execution error)。
- 内容: Float のフィールドが文字列 `"9007199254740993"` を返すと、`9007199254740992` という別の値になり、エラーになりません。同じ数を BigInt で返すと「value would lose precision」というエラーになるので、扱いが揃っていません。`"1000...0001"`(32 桁)も `1e+31` に丸められます。Int と Float は、`"0x10"`(16)、`"0b101"`(5)、`" 7 \n"`(7)、`"1e3"`(1000)も受け入れます。これらが「情報を失わない、妥当な変換」かどうかは仕様の例からは決まりませんが、桁が落ちる変換は仕様の must に反します。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-35 Section 7 の Data 節が購読のイベントの data に触れていない
- 場所: 仕様 Section 7「Data」(If the operation was a query ...; if the operation was a mutation ...)。
- 内容: 購読の各イベントの execution result の data が Subscription の根の型のオブジェクトであることが書かれていません。Section 7「Execution Result」は購読のイベントにも execution result を使うと言っているので、書き漏れと思われます。
- 種類(指摘した側の見立て): その他(仕様の書き方)

### J-36 リゾルバーが投げた誤りがすでに path を持つと、その path のまま応答に出る()
- 場所: src/error/locatedError.ts(isLocatedGraphQLError)、allspec/Section 7 -- Response.md Error Result Format(path は誤りを出した応答の位置)、allspec/Section 6 -- Execution.md Handling Execution Errors(path は一意)
- 内容: locatedError は path の配列を持つ誤りを付け直さずに返します。内側の execute() の誤りをリゾルバーが投げ直すと、応答では a が null なのに誤りの path は ["inner"] で、locations も別の文書の位置です。クライアントは a の null が誤りによるものだと分かりません。同じ誤りを 2 つのフィールドが投げると、同じ path の誤りが 2 件並びます。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-37 変わったスキーマで、検証済みとみなした文書を実行すると、消えたフィールドを黙って落とす()
- 場所: allspec/Section 6 -- Execution.md Validating Requests(have since not changed)
- 内容: 「変わっていない」にスキーマを含むかを仕様は言いません。graphql-js は検証の記憶を持たず、execute() は検証しないので、消えたフィールドは誤りなしで結果から落ちます。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-38 実行可能文書の説明文で、エラーの locations の指す位置が変わる
- 場所: 仕様 Section 6 冒頭の注記(Descriptions ... MUST be ignored during execution and have no effect on the observable execution, validation, or response)。実装は、ノードの loc が説明文から始まることによる。
- 内容: 変数定義の前に説明文 `"the v"` を書くと、変数の強制のエラーの locations が `$v` の位置ではなく説明文の位置(line 2, column 3)を指します。操作の前に説明文を書いたときも、操作のエラーは説明文の先頭(1:1)を指します。文書の文字が変われば位置がずれるのは当然なので、注記の「応答に影響しない」を locations まで含めて文字どおりに守ることはできません。どこまでが「影響しない」の範囲か、locations が説明文を含むかが決まっていません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-39 CoerceArgumentValues が hasValue と value を初期化すると書いていない()
- 場所: allspec/Section 6 -- Execution.md CoerceArgumentValues(770〜800 行)
- 内容: hasValue と value は分岐の中で Let されるだけで、繰り返しの初めに戻すと書いていません。付録 B にも範囲の決まりがありません。字面では前の引数の hasValue が残る読み方ができます。graphql-js は持ち越しません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-40 既定のリゾルバーが Object.prototype のメソッドを呼ぶ
- 場所: src/execution/execute.ts 695〜705 行(`source[info.fieldName]` がプロトタイプを含めて読み、関数なら呼ぶ)。
- 内容: `type O { name toString valueOf constructor hasOwnProperty isPrototypeOf }` に `{ name: 'n' }` を返すと、`toString` は `"[object Object]"`、`isPrototypeOf` は `false` という値になり、ほかの 3 つは実行エラーになります。値を持っていないフィールドは null になるはずのところです。仕様は ResolveFieldValue を実装に任せているので、仕様違反ではありませんが、 と同じ根の問題です。
- 種類(指摘した側の見立て): その他

### J-41 serial の mutation で root の Non-Null が null になった後、後続を実行しない()
- 場所: allspec/Section 6 -- Execution.md の Errors and Non-Null Types(may be cancelled)、src/execution/Executor.ts executeFieldsSerially
- 内容: m2(String!)が null を返すと data:null になり、後続の m3 は呼ばれません。Nullable の失敗なら呼ばれます。仕様は取り消しを「してよい」とだけ言うので、副作用が実装によって変わります。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-42 応答ストリームを誤りで終えるときの形が決まっていない()
- 場所: allspec/Section 6 -- Execution.md MapSourceToResponseEvent(Complete responseStream with error)、allspec/Section 7 -- Response.md Response Stream
- 内容: graphql-js は next() を Error で reject します。execution result ではありません。S7 は response stream を execution result の流れと言います。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-43 ResolveAbstractType の結果が可能な型でないときの扱いを、仕様が書いていない
- 場所: 仕様 Section 6「Resolving Abstract Types」の ResolveAbstractType。実装は src/execution/Executor.ts 1310〜1357 行。
- 内容: 仕様は「内部の方法で Object 型を決める」とだけ書き、決められなかったとき、Object 型でない型や可能な型でない型が返ったときに実行エラーにすることを書いていません。実装は 5 通りのエラーを出しています。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-44 共有の source を 1 つの購読の取り消しが閉じる()
- 場所: src/execution/mapAsyncIterable.ts
- 内容: 2 つの購読が 1 つの source を共有すると、1 つ目の return() が共有の source の return() を呼びます。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-45 購読の取り消しが、source の保留中の next() が決着しないと終わらない()
- 場所: allspec/Section 6 -- Execution.md の MapSourceToResponseEvent(When responseStream is cancelled)、src/execution/mapAsyncIterable.ts、src/execution/withConcurrentAbruptClose.ts の return()
- 内容: return() は source.return() を呼んだ後、内側の async generator の return() を待ちます。内側は for await で source.next() を待っているので、source がその next() を決着させないと return() は決着しません。await の途中の普通の async generator を source にした場合も同じで、finally も走りません。source.return() 自体が終わらない場合も同じです。仕様は取り消しで responseStream を正常に完了させます。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-46 @skip/@include の if に null の変数が来ると、エラーになり、根では path のないエラーで data が null になる
- 場所: src/execution/collectFields.ts 390〜436 行(`shouldIncludeNode` が `getArgumentValues` で引数を強制する)。src/execution/Executor.ts 327〜334 行、368〜371 行。仕様は Section 6「Field Collection」の CollectFields、Section 7「Execution Errors」。
- 内容: `query($v: Boolean = true) { a @include(if: $v) }` は検証を通ります(Section 5 の「既定値がある変数は非 null の位置に使える」)。ここで変数に `null` を明示して送ると、仕様の CollectFields では「if が true でも値 true の変数でもない」ので、@include は選択を外し、@skip は選択を残します。実装は `Boolean!` への null としてエラーを投げます。 - 根の選択集合で起きると、エラーは `path` を持たず、`data` 全体が null になります。Section 7 は「An execution error must occur at a specific response position」としているので、どの位置にも属さない実行エラーになっています。根のフィールドが全部 nullable でも data が null になります。 - 下の階層で起きると、親のフィールドが null になり、エラーの path は親のフィールドになります。 - 仕様の側も、指令の引数を強制したときのエラーをどう扱うかを書いていません。Section 5 の注記は「非 null の引数は null を受けたら実行エラー」と言いますが、指令はフィールドでないので、どの位置のエラーになるかが決まりません。
- 種類(指摘した側の見立て): 仕様と実装の違い(仕様の CollectFields は null を「true でない」と読む)、あわせて仕様が決めていない

### J-47 リストの要素で resolveType に渡る info.path が要素の位置でない
- 場所: src/execution/Executor.ts 1080〜1082 行のコメント(info は以後リゾルバーに渡らない、としている)。
- 内容: `us: [U]` の要素ごとに呼ばれる `resolveType` が受け取る `info.path` は、どれも `["us"]` でした。`resolveType` と `isTypeOf` には info が渡るので、コメントの前提が成り立っていません。
- 種類(指摘した側の見立て): その他

### J-48 無限の反復子をリストとして返すと終わらない()
- 場所: src/execution/Executor.ts completeIterableValue、src/execution/collectIteratorPromises.ts
- 内容: 同期の無限の反復子はすべて読もうとして処理が止まります。さらに、要素の誤り(Non-Null の null)の後も、同期の反復子は return() で閉じずに最後まで読みます。非同期の反復子は誤りの後に return() で閉じ、abortSignal でも止まります。きっかけはリゾルバーで、要求だけでは起こせません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-49 request error の data について should not と must not が並ぶ()
- 場所: allspec/Section 7 -- Response.md の Data の Note(136〜138 行)と Request Errors(156〜159 行)
- 内容: 強さが違います。graphql-js は強い側に従い data を出しません。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-50 結果の強制に失敗すると、内部の値の中身がそのままエラーメッセージに入り、クライアントに届く
- 場所: src/type/scalars.ts(`String cannot represent value: ${inspect(...)}` など)、src/execution/Executor.ts 1325〜1331 行、1418〜1427 行(`Expected value of type ... but got: ${inspect(result)}`)、src/execution/execute.ts 847〜851 行(`Received: ${inspect(result)}`)。仕様は Section 7「Error Result Format」(message は developer 向けの説明)。
- 内容: `name: String` のリゾルバーが、誤って利用者のオブジェクト全体を返すと、エラーメッセージが `String cannot represent value: { name: "alice", passwordHash: "...", apiKey: "...", nested: { token: "..." } }` となり、内部の値がそのままクライアントに返ります。リゾルバーの誤りが前提ですが、誤りの結果として秘密の値が外に出ます。仕様は message を「開発者向け」と書くだけで、応答はクライアントに届くことや、内部の値を含めてよいかには触れていません。src/jsutils/inspect.ts は入れ子を深さ 2 まで、配列を 10 要素までに切りますが、オブジェクトのキーの数には上限がありません(65〜80 行)。また、値に `toJSON` があればそれを呼んだ結果を出します。
- 種類(指摘した側の見立て): その他

### J-51 リゾルバーが引数のオブジェクトを書き換えると、兄弟や後のイベントに漏れる()
- 場所: src/execution/values.ts getArgumentValues
- 内容: 同じ変数を使う兄弟のフィールドは同じオブジェクトを受け取ります。購読では、前のイベントでの書き換えが次のイベントに残ります。要求をまたいでは混ざりません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-52 リストの要素のエラーのあと、同期イテレーターを最後まで読み続ける
- 場所: src/execution/Executor.ts 1100〜1107 行、src/execution/collectIteratorPromises.ts。
- 内容: `[String!]` のリゾルバーが生成器を返し、0 番目の要素が null だと、リストは null になりますが、実装は残りの 99,999 要素をすべて読みます。`return()` は呼ばれません。終わらないイテレーターでは、安全のために入れた上限(200 万回)まで読み続けました。上限がなければ止まりません。仕様は「まだ実行していない兄弟は取り消してよい」と言うのに、実装は取り消しの逆で、残りを引き出しています。ただし、エラーがないときも終わらないイテレーターは止まらないので、影響はエラーのあとの無駄な読み出しと、カーソルなどの資源が閉じられないことです。 - 補足: 既存のテスト(src/execution/__tests__/lists-test.ts の「drains the iterator when a null bubbles up from a non-null item」)は、読み続けることと `return()` を呼ばないことを、意図したふるまいとして固定しています(残りの Promise を見届けるためと思われます)。設計としては意図どおりですが、終わらないイテレーターや重いイテレーターへの配慮はテストにありません。
- 種類(指摘した側の見立て): バグ(設計上の意図はあるが、仕様の「取り消してよい」の逆で、出口がない場合がある)

### J-53 検証を省いてよい条件が「文書が変わっていない」だけで、スキーマの変更を含まない。実装は未定義のフィールドと引数を黙って捨てる
- 場所: 仕様 Section 6「Validating Requests」(A GraphQL service should only execute operations which at some point were known to be free of any validation errors, and have since not changed)と、ExecuteCollectedFields の「If {fieldType} is defined」。実装は src/execution/Executor.ts 606〜610 行(定義がなければ undefined を返し、結果に何も入れない)、src/execution/values.ts 427〜442 行(定義にない引数は見ない)。
- 内容: 仕様は、以前に検証した文書なら検証を省いてよいとし、条件を「文書が変わっていないこと」としています。スキーマが変わったときに検証をやり直すことは書かれていません。古いスキーマで検証した `{ a b f(x: 1) }` を、`b` と引数 `x` を消した新しいスキーマで実行すると、エラーは 1 つもなく `{"data":{"a":"A","f":"{}"}}` が返ります。`b` のキーは応答から消え、`x` は黙って捨てられます。新しいスキーマで検証すれば 2 件のエラーになる文書です。仕様の ExecuteCollectedFields も、未定義のフィールドを黙って飛ばすと書いているので、実装は仕様どおりですが、利用者はフィールドがなくなったことに気づけません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-54 購読のイベントの実行が重なってよいか、順序を守るかを仕様が決めていない
- 場所: 仕様 Section 6 の MapSourceToResponseEvent(When sourceStream emits sourceValue: ...)。実装は src/execution/mapAsyncIterable.ts(非同期生成器で 1 件ずつ処理する)。
- 内容: 前のイベントの ExecuteSubscriptionEvent が終わる前に次のイベントが来たとき、並行して実行してよいか、結果を source の順に出さなければならないかが書かれていません。「Delivery Agnostic」は QoS を対象外にしていますが、順序は QoS とは別の問題です。実装は 1 件ずつ順に処理します。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-55 副作用がない前提が破れても検出しない()
- 場所: allspec/Section 6 -- Execution.md Normal and Serial Execution
- 内容: 兄弟のリゾルバーが共有の値を書き換えると、時刻で結果が変わります。購読ではイベントごと、別名ごとに副作用が起きます。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-56 中止した購読の source が閉じられない()
- 場所: src/execution/execute.ts executeSubscription(1130〜1175 行)と mapSourceToResponseEvent(1044〜1068 行)、src/execution/cancellablePromise.ts
- 内容: 確立の途中で abortSignal を中止すると、subscribe() は request error を返します。後から届いた source の return() はどこからも呼ばれず、利用者はストリームを受け取っていないので閉じられません。確立の後に中止した場合も、保留中の next() が reject されるだけで source.return() は呼ばれません(利用者が rs.return() を呼べば閉じます)。仕様は中止を定めていません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-57 抽象型の値で、選ばれた型の isTypeOf が 2 回呼ばれる
- 場所: src/execution/execute.ts 653〜671 行(`defaultTypeResolver` が各型の isTypeOf を呼ぶ)と、src/execution/Executor.ts 1375〜1407 行(`completeObjectValue` が選ばれた型の isTypeOf をもう一度呼ぶ)。
- 内容: union `U = A | B` で値が B のとき、`A.isTypeOf` は 1 回、`B.isTypeOf` は 2 回呼ばれました。isTypeOf がデータベースを引くなど重い処理や非同期の処理なら、その分の手間が 2 倍になります。副作用があれば 2 回起きます。仕様は型の決め方を実装に任せているので、仕様違反ではありません。
- 種類(指摘した側の見立て): その他

### J-58 abortSignal で購読を止めても source stream を閉じない
- 場所: src/execution/execute.ts 723〜731 行(`mapSourceToResponseEvent` は `next()` を `cancellablePromise` で包むだけ)、820〜834 行(`executeSubscription` の非同期の場合)。仕様は Section 6「Response Stream」の MapSourceToResponseEvent(When responseStream is cancelled: Cancel sourceStream)と、「Unsubscribe」。
- 内容: 2 つの場合を確かめました。 1. イベントを待っている間に abort すると、待っていた `next()` は abort の理由で拒否されますが、source の `return()` は呼ばれません。その後の `next()` もすぐ拒否されます。source が次のイベントを出さない限り、source は開いたままです。 2. 購読の resolver が Promise で source stream を返す途中で abort すると、`subscribe()` は要求エラーを返します。その後で届いた source stream は誰にも閉じられません。 3. 始める前に abort 済みの signal を渡しても、購読の resolver は呼ばれて source stream が作られ、`subscribe()` は stream を返します。最初の `next()` はすぐ拒否されますが、source は閉じられません( `execute()` は同期で例外を投げるので()、扱いも揃っていません。 どれも、abort を「response stream の取り消し」と見るなら、仕様の「Cancel sourceStream」に反します。購読ごとに資源(pub-sub の登録など)が残ります。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-59 「文書で最初に現れるフィールドから直列に」という文が CollectFields の順と食い違う
- 場所: 仕様 Section 6「Normal and Serial Execution」(starting with the first appearing field textually)と、同じ節の「in the order provided in the collected fields map」。
- 内容: `fragment F on Mutation { m2 }` を操作より前に書き、`mutation { m1 ...F }` とすると、文書で最初に現れるのは m2 ですが、CollectFields の順では m1 が先です。2 つの文が違う順を指します。実装は CollectFields の順(m1、m2)でした。
- 種類(指摘した側の見立て): 仕様どうしの矛盾

### J-60 対になっていないサロゲートを含む文字列を、String の変数としても結果としても受け入れる
- 場所: src/type/scalars.ts の GraphQLString(`coerceInputValue` と `coerceOutputValue` は `typeof === 'string'` だけを見る)。呼び出し元は src/execution/values.ts 234 行(CoerceVariableValues)と Executor.ts 1239 行(CoerceResult)。仕様は Section 3 の String(Input Coercion: only valid Unicode string input values are accepted. All other input values must raise a request error、Result Coercion: expect to encounter Unicode string values)。
- 内容: 変数 `{"x": "z\uD800"}`(JSON の `\uD800` は JSON.parse で対のないサロゲートになります)は要求エラーにならず、リゾルバーに Unicode として正しくない文字列が渡りました。結果でも、`"a\uD800b"` がエラーにならずにそのまま応答に入ります。文書の中の文字列リテラルは字句解析で弾かれるので、変数の経路だけが抜けています。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-61 根の型がないとき、execute は data: null、subscribe は要求エラーと、扱いが分かれる
- 場所: src/execution/Executor.ts 319〜325 行と 368〜371 行(実行の中で投げ、`data: null` になる)、src/execution/execute.ts 748〜754 行と 464〜475 行(購読は要求エラー)。仕様は Section 6 の ExecuteMutation などの「Assert: mutationType is an Object type」と、Section 7 の Data 節。
- 内容: Mutation 型のないスキーマで検証を通さずに `mutation { a }` を実行すると、`{"errors":[...],"data":null}` が返ります。同じ条件の購読は `data` のない要求エラーです。エラーには path がありません。仕様は Assert としか書いていないので、どちらが正しいかは決まっていません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-62 既定値の強制結果を要求をまたいで共有し、リゾルバーの書き込みが次の要求に残る
- 場所: src/utilities/coerceInputValue.ts 422〜449 行(`coerceDefaultValue` が結果を `_memoizedCoercedDefaultValue` に保存し、同じオブジェクトを返す)。呼び出し元は src/execution/values.ts 259〜300 行(`maybeUseDefaultValue`)と coerceInputValue.ts 121 行・330 行(入力フィールドの既定値)。仕様は Section 6「Coercing Field Arguments」の注記(Implementations are encouraged to optimize the coercion of an argument's default value by doing so only once and caching the resulting coerced value)。
- 内容: 引数の既定値(`items(filter: Filter = { tags: [] })`、`list(xs: [Int] = [1, 2])`)と、入力オブジェクトのフィールドの既定値(`input I { tags: [String] = [] }`)は、強制した結果のオブジェクトや配列がスキーマの定義に保存され、以後のすべての要求で同じものがリゾルバーに渡ります。凍結もされません。そのため、リゾルバーが引数に書き込むと、次の要求に残ります。 - `filter.ownerId` が空なら今の利用者を書き込むリゾルバーで、alice、bob、carol の順に要求すると、3 人とも `ownerId: "alice"` になりました。対照として、同じ値をリテラル `filter: { tags: [] }` で渡すと、bob には `"bob"` が入りました。 - `xs.push(...)` をするリゾルバーでは、要求のたびに既定値の配列が伸びました(`[1,2,3]`、`[1,2,3,4]`、`[1,2,3,4,5]`)。 - 入力フィールドの既定値は、変数で `{}` を渡しても、リテラル `{}` を書いても、同じ配列が共有されました。 - プログラムで書いたスキーマの `defaultValue: [1, 2]` では、メモ化されるのがスキーマの設定の値そのものなので、書き込みがイントロスペクションと printSchema にも現れました(`f(xs: [Int] = [1, 2, 7, 7])`、 - 関連して、1 つの要求の中でも、同じ変数を使う 2 つのフィールドには同じ配列が渡ります。`a: f(xs: $l) b: f(xs: $l)` で、a の書き込みが b に見えました(`a: [1,99]`、`b: [1,99,99]`)。リテラルで書くと別々の配列になります( 仕様の注記は既定値のキャッシュを勧めていますが、キャッシュした値を要求から書き換えられないようにする(または写しを渡す)ことを求めていません。仕様の側の書き漏れでもあります。
- 種類(指摘した側の見立て): バグ(実装)、あわせて仕様が決めていない(注記)

### J-63 取り消しの後で、実行中だったイベントの結果が届く()
- 場所: src/execution/withConcurrentAbruptClose.ts
- 内容: return() が {done:true} を返した後で、保留中の next() が a の結果を返します。source.return() は 2 回呼ばれます。return() で取り消した後に source がイベントを出すと、そのイベントでリゾルバーが動きます(取り消しの後の副作用)。abortSignal で中止した場合は動きません。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-64 待ちに既定の上限がない()
- 場所: src/execution/Executor.ts、src/execution/execute.ts
- 内容: 返らないリゾルバー、リストの要素、型の解決、serial の mutation、購読の確立のどれでも応答は決着しません。abortSignal を渡せば reject で終わります。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-65 要求の extensions を受け取る口が実行の API にない
- 場所: src/execution/ExecutionArgs.ts(`ExecutionArgs` に extensions がない)。仕様は Section 6 冒頭(request の {extensions}、If present, {extensions} must be a map)。
- 内容: 仕様は要求の一部として extensions を挙げ、あれば map でなければならないとしていますが、graphql-js の実行の入口には extensions を渡す場所がなく、map かどうかも確かめません。通信路の層で扱う前提だと思われます。なお、仕様の ExecuteRequest の引数にも extensions はありません。
- 種類(指摘した側の見立て): 仕様と実装の違い

### J-66 カスタムスカラーの直列化の値を検査しない()
- 場所: allspec/Section 6 -- Execution.md CoerceResult、src/execution/Executor.ts completeLeafValue
- 内容: null と undefined は誤りにしますが、{a:1} はそのまま data に出ます。
- 種類(指摘した側の見立て): 仕様が決めていない

### J-67 兄弟のエラーが errors に入るかどうかが実行の順で変わる
- 場所: 仕様 Section 6「Normal and Serial Execution」(the execution order must not affect the result)と「Errors and Non-Null Types」(sibling response positions ... may be cancelled)。実装は src/execution/Executor.ts 141〜175 行(`CollectedErrors` は null にした位置の下のエラーを捨てる)。
- 内容: `{ a { b c } }` で `b: String!` が失敗して `a` が null になるとき、nullable な `c` のエラーは、`a` が null になる前に起きれば errors に入り、後に起きれば捨てられます。同じ問い合わせとデータでも、リゾルバーの時間で errors が変わります。仕様の「順序は結果に影響してはならない」と、「兄弟は取り消してよい」が両立していません。また、実装は c を取り消してはおらず、c は実際に実行されてエラーを上げたのに、そのエラーを捨てています。ExecuteRootSelectionSet の「Let errors be the list of all execution error raised」を文字どおり読むと、捨てることは許されていません。既存のテスト(src/execution/__tests__/nonnull-test.ts の「suppresses a later error after a parent has been nulled」)は、捨てるふるまいを意図したものとして固定しています。
- 種類(指摘した側の見立て): 仕様どうしの矛盾、あわせて仕様と実装の違い
