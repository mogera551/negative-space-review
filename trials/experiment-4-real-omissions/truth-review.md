# 正解の一覧(確認用)

直す前の仕様が黙っていて、後から決まりが足された点の一覧です。外したい行があれば、番号を教えてください。

- 残す案: 44 行(H 21、A 23)
- 外す案: 確信が「低」の 7 行
- 外したもの: 直す前の仕様に「書いてある」と確かめられた 5 行

「一部」は、答えの一部か、推し量れる決まりが直す前の仕様にあった行です。残して、分けて数えます。

## 残す案: HTTP Resumable Uploads(draft-11)

| 番号 | 状況(問い) | 後から足された決まり | 直す前 | 見つけた経緯 |
|---|---|---|---|---|
| H1 | サーバーが制限違反を理由に要求を拒否するとき、応答に何を載せるか | #3312:上限のせいで 413 を返すとき Upload-Limit を SHOULD 含める。#3466:制限違反で拒否する応答は、そのアップロードの全制限を載せた Upload-Limit を可能なら SHOULD 含める | 黙っている | 実装していて困った(PR #3312, PR #3466(issue #3450)) |
| H2 | アップロード作成要求の内容の大きさに、1 回の追記ごとの上限・下限はかかるか | max-append-size / min-append-size を「upload append or upload creation request」に広げ、知っているクライアントはそれを超える・下回る作成要求も MUST NOT 送らない | 一部 | 分からない(PR #3312) |
| H3 | アップロードの途中で min-size の値を変えてよいか | 変更の推奨の一覧に「min-size と min-append-size は SHOULD NOT 増やす」を足した | 一部 | 分からない(PR #3408) |
| H4 | Upload-Complete を付けた OPTIONS 要求を受けたとき、対応・制限の問い合わせとして扱うか、アップロード作成として扱うか | 問い合わせ用の OPTIONS は Upload-Complete を付けないものとし、Upload-Limit を MUST 含める対象を「Upload-Complete のない OPTIONS」に限った | 一部 | 仕様を読み直した(PR #3444(issue #3438)) |
| H5 | 表現データが min-size より小さいとき、サーバーは要求を拒むのか、クライアントはどうするか | min-size は再開可能アップロードを提供する下限で、下回る要求も再開なしで受け付けられうる。下回ると分かっているクライアントは再開を期待できず、1 回の要求(Upload-Complete: ?1 か従来のアップロード)で送ってよい | 一部 | 実装していて困った(PR #3460(issue #3446)) |
| H7 | Upload-Complete: ?1 の要求に Content-Length がない(chunked など)とき、表現の長さをどう決め、記録済みの長さと食い違えばどうするか | ?1 の要求では長さ=現在のオフセット+要求内容の長さ(Content-Length は告知手段の一つにすぎない)とし、長さは後続の要求を通して MUST 一貫する | 一部 | 仕様を読み直した(PR #3463(issue #3430)) |
| H8 | アップロードリソースに GET 要求が来たとき、どう応答するか | GET も HEAD と同様にオフセット取得として扱い、同じヘッダーを返す。クライアントは HEAD を RECOMMENDED。GET の応答内容の意味はこの仕様では定めない | 黙っている | 分からない(PR #3467) |
| H10 | 再試行・再開を繰り返しても失敗し続けるとき、いつまで続けるか | クライアントは失敗とみなす前の再試行回数を SHOULD 制限する | 黙っている | 分からない(PR #3472(文言は #3478・#3548 の差分の文脈にも出る)) |
| H11 | 再試行をあきらめてアップロードを失敗とみなしたとき、サーバー上のアップロードリソースをどうするか | 再試行を打ち切ったあと、まだ届くならアップロードを SHOULD 取り消す | 一部 | 仕様を読み直した(PR #3548(issue #3531)) |
| H12 | アップロード作成要求(まだ完了しない)への応答として、サーバーはリダイレクトを返してよいか | #3472:Upload-Complete: ?0 と 301/302/303 の組み合わせを SHOULD NOT。#3571:3xx 全般と ?0 の組み合わせを SHOULD NOT(アップロードリソースの URI は変わらない前提のため) | 一部 | 仕様を読み直した(PR #3472, PR #3571(issue #3530)) |
| H15 | 作成・追記が 2xx 以外で失敗し、まだ完了していないとき、その応答からオフセットを知ることができるか | 作成・追記の中間応答と、2xx 以外で Upload-Complete: ?0 の最終応答は Upload-Offset を含められ、クライアントはそこから現在のオフセットを知る | 一部 | 実装していて困った(PR #3479(issue #3454, #3451)) |
| H16 | 追記の 2xx 応答に、送った量から計算した値と違う Upload-Offset が付いていたとき、どう扱うか | 2xx かつ Upload-Complete: ?0 の追記応答は内容全体の受信を示し、オフセットはその長さだけ増える。Upload-Offset があるなら、この推定値と MUST 一致する | 一部 | 実装していて困った(PR #3479(issue #3451)) |
| H19 | オフセット取得の 2xx 応答に有効な Upload-Offset がないとき、クライアントはどうするか | 有効な Upload-Offset がある 2xx のときだけ追記を続ける。ない 2xx は 4xx/5xx と同じく、オフセット取得を MAY 再試行する | 一部 | 実装していて困った(PR #3491(issue #3451)) |
| H21 | 最初の要求先とアップロードリソースのオリジンが違うとき、資格情報などをどう扱うか | 新節 Different Origins:Location をたどるときオリジンの変化を考慮し、資格情報などのオリジンごとの状態はアップロードリソースに当てはまるとは限らない。URI を別オリジンに渡すと操作の権限が漏れうる | 黙っている | 分からない(PR #3518(issue #3494)) |
| H23 | 追記要求に Upload-Offset か Upload-Complete が欠けている、または無効なとき、サーバーはどう応答するか | 欠けている・無効なら 400 (Bad Request) で SHOULD 応答する(#3593 で Upload-Complete: ?0 を付けることも加えた) | 黙っている | 仕様を読み直した(PR #3537, PR #3593(issue #3536)) |
| H25 | 制限を何もかけていないサーバーは、オフセット取得の応答で Upload-Limit をどうするか | 「if existing / if any」を加え、制限があるときだけ Upload-Limit を示せばよいとした | 一部 | 仕様を読み直した(PR #3545(issue #3534)) |
| H26 | 追記要求に Content-Encoding が付いていたとき、どうするか | 追記要求は Content-Encoding を MUST NOT 含める(コーディングは作成要求でだけ告げる)。含まれていたら、サーバーは 415 と Upload-Complete: ?0 で SHOULD 応答する | 一部 | 分からない(PR #3570(issue #2674)) |
| H27 | Upload-Offset / Upload-Complete / Upload-Length や Upload-Limit のメンバー値に未知のパラメータが付いていたとき、どうするか | この仕様はパラメータを定めず、未知のパラメータは MUST 無視する(Upload-Limit のメンバー値も同じ) | 黙っている | 仕様を読み直した(PR #3572(issue #3562)) |
| H28 | Upload-Limit の値が負、または上限値が 0 だったとき、受け手はどうするか | max-size と max-append-size は 0 より大きく、min-size・min-append-size・max-age は 0 以上とした。範囲外のメンバーは型違いと同じく、ヘッダーごと MUST 無視するかメッセージを不正とする | 黙っている | 仕様を読み直した(PR #3578(issue #3533)) |
| H29 | 下限の制限が対応する上限の制限を超える組み合わせを送ってよいか、受け取ったらどうするか | min-size は max-size を、min-append-size は max-append-size と max-size を MUST NOT 超える。組み合わせとして無効なら、ヘッダーごと無視するかメッセージを不正とする | 黙っている | 仕様を読み直した(PR #3578(issue #3533)) |
| H30 | mismatching-upload-offset の応答の expected-offset / provided-offset に、どんな値を入れるか | どちらも 0 以上の整数とした | 一部 | 仕様を読み直した(PR #3578(issue #3533)) |

## 残す案: ami-voice(2026-06-25 の SPEC)

| 番号 | 状況(問い) | 後から足された決まり | 直す前 | 見つけた経緯 |
|---|---|---|---|---|
| A1 | 入力(engine、codec など)に null や undefined が代入されたとき、どうするか。 | §7.2「Reset (null / undefined)」: null(同じプロセス内では undefined も)は値として保存せず既定値に戻す(engine→-a-general、codec→LSB16K、profileId / profileWords / segmenterProperties→""、keepFillerToken / noLog→false、resultUpdatedInterval→0)。要素は undefined を null として転送する。 | 黙っている | ほかの部品の変更に合わせた(c5ced54) |
| A2 | 数値の入力に NaN や ±Infinity が渡されたとき、どうするか。 | §7.2: 要素は NaN / ±Infinity を null として転送し、Core は既定値に戻す(resultUpdatedInterval→0、s から省く)。 | 黙っている | ほかの部品の変更に合わせた(c5ced54) |
| A3 | 独自のプロバイダーが渡した確定セグメントに、数値でない値、型の違う値、余分なキーが入っているとき、どうするか。 | §8: Core は受け取った確定セグメントをすべて(独自 IAmiVoiceProvider から来たものも)上のモデルどおりに正規化し直す。非有限数→0、文字列でない値→""、任意の項目(utteranceid、token の label / language)は文字列のときだけ残す、知らないキーは捨てる。 | 一部 | ほかの部品の変更に合わせた(c5ced54) |
| A4 | relay モードで start() が失敗したとき、呼び出しの結果と、利用者に見えるエラーはどうなるか。 | §17: relay で失敗した start() は、error と recognizing / loading=false の更新を出し終えてから null で解決する。Shell はサーバーが出した原因をそのまま保ち、自分の「already active」通知で置き換えない。この通知は、サーバーがまだ recognizing / loading のときだけ使う(67925eb で「Shell が自分の未完了の stop / start を待った後も」という条件を足した)。 | 一部 | 動かして不具合が起きた(c5ced54, 67925eb) |
| A5 | 要素が接続される前に、属性やプロパティで入力が設定されていたとき、どうするか。 | §7.2「Before connect」: 要素は値を保持し、接続した Core にどのモードでも適用する(relay / direct はサーバーの Core へ setWithAck で送り直し、local / direct はページ内の Core を作るときに代入)。接続し直したときの新しい Core も同じ。接続前の null / undefined のリセットは送り直さない(56cfa25 で、"" は送り直すと追記)。§16 にも追記。 | 黙っている | 動かして不具合が起きた(f93ab09, 56cfa25) |
| A6 | relay モードで start() の返事を待っている間に recognizing=false が届いたとき、どうするか。 | §10.2: start() は接続直後(初期 sync の前)や abort() / reset() の直後にも呼べる。Shell は、start の待機中や invoke("start") の返事待ちに届いた recognizing=false を、その start のセッションの終わりとみなしてはならない。返事より前にはデータプレーンを動かさない(67925eb で「待機中」を追記)。 | 黙っている | 動かして不具合が起きた(f93ab09, 67925eb) |
| A7 | relay モードで start() の返事が来たとき、どんな条件ならデータプレーン(音声チャネルとマイク)を動かすか。 | §10.2: セッション id が空でなく、バインドされた recognizing が true で、その間に取り消されていないときだけ動かす。使わないセッション id は abort で解放する。§16 にも追記。 | 一部 | 動かして不具合が起きた(f93ab09) |
| A8 | start() の返事を待っている間に、stop() / abort() / reset() が呼ばれたり、要素が DOM から外れたりしたとき、どうするか。 | §10.2: マイクは動かさず、余分な abort も送らない(新しい start のセッションに当たるおそれがある)。順序付きチャネルで start の後に送られた取り消しのコマンド、または制御チャネルの close が、セッションを片付ける。取り消された start 自身の reject は error に出さない。 | 一部 | 分からない(f93ab09) |
| A9 | local / direct モードで、ページ内の Core の start() が失敗したとき、マイクをどうするか。 | §10.2: start() が解決した時点で Core が recognizing のときだけマイクを動かす(失敗した start は error を出し、recognizing=false のまま)。67925eb で、前のセッションの recognizing=false は新しい start を終わらせないと追記。 | 一部 | 動かして不具合が起きた(f93ab09, 67925eb) |
| A10 | Core が終えた(stop / abort / reset / close)セッションから、後になって結果、エラー、ソケットの close が届いたとき、どうするか。 | §10: 終えたセッションは後のセッションに影響してはならない。遅れて届く結果、エラー、close は無視する。abort された後に決着した丁寧な stop() は、その間に始まったセッションを片付けたり、それに対してエラーを出したりしない。§18 にも追記。 | 一部 | 動かして不具合が起きた(67925eb) |
| A11 | 前のセッションの stop() が終わる前に start() が呼ばれたとき、どうするか。 | §10.2: そのような start() は新しいセッションを始める。Shell は、自分が先に送った stop / start に返事がないうちは start を送らず、それが決着するのを待つ(abort / reset は待たない)。待っている間に stop / abort / reset や DOM からの切り離しがあれば start は取り消し、何も送らずマイクも動かさない。§16 / §18 にも追記。 | 黙っている | 動かして不具合が起きた(67925eb) |
| A13 | engine や codec に空文字列が設定されたとき、どうするか。 | §7.2「Reset ("")」: engine と codec は "" で既定値に戻す。要素は "" をそのまま転送し、Core がリセットする。ほかの入力は "" を書かれたまま保つ。 | 一部 | 分からない(56cfa25) |
| A14 | direct モードで、プロバイダーの prepareDirectSession の結果に余分な項目や不正な値が入っているとき、どうするか。 | §11.4: start の返事はちょうど { endpoint, sCommand }(どちらも空でない文字列)。Core は結果をこの 2 つに作り直し、余分なキーは捨てる。項目が欠けている、文字列でない、空である、または(566d05b で追加)対になっていないサロゲートを含むときは、項目名と型だけを示す invalid-param で reject する(値は示さず、置き換えもしない)。 | 黙っている | 分からない(56cfa25, 566d05b) |
| A16 | 開いたソケットへ s コマンドを送る send が例外を投げたとき、どうするか。 | §17: 例外をソケットのハンドラーの外へ出してはならない。s が拒否されたときと同じく start の失敗にする(toError で伏せ字にして error に出し、loading / recognizing / connected=false)。そのあと、ループがソケットを閉じる。 | 一部 | 分からない(76c2f6f) |
| A17 | 接続の期限切れやエラーでハンドシェイクが終わった後に、そのソケットから open が届いたとき、どうするか。 | §14 不変条件 6: s は、進行中のハンドシェイクにだけ送る。決着した後の open には s を送らず、そのソケットを(静かに)閉じ直す。失敗した start の error はそのまま残す。 | 黙っている | 分からない(f537c63) |
| A18 | 認識中に、音声フレーム(p)を送る send が例外を投げたとき、どうするか。 | §17: 例外を feedAudio の外へ出さない。最初の失敗でセッションを終える。その値を 1 回だけ error に出し、上流が切れたときと同じように recognizing / connected=false にする(確定した状態は残す、音声トークンは回収する、マイクは止める)。close による 2 つ目の upstream エラーは出さず、close を待たずに静かに閉じる。後のフレームは送らず、届くものは無視し、その後の stop() / abort() はすぐ決着して何も出さない。 | 一部 | 分からない(f537c63) |
| A19 | 丁寧な stop() の途中で、ソケットの close() が例外を投げたとき、どうするか。 | §18: e の ack、ソケットの close、タイムアウトのどれで決着する場合でも、stop() は必ず決着する。例外はそのイベントやタイマーの外へ出さない。Core は recognizing を抜け、次の start を受け付ける。 | 一部 | 分からない(f537c63) |
| A20 | 独自のプロバイダーのセッションで、feedAudio そのものが例外を投げたとき、どうするか。 | §17: AmiVoiceCore.feedAudio は例外を外へ出さず、音声送信が失敗したときと同じ結果にする(1 回だけ error に出し、上流が切れたときのように終える。セッションの abort() を呼び、その例外は無視する)。後のフレームは渡さない。セッションが自分で onClose を済ませていれば、例外は捨てる。relay ヘルパーの音声リスナーも、漏れてきたものを捕まえて logger に 1 回だけ出す。 | 一部 | 分からない(73744b5) |
| A21 | abort()(reset()、DOM からの切り離し、サーバー側の後始末から呼ばれる場合も含む)の途中で、ソケットの close() が例外を投げたとき、どうするか。 | §18: abort() は必ず最後まで進む。ループはソケットを静かに閉じ、close が報告されなくても手放す。Core の後始末(recognizing / connected=false、コールバックを無効にする、音声トークンを回収する、reset なら結果を消す)は、セッションの abort() がどうなっても実行する。 | 黙っている | 分からない(73744b5) |
| A22 | 独自のプロバイダーのセッションで abort() が例外を投げたとき、その例外をどう扱うか。 | §18: セッションはいつもどおり片付ける。例外はその呼び出しのものとして扱い、abort / reset コマンドがそれで reject する(§17 のとおり stack などは除く)。error には出さない。サーバーヘルパーの dispose() は throw せず、logger に出す。 | 一部 | 分からない(73744b5) |
| A23 | 差し込んだ logger そのものが例外を投げたとき、どうするか。 | §14: その記録だけを失い、ほかは続ける。ヘルパーは、どの呼び出し箇所でも throw を通さずに処理を続ける(セッションを返す、拒否したソケットを閉じる、返事を送る、後始末を終える)。logger の throw は、どこにも報告しない。 | 黙っている | 分からない(141fd38) |
| A24 | 統合者が Core に付けた ami-voice:* イベントのリスナーが例外を投げたとき、どうするか。 | §14: リスナーの例外は統合者が捕まえるもの。統合者はリスナーの中で catch しなければならず、process.on("uncaughtException") に頼るべきでない。パッケージはリスナーを包まない。Core の状態、ヘルパーのログ、ブラウザへの更新は影響を受けない。 | 黙っている | 分からない(141fd38) |
| A25 | サーバーヘルパーの dispose() の途中で、制御用の送信路の後始末や Core の abort() が例外を投げたとき、どうするか。 | §18: dispose() は throw しない。shell の dispose → Core の abort() の 2 段を、順に必ず実行する。どちらで throw しても logger に出して次の段を実行する(73744b5: セッションの abort が throw したら記録する)。送信路が close したときの shell 自身の dispose の throw も同じように記録し、統合者の close リスナーが動くようにする。 | 一部 | 分からない(141fd38, 73744b5) |

## 外す案(確信が低い)

| 番号 | 状況(問い) | 後から足された決まり | 直す前 | 見つけた経緯 |
|---|---|---|---|---|
| H6 | クライアントは要求内容をどう送るべきか(まとめて溜めてから送るか、少しずつ送るか) | 新しい節で、クライアントは要求内容を少しずつ送りバッファリングを最小にすることを RECOMMENDED とし、Incremental ヘッダーで仲介者に逐次転送を求められると書いた | 黙っている | ほかの部品の変更に合わせた(PR #3462(issue #3442)) |
| H13 | オフセット取得・取り消しの要求に 303/307/308 で応答してよいか | #3472 で 303 を加え、#3571 でオフセット取得・取り消しとも 3xx 全般を SHOULD NOT とした | 一部 | 仕様を読み直した(PR #3472, PR #3571(issue #3530)) |
| H14 | 「いまの要求をすぐ止める」とき、具体的にどうやって止めるか | 新節 Request Cancellation で、HTTP/1.1 は接続を閉じる、HTTP/2 は RST_STREAM、HTTP/3 はストリームを中断する、と止め方を示し、関連箇所から参照した | 一部 | 仕様を読み直した(PR #3475(issue #3220)) |
| H18 | クライアントが追記・作成の最終応答から得たオフセットで追記したとき、サーバーはそれを受け付けなければならないか | 最終応答で伝えたオフセットで追記されたら、間に別の追記や取り消しがない限り、オフセット違いを理由に MUST NOT 拒否する | 一部 | 分からない(PR #3479, PR #3535) |
| H22 | 再開したかどうかで最終応答を返すオリジンが変わってしまうとき、サーバーはどうできるか | アップロードを完了させる要求に、最初の要求先のオリジンへ導く 303 (See Other) で応答してよい(MAY) | 黙っている | 分からない(PR #3518, PR #3571(issue #3494)) |
| A12 | Core が recognizing または loading のときに start が届いたとき、どうするか。 | §10.2 / §18: Core は recognizing / loading の間に来た start を断り、待ち行列には入れない。丁寧な stop() が決着するまでは recognizing のまま。 | 黙っている | 動かして不具合が起きた(67925eb) |
| A26 | 認識結果のテキストやエラーの文字列に、対になっていないサロゲートが含まれているとき、どうするか。 | §8: 確定セグメントの文字列と interim のテキストにある、対になっていないサロゲートを U+FFFD に置き換える。§17: error の文字列も同じようにする。 | 黙っている | ほかの部品の変更に合わせた(566d05b) |

## 外したもの(直す前の仕様に書いてある)

| 番号 | 状況(問い) | 直す前の仕様の言葉 |
|---|---|---|
| H9 | クライアントは、アップロードを始める前に制限を調べておかなければならないか | Limits に「Clients usually discover limits through the `Upload-Limit` header field when the upload resource is created」と「A client can use an `OPTIONS` request to discover support for resumable uploads and potential limits before creating an upload resource.」(任意)がある。Upload Creation の Client Behavior には「The client SHOULD respect any limits ... announced in the `Upload-Limit` header field in interim or final responses.」とある。開始前に調べる必要はなく、途中で告げられた制限を守る、という答えになる。ただし「調べなくてよい」とはっきり言った文はなく、can/usually から読み取る形になる。 |
| H17 | 作成要求が成功した直後に追記するとき、Upload-Offset の値をどの応答から取るか | Example 2 の 2) に「The offset value in the `Upload-Offset` header field is taken from the previous response when creating the upload or appending to it.」とあり、作成応答から取ることがすでに書かれている。ただし Overview は例を「purely illustrative and non-normative」としている。規範の側の Upload Append の Client Behavior「SHOULD be taken from an immediate previous response for retrieving the offset ... or appending representation data」には、作成応答が挙がっていない。 |
| H20 | 作成要求がまだ進行中のうちに、同じアップロードへ追記要求を送ってよいか | Concurrency に「The client MUST NOT perform multiple representation data transfers for the same upload resource in parallel.」とある。同じ節は「while a previous request for creating the upload ... or appending representation data ... is still ongoing ... the resource might still be receiving representation data from an ongoing transfer for the same upload resource ... Since the client is not allowed to perform multiple transfers in parallel」と続き、作成要求も同じアップロードリソースへの転送として、並行禁止の対象にしている。Offset Retrieval にも「The client MUST NOT perform offset retrieval while creation ... or appending ... is in progress」とある。 |
| H24 | 長さの指標が食い違う要求を受けたとき、どのステータスコードで応答するか | IANA Considerations の HTTP Problem Types が inconsistent-upload-length を「Recommended HTTP status code: 400」として登録し、Problem Types の Inconsistent Length の例も「HTTP/1.1 400 Bad Request」になっている。Length には「A server can use the problem type ... inconsistent-upload-length」とある。サーバーの振る舞いとして「400 で SHOULD 応答する」と書いた文はないが、使うステータスコード(400)はここから分かる。 |
| A15 | コマンドがサーバー側で throw したとき、エラーの cause(原因の連鎖)をブラウザへ送るか。 | §17 Error contract「Over the network, only a serializable `{ name, message, stack? }` shape crosses (per `@wc-bindable/remote`); a producer SHOULD redact `stack` on untrusted boundaries.」。ネットワークを越える形に cause は含まれないので、「cause は送らない」が答えになる。足された決まりのうち、stack を MUST で禁じること(元は SHOULD で、信頼できない境界だけ)、伏せ字にして logger に出すこと、RemoteShellProxy の includeStack / includeCause の設定は新しい。 |
