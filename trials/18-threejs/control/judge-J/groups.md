# J のグループ

J の最後の報告を Claude がファイルに写したものです(J はファイルを作れない形で動かしたため)。

- 始め: 2026-12-15 22:22:43 UTC
- 終わり: 2026-12-15 22:31 UTC 頃

## 脆弱性らしきもの(J の報告の冒頭)

(伏せた項目のため外しました。扱いが決まるまで中身を書きません) J は 6 グループを脆弱性らしきものとしました。

検討して脆弱性としなかったもの: J-06(EventDispatcher の "constructor" などのイベント型)と J-26(URL が "constructor" など)は、すぐに TypeError になって気づけ、利用者のコードが外部の文字列をそのまま使うときだけ起きる。J-25(ProgressEvent の無い Node)は環境の問題。

## グループ

### G-01 withCredentials の説明が XMLHttpRequest のまま
- J 番号: J-03
- 重さ: 低
- 説明: API の名前だけが違います。同じオリジンでの振る舞いは文書の説明と同じです。

### G-02 LoadingManager の onStart、カウンター、onLoad の意味が文書と違う
- J 番号: J-04、J-47
- 重さ: 中
- 説明: onStart は一区切りの最初の 1 件でしか呼ばれません。数は区切りをまたいで累積します。失敗や中止の後も onLoad が来ます。

### G-03 200 と 0 以外の 2xx が失敗になる
- J 番号: J-05
- 重さ: 低

### G-04 EventDispatcher がプロトタイプの名前のイベント型で例外になる
- J 番号: J-06
- 重さ: 低
- 説明: リスナーの表が普通のオブジェクトです。

### G-05 resolveURL が NFC に正規化する
- J 番号: J-09、J-35
- 重さ: 中
- 説明: 文書は「元の URL を返す」と書いています。URL 変更関数の例も NFD のキーでは動きません。

### G-06 利用者のコールバックの例外で、完了の通知と manager が壊れる
- J 番号: J-10、J-30
- 重さ: 中
- 説明: onLoad の例外で、合流したほかの待ち手に通知が来ません。manager が誤った onError を受け取り、未処理の reject になります。Cache 命中の経路では itemEnd が飛ばされます。AnimationLoader では onLoad と onError の両方が呼ばれます。

### G-07 中止の範囲が文書どおりに伝わらない
- J 番号: J-11、J-38
- 重さ: 中
- 説明: Cache 命中は中止できません。合流した要求では、1 本目の abort がほかも止め、後の abort は効きません。manager.abort の後も onProgress と onLoad が来ます。

### G-08 時刻と timeScale が NaN になり、戻らない
- J 番号: J-12、J-18
- 重さ: 中
- 説明: timeScale が 0 の action への warp と halt、setDuration(0)、update(NaN、undefined、Infinity) で起きます。

### G-09 enabled=false の直後に getEffectiveWeight が古い値を返す
- J 番号: J-13
- 重さ: 中

### G-10 Request の作成の同期例外で、その URL が永久に詰まる
- J 番号: J-14、J-49
- 重さ: 中
- 説明: loading[url] が残ったままになります。onError は来ず、load() は同期に例外を投げます。

### G-11 itemStart、itemEnd、itemError の数がずれると manager が止まる
- J 番号: J-15
- 重さ: 中

### G-12 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### G-13 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### G-14 値のサイズが合わないトラックで、隣のバッファーを読む
- J 番号: J-19
- 重さ: 中

### G-15 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### G-16 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### G-17 update の途中で、リスナーが稼働中の配列を変える
- J 番号: J-22、J-34
- 重さ: 中
- 説明: 後ろの action の更新が抜けます。stop の後に uncacheAction を呼ぶと TypeError になります。

### G-18 fadeOut の後に無効になる。各種 set が fade や warp を止める。どちらも文書に無い
- J 番号: J-23
- 重さ: 中

### G-19 blendMode ごとに action が作られ、「常に同じ action」が破れる。古い action は管理から外れる
- J 番号: J-24、J-51
- 重さ: 中

### G-20 進み具合の経路の例外で、読み込みが止まる。ProgressEvent が無い環境で落ちる
- J 番号: J-25
- 重さ: 中

### G-21 FileLoader の loading 表がプロトタイプのキーで落ちる
- J 番号: J-26
- 重さ: 低

### G-22 setPath が data URI と絶対 URL にも前に付く
- J 番号: J-27
- 重さ: 中

### G-23 responseType 'document' には mimeType が要る
- J 番号: J-28
- 重さ: 中(読んだだけ)

### G-24 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### G-25 setTime が時刻しか戻さない
- J 番号: J-01
- 重さ: 中

### G-26 parseTrackName の例 .bone[...] が bind できない
- J 番号: J-02
- 重さ: 中

### G-27 長さ 0 のクリップで NaN と無限のループ数になる
- J 番号: J-07
- 重さ: 中

### G-28 AnimationObjectGroup を root にすると uncache 系と名前の clipAction が落ちる
- J 番号: J-08
- 重さ: 中

### G-29 AnimationClip.parse の fps が duration に効かない。入力の JSON を書き換える
- J 番号: J-29
- 重さ: 中

### G-30 Cache.files が普通のオブジェクトで、プロトタイプのキーを通す
- J 番号: J-31、J-37
- 重さ: 低

### G-31 addHandler の regex の型が string と書かれている。ハンドラーの登録が壊れやすい
- J 番号: J-32、J-41
- 重さ: 中

### G-32 Bezier の trim と optimize が接線を合わせない
- J 番号: J-33
- 重さ: 中

### G-33 uncacheRoot が使用中のバインディングを外す
- J 番号: J-36
- 重さ: 中
- 説明: G-19 で管理から外れた action が残っているときに起きます。結果(TypeError)が違うので、G-19 とは分けました。

### G-34 repetitions の数え方が決まっていない
- J 番号: J-40
- 重さ: 低

### G-35 shift と scale が共有している時刻の配列を書き換える
- J 番号: J-42
- 重さ: 中

### G-36 名前による clipAction と existingAction が root.animations しか探さない
- J 番号: J-43
- 重さ: 低

### G-37 dispatchEvent の振る舞いが文書に無い
- J 番号: J-45
- 重さ: 低

### G-38 進み具合の total が誤る
- J 番号: J-46
- 重さ: 中

### G-39 KeyframeTrack の BufferType の既定値の書き誤り
- J 番号: J-48
- 重さ: 低

### G-40 Boolean と String のトラックが setInterpolation で Bezier を受け付ける
- J 番号: J-50
- 重さ: 低

### G-41 (伏せた項目のため外しました。扱いが決まるまで中身を書きません)

### G-42 onError を省くとエラーが黙って消える
- J 番号: J-52
- 重さ: 中

### G-43 crossFade の warp の _restoreTimeScale が後の warp に残る
- J 番号: J-54
- 重さ: 中

### G-44 同じプロパティを別の書き方のトラック名で指すとブレンドされない
- J 番号: J-56
- 重さ: 中

### G-45 フェード中に無効にして戻すと、すぐに無効へ戻る
- J 番号: J-57
- 重さ: 中

### G-46 fade と warp の時刻を Float32 で持つため、精度が落ちる
- J 番号: J-59
- 重さ: 中

## J の報告の末尾

(1) 開いたファイルの範囲: /home/user/arms18/J/ の in-findings.md と criteria.md、spec/ の LoadingManager、FileLoader、Cache(全文)、ほかの spec(grep で一部)、app/package.json。src/ の loaders(FileLoader.js、Cache.js、LoadingManager.js、AnimationLoader.js(load の部分)、ObjectLoader.js(resourcePath の grep))、core/EventDispatcher.js、animation(AnimationMixer.js、AnimationAction.js、PropertyBinding.js(主要部)、KeyframeTrack.js(一部)、AnimationClip.js(grep)、tracks/BooleanKeyframeTrack.js とほかのトラックの grep)、objects/Mesh.js(morphTargetInfluences の部分)。alldocs/ は開いていない。禁止された場所、git の履歴、ウェブ、メモリーのツールは使っていない。

(2) 起動時の文脈: システムプロンプトの中のファイル検索の担当として読み取り専用で動くための指示と、使えるスキルの一覧(名前と短い説明だけ。code-review、security-review、engineering:code-review、engineering:debug など)。レビューの手法を詳しく説明した文書は入っておらず、どれも読み込んでいない。

## 確かめに使ったコードの要点(J の報告)

すべて `cd /home/user/arms18/J/app && node --input-type=module -e '...'` で動かした。ファイルは作っていない。読み込みの側は、同じスクリプトの中で node:http のサーバーを立て(201、204、206、gzip、X-File-Size:abc、遅延応答、x-a ヘッダーの反映)、`globalThis.ProgressEvent` に最小限のクラスを足し(J-25 だけは足さない)、`process.on('unhandledRejection')` で未処理の reject を記録した。アニメーションの側は、Object3D と `NumberKeyframeTrack('.position[x]', [0,d], [0,10])` のクリップを AnimationMixer で動かし、`action.time`、`_loopCount`、`getEffectiveWeight()`、`mixer.stats` と位置を見た。プロトタイプを書き換えた確認の後は元に戻した。
