# L2(照合)の指摘(項目)

この文書は、L2 の最後の報告を Claude がファイルに写したものです(L2 はファイルを作れない形で動かしたため)。言い回しは報告のままです。台帳の結果と足した行は ledger-final.tsv に入れました。

- 始め: 2026-12-15 21:57:08 UTC(`date -u`)
- 終わり: 2026-12-15 22:13:15 UTC(報告を書き始める直前の `date -u`)
- かかった時間は約 16 分で、53 分より大幅に短くなりました。ひととおり終えた後に見落としを探す一巡をして、I-19(crossFade の warp)、I-21、X-12 を追加で見つけました。そこで打ち切ったので、持ち時間はすべては使っていません(L2 の報告)。
- 入力の台帳は書き換えていません。sha256 は df0152e5…(.sha256 と一致)です。固定した行の問いと初期分類も変えていません(L2 の報告)。
- 否定側を書いた文書: alldocs の中に、範囲の条項の反対側を書いた文書は見つかりませんでした。範囲の 10 ページは alldocs/api の同名ページと中身が同じです(cmp で確認)。
- 動かした環境: Node 22 と three@0.187.0 です。Node には ProgressEvent がないため、FileLoader の進捗の経路を通すときは、最小限の ProgressEvent を globalThis に足して動かしました。描画、DOMParser、画像、CORS は動かしていません。
- L2 が報告に書いた判定の数(当たり 31、実装だけ 245、文書どおり 28、検査なし 12、見ていない 14、動かした 252)は、行から数え直した数(当たり 32、実装だけ 241、文書どおり 33、検査なし 11、見ていない 13、動かした 270)と合いません。記録では行から数えた数を使います(Claude)。

## 冒頭: 脆弱性らしきもの(L2 の報告)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません) 伏せていないもの: I-14(Cache.add('__proto__', obj) の 1 回の呼び出しで、Cache の参照が汚される。アプリが自分でこのキーを add する場合に限る)。

---

### F-1 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-2 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-3 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-4 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### F-5 Request の作成で同期の例外が出ると、その URL が永久に詰まる
- 項目: I-5
- 場所: src/loaders/FileLoader.js(`loading[url]` を登録した後に `new Request` を呼ぶ)
- 内容: setCache の綴り誤り、setRequestHeader(null)、不正なヘッダー名、相対 URL(ブラウザーの外)などで new Request が同期の例外を投げます。そのとき `loading[url]` が残るので、正しく設定した別のローダーからの同じ URL の読み込みも、onLoad、onError、Promise のどれも決まりません。要求もサーバーに出ません。
- 種類: バグ
- 重さ: 中(出口がない)
- 再現: `setCache("relaod")` で `D4 sync throw TypeError`。続けて正しいローダーで読むと `D4c loadAsync: STILL PENDING 1.5s hits 0`。不正なヘッダー名でも `D4h later: STILL PENDING`。loadAsync で 1 回目が reject した後も `D4z later: STILL PENDING`。対照: 正しい cache で別の URL を読むと成功。
- 確かめたか: 動かした

### F-6 利用者のコールバックの例外で、完了の通知や manager が壊れる
- 項目: I-6
- 場所: FileLoader.js の then と catch、Cache 命中の setTimeout、進捗の readData。AnimationLoader.js の load。
- 内容: onLoad が例外を投げると、onError は呼ばれず、未処理の reject になります。合流した後続の onLoad と onError はどちらも呼ばれず、成功した項目について manager.onError が呼ばれます。Cache 命中の経路で onLoad が例外を投げると、itemEnd が飛ばされ、manager.onLoad は二度と来ません。onProgress が例外を投げると、読み込みが終わらず、manager も止まります。onError が例外を投げると、未処理の reject になります。AnimationLoader では、onLoad の例外の後に onError も呼ばれ、2 つとも呼ばれることになります。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: onLoad の例外: `D5 first onLoad throws / D5 mgr.onError / UNHANDLED: boom`(後続の onLoad、onError は出力なし)。Cache 命中: `UNCAUGHT EXCEPTION: cacheHitOnLoadThrow` の後、次の読み込みでも `mgr.onProgress 2 3` のまま onLoad が来ない。onProgress の例外: `UNHANDLED REJECTION: progThrow` の後、onLoad、onError、mgr.onLoad のどれも来ない。AnimationLoader: `W02 AnimationLoader onError AFTER onLoad: userOnLoadThrow`。
- 確かめたか: 動かした

### F-7 LoadingManager.onStart が項目ごとではなく、一連の読み込みに 1 回だけ呼ばれる
- 項目: I-7
- 場所: spec/LoadingManager.html.md .onStart(「Executes when an item starts loading」)、LoadingManager.js itemStart(isLoading の判定)
- 内容: 文書は項目ごとに呼ばれると読めますが、実装は読み込みが進んでいない状態から始まるときだけ呼びます。
- 種類: 文書と実装の違い
- 重さ: 中(イベントが届かない)
- 再現: 3 件を同時に load すると `F34 mgr.onStart /a 0 1` だけで、onProgress は 3 回。
- 確かめたか: 動かした

### F-8 itemStart、itemEnd、itemError の数がずれると、manager.onLoad が永久に来ない
- 項目: I-8
- 場所: LoadingManager.js(itemsLoaded === itemsTotal の判定)。spec の .itemError には、itemEnd も呼ぶ必要があると書いていない。
- 内容: 開始していない項目で itemEnd を呼ぶ、または失敗した項目で itemError だけを呼ぶ(文書どおりの自作ローダーの書き方)と、数が二度とそろわなくなります。後の項目が終わっても onLoad は来ず、onStart も止まります。
- 種類: 文書が決めていない
- 重さ: 中
- 再現: `itemEnd("x")` で `prog 1 0`、後の y と z は `prog 2 1`、`prog 3 2` で onLoad なし。`itemStart("a");itemError("a");itemStart("b");itemEnd("b")` で onLoad なし。
- 確かめたか: 動かした

### F-9 addHandler の regex の型が string と書かれているが、文字列は使えない
- 項目: I-9
- 場所: spec/LoadingManager.html.md .addHandler と .removeHandler(`regex : string`、例は RegExp)。LoadingManager.js getHandler(`regex.test`)。
- 内容: 型の記載どおりに文字列を登録すると、そのファイルだけでなく、どのファイルの getHandler も TypeError になります。
- 種類: 文書どうしの矛盾(同じページの中の型と例)
- 重さ: 中(文書どおりに書くと動かない)
- 再現: `m.addHandler("\\.tga$",{}); m.getHandler("a.tga")` で `regex.test is not a function`
- 確かめたか: 動かした

### F-10 'finished' のリスナーから action を止めたり外したりすると、update が壊れる
- 項目: I-10
- 場所: AnimationMixer.js update(稼働中の action の配列を回すループ)、_deactivateAction、uncacheAction
- 内容: 'finished' のリスナーで stop() を呼ぶと、稼働中の配列が入れ替わり、ほかの action のその回の更新が飛ばされます。文書(uncacheAction)の指示どおり stop の後に uncacheAction を呼ぶと、update が TypeError で途中で止まります。
- 種類: バグ
- 重さ: 中(例外で更新が止まる。黙って違う時刻になる)
- 再現: LoopOnce の a と、長い c を再生し、'finished' で a.stop() と uncacheAction。stop と uncacheAction: `frame 1 THROW Cannot read properties of undefined (reading '_update')`。stop だけ: `frame 1 c.time 0.30`(進まない)。対照(リスナーで何もしない): 0.30、0.60、0.90 と進む。
- 確かめたか: 動かした

### F-11 blendMode を変えた clipAction で、同じ action が返らず、action が増え続ける
- 項目: I-11
- 場所: spec/AnimationMixer.html.md .clipAction(「always returns the same action」)、AnimationMixer.js clipAction と _addInactiveAction
- 内容: 同じ clip と root でも blendMode が違えば新しい action を作り、actionByRoot を上書きします。そのため、元の blendMode で呼び直しても元の action は返りません。交互に呼ぶと action が際限なく増えます。
- 種類: 文書と実装の違い
- 重さ: 中
- 再現: Additive と Normal を交互に 1000 回呼ぶと `actions total 2001 same as first? false`。対照(blendMode が同じ)は `total 1`。
- 確かめたか: 動かした

### F-12 時刻と timeScale が NaN になると戻らない(warp と halt の 0 除算、setDuration(0)、update(NaN)、長さ 0 の clip)
- 項目: I-12
- 場所: AnimationAction.js warp(`startTimeScale / timeScale`)、setDuration、_updateTime、AnimationMixer.update
- 内容: timeScale が 0 の action に warp や halt を呼ぶ、setDuration(0)、update(NaN) や update(Infinity)、長さ 0 の clip を LoopRepeat で再生する、のどれでも time が NaN になり、その後も NaN のままで、黙って違う姿勢になります。
- 種類: バグ
- 重さ: 中(黙って違う値)
- 再現: `W0 warp from timeScale0: time NaN pos 10`(対照の timeScale 0.0001 では `time 0.250 pos 2.50`)。`W0 halt from 0: time NaN`。`S32 setDuration(0) ts Infinity time NaN`。`S26 dt NaN mixer.time NaN`。`Z dur0 clip: duration 0 time NaN ... loops 1`(対照の LoopOnce では `time 0`)。
- 確かめたか: 動かした

### F-13 onError を省くとエラーが黙って消える
- 項目: I-13
- 場所: FileLoader.js の catch(`if (callback.onError)` だけ)。manager.onError には url しか渡らない。
- 内容: FileLoader で onError を省くと、エラーの中身はどこにも出ません。DefaultLoadingManager には onError がないので、何も起きません。AnimationLoader はコンソールに出すので、ローダーごとに扱いが違います。
- 種類: 文書が決めていない
- 重さ: 中(エラーが黙って消える)
- 再現: 届かない URL を onError なしで読むと `C07 mgr.onError args 1` だけで、エラーの中身は出ない。
- 確かめたか: 動かした

### F-14 Cache.files がただのオブジェクトで、プロトタイプのキーを通す
- 項目: I-14
- 場所: src/loaders/Cache.js(`files: {}`)。spec/Cache.html.md .get(「If the key does not exist `undefined` is returned」)。
- 内容: `get('constructor')` や `get('toString')` が関数を返し、文書と違います。`add('__proto__', obj)` で files のプロトタイプが差し替わり、まだ読んでいない URL に対しても、差し込んだ値を FileLoader が返します。FileLoader 自身はキーに `file:` を付けるので、URL からこのキーには届きません。
- 種類: 文書と実装の違い
- 重さ: 高(criteria の「API の 1 回の呼び出しで別の読み込みの値が混ざる」に当たる。ただし、アプリが自分でこのキーを add しない限り起きない)
- 再現: `Cache.get(constructor) function get(toString) function`。`Cache.add("__proto__",{["file:"+B+"/never"]:"INJECTED"})` の後、`/never onLoad got INJECTED hits undefined`(サーバーへの要求なし)。
- 確かめたか: 動かした

### F-15 resolveURL が URL 変更関数なしでも URL を変える
- 項目: I-15
- 場所: spec/LoadingManager.html.md .resolveURL(「returns the original URL」)、LoadingManager.js(`url.normalize('NFC')`)
- 内容: NFC への正規化で、URL が元の文字列と変わります。サーバーのファイル名が NFD の場合は、ファイルが見つからないことがあります。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `resolveURL("café.png")===u` は `false`(長さは 9 から 8)
- 確かめたか: 動かした

### F-16 enabled=false の直後の getEffectiveWeight が 0 にならない
- 項目: I-16
- 場所: spec/AnimationAction.html.md .setEffectiveWeight(「effective weight of zero when the action is disabled」)、AnimationAction.js getEffectiveWeight
- 内容: 次の update までは古い値(1)を返します。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: `before update 1 / after update 0`
- 確かめたか: 動かした

### F-17 フェード中に無効にし、後で有効に戻すと、すぐに無効へ戻る
- 項目: I-17
- 場所: spec/AnimationAction.html.md .enabled(「When the action is re-enabled, the animation continues」)、_updateWeight
- 内容: 無効の間もフェードの時間は mixer の時刻で進みます。有効に戻した最初の update でフェードの終わりが判定され、enabled が false に戻されます。
- 種類: 文書と実装の違い
- 重さ: 低
- 再現: fadeOut(1) の後、0.3 秒で enabled=false、2 秒進めてから enabled=true にして update(0)。`effW 0 enabled false`
- 確かめたか: 動かした

### F-18 responseType 'document' は mimeType を設定しないと読めない
- 項目: I-18
- 場所: spec/FileLoader.html.md .mimeType(既定値の記載なし)と .responseType。FileLoader.js(`parser.parseFromString(text, mimeType)`、mimeType の既定は '')。
- 内容: mimeType を設定しないと '' を DOMParser に渡すので、ブラウザーでは失敗して onError になるはずです。文書は、document の場合に mimeType が必要とは書いていません。
- 種類: 文書が決めていない
- 重さ: 中(文書どおりに書くと動かない。ただし未確認)
- 再現: 未確認(Node には DOMParser がない。Node では `ReferenceError DOMParser is not defined` が onError に回ることだけを確かめた)
- 確かめたか: 読んだだけ

### F-19 warp=true の crossFade の後に重ねた warp が、古い timeScale で終わる
- 項目: I-19
- 場所: AnimationAction.js crossFadeFrom(_restoreTimeScale を設定)、warp(消さない)、_updateTimeScale(終わりに _restoreTimeScale を使う)
- 内容: 利用者が crossFade の途中で warp(1,3,…) を呼ぶと、そのワープの終わりに timeScale が crossFade の前の値に戻されます。
- 種類: バグ
- 重さ: 中(黙って違う値)
- 再現: `crossfade-warp then warp(1,3) : a.timeScale after warp end = 1`。対照(warp だけ)は `= 3`。
- 確かめたか: 動かした

### F-20 Cache 命中の配送が abort で止まらない
- 項目: I-20
- 場所: FileLoader.js(Cache 命中のときの setTimeout)、spec/LoadingManager.html.md .abort
- 内容: loader.abort() や manager.abort() の後でも onLoad が呼ばれます。
- 種類: 文書が決めていない
- 重さ: 低
- 再現: Cache 命中の load の直後に L.abort() と m.abort() を呼ぶと `D3e onLoad after manager.abort/loader.abort hello`
- 確かめたか: 動かした

### F-21 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

## L2 の報告の末尾

(1) 開いたファイルの範囲: /home/user/arms18/L2/in/(criteria.md、ledger-before-collation.tsv、.sha256)。spec/ の全 11 本(見出しと該当する節を grep と sed で読んだ)。alldocs/ の manual(animation-system.txt、textures.txt、game.txt、loading-3d-models.txt を grep)、api(範囲 10 本との cmp、ImageBitmapLoader、GLTFLoader、AnimationObjectGroup などを grep)。src/ の loaders(Loader、LoadingManager、FileLoader、Cache、AnimationLoader、ObjectLoader(一部)、ほかのローダーは grep)、core/EventDispatcher.js、animation(AnimationAction と AnimationMixer は一部、PropertyBinding と KeyframeTrack は grep)、renderers/webgl/WebGLMorphtargets.js(grep)、src 全体の Cache の使用(grep)。test/unit/src/ の loaders(FileLoader、Cache、LoadingManager、Loader のテスト名)、core/EventDispatcher のテスト名、animation/*.tests.js のテスト名と一部の中身。/home/user/arms18/L2/app で node -e を実行した。ファイルは作っていない。禁止された場所、git の履歴、ウェブ、メモリーのツールには触れていない。

(2) 起動時の文脈: ファイル探索の担当としてのシステムプロンプト(「READ-ONLY MODE」などの約束)と、使えるスキルの一覧(code-review、engineering:code-review、security-review などの一行説明。どれも開いていない)。Negative-space Review の手法そのものを説明する文書は入っていなかった。起動時の作業フォルダは /home/user/negative-space-review/work/three/prompts と表示されていたが、指示に従い開いていない。
