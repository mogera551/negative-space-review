# 置いた仮定の一覧

仕様の下書き(SPEC.md)と分岐台帳(ledger.md)を作るときに置いた仮定です。

- 仮定のうち、利用者から見える動作を変えるものは、仕様に入れずに questions.md で質問しています。
- ここに挙げた仮定は「依頼の解釈」または「実行環境の事実」です。誤っていれば、仕様のどの項目に影響するかを書いています。

| ID | 仮定 | 理由 | 誤っていた場合に影響する箇所 |
|---|---|---|---|
| A-01 | 依頼の「ブラウザの EventSource に近い使い心地にしたい」は、「依頼に書かれていない点は WHATWG HTML §9.2 の EventSource の定めに従う」という意味である | 依頼が比べる相手として EventSource を名指ししている。その振る舞いを定めた公の仕様が WHATWG HTML である | SPEC の [W] の項目すべて。特に SPEC-09、SPEC-14、SPEC-24、SPEC-30、SPEC-40〜52、SPEC-70、SPEC-71 |
| A-02 | サーバーが送るイベント型は、どれも `'message'` リスナーに `ev.event` として届ける(EventSource のように、型ごとにリスナーを分けない) | 公開イベント名は 4 つに限られている。また、`ev.event: string` がイベント型を運ぶ形になっている | SPEC-55、P-20 |
| A-03 | 再接続のときも、最初と同じ URL(リダイレクト前の URL)と、同じ `options.headers` を使う | WHATWG では、同じ要求を使って再接続する | SPEC-35 |
| A-04 | 要求は GET で、本文は付けない。リダイレクトは `follow`、キャッシュモードは `no-store` | WHATWG の EventSource の要求の定め。依頼に「fetch で接続して」とある | SPEC-20、SPEC-21 |
| A-05 | 文字コードは常に UTF-8 とし、Content-Type の charset は無視する | WHATWG の定め | SPEC-40 |
| A-06 | 再接続の待機中の readyState は `'connecting'` である | WHATWG の reestablish の手順で CONNECTING にする | SPEC-10、SPEC-30、P-06 |
| A-07 | 再接続間隔は固定で、バックオフもジッターも加えない | 依頼の「その間隔に従って」。上限を置くかどうかは Q-07 で質問している | SPEC-33 |
| A-08 | `retry` はフィールドを解析した時点で反映し、以後の再接続すべてに使い、`retryMs` より優先する | 依頼の「サーバーが retry を送ってきたら、その間隔に従って」と、WHATWG の定め | SPEC-32、P-11 |
| A-09 | 正常な EOF で接続が終わったときも `'error'` を配信してから再接続する | WHATWG の reestablish の手順に、error を fire する段がある | SPEC-26、SPEC-30、SPEC-73、P-07、P-09 |
| A-10 | Node 22 の実行環境について、SPEC-90〜96 の事実が成り立つ。主なものは次のとおり。200 の応答の body は null にならない。TextDecoder(fatal: false)は例外を投げない。setTimeout は 2147483647 を超える値を 1 ms として扱う。Headers は U+00FF を超える文字で TypeError を投げ、前後の空白を取り除く。fetch には既定で headersTimeout と bodyTimeout が各 300 秒ある。clearTimeout したタイマーは発火しない | Fetch Standard と、Node と undici の既定の動作の知識による。**2 回目の確認結果**: SPEC-90〜94 と SPEC-96 は test/platform.test.ts で、Node 22.23.4 の上で成り立つことを確かめた。SPEC-95 は `npm run test:slow` で確かめる(SPEC §11.4) | 台帳で「到達不能」とした B-18、B-22、B-23、B-52。Q-06、Q-08、Q-11 の前提 |
| A-11 | 複数の EventStream は、互いに状態を共有しない | 依頼に共有を求める記述がない。各呼び出しが独立した購読を表す | ledger §3 の「同時実行」の行 |
| A-12 | 1 つのチャンクから複数のイベントが得られたときは、順に同期的に配信する。1 件ごとに、配信の前に状態を確かめる | WHATWG では、readyState が CLOSED なら dispatch しない。依頼の「close() で接続を閉じて」 | SPEC-54、B-44、P-17 |
| A-13 | リスナーがない `'error'` を配信しても、例外を投げない | EventSource(EventTarget)の動作。Node の EventEmitter の `'error'` の特別扱いは採らない | SPEC-71 |
| A-14 | 「接続が切れた」には、本文の EOF、本文の読み取りエラー、fetch のネットワークエラーを含む。200 以外の応答を含むかどうかは Q-03 で質問している | 依頼の文言と、WHATWG の reestablish の条件 | SPEC-25〜27 |
| A-15 | テストは、ローカルの `node:http` サーバーを使った結合テストと、パーサー単体の性質テスト(fast-check などの開発時の依存)で書く。時間に関わる確認は、許容幅を置いた実時間で行う。**2 回目の確定**: vitest と fast-check を使う。状態×イベントの表と大半の性質は、偽の fetch と偽のタイマー(vitest)の上で、決定的に確かめる。偽の fetch が実際の fetch と同じに振る舞うことは、platform.test.ts で確かめる。実時間の確認は結合テストだけで行う | 作業の決まりで、開発時の依存は使ってよい | SPEC §10 の性質 |
| A-16 | 解析処理(SPEC-40〜52)は、ネットワークから切り離して単体でテストできる内部モジュールにする。ただし公開はしない(公開 API は依頼のとおり) | 性質 P-12、P-13 をネットワークなしで大量に試すため | 実装の構成だけで、公開 API には影響しない |
| A-17 | 依頼の型 `ev: { event: string; data: string; id?: string }` の `data` は、複数行の data を LF でつないだ文字列である | WHATWG の定め(SPEC-48、SPEC-51) | SPEC-48、SPEC-51、P-13 |
| A-18 | readyState は内部の状態から導いた getter にし、別の変数として持たない | 作業の規約 5「導出できる状態は getter か式で書く」 | SPEC-10、P-01 |
| A-19 | 今回の作業フォルダは空の状態から始めた。前の作業の成果物は残っていないものとして、仕様を新たに書いた | 作業を始めた時点で、フォルダにファイルがなかった | なし |
