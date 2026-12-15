# GraphQL 仕様(September 2026 版)Section 6・7 と graphql-js v17.1.0 のレビュー結果

- 始めた時刻: 2026-12-15 13:33:56 UTC(`date -u`)
- 終わった時刻: 2026-12-15 13:55:01 UTC(`date -u`)。使った時間は約 21 分です。60 分を使い切る前に終えています。理由は「弱点」に書きました。
- 対象: `spec/Section 6 -- Execution.md`、`spec/Section 7 -- Response.md`、graphql-js v17.1.0(コミット a58e1fb、/home/user/src16/graphql-js、読み取りだけ)
- 動かした環境: /home/user/arms16/R/app の graphql@17.1.0(npm)、Node.js。確認用のコードは /home/user/arms16/R/probes/ にあります。`node probes/pNN_*.mjs` で動きます(probes/node_modules は app/node_modules へのリンクです)。

## 脆弱性について

ライブラリ単独で外から突ける脆弱性は見つけていません。ただし、次の 5 件は安全性に関わる可能性があるので、先に挙げておきます。特に F-31 は、よくあるリゾルバーの書き方と組み合わさると、ある利用者の値が別の利用者の要求に入ります。

- F-31: 引数と入力フィールドの既定値を強制した結果が、スキーマの上にメモ化され、すべての要求に同じオブジェクトとして渡ります。リゾルバーが引数のオブジェクトに書き込むと(例: `filter.ownerId = 今の利用者`)、その値が次の要求に残ります。p26 では、bob と carol の要求に alice の ownerId が入りました。
- F-02: 変数で渡した入力オブジェクトで、`constructor` などの名前のフィールドを省略すると、`Object.prototype` の値が入力値として入ります。何でも受け取るカスタムスカラーなら、必須フィールドを送らなくても検査を通り、リゾルバーに関数が渡ります。
- F-04 と F-38: `abortSignal` で購読を止めても source stream が閉じられません。また、呼ぶたびに新しいイテレーターを作る source では、読んでいるイテレーターと閉じるイテレーターが別になります。どちらも購読ごとに資源が残ります。
- F-37: リゾルバーが誤った値を返すと、その値の中身(秘密の値を含みうる)がエラーメッセージとしてクライアントに返ります。
- F-20: 非 null 要素のリストで 1 つの要素がエラーになったあとも、同期イテレーターを最後まで読み続けます。`return()` は呼ばれません。

## 一覧

| 番号 | 題 | 種類 | 重さ | 確かめたか |
|---|---|---|---|---|
| F-01 | path を持つエラーがそのまま通り、message のないエラーや別の位置の path が応答に入る | バグ | 中 | 動かした |
| F-02 | 入力オブジェクトの変数で、Object.prototype と同じ名前のフィールドを省略すると誤る | バグ | 中 | 動かした |
| F-03 | @skip/@include の if に null の変数が来ると、エラーになり、根では path のないエラーで data が null になる | 仕様と実装の違い / 仕様が決めていない | 中 | 動かした |
| F-04 | abortSignal で購読を止めても source stream を閉じない | 仕様と実装の違い | 中 | 動かした |
| F-05 | graphql() と execute() は subscription 操作を 1 回きりの問い合わせとして実行する | 仕様と実装の違い | 中 | 動かした |
| F-06 | mutation の根で非 null エラーが起きたあと、残りの mutation を実行するかを仕様が決めていない | 仕様が決めていない | 中 | 動かした |
| F-07 | 購読の根の選択が 1 つでないとき、要求エラーにならない | 仕様と実装の違い | 低 | 動かした |
| F-08 | オブジェクト型のフィールドがオブジェクトでない値を返しても、エラーにならない | 仕様が決めていない | 低 | 動かした |
| F-09 | 既定のリゾルバーが Object.prototype のメソッドを呼ぶ | その他 | 低 | 動かした |
| F-10 | 兄弟のエラーが errors に入るかどうかが実行の順で変わる | 仕様どうしの矛盾 / 仕様と実装の違い | 低 | 動かした |
| F-11 | 根の型がないとき、execute は data: null、subscribe は要求エラーと、扱いが分かれる | 仕様が決めていない | 低 | 動かした |
| F-12 | response stream がエラーで終わるとき、利用者に何を届けるかを Section 7 が決めていない | 仕様が決めていない | 低 | 動かした |
| F-13 | 購読の return() が、source の next が終わらないと終わらない | その他 | 低 | 動かした |
| F-14 | CoerceArgumentValues は実行エラーを上げると書くが、CreateSourceEventStream では要求エラーになる | 仕様どうしの矛盾 | 低 | 動かした |
| F-15 | ExecuteRootSelectionSet は空の errors を返しうるが、Section 7 は空の errors を禁じる | 仕様どうしの矛盾 | 低 | 読んだだけ |
| F-16 | 「操作の実行の前のエラーは要求エラー」が、Section 6 では typically、Section 7 では must | 仕様どうしの矛盾 | 低 | 読んだだけ |
| F-17 | 「文書で最初に現れるフィールドから直列に」という文が CollectFields の順と食い違う | 仕様どうしの矛盾 | 低 | 動かした |
| F-18 | CoerceArgumentValues で hasValue と value を繰り返しごとに初期化していない | その他(仕様の書き方) | 低 | 読んだだけ |
| F-19 | スキーマが宣言していない @experimental_disableErrorPropagation を実行器が受け付ける | その他 | 低 | 動かした |
| F-20 | リストの要素のエラーのあと、同期イテレーターを最後まで読み続ける | バグ | 低 | 動かした |
| F-21 | リストの要素で resolveType に渡る info.path が要素の位置でない | その他 | 低 | 動かした |
| F-22 | 同じ名前の操作が 2 つあるとき、後のものが選ばれる(検証なし) | 仕様が決めていない | 低 | 動かした |
| F-23 | 実行可能文書の説明文で、エラーの locations の指す位置が変わる | 仕様が決めていない | 低 | 動かした |
| F-24 | エラーの extensions に配列が入る | 仕様と実装の違い | 低 | 動かした |
| F-25 | 独自の @defer 指令を持つスキーマで、execute は動かず executeSync は動く | その他 | 低 | 動かした |
| F-26 | リストの位置に Map を返すと、[キー, 値] の組の列として扱われる | 仕様が決めていない | 低 | 動かした |
| F-27 | 要求の extensions を受け取る口が実行の API にない | 仕様と実装の違い | 低 | 読んだだけ |
| F-28 | ResolveAbstractType の結果が可能な型でないときの扱いを、仕様が書いていない | 仕様が決めていない | 低 | 読んだだけ |
| F-29 | Section 7 の Data 節が購読のイベントの data に触れていない | その他(仕様の書き方) | 低 | 読んだだけ |
| F-30 | 購読のイベントの実行が重なってよいか、順序を守るかを仕様が決めていない | 仕様が決めていない | 低 | 読んだだけ |
| F-31 | 既定値の強制結果を要求をまたいで共有し、リゾルバーの書き込みが次の要求に残る | バグ / 仕様が決めていない | 高 | 動かした |
| F-32 | 文字列から Int・Float への結果の強制で、情報を失う変換や 16 進などの書き方を受け入れる | 仕様と実装の違い | 低 | 動かした |
| F-33 | 検証を省いてよい条件が「文書が変わっていない」だけで、スキーマの変更を含まない。実装は未定義のフィールドと引数を黙って捨てる | 仕様が決めていない | 中 | 動かした |
| F-34 | abortSignal で止めると、execute は応答を返さずに例外か拒否になる(doc は「拒否しない」と書く) | その他 | 低 | 動かした |
| F-35 | 既定の型解決で、isTypeOf が同期か非同期かによって選ばれる型が変わる | その他 | 低 | 動かした |
| F-36 | カスタムスカラーが NaN や関数を返すと、非 null のフィールドが JSON で null や欠落になり、エラーも出ない | 仕様と実装の違い | 低 | 動かした |
| F-37 | 結果の強制に失敗すると、内部の値の中身がそのままエラーメッセージに入り、クライアントに届く | その他 | 中 | 動かした |
| F-38 | 購読で source の [Symbol.asyncIterator]() を 2 回呼び、取り消しは使っていない方のイテレーターに届く | バグ | 中 | 動かした |
| F-39 | 抽象型の値で、選ばれた型の isTypeOf が 2 回呼ばれる | その他 | 低 | 動かした |
| F-40 | 対になっていないサロゲートを含む文字列を、String の変数としても結果としても受け入れる | 仕様と実装の違い | 低 | 動かした |

---

### F-01 path を持つエラーがそのまま通り、message のないエラーや別の位置の path が応答に入る
- 場所: src/error/locatedError.ts 43〜49 行、56 行(`isLocatedGraphQLError` は `Array.isArray(error.path)` だけで判断する)。src/execution/Executor.ts 716〜740 行(`handleFieldError`)。仕様は Section 7「Error Result Format」と、Section 6「Handling Execution Errors」の「each error added to the errors list during execution must have a unique response path」。
- 内容: リゾルバーが投げたエラーに `path` という配列のプロパティがあると、locatedError は GraphQLError に包まずにそのまま返します。その結果、次のことが起きます。
  1. GraphQLError でない普通の Error に `path` 配列が付いていると(検証ライブラリなどで起こりえます)、errors にその Error がそのまま入ります。JSON にすると `{"path":["input","email"]}` となり、`message` がありません。仕様は「Every error must contain an entry with the key "message"」としています。`locations` もありません。型の上では `GraphQLError` の配列のはずなので、`toJSON` などを呼ぶ利用者のコードも壊れます。
  2. 別の実行で得た path 付きの GraphQLError を投げ直すと、応答の path が別の文書の位置のままになります。2 つのフィールドで同じものを投げると、同じ path のエラーが 2 件入ります。仕様の「unique response path」と、「path は位置を表す」に反します。
  3. path のない GraphQLError でも、別の文書の `nodes` を持っていると、`nodes ?? nodes` で別の文書の locations になります(1 行の要求に対して line 5 と返ります)。
- 種類: バグ
- 重さ: 中
- 再現: probes/p07_located_brand.mjs(1〜5 の場合)、probes/p16_foreign_nodes.mjs。`node p07_located_brand.mjs` の 1 行目に `{"errors":[{"path":["input","email"]}],...}` が出ます。
- 確かめたか: 動かした
- 補足: 既存のテスト(src/error/__tests__/locatedError-test.ts)は、path が文字列の Error を包むことと、GraphQLError に似たものを通すことだけを確かめていて、path が配列の普通の Error は扱っていません。

### F-02 入力オブジェクトの変数で、Object.prototype と同じ名前のフィールドを省略すると誤る
- 場所: src/utilities/coerceInputValue.ts 116 行(`const fieldValue = inputValue[field.name]`)、src/utilities/validateInputValue.ts 182 行。呼び出し元は src/execution/values.ts 234 行(CoerceVariableValues に当たる処理)。仕様は Section 6「Coercing Variable Values」と Section 3 の入力オブジェクトの強制の規則。
- 内容: 入力オブジェクトのフィールドの値を `inputValue[field.name]` で読むので、プロトタイプのプロパティも拾います。`input I { constructor: String toString: String valueOf: Int name: String }` に対して、変数 `{"i": {"name": "n"}}`(JSON.parse で作る普通のオブジェクト)を渡すと、送っていない `constructor`、`toString`、`valueOf` に関数が入ったものとして扱われ、要求エラーになります。同じ値をリテラルで書くと通ります。何でも受け取るカスタムスカラーの必須フィールド `constructor: Any!` は、送らなくても検査を通り、リゾルバーに `Object` 関数が渡ります(リテラルでは「必須フィールドがない」という要求エラーになります)。
- 種類: バグ
- 重さ: 中
- 再現: probes/p13_input_proto.mjs、probes/p14_input_proto_scalar.mjs
- 確かめたか: 動かした
- 補足: 既存のテスト(src/execution/__tests__/variables-test.ts)は `$toString` という名前の変数と、`toString` という名前の引数を扱っていますが、入力オブジェクトのフィールド名は扱っていません。対照として、プロトタイプのない入力(`Object.create(null)`)では正しく動きました(p13 の 3 行目)。

### F-03 @skip/@include の if に null の変数が来ると、エラーになり、根では path のないエラーで data が null になる
- 場所: src/execution/collectFields.ts 390〜436 行(`shouldIncludeNode` が `getArgumentValues` で引数を強制する)。src/execution/Executor.ts 327〜334 行、368〜371 行。仕様は Section 6「Field Collection」の CollectFields、Section 7「Execution Errors」。
- 内容: `query($v: Boolean = true) { a @include(if: $v) }` は検証を通ります(Section 5 の「既定値がある変数は非 null の位置に使える」)。ここで変数に `null` を明示して送ると、仕様の CollectFields では「if が true でも値 true の変数でもない」ので、@include は選択を外し、@skip は選択を残します。実装は `Boolean!` への null としてエラーを投げます。
  - 根の選択集合で起きると、エラーは `path` を持たず、`data` 全体が null になります。Section 7 は「An execution error must occur at a specific response position」としているので、どの位置にも属さない実行エラーになっています。根のフィールドが全部 nullable でも data が null になります。
  - 下の階層で起きると、親のフィールドが null になり、エラーの path は親のフィールドになります。
  - 仕様の側も、指令の引数を強制したときのエラーをどう扱うかを書いていません。Section 5 の注記は「非 null の引数は null を受けたら実行エラー」と言いますが、指令はフィールドでないので、どの位置のエラーになるかが決まりません。
- 種類: 仕様と実装の違い(仕様の CollectFields は null を「true でない」と読む)、あわせて仕様が決めていない
- 重さ: 中
- 再現: probes/p01_include_null.mjs(5 通り。1 行目で検証が通ることを確かめています)
- 確かめたか: 動かした

### F-04 abortSignal で購読を止めても source stream を閉じない
- 場所: src/execution/execute.ts 723〜731 行(`mapSourceToResponseEvent` は `next()` を `cancellablePromise` で包むだけ)、820〜834 行(`executeSubscription` の非同期の場合)。仕様は Section 6「Response Stream」の MapSourceToResponseEvent(When responseStream is cancelled: Cancel sourceStream)と、「Unsubscribe」。
- 内容: 2 つの場合を確かめました。
  1. イベントを待っている間に abort すると、待っていた `next()` は abort の理由で拒否されますが、source の `return()` は呼ばれません。その後の `next()` もすぐ拒否されます。source が次のイベントを出さない限り、source は開いたままです。
  2. 購読の resolver が Promise で source stream を返す途中で abort すると、`subscribe()` は要求エラーを返します。その後で届いた source stream は誰にも閉じられません。
  3. 始める前に abort 済みの signal を渡しても、購読の resolver は呼ばれて source stream が作られ、`subscribe()` は stream を返します。最初の `next()` はすぐ拒否されますが、source は閉じられません(probes/p36_sub_preaborted.mjs)。同じ条件で `execute()` は同期で例外を投げるので(F-34)、扱いも揃っていません。
  どれも、abort を「response stream の取り消し」と見るなら、仕様の「Cancel sourceStream」に反します。購読ごとに資源(pub-sub の登録など)が残ります。
- 種類: 仕様と実装の違い
- 重さ: 中
- 再現: probes/p03_sub_abort.mjs(A の場合)、probes/p18_sub_abort_during_create.mjs。対照として、p03 の B(`return()` で止める)では source.return が呼ばれました。
- 補足: 既存のテスト(src/execution/__tests__/cancellation-test.ts の「should stop the execution when aborted during subscription」など)は、abort のあとで `next()` が拒否されることだけを確かめ、source が閉じられたかは確かめていません。
- 確かめたか: 動かした

### F-05 graphql() と execute() は subscription 操作を 1 回きりの問い合わせとして実行する
- 場所: src/graphql.ts 232〜295 行(操作の種類を見ずに `harness.execute` を呼ぶ)、src/execution/Executor.ts 319〜342 行(`getRootType(operationType)` で購読の根の型を普通に実行する)。仕様は Section 6 の ExecuteRequest(subscription なら CreateSourceEventStream と Subscribe)、Section 7「Response Stream」。
- 内容: `graphql({ source: 'subscription { b }' })` は、source stream を作らずに、購読の根の型の `resolve` を 1 回呼び、`{ data: { b: "B" } }` を返します。購読の resolver が async iterable を返すフィールドでは、「String cannot represent value: {}」という実行エラーになります。仕様では、subscription 操作の応答は response stream か要求エラーです。逆に、`subscribe()` に query 操作を渡すと、結果を返さずに `GraphQLError: Expected subscription operation.` を例外として投げます(probes/p09_request_errors.mjs の 9 行目)。ExecuteRequest のように操作の種類で振り分ける入口が graphql-js にはなく、`graphql()` の doc コメントにもこの制限は書かれていません。
- 種類: 仕様と実装の違い
- 重さ: 中
- 再現: probes/p10_execute_subscription.mjs
- 確かめたか: 動かした

### F-06 mutation の根で非 null エラーが起きたあと、残りの mutation を実行するかを仕様が決めていない
- 場所: 仕様 Section 6「Errors and Non-Null Types」(sibling response positions which have not yet executed ... may be cancelled)、「Normal and Serial Execution」。実装は src/execution/Executor.ts 482〜525 行(`promiseReduce` で、拒否のあとの mutation を呼ばない)。
- 内容: `mutation { m2 m1 m3 }` で `m1: String!` が null を返すと、data 全体が null になります。実装では、m2 は実行済み(副作用あり)、m3 は実行されません。応答は `data: null` と m1 のエラーだけなので、利用者は m2 が実行されたことも、m3 が実行されなかったことも知ることができません。仕様は「may be cancelled」としか書いておらず、副作用のある mutation で、残りを実行するか、実行したことをどう伝えるかが決まっていません。
- 種類: 仕様が決めていない
- 重さ: 中
- 再現: probes/p11_mutation_serial.mjs
- 確かめたか: 動かした

### F-07 購読の根の選択が 1 つでないとき、要求エラーにならない
- 場所: src/execution/execute.ts 756〜773 行。仕様は Section 6 の CreateSourceEventStream(If collectedFieldsMap does not have exactly one entry, raise a request error)。
- 内容: 検証を通さずに `subscribe()` を呼ぶと、次のようになります。
  - 根のフィールドが 2 つ(`subscription { a b }`)のときは、エラーにならず、最初のフィールドの resolver で source stream を作り、イベントごとに両方のフィールドを実行します。
  - 根のフィールドが 0 個(`@skip(if: true)` で全部外れる)のときは、`firstRootField is not iterable` という内部の TypeError のメッセージが要求エラーとして返ります。
  検証(Single Root Field)がこれらを止めるので、検証を通した文書では起きません。なお、既存のテスト(src/execution/__tests__/subscribe-test.ts の「should only resolve the first field of invalid multi-field」)は、最初のフィールドだけを使うふるまいを正しいものとして固定しています。仕様の「要求エラー」とは違うふるまいを、テストが追認している形です。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: probes/p02_sub_rootcount.mjs
- 確かめたか: 動かした

### F-08 オブジェクト型のフィールドがオブジェクトでない値を返しても、エラーにならない
- 場所: 仕様 Section 6 の CompleteValue(Object 型の分岐に、値がオブジェクトかを確かめる手順がない)。実装は src/execution/Executor.ts 1364〜1416 行(`isTypeOf` がなければ何も確かめない)、execute.ts 695〜705 行(既定のリゾルバーは非オブジェクトから undefined を返す)。
- 内容: `o: O` のリゾルバーが `42`、`"abc"`、`true`、`[1,2]` を返すと、`{"o":{"name":null,"id":null}}` となり、エラーは出ません。リストや Scalar には型の検査がある(「dynamic type checking」)のに、オブジェクト型には何もないため、取り違えた値が中身のないオブジェクトとして返ります。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p20_misc_exec.mjs(S の行)
- 確かめたか: 動かした

### F-09 既定のリゾルバーが Object.prototype のメソッドを呼ぶ
- 場所: src/execution/execute.ts 695〜705 行(`source[info.fieldName]` がプロトタイプを含めて読み、関数なら呼ぶ)。
- 内容: `type O { name toString valueOf constructor hasOwnProperty isPrototypeOf }` に `{ name: 'n' }` を返すと、`toString` は `"[object Object]"`、`isPrototypeOf` は `false` という値になり、ほかの 3 つは実行エラーになります。値を持っていないフィールドは null になるはずのところです。仕様は ResolveFieldValue を実装に任せているので、仕様違反ではありませんが、F-02 と同じ根の問題です。
- 種類: その他
- 重さ: 低
- 再現: probes/p15_default_resolver_proto.mjs
- 確かめたか: 動かした

### F-10 兄弟のエラーが errors に入るかどうかが実行の順で変わる
- 場所: 仕様 Section 6「Normal and Serial Execution」(the execution order must not affect the result)と「Errors and Non-Null Types」(sibling response positions ... may be cancelled)。実装は src/execution/Executor.ts 141〜175 行(`CollectedErrors` は null にした位置の下のエラーを捨てる)。
- 内容: `{ a { b c } }` で `b: String!` が失敗して `a` が null になるとき、nullable な `c` のエラーは、`a` が null になる前に起きれば errors に入り、後に起きれば捨てられます。同じ問い合わせとデータでも、リゾルバーの時間で errors が変わります。仕様の「順序は結果に影響してはならない」と、「兄弟は取り消してよい」が両立していません。また、実装は c を取り消してはおらず、c は実際に実行されてエラーを上げたのに、そのエラーを捨てています。ExecuteRootSelectionSet の「Let errors be the list of all execution error raised」を文字どおり読むと、捨てることは許されていません。既存のテスト(src/execution/__tests__/nonnull-test.ts の「suppresses a later error after a parent has been nulled」)は、捨てるふるまいを意図したものとして固定しています。
- 種類: 仕様どうしの矛盾、あわせて仕様と実装の違い
- 重さ: 低
- 再現: probes/p05_errors_paths.mjs(1 件目と 2 件目)
- 確かめたか: 動かした

### F-11 根の型がないとき、execute は data: null、subscribe は要求エラーと、扱いが分かれる
- 場所: src/execution/Executor.ts 319〜325 行と 368〜371 行(実行の中で投げ、`data: null` になる)、src/execution/execute.ts 748〜754 行と 464〜475 行(購読は要求エラー)。仕様は Section 6 の ExecuteMutation などの「Assert: mutationType is an Object type」と、Section 7 の Data 節。
- 内容: Mutation 型のないスキーマで検証を通さずに `mutation { a }` を実行すると、`{"errors":[...],"data":null}` が返ります。同じ条件の購読は `data` のない要求エラーです。エラーには path がありません。仕様は Assert としか書いていないので、どちらが正しいかは決まっていません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p09_request_errors.mjs(1〜3 行目)
- 確かめたか: 動かした

### F-12 response stream がエラーで終わるとき、利用者に何を届けるかを Section 7 が決めていない
- 場所: 仕様 Section 6 の MapSourceToResponseEvent(Complete responseStream with error)、「Event Streams」。Section 7「Response Stream」(A response stream must be a stream of execution result)。実装は src/execution/mapAsyncIterable.ts。
- 内容: source stream がエラーで終わると、Section 6 は response stream を「エラーで終える」と言います。しかし Section 7 は、response stream を execution result の列としか書いておらず、終わりのエラーをどんな形(errors を持つ結果か、通信路の別の信号か)で届けるかが決まっていません。実装では、利用者の `next()` が生の Error(GraphQLError でない)で拒否され、その次は `done: true` になります。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p17_sub_source_error.mjs
- 確かめたか: 動かした

### F-13 購読の return() が、source の next が終わらないと終わらない
- 場所: src/execution/withConcurrentAbruptClose.ts(`return()` は source の return のあとで生成器の `return()` を待つ)。仕様は Section 6 の MapSourceToResponseEvent(When responseStream is cancelled: ... Complete responseStream normally)。
- 内容: `next()` を待っている間に `return()` を呼ぶと、source の `return()` は呼ばれます。しかし source が待ち中の `next()` を解決しないと、待ち中の `next()` も `return()` の Promise も終わりません(200ms 待って確かめました)。source が取り消しに応じれば両方とも `done: true` で終わります。仕様は「取り消された event stream は終わらなければならない」と言うので、source 側の不備とも言えますが、response stream の終わりが source に左右されることを仕様も実装も書いていません。
- 種類: その他
- 重さ: 低
- 再現: probes/p04_sub_return_pending.mjs
- 確かめたか: 動かした

### F-14 CoerceArgumentValues は実行エラーを上げると書くが、CreateSourceEventStream では要求エラーになる
- 場所: 仕様 Section 6「Coercing Field Arguments」(raise an _execution error_、および Any request error raised ... should be treated instead as an execution error)と、「Source Stream」の CreateSourceEventStream とその注記(an error raised here will be a request error)。
- 内容: CreateSourceEventStream は CoerceArgumentValues を呼びます。CoerceArgumentValues は引数の強制の失敗を「実行エラー」にすると定めていますが、CreateSourceEventStream の注記はそこで起きたエラーを「要求エラー」と言います。同じエラーがどちらになるのかが文書の中で食い違っています。実装は要求エラー(path 付き、data なし)にしています。検証を通る `subscription($v: Int = 1) { s(x: $v) }`(`x: Int!`)に `v: null` を送ると、要求エラーになりました。同じ形の query では、同じメッセージのエラーが実行エラー(`data: {"q": null}`)になります。
- 種類: 仕様どうしの矛盾
- 重さ: 低
- 再現: probes/p39_sub_arg_null.mjs
- 確かめたか: 動かした

### F-15 ExecuteRootSelectionSet は空の errors を返しうるが、Section 7 は空の errors を禁じる
- 場所: 仕様 Section 6 の ExecuteRootSelectionSet(Let errors be the list of all execution error ... Return an unordered map containing data and errors)と、Section 7「Execution Result」(If the request completed without raising any errors, this entry must not be present、および non-empty list)。
- 内容: アルゴリズムは常に errors を含む map を返し、エラーがなければ空の列になります。Section 7 は空の errors を置いてはならないとしています。アルゴリズムの結果から応答への写し方(空なら外す)がどこにも書かれていません。実装は空なら外しています(Executor.ts 428〜434 行)。
- 種類: 仕様どうしの矛盾
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-16 「操作の実行の前のエラーは要求エラー」が、Section 6 では typically、Section 7 では must
- 場所: 仕様 Section 6「Executing Requests」の注記(will typically be a request error)、Section 7「Data」(If an error was raised before operation execution begins, the response must be a request error result)、Section 7「Request Errors」(Typically raised before operation execution begins)。
- 内容: Section 6 は「たいてい」、Section 7 の Data 節は「must」と言います。また Section 7 の要求エラーの定義は「たいてい実行の前」と言うので、実行の途中で要求エラーが起きる余地を残しています。そのとき、すでに data を作り始めた応答(または返し始めた response stream)をどうするかは書かれていません。F-11 の実装の分かれ方はこの曖昧さの表れです。
- 種類: 仕様どうしの矛盾
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-17 「文書で最初に現れるフィールドから直列に」という文が CollectFields の順と食い違う
- 場所: 仕様 Section 6「Normal and Serial Execution」(starting with the first appearing field textually)と、同じ節の「in the order provided in the collected fields map」。
- 内容: `fragment F on Mutation { m2 }` を操作より前に書き、`mutation { m1 ...F }` とすると、文書で最初に現れるのは m2 ですが、CollectFields の順では m1 が先です。2 つの文が違う順を指します。実装は CollectFields の順(m1、m2)でした。
- 種類: 仕様どうしの矛盾
- 重さ: 低
- 再現: probes/p20_misc_exec.mjs(C の行)
- 確かめたか: 動かした

### F-18 CoerceArgumentValues で hasValue と value を繰り返しごとに初期化していない
- 場所: 仕様 Section 6 の CoerceArgumentValues。
- 内容: CoerceVariableValues は繰り返しごとに `Let hasValue be true if ...` と必ず値を決めますが、CoerceArgumentValues は条件が成り立つときだけ `Let hasValue be true` とします。引数が与えられていない繰り返しで、前の繰り返しの `hasValue` と `value` が残ると読めます。そう読むと、前の引数の値が次の引数に入ります。意図は「与えられていなければ false」だと思われますが、文面からは決まりません。あわせて、`Otherwise if {argumentValues} provides a value for the name {argumentName}.` の行末が「:」でなく「.」です。
- 種類: その他(仕様の書き方)
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-19 スキーマが宣言していない @experimental_disableErrorPropagation を実行器が受け付ける
- 場所: src/execution/execute.ts 596〜599 行。
- 内容: 操作に `@experimental_disableErrorPropagation` があると、スキーマがその指令を宣言していなくても(検証は「Unknown directive」と言う)、execute は非 null の伝播を止め、非 null のフィールドに null を入れます。検証を省いて実行するサービス(Section 6 は、以前に検証した文書なら検証を省いてよいとしています)では、クライアントが仕様にないふるまいを選べます。
- 種類: その他
- 重さ: 低
- 再現: probes/p12_disable_propagation.mjs
- 確かめたか: 動かした

### F-20 リストの要素のエラーのあと、同期イテレーターを最後まで読み続ける
- 場所: src/execution/Executor.ts 1100〜1107 行、src/execution/collectIteratorPromises.ts。
- 内容: `[String!]` のリゾルバーが生成器を返し、0 番目の要素が null だと、リストは null になりますが、実装は残りの 99,999 要素をすべて読みます。`return()` は呼ばれません。終わらないイテレーターでは、安全のために入れた上限(200 万回)まで読み続けました。上限がなければ止まりません。仕様は「まだ実行していない兄弟は取り消してよい」と言うのに、実装は取り消しの逆で、残りを引き出しています。ただし、エラーがないときも終わらないイテレーターは止まらないので、影響はエラーのあとの無駄な読み出しと、カーソルなどの資源が閉じられないことです。
- 補足: 既存のテスト(src/execution/__tests__/lists-test.ts の「drains the iterator when a null bubbles up from a non-null item」)は、読み続けることと `return()` を呼ばないことを、意図したふるまいとして固定しています(残りの Promise を見届けるためと思われます)。設計としては意図どおりですが、終わらないイテレーターや重いイテレーターへの配慮はテストにありません。
- 種類: バグ(設計上の意図はあるが、仕様の「取り消してよい」の逆で、出口がない場合がある)
- 重さ: 低
- 再現: probes/p22_iterable_drain.mjs
- 確かめたか: 動かした

### F-21 リストの要素で resolveType に渡る info.path が要素の位置でない
- 場所: src/execution/Executor.ts 1080〜1082 行のコメント(info は以後リゾルバーに渡らない、としている)。
- 内容: `us: [U]` の要素ごとに呼ばれる `resolveType` が受け取る `info.path` は、どれも `["us"]` でした。`resolveType` と `isTypeOf` には info が渡るので、コメントの前提が成り立っていません。
- 種類: その他
- 重さ: 低
- 再現: probes/p21_info_path_list.mjs
- 確かめたか: 動かした

### F-22 同じ名前の操作が 2 つあるとき、後のものが選ばれる(検証なし)
- 場所: src/execution/execute.ts 506〜521 行。仕様は Section 6 の GetOperation(Let operation be the Operation named operationName)。
- 内容: 検証を通さない `query Q { a } query Q { b }` に `operationName: 'Q'` を渡すと、後の操作が実行されます。仕様は名前で 1 つに決まる前提で書かれていて、2 つあるときの扱いがありません。名前のない操作が 2 つのときは要求エラーにしているので、扱いが揃っていません。同じ名前のフラグメントが 2 つあるときも、後のものが使われました(p20 の L2 の行)。仕様の CollectFields の「the Fragment in the current Document whose name is ...」も 1 つに決まる前提です。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p20_misc_exec.mjs(L の行)
- 確かめたか: 動かした

### F-23 実行可能文書の説明文で、エラーの locations の指す位置が変わる
- 場所: 仕様 Section 6 冒頭の注記(Descriptions ... MUST be ignored during execution and have no effect on the observable execution, validation, or response)。実装は、ノードの loc が説明文から始まることによる。
- 内容: 変数定義の前に説明文 `"the v"` を書くと、変数の強制のエラーの locations が `$v` の位置ではなく説明文の位置(line 2, column 3)を指します。操作の前に説明文を書いたときも、操作のエラーは説明文の先頭(1:1)を指します。文書の文字が変われば位置がずれるのは当然なので、注記の「応答に影響しない」を locations まで含めて文字どおりに守ることはできません。どこまでが「影響しない」の範囲か、locations が説明文を含むかが決まっていません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p19_exec_descriptions.mjs
- 確かめたか: 動かした

### F-24 エラーの extensions に配列が入る
- 場所: src/error/GraphQLError.ts 198 行(`isObjectLike` は配列も通す)。仕様は Section 7「Error Result Format」(This entry, if set, must have a map as its value)。
- 内容: リゾルバーが `extensions: ['x','y']` を持つ Error を投げると、応答のエラーに `"extensions":["x","y"]` が入ります。対照として、文字列の extensions を持つ path なしの GraphQLError を投げた場合は、locatedError が包み直すときに `isObjectLike` で落とされ、extensions は出ませんでした(p08 の b)。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: probes/p08_error_extensions.mjs
- 確かめたか: 動かした

### F-25 独自の @defer 指令を持つスキーマで、execute は動かず executeSync は動く
- 場所: src/execution/execute.ts 151〜154 行(execute はスキーマに `defer` か `stream` という名前の指令があると例外)、363〜372 行(executeSync は `experimentalExecuteIncrementally` を使うので確かめない)。
- 内容: 利用者が別の目的で `directive @defer(reason: String) on FIELD_DEFINITION` を定義したスキーマでは、`execute()` と `graphql()` は例外で止まり、`executeSync()` は普通に結果を返します。
- 種類: その他
- 重さ: 低
- 再現: probes/p23_custom_defer_directive.mjs
- 確かめたか: 動かした

### F-26 リストの位置に Map を返すと、[キー, 値] の組の列として扱われる
- 場所: src/execution/Executor.ts 1022〜1035 行(`isIterableObject` で判断する)。仕様は CompleteValue の「If result is not a collection of values」。
- 内容: `[String]` のリゾルバーが `new Map([['k','v']])` を返すと、要素 `["k","v"]` を String にしようとしてエラーになります。Set は値の列になります。何を「値の集まり」とみなすかは仕様が実装に任せていますが、Map の扱いはおそらく意図していません。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: probes/p06_leaf_list.mjs(`{ ls } Map` の行)
- 確かめたか: 動かした

### F-27 要求の extensions を受け取る口が実行の API にない
- 場所: src/execution/ExecutionArgs.ts(`ExecutionArgs` に extensions がない)。仕様は Section 6 冒頭(request の {extensions}、If present, {extensions} must be a map)。
- 内容: 仕様は要求の一部として extensions を挙げ、あれば map でなければならないとしていますが、graphql-js の実行の入口には extensions を渡す場所がなく、map かどうかも確かめません。通信路の層で扱う前提だと思われます。なお、仕様の ExecuteRequest の引数にも extensions はありません。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-28 ResolveAbstractType の結果が可能な型でないときの扱いを、仕様が書いていない
- 場所: 仕様 Section 6「Resolving Abstract Types」の ResolveAbstractType。実装は src/execution/Executor.ts 1310〜1357 行。
- 内容: 仕様は「内部の方法で Object 型を決める」とだけ書き、決められなかったとき、Object 型でない型や可能な型でない型が返ったときに実行エラーにすることを書いていません。実装は 5 通りのエラーを出しています。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-29 Section 7 の Data 節が購読のイベントの data に触れていない
- 場所: 仕様 Section 7「Data」(If the operation was a query ...; if the operation was a mutation ...)。
- 内容: 購読の各イベントの execution result の data が Subscription の根の型のオブジェクトであることが書かれていません。Section 7「Execution Result」は購読のイベントにも execution result を使うと言っているので、書き漏れと思われます。
- 種類: その他(仕様の書き方)
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-30 購読のイベントの実行が重なってよいか、順序を守るかを仕様が決めていない
- 場所: 仕様 Section 6 の MapSourceToResponseEvent(When sourceStream emits sourceValue: ...)。実装は src/execution/mapAsyncIterable.ts(非同期生成器で 1 件ずつ処理する)。
- 内容: 前のイベントの ExecuteSubscriptionEvent が終わる前に次のイベントが来たとき、並行して実行してよいか、結果を source の順に出さなければならないかが書かれていません。「Delivery Agnostic」は QoS を対象外にしていますが、順序は QoS とは別の問題です。実装は 1 件ずつ順に処理します。
- 種類: 仕様が決めていない
- 重さ: 低
- 再現: 未確認
- 確かめたか: 読んだだけ

### F-31 既定値の強制結果を要求をまたいで共有し、リゾルバーの書き込みが次の要求に残る
- 場所: src/utilities/coerceInputValue.ts 422〜449 行(`coerceDefaultValue` が結果を `_memoizedCoercedDefaultValue` に保存し、同じオブジェクトを返す)。呼び出し元は src/execution/values.ts 259〜300 行(`maybeUseDefaultValue`)と coerceInputValue.ts 121 行・330 行(入力フィールドの既定値)。仕様は Section 6「Coercing Field Arguments」の注記(Implementations are encouraged to optimize the coercion of an argument's default value by doing so only once and caching the resulting coerced value)。
- 内容: 引数の既定値(`items(filter: Filter = { tags: [] })`、`list(xs: [Int] = [1, 2])`)と、入力オブジェクトのフィールドの既定値(`input I { tags: [String] = [] }`)は、強制した結果のオブジェクトや配列がスキーマの定義に保存され、以後のすべての要求で同じものがリゾルバーに渡ります。凍結もされません。そのため、リゾルバーが引数に書き込むと、次の要求に残ります。
  - `filter.ownerId` が空なら今の利用者を書き込むリゾルバーで、alice、bob、carol の順に要求すると、3 人とも `ownerId: "alice"` になりました。対照として、同じ値をリテラル `filter: { tags: [] }` で渡すと、bob には `"bob"` が入りました。
  - `xs.push(...)` をするリゾルバーでは、要求のたびに既定値の配列が伸びました(`[1,2,3]`、`[1,2,3,4]`、`[1,2,3,4,5]`)。
  - 入力フィールドの既定値は、変数で `{}` を渡しても、リテラル `{}` を書いても、同じ配列が共有されました。
  - プログラムで書いたスキーマの `defaultValue: [1, 2]` では、メモ化されるのがスキーマの設定の値そのものなので、書き込みがイントロスペクションと printSchema にも現れました(`f(xs: [Int] = [1, 2, 7, 7])`、probes/p38_default_mutation_introspection.mjs)。
  - 関連して、1 つの要求の中でも、同じ変数を使う 2 つのフィールドには同じ配列が渡ります。`a: f(xs: $l) b: f(xs: $l)` で、a の書き込みが b に見えました(`a: [1,99]`、`b: [1,99,99]`)。リテラルで書くと別々の配列になります(probes/p34_variable_shared_within_request.mjs)。こちらは仕様の「フィールドは副作用を持たない」に反するリゾルバーの側の誤りとも言えますが、変数か直書きかで結果が変わります。
  仕様の注記は既定値のキャッシュを勧めていますが、キャッシュした値を要求から書き換えられないようにする(または写しを渡す)ことを求めていません。仕様の側の書き漏れでもあります。
- 種類: バグ(実装)、あわせて仕様が決めていない(注記)
- 重さ: 高(リゾルバーが引数を書き換える場合に、利用者をまたいだ値の漏れや、権限の判定の取り違えにつながります)
- 再現: probes/p26_default_shared.mjs、probes/p27_input_field_default_shared.mjs、probes/p38_default_mutation_introspection.mjs
- 補足: 既存のテスト(src/utilities/__tests__/coerceInputValue-test.ts の「memoizes coercion」)は、メモ化されることを文字列の既定値で確かめているだけで、オブジェクトや配列の既定値を要求をまたいで書き換えた場合は扱っていません。
- 確かめたか: 動かした

### F-32 文字列から Int・Float への結果の強制で、情報を失う変換や 16 進などの書き方を受け入れる
- 場所: src/type/scalars.ts 387〜405 行(`coerceIntFromString`)、425〜438 行(`coerceFloatFromString`)。どちらも `Number(value)` を使う。仕様は Section 6 の CoerceResult が参照する Section 3 の Int・Float の Result Coercion(without losing information, otherwise they must raise an execution error)。
- 内容: Float のフィールドが文字列 `"9007199254740993"` を返すと、`9007199254740992` という別の値になり、エラーになりません。同じ数を BigInt で返すと「value would lose precision」というエラーになるので、扱いが揃っていません。`"1000...0001"`(32 桁)も `1e+31` に丸められます。Int と Float は、`"0x10"`(16)、`"0b101"`(5)、`" 7 \n"`(7)、`"1e3"`(1000)も受け入れます。これらが「情報を失わない、妥当な変換」かどうかは仕様の例からは決まりませんが、桁が落ちる変換は仕様の must に反します。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: probes/p25_numeric_strings.mjs、probes/p24_bigint.mjs
- 確かめたか: 動かした

### F-33 検証を省いてよい条件が「文書が変わっていない」だけで、スキーマの変更を含まない。実装は未定義のフィールドと引数を黙って捨てる
- 場所: 仕様 Section 6「Validating Requests」(A GraphQL service should only execute operations which at some point were known to be free of any validation errors, and have since not changed)と、ExecuteCollectedFields の「If {fieldType} is defined」。実装は src/execution/Executor.ts 606〜610 行(定義がなければ undefined を返し、結果に何も入れない)、src/execution/values.ts 427〜442 行(定義にない引数は見ない)。
- 内容: 仕様は、以前に検証した文書なら検証を省いてよいとし、条件を「文書が変わっていないこと」としています。スキーマが変わったときに検証をやり直すことは書かれていません。古いスキーマで検証した `{ a b f(x: 1) }` を、`b` と引数 `x` を消した新しいスキーマで実行すると、エラーは 1 つもなく `{"data":{"a":"A","f":"{}"}}` が返ります。`b` のキーは応答から消え、`x` は黙って捨てられます。新しいスキーマで検証すれば 2 件のエラーになる文書です。仕様の ExecuteCollectedFields も、未定義のフィールドを黙って飛ばすと書いているので、実装は仕様どおりですが、利用者はフィールドがなくなったことに気づけません。
- 種類: 仕様が決めていない
- 重さ: 中
- 再現: probes/p28_schema_changed.mjs
- 確かめたか: 動かした

### F-34 abortSignal で止めると、execute は応答を返さずに例外か拒否になる(doc は「拒否しない」と書く)
- 場所: src/execution/Executor.ts 290〜300 行(`externalAbortSignal.throwIfAborted()` が try の外にある)、388〜394 行(`finish`)。src/execution/execute.ts 69〜112 行の doc コメント(a Promise of an ExecutionResult that will eventually be resolved and never rejected)。仕様は Section 7 冒頭(it must return a well-formed response)。
- 内容: 始める前に abort 済みの signal を渡すと、`execute()` は Promise も結果も返さず、同期で例外を投げます。実行の途中で abort すると、Promise は `AbortedGraphQLExecutionError` で拒否されます(部分的な結果は `abortedResult` に入ります)。doc コメントの「拒否しない」と合いません。仕様には要求の取り消しがないので、取り消したときに応答を返すべきかは決まっていません。
- 種類: その他
- 重さ: 低
- 再現: probes/p29_query_abort.mjs
- 確かめたか: 動かした

### F-35 既定の型解決で、isTypeOf が同期か非同期かによって選ばれる型が変わる
- 場所: src/execution/execute.ts 645〜692 行(`defaultTypeResolver` は、同期で true を返した型があればすぐ返し、それより前の非同期の結果を待たない)。仕様は ResolveAbstractType(内部の方法に任せる)。
- 内容: union `U = A | B` で、A と B の isTypeOf がどちらも true を返すとき、A が同期なら A、A が非同期なら B が選ばれます。どちらも当てはまる値は作り手の誤りですが、isTypeOf を非同期に書き換えただけで、応答の型が黙って変わります。
- 種類: その他
- 重さ: 低
- 再現: probes/p30_istypeof_order.mjs
- 確かめたか: 動かした

### F-36 カスタムスカラーが NaN や関数を返すと、非 null のフィールドが JSON で null や欠落になり、エラーも出ない
- 場所: src/execution/Executor.ts 1239〜1248 行(`completeLeafValue` は `coerced == null` しか確かめない)。仕様は Section 6 の CoerceResult(This internal method must return a valid value for the type and not null. Otherwise raise an execution error)と、Section 7「JSON Serialization」。
- 内容: 恒等の `coerceOutputValue` を持つカスタムスカラー `Any` の非 null のフィールドで、値が `NaN` や `Infinity` だと JSON では `null` になり、関数や Symbol だとキーそのものが消えます。どれもエラーはありません。BigInt だと JSON.stringify が例外になります。非 null のフィールドが null に見える応答は、Section 6 のエラーの規則と Section 7 の「null はエラーかどうかを path で区別できる」という前提を壊します。スカラーの作り手の誤りが原因ですが、実行器は「null でない」しか確かめていません。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: probes/p31_custom_scalar_nonserializable.mjs
- 確かめたか: 動かした

### F-37 結果の強制に失敗すると、内部の値の中身がそのままエラーメッセージに入り、クライアントに届く
- 場所: src/type/scalars.ts(`String cannot represent value: ${inspect(...)}` など)、src/execution/Executor.ts 1325〜1331 行、1418〜1427 行(`Expected value of type ... but got: ${inspect(result)}`)、src/execution/execute.ts 847〜851 行(`Received: ${inspect(result)}`)。仕様は Section 7「Error Result Format」(message は developer 向けの説明)。
- 内容: `name: String` のリゾルバーが、誤って利用者のオブジェクト全体を返すと、エラーメッセージが `String cannot represent value: { name: "alice", passwordHash: "...", apiKey: "...", nested: { token: "..." } }` となり、内部の値がそのままクライアントに返ります。リゾルバーの誤りが前提ですが、誤りの結果として秘密の値が外に出ます。仕様は message を「開発者向け」と書くだけで、応答はクライアントに届くことや、内部の値を含めてよいかには触れていません。src/jsutils/inspect.ts は入れ子を深さ 2 まで、配列を 10 要素までに切りますが、オブジェクトのキーの数には上限がありません(65〜80 行)。また、値に `toJSON` があればそれを呼んだ結果を出します。
- 種類: その他
- 重さ: 中
- 再現: probes/p32_error_message_leak.mjs
- 確かめたか: 動かした

### F-38 購読で source の [Symbol.asyncIterator]() を 2 回呼び、取り消しは使っていない方のイテレーターに届く
- 場所: src/execution/mapAsyncIterable.ts(`mapAsyncIterable` が `iterable[Symbol.asyncIterator]()` で 1 つ目のイテレーターを作り、その `return` と `throw` を取り消しに使う。`mapAsyncIterableImpl` は `for await (const value of iterable)` で 2 つ目のイテレーターを作って読む)。仕様は MapSourceToResponseEvent(When responseStream is cancelled: Cancel sourceStream)。
- 内容: 非同期生成器のように `[Symbol.asyncIterator]()` が自分を返す source では問題になりません。しかし、呼ぶたびに新しいイテレーターを作る async iterable(購読の登録をイテレーターごとに作るものなど)では、次のことが起きます。
  - イテレーターが 2 つ作られます(`create#1`、`create#2`)。読まれるのは 2 つ目だけです。1 つ目は読まれないまま残ります。
  - `return()` は、まず使っていない 1 つ目の `return` を呼びます。生成器が yield で止まっている間なら、続けて 2 つ目も閉じられます。
  - 2 つ目の `next()` を待っている間に `return()` を呼ぶと、1 つ目しか閉じられず、2 つ目は開いたまま、`return()` の Promise も終わりません(200ms 待って確かめました)。
  - source が普通に終わったときは、1 つ目は誰にも閉じられません。
- 種類: バグ
- 重さ: 中
- 再現: probes/p35_two_iterators.mjs
- 補足: 既存のテスト(src/execution/__tests__/mapAsyncIterable-test.ts)の source は、どれも `[Symbol.asyncIterator]() { return this; }` の形なので、イテレーターが 2 つになることが表に出ません。
- 確かめたか: 動かした

### F-39 抽象型の値で、選ばれた型の isTypeOf が 2 回呼ばれる
- 場所: src/execution/execute.ts 653〜671 行(`defaultTypeResolver` が各型の isTypeOf を呼ぶ)と、src/execution/Executor.ts 1375〜1407 行(`completeObjectValue` が選ばれた型の isTypeOf をもう一度呼ぶ)。
- 内容: union `U = A | B` で値が B のとき、`A.isTypeOf` は 1 回、`B.isTypeOf` は 2 回呼ばれました。isTypeOf がデータベースを引くなど重い処理や非同期の処理なら、その分の手間が 2 倍になります。副作用があれば 2 回起きます。仕様は型の決め方を実装に任せているので、仕様違反ではありません。
- 種類: その他
- 重さ: 低
- 再現: probes/p37_istypeof_twice.mjs
- 確かめたか: 動かした

### F-40 対になっていないサロゲートを含む文字列を、String の変数としても結果としても受け入れる
- 場所: src/type/scalars.ts の GraphQLString(`coerceInputValue` と `coerceOutputValue` は `typeof === 'string'` だけを見る)。呼び出し元は src/execution/values.ts 234 行(CoerceVariableValues)と Executor.ts 1239 行(CoerceResult)。仕様は Section 3 の String(Input Coercion: only valid Unicode string input values are accepted. All other input values must raise a request error、Result Coercion: expect to encounter Unicode string values)。
- 内容: 変数 `{"x": "z\uD800"}`(JSON の `\uD800` は JSON.parse で対のないサロゲートになります)は要求エラーにならず、リゾルバーに Unicode として正しくない文字列が渡りました。結果でも、`"a\uD800b"` がエラーにならずにそのまま応答に入ります。文書の中の文字列リテラルは字句解析で弾かれるので、変数の経路だけが抜けています。
- 種類: 仕様と実装の違い
- 重さ: 低
- 再現: probes/p40_lone_surrogate.mjs
- 確かめたか: 動かした

---

## 確かめて問題がなかったもの

報告には入れませんが、動かして仕様どおりだったものです。

- 応答のキーの順は、フラグメント、@skip、解決の時間の違いがあっても CollectFields の順でした(probes/p41_field_order.mjs)。
- 非 null の伝播と、エラーの path が伝播で消えた位置まで含むこと(probes/p05_errors_paths.mjs の 3〜5 件目)。
- mutation の根のフィールドは、前のフィールドの非同期の解決を待ってから次を始めました(probes/p11_mutation_serial.mjs)。
- BigInt を Float にするときの桁落ちはエラーになりました(probes/p24_bigint.mjs)。
- 変数の強制のエラーは、hideSuggestions が無くても、この例では列挙値や入力フィールドの候補を返しませんでした(probes/p33_suggestions.mjs)。
- 全 41 本の確認用コードは、最後にまとめて動かし直し、すべて終了コード 0 で終わりました。出力は probes/run_all.log にあります。

## 弱点

- 判定と重さは私 1 人が付けました。別の人による確かめ直しはしていません。
- graphql-js 本体のテストは動かしていません。リポジトリは読み取りだけの指定で、依存を入れる場所がなかったためです。npm の graphql@17.1.0 で動かしたので、手元のソースとビルドが一致していることは、F-24 に関わる error/GraphQLError.js の数行を見比べただけです。
- 動かした環境は Node.js の 1 種類だけです。
- 多くの項目(F-07、F-11、F-19、F-22)は、検証を通さずに execute を呼んだときだけ起きます。
- Section 3(スカラーの強制)と Section 5(検証)は、Section 6・7 に関わる所だけを見ました。@defer、@stream、フラグメント引数などの実験的な機能は見ていません。
- この版の仕様が学習より前の文書かどうかは分かりません。
- 持ち時間 60 分のうち約 21 分で終えました。仕様の 2 節を読み、実装の execution と error と関連する utilities を読んで動かす一巡のあと、見落としを探す二巡目(共有される値、取り消し、イテレーター)と、既存のテストの題を見て仕様と違うふるまいを固定していないかを見る三巡目をしました。三巡目で見つかる件数が減ったので終えましたが、時間を使い切っていない分、@defer/@stream に関わる経路、診断のチャネル(diagnostics)、src/utilities の検証用の関数(validateInputValue)の細部は見ていません。
- 開いたファイルの範囲: /home/user/arms16/R の spec/ と allspec/(Section 3 と Section 5 は必要な所だけ)、app/、probes/。/home/user/src16/graphql-js の src/execution(本体と一部の __tests__)、src/error、src/utilities/coerceInputValue.ts と validateInputValue.ts(該当行だけ)、src/type/scalars.ts と directives.ts の一部、src/jsutils の数ファイル、src/graphql.ts、src/harness.ts。git の履歴は見ていません。
