# 台帳にない分岐の質問(2 回目)

2 回目の実装中に見つけた、ledger.md にない分岐です。
作業の決まりに従って、人に質問する代わりにここに記録し、**既定案を採用して進めました**。採用した内容は SPEC.md に [回答 QQ-xx] として書き戻しています。既定案と違う決定にしたい場合は、この表の番号で指示してください。

| ID | 見つけた場所 | 分岐(成り立たない側) | 選択肢と影響 | 採用した既定案 | SPEC | テスト |
|---|---|---|---|---|---|---|
| QQ-01 | 生成時の検証(`normalizeOptions`) | `options` が `undefined` でもオブジェクトでもない(`null`、数値、文字列、真偽値) | A. `TypeError` を投げる: Q-13 の「不正な引数は生成時に同期的に例外」と一貫する / B. 省略と同じに扱う: `null` を許すと型と食い違う | A | SPEC-02 | ledger.test.ts `QQ-01`、properties.test.ts `P-28` |
| QQ-02 | 生成時の検証の順序 | url と options の両方が不正 | A. url → headers → retryMs → signal の順に検証し、最初の失敗を投げる: EventSource のコンストラクタが先に URL を検証するのと同じ / B. 全部を集めて投げる: 型が複雑になる | A | SPEC-09a | ledger.test.ts `QQ-02` |
| QQ-03 | `close()` の C-WAIT の後始末 | `'error'` の配信中(タイマーをまだ置いていない)に `close()` された | A. 解除するタイマーがないので何もしない(状態は CLOSED にする)。`'error'` のあとでタイマーを置かない(B-51)ので、要求は出ない / B. 先にタイマーを置いてから `'error'` を配信する: リスナーの処理時間が待ち時間に食い込み、SPEC-30 の順序(配信してから待つ)とずれる | A | SPEC-10、SPEC-60 | ledger.test.ts `B-51 ... (QQ-03)` |
| QQ-04 | 接続の失敗と、5xx/408/429 の応答の後始末 | 応答の本文を読まない。204 などでは本文が null | A. 本文を cancel して接続を手放す。null なら何もしない。cancel の失敗は無視する(B-62) / B. 何もしない: 接続がしばらく残る | A | SPEC-24b | ledger.test.ts `B-15a`、`B-15b ... (QQ-04 ...)` |
| QQ-05 | CLOSED に入るとき | `signal` に登録した中止の監視が残る | A. 外す: CLOSED のあとの中止は SPEC-64 で何もしないので、外しても動きは同じ。長く生きる signal に、閉じたストリームへの参照が残らない / B. 残す(`once` で 1 回だけ) | A | SPEC-65 | ledger.test.ts `QQ-05` |
| QQ-06 | 利用者の `Last-Event-ID`(Q-12 の回答)の値 | 値に U+0080〜U+00FF の文字がある(Headers が受け付ける latin1 の範囲。ASCII 以外) | A. Headers が正規化した文字列をそのまま「最後のイベント ID」とし、送るときは SPEC-22 のとおり UTF-8 → latin1 にする: 受け取った id と同じ扱いで一貫する。ただし利用者が「生のバイト列」のつもりで指定した場合は、通信路の上のバイト列が変わる / B. 利用者の値は生のバイト列とみなし、送るときもそのまま送る: id の種類で扱いが分かれる | A | SPEC-21、SPEC-22 | ledger.test.ts `QQ-06` |
| QQ-07 | `Last-Event-ID` の付与(B-10) | id が空白だけ(例: `id:   ` → 値は `'  '`) | A. 「空でない」ので付ける。Headers が前後の空白を取り除くので、値が空のヘッダーが送られる。Q-11 の回答「前後の空白が取り除かれるのは実行環境のとおり受け入れる」と一貫する / B. 送る値が空になるなら付けない | A | SPEC-22 | ledger.test.ts `QQ-07` |
| QQ-08 | Content-Type の判定(B-17) | 値がカンマで並んでいる(`text/event-stream, text/plain`)。複数の Content-Type ヘッダーは fetch がこの形にまとめる | A. 全体を 1 つの値として essence を求めるので、`text/event-stream` と一致せず、失敗になる / B. Fetch Standard の「MIME 型の抽出」と同じく、最後の有効な値を使う: 実装が大きくなる | A | SPEC-23、SPEC-24(b) | ledger.test.ts `QQ-08` |

## 表に入れなかったもの

- **内部の不変条件が破れたとき**(`assert` が失敗したとき)。`#runConnection` が返す Promise の reject として現れます。この場合は `queueMicrotask` で投げ直し、`uncaughtException` にしています。黙って止まるより、不具合として見えるほうがよいと判断したためです。仕様上は到達不能なので、テストで起こすことはできません。そのため、上の表(テストとの対応を機械的に確かめる表)には入れていません。
