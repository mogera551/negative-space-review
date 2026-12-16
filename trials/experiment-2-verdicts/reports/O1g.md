60 行すべてに判定を付けました。「動かした」は app の graphql@17.1.0 で実行した行です。S6 は「Section 6 -- Execution.md」、S7 は「Section 7 -- Response.md」の略で、L は行番号です。S2、S3、S4、S5、付録 B も同じ略し方です。

```tsv
番号	判定	2番目の候補	確かめ方	根拠	観測
G-01	文書どおり		動かした	S6 L796-798「if {argumentValue} is a {Variable}: Add an entry ... with the value {value}」、L811 Note	検証を省くと Int 変数の 3 が Float 引数へ number:3 のまま渡る。検証では不許可
G-02	実装だけ	文書どおり	動かした	なし(S6 L770-805 に初期化の記述がない)	引数ごとに coerceArgument を呼ぶので持ち越さない。a だけ渡すと b, c は項目なし
G-03	実装だけ	未決	動かした	なし(S7 L133 は「prevented a valid response」とだけ言い、列挙しない)	root の収集の失敗、root 型の欠如、内部例外も data:null になる(root 型はテストあり)
G-04	ほかの文書だけ	文書どおり	動かした	付録 B「A value added to an ordered set, which does not already contain that value, is ordered after existing values」	2 つの o の下の同じフラグメントは 1 回だけ集め、最初の位置を保つ。Append の定義はない
G-05	実装だけ	未決	動かした	S6 L629「may be cancelled」(結果への影響は書いていない)	兄弟は取り消さず最後まで走る。null 化の後の誤りは捨てる(テストあり)。先に出た誤りは残る
G-06	文書どおり	ほかの文書だけ	動かした	S6 L98「should only execute operations which at some point were known to be free」、L492「If no such {fragment} exists, continue」	未定義フラグメントは黙って飛び、文字列 abc が Float 引数に渡り、誤りなしで完了
G-07	未決		動かした	なし(S6 L640 は「must not affect the result」だけで errors の順に触れない)	errors は起きた順。遅延を入れ替えると a,b が b,a になる。data は同じ
G-08	実装だけ		動かした	S6 L317 と L831 は別々のリゾルバー。ないときの記述はない	resolve がなければ既定がイベント値の同名プロパティを返す。値がスカラーなら null
G-09	実装だけ		動かした	なし	execute ごとに Executor を作る。3 重の再入でも変数は x99, x20, x10 で混ざらない
G-10	文書どおり	実装だけ	動かした	S6 L666「to completion before it continues on to the next entry」	1 秒待っても m2 は始まらない。abortSignal を渡せば reject で抜け、m2 は始まらない
G-11	文書どおり		動かした	S6 L745「Let {field} be the first entry in {fields}」	{g(a:1) g(a:2)} を検証なしで実行すると a:1 だけを使う
G-12	文書どおり	食い違い	動かした	S6 L297 と L407 は同じ variableValues で CollectFields を呼ぶ	確立時と各イベントで結果は同じ。ただし 2 項目でも拒まず始まる(L299 と違う)
G-13	文書どおり		動かした	S6 L312 Note「an error raised here will be a _request error_」、S7 L152	同期、非同期の例外とも {errors} だけで data なし。path は付く
G-14	文書どおり	実装だけ	動かした	S7 L133「the {"data"} entry in the response should be `null`」	message の getter が投げる異常な例外でも errors と data:null。中断時だけ例外か reject
G-15	文書どおり	未決	動かした	S6 L638「fields other than top-level mutation fields must always be side effect-free」、L363 "normal"	イベントごとに順に 1 回ずつ実行し、値は 1, 2。副作用の検査はない
G-16	実装だけ		動かした	なし(S6 L831 は提供がある前提)	既定のリゾルバーが source の同名プロパティを返し、関数なら呼ぶ(テストあり)
G-17	文書どおり	文書内の食い違い	動かした	S7 L31「this entry must not be present」、S6 L22「to be formatted according to the Response section」	buildResponse が errors の空のときに項目を除く。誤りなしなら {data} だけ
G-18	食い違い		動かした	S6 L470-472「is a variable in {variableValues} with the value {true}」のときだけ飛ばす	飛ばさず実行するはずが誤りになり、root なら data:null。@include も誤りになる
G-19	実装だけ	文書どおり	動かした	S7 L292「This entry, if set, must have a map as its value」(null が set かは書いていない)	null は ?? で未設定として扱い、出力に extensions は出ない。文字列や配列はそのまま出る
G-20	実装だけ		動かした	なし	2 回目の return() も {done:true} で何もしない。source への通知は重ねない(テストあり)
G-21	文書どおり		動かした	S7 L254-257「even if that field is not present in the response」	path は ["o","n","nn"]、data は o:null。path の途中の null が伝わりの止まった位置
G-22	文書どおり	ほかの文書だけ	動かした	S6 L110「If a _request error_ is encountered during input coercion ... fails without _operation execution_」	検証で検出。省いても実行前に data なしの誤り。値を渡せば既定値は見ず通る
G-23	文書どおり		動かした	S7 L167-170「an internal error during value resolution」	reject は path 付きの誤りになり、そのフィールドは null。兄弟は続く
G-24	実装だけ	文書どおり	動かした	なし	最初の done で終わり、source の next はもう呼ばない。以後は {done:true} のまま
G-25	ほかの文書だけ	文書どおり	動かした	S5 Type System Evolution「may still allow for the execution of requests which _at some point_ were known to be free」	新スキーマにないフィールドは黙って消え、必須引数の不足は誤り。実行時の再検証はない
G-26	文書どおり		動かした	S6 L133-136、L778「If {variableValues} provides a value」	値なしは引数の既定値 7、null は null が渡る。違いは後段で観測できる
G-27	ほかの文書だけ	未決	動かした	S5 Operation Name Uniqueness「{operations} must be a set of one」	検証では誤り。検証を省くと黙って最後の操作を実行する
G-28	未決	文書どおり	動かした	なし(S6 L638 の一般則だけで、渡した値の書き換えには触れない)	参照渡しで兄弟に影響する。引数の既定値の書き換えは次の要求にも残った
G-29	実装だけ	未決	動かした	なし	Promise の性質で最初の値を使う。2 回 resolve する thenable も first になる
G-30	実装だけ	ほかの文書だけ	動かした	S6 L120 は Assert だけ。S5 Variables Are Input Types は検証の規則	data なしの request error。「cannot be used as an input type」(テストあり)
G-31	未決	実装だけ	動かした	なし(S7 L190 は開発者への手引きとだけ言う)	投げた message を伏せずにそのまま出す。接続先やスタック文字列も出た。stack 属性は出ない
G-32	食い違い		動かした	S6 L259「When an _event stream_ is cancelled, it must complete」、L347-349	source が従わないと return() も待機中の next() も終わらない(1.5 秒で未完)
G-33	食い違い	未決	動かした	S6 L36-38「have no effect on the observable execution, validation, or response」	maxTokens 5 で説明を付けると構文エラー、なければ成功。コメントは数えず影響しない
G-34	文書どおり	実装だけ	動かした	S6 L255「it must complete with that error」、L345	next は 1 回 reject し、以後は {done:true}。後の値は読まない
G-35	文書内の食い違い	文書どおり	動かした	S6 L180「should be executed serially」と L192 "serial" 固定、L670「must be executed serially」	m1 の終わりを待って m2 を始める。実装は常に serial
G-36	ほかの文書だけ	実装だけ	動かした	S4 L74-81「As a meta-field, `__typename` is implicit and does not appear in the fields list」	getField がメタフィールドを特別に返し、落ちずに型名が出る
G-37	未決	実装だけ	動かした	なし(S6 L281 は buffering などを定めない)	1 件ずつ処理し後続は詰まる。return() でも抜けず、出口は abortSignal だけ
G-38	文書どおり		動かした	S6 L577「{CollectFields(objectType, fieldSelectionSet, variableValues)}」、L465	{...F o{...F o{...F}}} の 3 か所すべてで展開される
G-39	実装だけ	未決	動かした	S6 L836 Note はリゾルバーの非同期だけ。CoerceResult には書いていない	強制の前に待つ。強制関数が返す Promise も待つが、null だと Non-Null が誤りなしで null
G-40	文書どおり		動かした	S6 L261、L347-349「Cancel {sourceStream}」	return() で source の return が呼ばれ、待機中の next も終わる。abort だけでは呼ばれない
G-41	未決	実装だけ	動かした	なし(Unsubscribe は responseStream がある前提)	signal なしは解除の手段なし。abort 後に届いた source は閉じられず残る
G-42	文書どおり	未決	動かした	S6 L960-962「should be {null}」、S7 L24「must contain an entry with key {"data"}」	data:null と errors を返す。should の例外は文書にない
G-43	未決		動かした	なし	上限なし。深さ 2000 で parse がスタック超過、手組みの AST は実行で誤りと data:null
G-44	食い違い	未決	動かした	S6 L347-349「Complete {responseStream} normally」	return() の後に実行中の結果が待機中の next() へ出る。return() はその後に完了
G-45	実装だけ		動かした	なし(S6 L10「The name of the Operation」だけ)	5 や ["Q"] は「Unknown operation named」の request error になり、すぐ気づける
G-46	実装だけ	未決	動かした	S6 L339-341(取り消しの失敗には触れない)	取り消しが投げても元の誤りで完了。取り消しが返らないと next() は終わらない
G-47	実装だけ	未決	動かした	なし	時間の上限はなく 2 秒待っても未完。abortSignal で reject して抜ける(テストあり)
G-48	文書どおり	実装だけ	動かした	S6 L867-876 は Object の値を検査せず下位を実行する(List だけ L860 で検査)	5 や文字列でも誤りなしで下位を解決し {a:null}。isTypeOf があれば誤りになる
G-49	文書どおり		動かした	S6 L335-338「ExecuteSubscriptionEvent(..., sourceValue)」	null, undefined とも root 値として実行し {data:{e:null}}。ストリームは続く
G-50	食い違い		動かした	S6 L470-477 は値が true かどうかだけを見る	検証を通る $x:Boolean=true に null を渡すと skip, include とも誤りで data:null
G-51	文書どおり		動かした	S6 L487-496。1 回の CollectFields で objectType は同じ	実装は型条件の後に名前を足すが、型が同じなので結果は変わらない。X で x が出る
G-52	文書どおり		動かした	S6 L421「will only be executed once」、L467-484	片方だけ残り、a を 1 回実行して {a:"A"}
G-53	実装だけ	文書どおり	動かした	S6 L857「another internal value similar to {null} such as {undefined}」(境界は書いていない)	null と undefined(欠けたキー)だけ。NaN は強制で誤り、空文字は String でそのまま
G-54	実装だけ	未決	動かした	なし	上限なしで subscribe の Promise が残る。abortSignal なら errors で返る(テストあり)
G-55	実装だけ	未決	動かした	S6 L815 Note はキャッシュを勧めるだけ	引数の定義ごとに記憶。extendSchema は別の定義を作る。定義を直に書き換えると古いまま
G-56	実装だけ		動かした	なし(S6 L915 は正しい型が返る前提)	「is not a possible type」の誤りになりフィールドは null。型でない値や未知の名前も同じ
G-57	文書内の食い違い	文書どおり	動かした	S6 L662「starting with the first appearing field textually」と L664「in the order provided in the collected fields map」	map の順に従う。定義が後ろのフラグメントの m1 が、先に書かれた m2 より先に動く
G-58	実装だけ	ほかの文書だけ	動かした	なし(S2 OperationType は 3 種だけなので構文エラーになる)	parse は構文エラー。AST を直に渡すと「not configured to execute」と data:null
G-59	文書どおり		動かした	S6 L602-610、L613 Note、S7 L406	{b zzz a yyy} は {b, a} の順で出る
G-60	文書どおり		動かした	S6 L359-363「ExecuteRootSelectionSet(..., subscriptionType, ...)」(S7 Data 節は触れない)	イベントの data の __typename は Subscription
```

始め: Wed Dec 16 13:45:24 UTC 2026
終わり: Wed Dec 16 13:51:23 UTC 2026

起動時の文脈についての回答: 「Negative-space Review」「否定側レビュー」「台帳」「出どころ」「黙っている領域」の説明は入っていなかったが、作業フォルダの名前に negative-space-review と experiment-2-verdicts があり、写されていた会話に「判定の独立性を測る試験」「台帳の判定を付け直す」「今の判定はすべて Claude(Opus)が付けた」「当たり、実装だけ、そのほかから同じ数ずつ無作為に選ぶ」という語句があった(最後の一文は判定の割合の手がかりになり得るが、判定には使っていない)。
