# 確かめてほしい指摘の一覧

2 つの出どころの指摘を混ぜ、順番を無作為にしました。番号 J-nn だけを使ってください。

### J-01 setTime が時刻だけを 0 に戻し、ほかの状態は戻さない
- 場所: src/animation/AnimationMixer.js の 722–733 行目。文書は spec/AnimationMixer.html.md の setTime(「jump to an exact time」)。
- 内容: setTime は mixer.time と action.time を 0 にしてから update します。`_loopCount`、fade と warp の補間(ミキサーの絶対時刻で持っています)、`startAt`、`enabled`、`paused` は戻しません。そのため、回数を決めたループが早く終わります。fade が先に延びます。終わったアクションは戻りません。一時停止中のアクションはフレーム 0 へ飛びます。
- 種類(指摘した側の見立て): バグ / 文書が決めていない

### J-02 parseTrackName の文書の例 `.bone[...]` は使えない(正しくは `.bones[...]`)。`materials` の節は旧い形のまま
- 場所: spec/PropertyBinding.html.md の parseTrackName。実装は PropertyBinding.js の 521–569 行目。
- 内容: 文書の例 `.bone[Armature.DEF_cog].position` は解析はできますが、bind できません。`.materials[1].opacity` は旧い MultiMaterial を前提にしています。今のマテリアル配列では失敗します。動くのは `.material[1]` です。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-03 Loader.withCredentials の文書が XMLHttpRequest を前提にしている
- 場所: spec/Loader.html.md の withCredentials、setWithCredentials。実装は FileLoader.js の 132 行目(`credentials: 'include' : 'same-origin'`)。
- 内容: 文書は XMLHttpRequest.withCredentials として説明しています。実装は fetch の credentials です。false のとき、同じオリジンではクッキーを送ります。また、文書の「ローカルや同じドメインでは効果が無い」という書き方も fetch の挙動とは違います。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-04 LoadingManager のカウンターとコールバックの意味が文書に書かれていない、または文書と違う
- 場所: src/loaders/LoadingManager.js の 86–148 行目。文書は spec/LoadingManager.html.md の onStart、onLoad、onProgress。
- 内容: onStart の文書は「Executes when an item starts loading」です。実際は、読み込みの一区切りの最初の 1 件でしか呼ばれません。itemsLoaded と itemsTotal は初期化されず、区切りをまたいで累積します。onLoad と onProgress は、失敗した項目や中断した項目でも呼ばれます。onLoad の「all items have been loaded」と合いません。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-05 200 と 0 以外の 2xx(201、204、206)が失敗として扱われる
- 場所: src/loaders/FileLoader.js の 146 行目
- 内容: `response.status === 200 || 0` だけを成功としています。`response.ok` を使っていません。そのため、204 の空応答や 206 の部分応答も `HttpError` で `onError` に渡ります。文書はこの判定を書いていません。
- 種類(指摘した側の見立て): 文書が決めていない

### J-06 EventDispatcher で "constructor" などのイベント型が例外になる
- 場所: src/core/EventDispatcher.js の 31–49 行目、58–66 行目、101–126 行目(`this._listeners = {}`)
- 内容: リスナーの表が普通のオブジェクトです。そのため、型が "constructor"、"toString"、"__proto__"、"hasOwnProperty" のとき、`addEventListener` と `hasEventListener` は TypeError になります。リスナーを 1 つでも持つ対象に `dispatchEvent({type:'constructor'})` を送ると、TypeError になります。イベント型が外部のデータから来る場合、1 つの入力で落とせます。
- 種類(指摘した側の見立て): バグ

### J-07 長さ 0 のクリップ(キーが 1 つだけの静止ポーズ)で時刻が NaN になる
- 場所: src/animation/AnimationAction.js の 807–859 行目(`Math.floor( time / duration )`)
- 内容: duration が 0 だと、loopDelta は Infinity、time は NaN、loopCount は Infinity になります。LoopRepeat では、毎フレーム `loopDelta: Infinity` の loop イベントが出ます。回数を決めた場合は、最初のフレームで finished になります。LoopOnce では、すぐに無効になり、ポーズが一度も反映されません。文書には、長さ 0 の扱いが書かれていません。
- 種類(指摘した側の見立て): バグ

### J-08 root が AnimationObjectGroup のミキサーで、uncache 系と名前指定の clipAction が落ちる
- 場所: src/animation/AnimationMixer.js の 443–466 行目(`propBinding.rootNode.uuid`)。Composite には rootNode も path もありません。AnimationClip.js の 214–237 行目(findByName)も関係します。文書は spec/AnimationMixer.html.md の uncache*。AnimationObjectGroup の文書は「キャッシュの制御はグループに対して行う」と書いています。
- 内容: グループを root にした場合、`uncacheAction`、`uncacheClip`、`uncacheRoot` はどれも TypeError になります。途中まで処理した状態で落ちるので、内部の状態も壊れます。`clipAction('name')` も、`animations` を持たないグループでは null を返さず TypeError になります。
- 種類(指摘した側の見立て): バグ

### J-09 resolveURL が URL 変更関数なしでも URL を変える
- 場所: spec/LoadingManager.html.md .resolveURL(「returns the original URL」)、LoadingManager.js(`url.normalize('NFC')`)
- 内容: NFC への正規化で、URL が元の文字列と変わります。サーバーのファイル名が NFD の場合は、ファイルが見つからないことがあります。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-10 onLoad の例外で、ほかの待ち手が呼ばれず、成功した読み込みが失敗として数えられる
- 場所: src/loaders/FileLoader.js の 273–316 行目(then での onLoad ループ、catch の `callbacks === undefined` 分岐で `itemError` を呼んで `throw err`)
- 内容: ある利用者の `onLoad` が例外を投げると、同じ要求を待つ後ろの利用者には `onLoad` も `onError` も来ません。マネージャーには `onError(url)` が通知されます。データは取得済みでキャッシュ済みにもかかわらずです。最後に例外を投げ直すので、処理されない reject になります(Node では止まります)。
- 種類(指摘した側の見立て): バグ

### J-11 Cache 命中の配送が abort で止まらない
- 場所: FileLoader.js(Cache 命中のときの setTimeout)、spec/LoadingManager.html.md .abort
- 内容: loader.abort() や manager.abort() の後でも onLoad が呼ばれます。
- 種類(指摘した側の見立て): 文書が決めていない

### J-12 時刻と timeScale が NaN になると戻らない(warp と halt の 0 除算、setDuration(0)、update(NaN)、長さ 0 の clip)
- 場所: AnimationAction.js warp(`startTimeScale / timeScale`)、setDuration、_updateTime、AnimationMixer.update
- 内容: timeScale が 0 の action に warp や halt を呼ぶ、setDuration(0)、update(NaN) や update(Infinity)、長さ 0 の clip を LoopRepeat で再生する、のどれでも time が NaN になり、その後も NaN のままで、黙って違う姿勢になります。
- 種類(指摘した側の見立て): バグ

### J-13 enabled=false の直後の getEffectiveWeight が 0 にならない
- 場所: spec/AnimationAction.html.md .setEffectiveWeight(「effective weight of zero when the action is disabled」)、AnimationAction.js getEffectiveWeight
- 内容: 次の update までは古い値(1)を返します。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-14 Request の作成で例外が出ると、その URL が永久に読み込めなくなる。load() が同期に例外を投げる
- 場所: src/loaders/FileLoader.js の 121–136 行目(`loading[url]` を登録した後に `new Request` / `new Headers`)。文書は spec/FileLoader.html.md の load と spec/Loader.html.md の setCache。
- 内容: ヘッダーの値に改行が入っている、`setCache('bogus')` のように許されない値、解釈できない URL(`setPath` を付けた data URI や、Node での相対 URL)のどれかがあると、`new Request` か `new Headers` が同期に例外を投げます。このとき `loading[url]` は登録されたまま消えません。以後、同じ URL の load は、正しい設定のローダーからでも、その配列に積まれるだけで終わりません。`onError` も呼ばれず、`load()` が同期に例外を投げます。文書の「onError: Executed when errors occur」と合いません。
- 種類(指摘した側の見立て): バグ

### J-15 itemStart、itemEnd、itemError の数がずれると、manager.onLoad が永久に来ない
- 場所: LoadingManager.js(itemsLoaded === itemsTotal の判定)。spec の .itemError には、itemEnd も呼ぶ必要があると書いていない。
- 内容: 開始していない項目で itemEnd を呼ぶ、または失敗した項目で itemError だけを呼ぶ(文書どおりの自作ローダーの書き方)と、数が二度とそろわなくなります。後の項目が終わっても onLoad は来ず、onStart も止まります。
- 種類(指摘した側の見立て): 文書が決めていない

### J-16 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-17 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-18 timeScale が 0 の warp や halt、setDuration(0)、update(undefined) で時刻が NaN になり、戻らない
- 場所: src/animation/AnimationAction.js の 459–499 行目(`values = start / timeScale`)と 430–436 行目。AnimationMixer.js の 676–711 行目。
- 内容: 文書は「timeScale を 0 にすると一時停止」と書いています。ところが、その状態で `warp` や `halt` を呼ぶと、0/0 で NaN になります。action.time と timeScale は NaN のまま戻りません(位置は最後のキーへ飛びます)。`setDuration(0)` も NaN になります。`update(undefined)` は mixer.time を NaN にし、以後のすべてを壊します。入力の確認がありません。
- 種類(指摘した側の見立て): バグ

### J-19 値のサイズが合わないトラックで、バッファーの隣の領域の値が書き込まれる
- 場所: src/animation/PropertyMixer.js(buffer は valueSize×5 で、`fromArray(buffer, offset)`)、PropertyBinding.js の 450–468 行目。KeyframeTrack.validate(912–986 行目)も関係します。
- 内容: `.position` へのトラックの値が 2 成分だと、`Vector3.fromArray` は 3 つ目(z)を隣の累積領域から読みます。そのため z には、前のフレームの累積値などが交互に入ります。`stop()` で元の状態にも戻りません(7 だった z が 0 になります)。`validate()` は true を返し、空の values も valid とします。
- 種類(指摘した側の見立て): バグ

### J-20 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-21 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-22 'finished' のリスナーから action を止めたり外したりすると、update が壊れる
- 場所: AnimationMixer.js update(稼働中の action の配列を回すループ)、_deactivateAction、uncacheAction
- 内容: 'finished' のリスナーで stop() を呼ぶと、稼働中の配列が入れ替わり、ほかの action のその回の更新が飛ばされます。文書(uncacheAction)の指示どおり stop の後に uncacheAction を呼ぶと、update が TypeError で途中で止まります。
- 種類(指摘した側の見立て): バグ

### J-23 fadeOut は終わるとアクションを無効にする。各種 set が fade や warp を止める。どちらも文書に無い
- 場所: src/animation/AnimationAction.js の 653–662 行目、277–286 行目、404–451 行目。文書は spec/AnimationAction.html.md の fadeOut、setEffectiveWeight、setEffectiveTimeScale、setDuration、syncWith。
- 内容: fadeOut が終わると `enabled = false` になります。その後に `fadeIn` と `play` を呼んでも効かず、reset が必要です。setEffectiveWeight は fade を止め、setEffectiveTimeScale、setDuration、syncWith は warp を止めます。stop が time と fade を初期化することも、文書にありません。
- 種類(指摘した側の見立て): 文書が決めていない

### J-24 blendMode を変えた clipAction で、同じ action が返らず、action が増え続ける
- 場所: spec/AnimationMixer.html.md .clipAction(「always returns the same action」)、AnimationMixer.js clipAction と _addInactiveAction
- 内容: 同じ clip と root でも blendMode が違えば新しい action を作り、actionByRoot を上書きします。そのため、元の blendMode で呼び直しても元の action は返りません。交互に呼ぶと action が際限なく増えます。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-25 onProgress の例外や ProgressEvent が無い環境で、読み込みが止まり、Promise の reject が処理されない
- 場所: src/loaders/FileLoader.js の 183–213 行目(readData 内の `new ProgressEvent` と `callback.onProgress`)
- 内容: `reader.read().then(...)` の中で起きた例外は捕まえられていません。そのためストリームは閉じも失敗もしません。`onLoad`、`onError`、マネージャーの完了のどれも来ないまま、`loading[url]` が残ります。同じ URL への以後の要求も永久に待ちます。例外は処理されない Promise の reject になります。Node(既定の設定)ではプロセスが止まります。Node 22 には `ProgressEvent` がありません。そのため、本体のある応答はすべて `ReferenceError` になり、プロセスが止まります。文書は「Fetch API で読む」と書くだけで、動く環境の条件を書いていません。
- 種類(指摘した側の見立て): バグ

### J-26 URL が "constructor"、"toString"、"__proto__" だと FileLoader.load が TypeError で落ちる
- 場所: src/loaders/FileLoader.js の 106 行目(`const loading = {}` に `loading[url] !== undefined`)
- 内容: `loading` は普通のオブジェクトです。そのため、ファイル名が `Object.prototype` のプロパティ名と同じだと、`push` が無いと言って落ちます(path が空で、相対 URL の場合)。
- 種類(指摘した側の見立て): バグ

### J-27 setPath が絶対 URL と data URI にもそのまま前に付く
- 場所: src/loaders/FileLoader.js の 82 行目。文書は spec/Loader.html.md の setPath と spec/FileLoader.html.md の load(「data URI も可」)。
- 内容: `url = this.path + url` を無条件に行います。そのため、path を設定すると data URI も絶対 URL も壊れます。Node では (別の指摘) の永久待ちにもつながります。
- 種類(指摘した側の見立て): 文書が決めていない

### J-28 responseType 'document' は mimeType を設定しないと読めない
- 場所: spec/FileLoader.html.md .mimeType(既定値の記載なし)と .responseType。FileLoader.js(`parser.parseFromString(text, mimeType)`、mimeType の既定は '')。
- 内容: mimeType を設定しないと '' を DOMParser に渡すので、ブラウザーでは失敗して onError になるはずです。文書は、document の場合に mimeType が必要とは書いていません。
- 種類(指摘した側の見立て): 文書が決めていない

### J-29 AnimationClip.parse の fps がトラックにだけ効き、duration には効かない。入力の JSON も書き換える
- 場所: src/animation/AnimationClip.js の 94–113 行目と 454–500 行目
- 内容: `json.fps` はトラックの時刻だけを割ります。`json.duration` はそのまま使います。そのため、duration 30 に対して最後のキーが 1 秒になります。`keys` 形式のトラックでは、渡した JSON に `times` と `values` を書き足します。文書の parse の節は、どちらも書いていません。toJSON は fps を書き出しません。
- 種類(指摘した側の見立て): バグ / 文書が決めていない

### J-30 利用者のコールバックの例外で、完了の通知や manager が壊れる
- 場所: FileLoader.js の then と catch、Cache 命中の setTimeout、進捗の readData。AnimationLoader.js の load。
- 内容: onLoad が例外を投げると、onError は呼ばれず、未処理の reject になります。合流した後続の onLoad と onError はどちらも呼ばれず、成功した項目について manager.onError が呼ばれます。Cache 命中の経路で onLoad が例外を投げると、itemEnd が飛ばされ、manager.onLoad は二度と来ません。onProgress が例外を投げると、読み込みが終わらず、manager も止まります。onError が例外を投げると、未処理の reject になります。AnimationLoader では、onLoad の例外の後に onError も呼ばれ、2 つとも呼ばれることになります。
- 種類(指摘した側の見立て): 文書が決めていない

### J-31 Cache の辞書が普通のオブジェクトで、文書と合わない点がある
- 場所: src/loaders/Cache.js の 24–58 行目。文書は spec/Cache.html.md。
- 内容: `get('constructor')` や `get('toString')` は関数を返します。文書の「存在しなければ undefined」と合いません。`add('__proto__', obj)` は `files` のプロトタイプを差し替えます。その後は、無いキーへの `get` も obj の値を返します。無効なとき(`enabled = false`)は、`files` に値があっても `get` は undefined を返します。このことは文書にありません。文書は「FileLoader が内部で使う」としか書いていません。実際は ImageLoader と ImageBitmapLoader も使っています。FileLoader などは `file:` のような接頭辞を付けるので、影響は直接 API を呼ぶ場合に限られます。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-32 addHandler の regex の型が string と書かれているが、文字列は使えない
- 場所: spec/LoadingManager.html.md .addHandler と .removeHandler(`regex : string`、例は RegExp)。LoadingManager.js getHandler(`regex.test`)。
- 内容: 型の記載どおりに文字列を登録すると、そのファイルだけでなく、どのファイルの getHandler も TypeError になります。
- 種類(指摘した側の見立て): 文書どうしの矛盾(同じページの中の型と例)

### J-33 KeyframeTrack.trim と optimize が Bezier の接線を合わせない
- 場所: src/animation/KeyframeTrack.js の 864–904 行目(trim)と 994–1105 行目(optimize)。AnimationClip.trim と optimize も同じです。
- 内容: キーを削っても、`settings.inTangents` と `outTangents` をそのままにします。BezierInterpolant は接線をキーの番号で引くので、別のキーの接線が使われ、値が変わります。文書の trim は「区間内の値を変えない」と書いています。
- 種類(指摘した側の見立て): バグ

### J-34 finished リスナーの中で stop() すると、同じフレームの別のアクションが更新されない
- 場所: src/animation/AnimationMixer.js の 680–696 行目(`nActions` を先に取り、`_actions[i]` を順に回す)と 397–418 行目(`_takeBackAction` が配列を入れ替える)
- 内容: update のループの途中で、イベントのリスナーがアクションを止めると、配列の入れ替えで後ろのアクションが飛ばされます。そのフレームの更新がまるごと抜け、以後ずっと時刻がずれます。finished で次のアクションへ切り替えるのはよくある使い方です。
- 種類(指摘した側の見立て): バグ

### J-35 resolveURL が NFC 正規化をするのに、文書は「そのまま返す」と書いている
- 場所: src/loaders/LoadingManager.js の 157–172 行目。文書は spec/LoadingManager.html.md の resolveURL と setURLModifier の例。
- 内容: 文書は「If no URL modifier is set, returns the original URL」と書いています。実際は `normalize('NFC')` をかけた文字列が返ります。URL 修飾関数にも正規化後の URL が渡ります。そのため、文書の例 `blobs[url]` は、NFD のキー(macOS のファイル名など)では見つからなくなります。文字列以外(URL オブジェクト)を渡すと例外になります。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-36 uncacheRoot が使用中のバインディングを外し、ミキサーが壊れる
- 場所: src/animation/AnimationMixer.js の 801–835 行目(`bindingByName` の残りを、無条件に `_removeInactiveBinding`)
- 内容: `actionByRoot` から外れたアクションが再生中のままだと( の状況)、`uncacheRoot` は使用中の PropertyMixer を「使っていない」側から取り除きます。その結果、内部の配列が壊れ、以後の `update` と `stop` は TypeError になります。
- 種類(指摘した側の見立て): バグ

### J-37 Cache.files がただのオブジェクトで、プロトタイプのキーを通す
- 場所: src/loaders/Cache.js(`files: {}`)。spec/Cache.html.md .get(「If the key does not exist `undefined` is returned」)。
- 内容: `get('constructor')` や `get('toString')` が関数を返し、文書と違います。`add('__proto__', obj)` で files のプロトタイプが差し替わり、まだ読んでいない URL に対しても、差し込んだ値を FileLoader が返します。FileLoader 自身はキーに `file:` を付けるので、URL からこのキーには届きません。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-38 中断の範囲がおかしい(他人の中断が効き、自分の中断は効かない)。LoadingManager.abort の説明も不正確
- 場所: src/loaders/FileLoader.js の 135 行目、357–364 行目、86–102 行目。src/loaders/LoadingManager.js の 292–300 行目。文書は spec/FileLoader.html.md の abort と spec/LoadingManager.html.md の abort。
- 内容: まとめた要求のシグナルは、最初のローダーのものしか持ちません。そのため、最初のローダーの `abort()` で、合流した別のローダーの読み込みも中断されます。合流した側の `abort()` は効きません。キャッシュに当たった読み込みは中断できません。`LoadingManager.abort` の文書には「loaders implement Loader#abort が必要」とあります。実際はローダーの `abort()` を呼ばず、シグナルで中断しています。中断した後も、マネージャーの `onProgress` と `onLoad`(「すべて読み込んだ」)は呼ばれます。
- 種類(指摘した側の見立て): バグ / 文書と実装の違い

### J-39 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-40 repetitions = 0 が 1 と同じ動きになる。回数の数え方が決まっていない
- 場所: src/animation/AnimationAction.js の 785–818 行目。文書は spec/AnimationAction.html.md の repetitions と setLoop。
- 内容: `setLoop(LoopRepeat, 0)` でも 1 周は再生してから finished になります。0 回とは何か、PingPong で 1 往復を何回と数えるか、が文書に定義されていません。
- 種類(指摘した側の見立て): 文書が決めていない

### J-41 LoadingManager のハンドラー登録が壊れやすい。文書の型も違う
- 場所: src/loaders/LoadingManager.js の 230–283 行目。文書は spec/LoadingManager.html.md の addHandler、removeHandler(`regex : string`)。
- 内容: 文書は引数の型を string としています。実際に文字列を渡すと、`getHandler` が `regex.test is not a function` で落ちます。`lastIndex` を戻すのは global フラグ(g)の場合だけです。sticky(y)の正規表現では、呼ぶたびに結果が変わります。`removeHandler` は、正規表現とローダーが交互に並ぶ配列に `indexOf` を使います。そのため、ローダーを渡すと組がずれ、別の正規表現が別のローダーに結び付きます。同じ形でも別のインスタンスの正規表現では、削除できません。
- 種類(指摘した側の見立て): 文書と実装の違い / バグ

### J-42 shift と scale が、共有している時刻の配列をそのまま書き換える
- 場所: src/animation/KeyframeTrack.js の 550 行目、798–852 行目。AnimationUtils.js の 12–14 行目(convertArray は、型が同じなら複製しない)。
- 内容: 型付き配列を渡すと、トラックはそれを複製せずに持ちます。そのため、`shift` と `scale` は、呼び出し側の配列や、同じ配列を使うほかのトラックまで動かします。GLTFLoader は、同じ入力アクセサーの配列を複数のトラックで共有しています。optimize のコメントには「共有されうるので上書きは危険」とあります。文書は shift と scale のこの副作用を書いていません。
- 種類(指摘した側の見立て): バグ / 文書が決めていない

### J-43 名前による clipAction と existingAction が root.animations しか探さない
- 場所: src/animation/AnimationMixer.js の 562–604 行目と 625–645 行目。文書は spec/AnimationMixer.html.md の clip(「or alternatively the name」)。
- 内容: クリップのオブジェクトで作ったアクションがあっても、そのクリップが root.animations に無ければ、名前では null が返ります。598–599 行目の `clipObject = prototypeAction._clip` には到達しません(名前はキーとして一致しないため)。`uncacheClip('name')` は何もしません。`findByName` は、配列でも animations を持つ対象でもないものを渡すと、null ではなく例外になります。
- 種類(指摘した側の見立て): 文書が決めていない

### J-44 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-45 dispatchEvent の振る舞いが文書に無く、直感にも反する
- 場所: src/core/EventDispatcher.js の 101–126 行目。文書は spec/EventDispatcher.html.md の dispatchEvent。
- 内容: 配信の途中で外したリスナーも、そのまま呼ばれます。コードのコメントは「外された場合に備えた複製」と言っていますが、結果は逆です。リスナーが例外を投げると、`event.target` が残ったままになり、後ろのリスナーは呼ばれません。同じイベントオブジェクトを内側で別の対象に送り直すと、外側の残りのリスナーには `target === null` が渡ります。凍結したイベントは例外になります。`target` を設定し、終わると null に戻すこと自体が、文書にありません。
- 種類(指摘した側の見立て): 文書が決めていない

### J-46 進み具合のイベントの total が誤る
- 場所: src/loaders/FileLoader.js の 170–172 行目
- 内容: total には Content-Length(圧縮後の長さ)を使っています。一方 loaded は、展開後のバイト数を数えています。そのため loaded が total を大きく超えます。`X-File-Size` が数値でないと、total は NaN になり、lengthComputable は true になります。
- 種類(指摘した側の見立て): バグ

### J-47 LoadingManager.onStart が項目ごとではなく、一連の読み込みに 1 回だけ呼ばれる
- 場所: spec/LoadingManager.html.md .onStart(「Executes when an item starts loading」)、LoadingManager.js itemStart(isLoading の判定)
- 内容: 文書は項目ごとに呼ばれると読めますが、実装は読み込みが進んでいない状態から始まるときだけ呼びます。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-48 KeyframeTrack の TimeBufferType と ValueBufferType の既定値が文書で誤っている
- 場所: spec/KeyframeTrack.html.md の Properties。実装は KeyframeTrack.js の 1176 行目と 1184 行目。
- 内容: 文書は「Default is `Float32Array.constructor`」としています(これは Function です)。実装は `Float32Array` です。また、`.values : Float32Array` とありますが、Boolean と String のトラックでは Array です。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-49 Request の作成で同期の例外が出ると、その URL が永久に詰まる
- 場所: src/loaders/FileLoader.js(`loading[url]` を登録した後に `new Request` を呼ぶ)
- 内容: setCache の綴り誤り、setRequestHeader(null)、不正なヘッダー名、相対 URL(ブラウザーの外)などで new Request が同期の例外を投げます。そのとき `loading[url]` が残るので、正しく設定した別のローダーからの同じ URL の読み込みも、onLoad、onError、Promise のどれも決まりません。要求もサーバーに出ません。
- 種類(指摘した側の見立て): バグ

### J-50 Boolean と String のトラックが Bezier の補間を受け付ける
- 場所: src/animation/tracks/BooleanKeyframeTrack.js、StringKeyframeTrack.js(Linear と Smooth だけを undefined にしている)
- 内容: Linear と Smooth は「unsupported」として拒みますが、Bezier は受け付けます。Bezier の補間を評価すると、真偽値は 0.5、文字列は NaN(null)になります。JSON の interpolation から入ってしまいます。
- 種類(指摘した側の見立て): バグ

### J-51 blendMode が違う clipAction で毎回新しいアクションができ、古いものは管理から外れる
- 場所: src/animation/AnimationMixer.js の 583–614 行目と 341–344 行目。文書は spec/AnimationMixer.html.md の clipAction(「同じクリップと root では常に同じアクションを返す」)。
- 内容: blendMode を交互に変えて呼ぶと、そのたびに新しいアクションができ、`actionByRoot` が上書きされます。アクションは際限なく増えます。上書きされた古いアクションは、`existingAction` でも `uncacheAction` でも扱えなくなります。`_removeInactiveAction` は、`actionByRoot[rootUuid]` が別のアクションを指していても、構わず消します。文書の「常に同じアクション」とも合いません。
- 種類(指摘した側の見立て): バグ / 文書と実装の違い

### J-52 onError を省くとエラーが黙って消える
- 場所: FileLoader.js の catch(`if (callback.onError)` だけ)。manager.onError には url しか渡らない。
- 内容: FileLoader で onError を省くと、エラーの中身はどこにも出ません。DefaultLoadingManager には onError がないので、何も起きません。AnimationLoader はコンソールに出すので、ローダーごとに扱いが違います。
- 種類(指摘した側の見立て): 文書が決めていない

### J-53 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-54 warp=true の crossFade の後に重ねた warp が、古い timeScale で終わる
- 場所: AnimationAction.js crossFadeFrom(_restoreTimeScale を設定)、warp(消さない)、_updateTimeScale(終わりに _restoreTimeScale を使う)
- 内容: 利用者が crossFade の途中で warp(1,3,…) を呼ぶと、そのワープの終わりに timeScale が crossFade の前の値に戻されます。
- 種類(指摘した側の見立て): バグ

### J-55 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-56 同じプロパティを別の書き方のトラック名で指すと、混ぜ合わせ(ブレンド)が効かない
- 場所: src/animation/AnimationMixer.js の 59–127 行目(バインディングをトラック名の文字列で区別している)
- 内容: `.position[x]` と `Obj.position[x]` は同じプロパティを指します。ところが、別々の PropertyMixer になり、最後に適用したほうが勝ちます。重み 0.5 ずつで 15 になるはずが、10 になりました。文書には、トラック名を同じ文字列に揃える必要があることが書かれていません。
- 種類(指摘した側の見立て): 文書が決めていない

### J-57 フェード中に無効にし、後で有効に戻すと、すぐに無効へ戻る
- 場所: spec/AnimationAction.html.md .enabled(「When the action is re-enabled, the animation continues」)、_updateWeight
- 内容: 無効の間もフェードの時間は mixer の時刻で進みます。有効に戻した最初の update でフェードの終わりが判定され、enabled が false に戻されます。
- 種類(指摘した側の見立て): 文書と実装の違い

### J-58 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### J-59 fade と warp の補間の時刻を Float32 で持つため、ミキサーの時刻が長くなると精度が落ちる
- 場所: src/animation/AnimationMixer.js の 515–517 行目(`new Float32Array( 2 )`)、AnimationAction.js の 931–937 行目
- 内容: ミキサーの絶対時刻を Float32 に入れています。そのため、時刻が大きくなると fade と warp が狂います。約 35 日では fade の始まりがずれ、約 347 日では fade の始めと終わりが同じ値になり、fade が起きなくなります。
- 種類(指摘した側の見立て): バグ
