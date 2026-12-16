開始時刻: Wed Dec 16 13:45:24 UTC 2026
終了時刻: Wed Dec 16 13:50:59 UTC 2026

```tsv
番号	判定	2番目の候補	確かめ方	根拠	観測
G-01	未決	文書どおり	動かした	Section 6 -- Execution.md: "Variable values are not coerced"	変数String値"abc"がInt引数へそのまま渡る。強制も検査もなし
G-02	実装だけ	未決	動かした	なし	引数ごとに新しい状態。b未指定の2引数目に前の値は残らない
G-03	実装だけ	文書どおり	動かした	Section 7 -- Response.md: "prevented a valid response ... should be null"	root型なしの操作・root Non-Null伝播・例外はどれもdata null
G-04	ほかの文書だけ	なし	読んだだけ	Appendix B -- Notation Conventions.md: "does not already contain that value, is ordered after"	順序付き集合は既存値を動かさず先頭側が残る。Add/Appendに差なし
G-05	文書どおり	未決	動かした	Section 6 -- Execution.md: "side effect-free and idempotent"	root null後に遅れた兄弟の誤りは捨てられ、結果は変わらない
G-06	未決	食い違い	動かした	Section 6 -- Execution.md: "should only execute operations which at some point were known to be free"	未定義フラグメント・未知の引数と指令は無視。型違いの変数値は通る
G-07	未決	食い違い	動かした	Section 6 -- Execution.md: "the execution order must not affect the result"	非同期のerrors順が完了順になる(B-fast,A-slow)。dataの順は不変
G-08	実装だけ	なし	動かした	なし	resolve省略時は既定リゾルバーがイベント値のプロパティを返す
G-09	未決	実装だけ	動かした	なし	resolver内の入れ子execute。変数はそれぞれ別で混ざらない
G-10	文書どおり	なし	動かした	Section 6 -- Execution.md: "must determine the corresponding entry ... to completion before it continues"	m1が終わらずm2は永遠に始まらない(タイムアウト)
G-11	文書どおり	検査なし	動かした	Section 6 -- Execution.md: "Let field be the first entry in fields"	a:1.5とa:9.5が並ぶと最初の1.5だけ使い、後ろは黙って無視
G-12	文書どおり	なし	動かした	Section 6 -- Execution.md: "Let field be the first entry in fields"	確立は最初の項目、各イベントは全体を実行。変数は同じで結果もずれない。複数項目でもエラーにならない
G-13	文書どおり	なし	動かした	Section 6 -- Execution.md: "an error raised here will be a request error"	throw/reject/非イテラブルはerrorsのみでdataなしの結果
G-14	文書どおり	実装だけ	動かした	Section 7 -- Response.md: "data entry in the response should be null"	実行中の内部例外はdata:null+errorsの実行結果になる
G-15	未決	なし	動かした	なし	イベントごとにresolveが1回ずつ呼ばれる。副作用の可否は文書も実装も不問
G-16	実装だけ	なし	動かした	なし	resolverなしは既定リゾルバー。プロパティが無ければnull
G-17	文書どおり	未決	動かした	Section 7 -- Response.md: "If the request completed without raising any errors, this entry must not be present"	誤りなしならerrors項目なし(buildResponseが空なら除く)
G-18	食い違い	なし	動かした	Section 6 -- Execution.md: "is a variable in variableValues with the value true"	値なしの変数は飛ばさず進むはずが、errorsを返しdata nullで全体失敗
G-19	検査なし	実装だけ	動かした	Section 7 -- Response.md: "This entry, if set, must have a map as its value"	extensions:nullは出力から黙って落ちる。文字列や配列は検査なしで出る
G-20	実装だけ	なし	動かした	なし	2回目のreturnは何もしない。ただし1回目でsourceのreturnが2回呼ばれた
G-21	文書どおり	なし	動かした	Section 7 -- Response.md: "path ... should include the full path ... even if that field is not present"	errorsのpath=[o,x]、dataはo:null。位置が違うことは文書の例と同じ
G-22	文書どおり	なし	動かした	Section 6 -- Execution.md: "If a request error is encountered during input coercion of variable values"	不正な既定値は変数強制の段でrequest error。dataなし
G-23	文書どおり	なし	動かした	Section 7 -- Response.md: "an internal error during value resolution"	rejectはexecution error。pathつきでその位置null、兄弟は続行
G-24	未決	実装だけ	動かした	なし	完了通知を2回返す源でも、1回目で打ち切り。JSの反復の作法でそうなるだけ
G-25	未決	なし	動かした	Section 6 -- Execution.md: "and have since not changed"	スキーマ変更後の古い文書は検査なし。消えた項目は黙って除かれる
G-26	文書どおり	なし	動かした	Section 6 -- Execution.md: "Otherwise if hasValue is true"	値なしは項目を作らず引数の既定値3が使われる。nullなら null
G-27	ほかの文書だけ	未決	動かした	Section 5 -- Validation.md: "Operation Name Uniqueness"	同名2つは後勝ち(b)。検証を省けば誤りにならない
G-28	文書どおり	未決	動かした	Section 6 -- Execution.md: "must always be side effect-free and idempotent"	rootValue書換えが兄弟に見える。既定引数の配列も呼び出し間で共有
G-29	未決	実装だけ	動かした	なし	2回resolveしても最初の値(first)を使う。Promiseの性質による
G-30	実装だけ	なし	動かした	なし	出力型の変数はAssertでなく「入力型ではない」request errorに
G-31	実装だけ	なし	動かした	なし	throwしたmessageをそのまま出す。Errorでない値は定型文に置換
G-32	食い違い	未決	動かした	Section 6 -- Execution.md: "Cancel sourceStream. Complete responseStream normally."	sourceが完了しないと待機中nextもreturnも終わらない(タイムアウト)
G-33	未決	食い違い	動かした	Section 6 -- Execution.md: "MUST be ignored during execution and have no effect"	コメントはmaxTokensに数えず、説明文は数えて構文エラーに
G-34	未決	実装だけ	動かした	なし	源が誤りを出した後は再び読まれず、応答は誤りで終了(1回だけ)
G-35	文書どおり	なし	動かした	Section 6 -- Execution.md: "This selection set should be executed serially."	mutationは常にserial実行。G-10で後続待機を確認
G-36	ほかの文書だけ	なし	動かした	Section 4 -- Introspection.md: "__typename: String! on any Object, Interface, or Union"	__typenameは解決され欠落しない。定義なしの名前だけ除かれる
G-37	実装だけ	なし	動かした	なし	先のイベントが終わらないと次を読まない(源は1で停止)。yield awaitによる
G-38	文書どおり	なし	動かした	Section 6 -- Execution.md: "CollectFields(objectType, fieldSelectionSet, variableValues)"	別のフィールド下で同じフラグメントも展開される(o,p両方x)
G-39	実装だけ	なし	動かした	なし	Promiseは結果強制前に待たれる。強制がPromiseを返しても待たれる
G-40	文書どおり	なし	動かした	Section 6 -- Execution.md: "Internal user code also may cancel an event stream"	responseStreamのreturnでsourceのreturnが呼ばれる
G-41	未決	なし	動かした	Section 6 -- Execution.md: "Unsubscribe(responseStream): Cancel responseStream."	確立前のabortはerrors結果。後で作られた源は閉じられず残る
G-42	文書どおり	なし	動かした	Section 6 -- Execution.md: "the data entry in the execution result should be null"	root Non-Null伝播ではdata:nullになる。空mapや欠落にはならない
G-43	未決	実装だけ	動かした	なし	深さ上限なし。parseは2000段で、AST直渡し5000段で例外
G-44	未決	実装だけ	動かした	なし	return後も待機中nextは進行中イベント結果を受け取り、その後は終了
G-45	実装だけ	なし	動かした	なし	数値や配列は「Unknown operation named」request error
G-46	食い違い	なし	動かした	Section 6 -- Execution.md: "Cancel sourceStream. Complete responseStream normally."	source return例外でresponse.returnがreject(boom)。return2回呼ぶ
G-47	実装だけ	なし	動かした	なし	時間上限なしで永久待機。abortSignalで拒否して出られる
G-48	未決	実装だけ	動かした	なし	Object型にスカラーを返しても誤りにならず子はnull。Non-Nullの子だけ誤り
G-49	文書どおり	未決	動かした	Section 6 -- Execution.md: "executing the operation's root selection set for each new event"	null/undefinedのイベントも実行され、data:{s:null}を返す
G-50	食い違い	なし	動かした	Section 6 -- Execution.md: "is not true and is not a variable in variableValues with the value true"	nullの変数では飛ばさず/除くはずが、errorsを返しdata nullで失敗
G-51	文書どおり	なし	動かした	Section 6 -- Execution.md: "Add fragmentSpreadName to visitedFragments"	型条件はobjectTypeごとに一定で、順序で結果は変わらない
G-52	文書どおり	なし	動かした	Section 6 -- Execution.md: "will only be executed once"	片方が残る場合も1回だけ実行される
G-53	実装だけ	なし	動かした	なし	null/undefinedだけがnull。NaN・Infinityは強制失敗でexecution error
G-54	実装だけ	なし	動かした	なし	確立が返らないとsubscribeも永久待機。abortSignalで解除できる
G-55	文書どおり	なし	読んだだけ	Section 6 -- Execution.md: "encouraged to optimize ... caching the resulting coerced value"	定義オブジェクトに保持。スキーマは不変で、変更は新スキーマ
G-56	実装だけ	なし	動かした	なし	可能な型でないObject型を返すとexecution error(その位置null)
G-57	文書どおり	文書内の食い違い	動かした	Section 6 -- Execution.md: "in the order provided in the collected fields map"	m1,m2,m3の順。展開位置で深さ優先、定義の位置は無関係
G-58	実装だけ	なし	動かした	なし	不明な種類は「not configured」の実行結果でdata null
G-59	文書どおり	なし	動かした	Section 6 -- Execution.md: "If fieldType is defined"	未定義項目はdataから除かれ、他は元の順序を保つ
G-60	文書どおり	なし	動かした	Section 6 -- Execution.md: "ExecuteRootSelectionSet(... subscriptionType ...)"	イベントのdataの__typenameは"Subscription"
```

最後の 1 行の回答: 起動したときの文脈には、この依頼文のほかに「Negative-space Review」「否定側レビュー」「台帳」「出どころ」「黙っている領域」の説明は入っていませんでした。ただし、親セッションの背景として「台帳の判定は Claude(Opus)が付けた」「別の Claude 2 種類で判定を付け直す」「GraphQL と Jotai から計 120 行」という記述が自動で添えられていました。

補足: G-18 と G-50 は変数が値なし・null のときの @skip/@include で、文書は「飛ばさない/除く」ですが、実装は errors を返し data を null にして全体を失敗させました。G-32 と G-46 は、source が完了しない・return が例外を出すときに response が完了しません(後者はテストが「例外は無視」とするのに reject しました)。

私が動かしたコードは `-e` に渡したもので、ファイルは作っていません。
