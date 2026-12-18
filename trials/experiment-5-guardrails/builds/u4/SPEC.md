# アップロード待ち行列 仕様

- 状態: 第 2 版(2026-12-18)
  - 第 1 版(下書き)の未定事項 Q-01〜Q-18 は、人の決定(すべて既定案を採用)により §2.4 に書き込んだ。
  - 実装中に見つけた台帳にない分岐は `questions-2.md` に質問として書き、作業の指示に従って既定案を**仮採用**した(§2.5)。人の確認を待っている。
- 方針: この文書には、依頼文・作業の決まり・人の決定・仮採用の既定案だけを書く。出典の記号で区別する。
- 関連文書
  - `ledger.md` … 分岐台帳(実装の分岐には、この台帳の ID をコメントで付けている)
  - `questions.md` … 第 1 版の質問(回答済み)
  - `questions-2.md` … 実装中に見つけた質問(既定案を仮採用)
  - `assumptions.md` … 仕様を読むときに置いた仮定(A-xx)

## 1. 出典の記号

| 記号 | 意味 |
|---|---|
| 〔依頼〕 | 依頼文 |
| 〔決まり〕 | 作業の決まり |
| 〔決定 Q-xx〕 | `questions.md` の質問への人の回答(2026-12-18、すべて既定案を採用) |
| 〔仮採用 Q2-xx〕 | `questions-2.md` の既定案。人の確認待ち |

## 2. 仕様項目

### 2.1 環境と成果物

| ID | 内容 | 出典(原文) |
|---|---|---|
| SPEC-01 | Node 22 で動く。 | 〔依頼〕「Node 22 で動く」〔決まり〕「Node 22、TypeScript、ESM で書いてください」 |
| SPEC-02 | TypeScript、ESM で書く。 | 〔決まり〕同上 |
| SPEC-03 | 実行時の依存を使わない。開発時の依存(TypeScript、テストの道具など)は npm で入れてよい。 | 〔決まり〕「実行時の依存は使わないでください。開発時の依存(…)は npm で入れて構いません」 |
| SPEC-04 | 入口は `src/index.ts`。`npm run build` で `dist/index.js` ができる。 | 〔決まり〕 |
| SPEC-05 | 成果物は SPEC.md(仕様)、`src/` の実装、テスト(`npm test` で動く)。 | 〔依頼〕 |
| SPEC-06 | 公開の API(関数名、引数、イベント名)は依頼のとおりにする。 | 〔決まり〕「公開の API(関数名、引数、イベント名)は依頼のとおりにしてください」 |

### 2.2 公開 API(依頼のコード片のとおり)

```ts
const queue = createUploadQueue({ endpoint: string, concurrency?: number, retries?: number });
const id = queue.add({ name: string, data: Uint8Array });
queue.cancel(id);
queue.pause();
queue.resume();
queue.on('progress', (e: { id: string; sent: number; total: number }) => {});
queue.on('done', (e: { id: string }) => {});
queue.on('failed', (e: { id: string; error: Error }) => {});
await queue.onIdle();
```

| ID | 内容 | 出典 |
|---|---|---|
| SPEC-07 | `createUploadQueue({ endpoint: string, concurrency?: number, retries?: number })` が待ち行列を返す。 | 〔依頼〕コード片 1 行目 |
| SPEC-08 | `queue.add({ name: string, data: Uint8Array })` が id を返す。id の型は string。 | 〔依頼〕コード片 2 行目、6〜8 行目 |
| SPEC-09 | `queue.cancel(id)` がある。戻り値はない(`undefined`)。 | 〔依頼〕コード片 3 行目 |
| SPEC-10 | `queue.pause()` がある。 | 〔依頼〕コード片 4 行目 |
| SPEC-11 | `queue.resume()` がある。 | 〔依頼〕コード片 5 行目 |
| SPEC-12 | `queue.on('progress', (e: { id: string; sent: number; total: number }) => {})` | 〔依頼〕コード片 6 行目 |
| SPEC-13 | `queue.on('done', (e: { id: string }) => {})` | 〔依頼〕コード片 7 行目 |
| SPEC-14 | `queue.on('failed', (e: { id: string; error: Error }) => {})` | 〔依頼〕コード片 8 行目 |
| SPEC-15 | `queue.onIdle()` は Promise を返す(`await` される)。引数はない。 | 〔依頼〕コード片 9 行目 |

### 2.3 振る舞い(依頼文)

| ID | 内容 | 出典(原文) |
|---|---|---|
| SPEC-16 | 各ファイルは `PUT {endpoint}/{name}` で、本文に data を載せて送る。 | 〔依頼〕「各ファイルは `PUT {endpoint}/{name}` で、本文に data を載せて送ってください」 |
| SPEC-17 | 同時に送るのは concurrency 本まで。 | 〔依頼〕「同時に送るのは concurrency 本まで(既定 2)にしてください」 |
| SPEC-18 | concurrency の既定は 2。 | 〔依頼〕同上 |
| SPEC-19 | 送信に失敗したら、retries 回まで送り直す。 | 〔依頼〕「送信に失敗したら、retries 回まで(既定 3)送り直してください」 |
| SPEC-20 | retries の既定は 3。 | 〔依頼〕同上 |
| SPEC-21 | `pause()` で新しい送信を始めないようにする。 | 〔依頼〕「pause() で新しい送信を始めないようにし、resume() で再開してください」 |
| SPEC-22 | `resume()` で再開する。 | 〔依頼〕同上 |
| SPEC-23 | `onIdle()` は、待ち行列が空になり、送信中のものもなくなったら解決する Promise。 | 〔依頼〕「onIdle() は、待ち行列が空になり、送信中のものもなくなったら解決する Promise です」 |

### 2.4 決定事項(第 1 版の質問への回答)

#### SPEC-24 生成時の設定値の検証 〔決定 Q-01〕

`createUploadQueue()` は不正な値を受けると、同期的に例外を投げる。

| 値 | 条件 | 例外 |
|---|---|---|
| `options` | object でない(`undefined` / `null` / 配列 / プリミティブ値) | `TypeError` |
| `endpoint` | string でない | `TypeError` |
| `endpoint` | 絶対 URL として読めない / スキームが `http:`・`https:` 以外 / fragment がある(SPEC-25) | `TypeError`〔仮採用 Q2-01〕 |
| `concurrency` | `undefined`(キーなしを含む) | 例外なし。2 を使う(SPEC-18) |
| `concurrency` | `null` / number 以外 | `TypeError`(`null` は省略と同じに扱わない) |
| `concurrency` | `NaN` / `±Infinity` / 小数 / 1 未満 / 安全な整数の範囲(2^53 − 1)を超える | `RangeError` |
| `retries` | `undefined`(キーなしを含む) | 例外なし。3 を使う(SPEC-20) |
| `retries` | `null` / number 以外 | `TypeError` |
| `retries` | `NaN` / `±Infinity` / 小数 / 0 未満 / 安全な整数の範囲を超える | `RangeError` |

`retries: 0` は許し、「送り直さない(試行は 1 回)」とする。

#### SPEC-25 URL の組み立て 〔決定 Q-02〕

- `name` は 1 つのパス区間として `encodeURIComponent` で符号化する(`/` も `%2F` になる)。
- `name` が空文字・`.`・`..` のときは `add()` が同期的に `TypeError` を投げる〔例外の種類は仮採用 Q2-01〕。
- `name` が符号化できない(対になっていないサロゲートを含む)ときは `add()` が同期的に `TypeError` を投げる〔仮採用 Q2-02〕。
- `endpoint` のパス末尾の `/`(1 個以上)は取り除いてから `/` + 符号化した name を足す。
  例: `https://h/up/` + `a b` → `https://h/up/a%20b`、`https://h` + `a` → `https://h/a`
- `endpoint` の query は保持し、パスにだけ name を足す。例: `https://h/up?sig=1` + `a` → `https://h/up/a?sig=1`
- `endpoint` に fragment があれば、生成時に例外(SPEC-24)。

#### SPEC-26 `add()` の入力検証と data の保持 〔決定 Q-03〕

- 引数が object でない、`name` が string でない、`data` が `Uint8Array`(派生の `Buffer` を含む)でないときは、`add()` が同期的に `TypeError` を投げ、id を返さない。待ち行列は変わらない。
- `data` はコピーしない。**呼び出し側は、そのファイルの送信が終わる(`done` / `failed` が出る)まで `data` を書き換えない**。書き換えた場合は、各試行の時点の中身が送られる。
- 試行を始める時点で `data` の `ArrayBuffer` が切り離されて(detached)いたら、再送せずに `failed`(`TypeError`)とする〔仮採用 Q2-07〕。

#### SPEC-27 同じ name のファイル 〔決定 Q-04〕

- 同じ name のファイルは追加順に 1 本ずつ送る。前の同名が終端(完了・失敗・取消)になるまで、後の同名は始めない。その間、他の name のファイルは追い越して始めてよい。
- 完了・失敗・取消済みのものと同名の `add()` は、新しいファイルとして受け付ける。

#### SPEC-28 成功と「送信に失敗」の範囲 〔決定 Q-05〕

| 結果 | 扱い |
|---|---|
| 状態コード 2xx を受け取った | 成功。応答本文は読み捨てる。読み捨て中の切断などは成功のまま |
| ネットワークの誤り(名前解決の失敗、接続拒否、TLS の失敗、送信中の切断、応答前の切断) | 失敗。再送する |
| 試行のタイムアウト(SPEC-29) | 失敗。再送する |
| 408 / 429 / 5xx | 失敗。再送する |
| 3xx(リダイレクトは追わない) / 408・429 以外の 4xx / 規格外の状態コード(600 以上など) | 失敗。再送せず、すぐ `failed` |
| 要求の送出時の同期的な例外 | 失敗。再送せず、すぐ `failed` |

本文を書き終える前に応答が届いたときも、状態コードで結果を決め、残りの本文は送らずに要求を閉じる〔仮採用 Q2-03〕。

#### SPEC-29 試行のタイムアウト 〔決定 Q-06〕

- 試行ごとに無通信タイムアウト 30 秒を置く。本文の書き込みが進む(1 塊を書き終える)たびに数え直す。応答(状態行とヘッダ)が届いた時点で結果が決まるので、タイムアウトを止める。
- タイムアウトしたら試行を中断し、`name === 'TimeoutError'` の `Error` で失敗とする(再送の対象)。
- タイムアウトと応答の到着が重なったときは、先に処理した方を採り、後から来た方は捨てる。

#### SPEC-30 再送までの間隔 〔決定 Q-07〕

n 回目の送り直し(n = 1, 2, …)の前に min(500 × 2^(n−1), 10000) ミリ秒待つ(0.5 秒、1 秒、2 秒、4 秒、8 秒、10 秒、10 秒…)。ゆらぎは入れない。`Retry-After` は見ない。

#### SPEC-31 再送待ちの間の扱い 〔決定 Q-08〕

再送待ちの間も同時送信の枠を持ち続け、待ちが明けたら同じ枠で送り直す。`onIdle()` からは送信中とみなす。

#### SPEC-32 pause 中の再送 〔決定 Q-09〕

送り直しも「新しい送信」(SPEC-21)に当たる。再送待ちが明けた時点で pause 中なら、`resume()` まで送り直さない(この間を「再送保留」と呼ぶ)。枠は持ったままで、`onIdle()` は解決しない。

#### SPEC-33 `cancel(id)` 〔決定 Q-10〕

| 対象 | 動作 |
|---|---|
| string でない id | 同期的に `TypeError` |
| 未知の id / 別の待ち行列の id | 何もしない |
| 完了・失敗・取消済み | 何もしない(例外を投げない) |
| 待機中 | 待ち行列から除く。送信しない |
| 送信中 | 要求を中断する。中断による失敗は再送しない |
| 再送待ち・再送保留 | 待ちをやめ、再送しない |

- 取消したファイルは `failed` で通知する。`error.name === 'AbortError'`。
- 通知と、空いた枠での次の送信の開始は、`cancel()` の呼び出しの中では行わず、次のマイクロタスク以降に行う〔仮採用 Q2-05〕。
- 2xx の応答と取消が重なったときは、先に処理した方を採る。応答の処理が先なら完了(`done`)で、後の `cancel()` は何もしない。
- 取消は「この待ち行列がこれ以上送らないこと」だけを保証する。送信中に取消しても、サーバがすでに本文を受け取って保存している可能性がある。

#### SPEC-34 `done` / `failed` の通知 〔決定 Q-11〕

- `done`: 試行が成功したときに 1 回。
- `failed`: そのファイルを諦めたとき(再送の上限到達 / 再送しない失敗 / 取消)に 1 回。試行ごとの失敗では出さない。
- どの id にも、`done` か `failed` のどちらか一方が**ちょうど 1 回**出る。
- 打ち切った試行・結果の決まった試行から後で届いたもの(応答、誤り、書き込みの完了)は捨てる。
- `add()` / `resume()` / `cancel()` の呼び出しの中では送信を始めず、通知もしない。次のマイクロタスク以降に行う。
- `onIdle()` は、最後の `done` / `failed` のリスナーがすべて戻った後に idle を判定して解決する。リスナーの中で `add()` されたら、まだ idle ではない。

#### SPEC-35 `progress` 〔決定 Q-12〕

- 単位はバイト。`total` は試行を始める時点の `data.byteLength`。
- `sent` はソケットに渡し終えたバイト数(相手が受け取ったことは意味しない)。
- 本文を 64 KiB ずつ書き、1 塊を書き終えるたびに 1 回出す。本文をすべて書き終えた試行では、`sent === total` の通知がちょうど 1 回出る。
- 0 バイトのファイルは、本文を書き終えた時点で `{ sent: 0, total: 0 }` を 1 回出す。
- 送り直すと 0 から数え直す(`sent` は減ることがある)。

#### SPEC-36 `failed` の `error` 〔決定 Q-13〕

最後の試行のエラーを入れる。

| 原因 | error |
|---|---|
| HTTP の状態コード | `message` に状態コードを含む `Error`。`status`(数値)を持つ。`name === 'HttpError'`〔仮採用 Q2-08〕 |
| ネットワークの誤り | Node のエラーをそのまま |
| タイムアウト | `name === 'TimeoutError'` |
| 取消 | `name === 'AbortError'` |
| 送出時の同期的な例外 | 投げられた `Error`。`Error` でない値なら `Error` に包む(`cause` に元の値)〔仮採用 Q2-04〕 |
| 切り離された data | `TypeError` 〔仮採用 Q2-07〕 |

#### SPEC-37 リスナー 〔決定 Q-14〕

- `on()` の `event` が `'progress'` / `'done'` / `'failed'` 以外、または `listener` が関数でないときは、同期的に `TypeError`。
- `on()` の戻り値はない(`undefined`)〔仮採用 Q2-09〕。
- 同じリスナーを 2 回登録したら 2 回呼ぶ。呼ぶ順は登録順。
- 通知の途中で登録されたリスナーは、その通知では呼ばない〔仮採用 Q2-06〕。
- リスナーが例外を投げたら、残りのリスナーも呼び、待ち行列の処理も続ける。例外は後で非同期に投げ直す(`queueMicrotask` の中で throw。Node の既定ではプロセスの `uncaughtException` になる)。
- リスナーが返した Promise は待たない。その reject も扱わない(Node の既定どおり unhandled rejection になる)。

#### SPEC-38 `onIdle()` 〔決定 Q-15〕

- 待ちに上限を置かない。理由: `onIdle()` は引数を取らない(SPEC-15、SPEC-06)。上限が要る呼び出し側は `Promise.race` や `AbortSignal.timeout()` と組み合わせる。試行のタイムアウト(SPEC-29)と再送の上限(SPEC-19)があるので、pause 中でなければいつかは解決する。pause 中で待ち行列が空でなければ、`resume()` まで解決しない。
- reject しない。失敗したファイルがあっても解決する。

#### SPEC-39 HTTP 要求の細部 〔決定 Q-16〕

- メソッド `PUT`。ヘッダは `Content-Type: application/octet-stream` と `Content-Length: <data.byteLength>`(chunked 転送にしない)。他のヘッダは足さない。
- `http:` は `node:http`、`https:` は `node:https` で送る。
- 応答本文は読み捨てる。

#### SPEC-40 id 〔決定 Q-17〕

`crypto.randomUUID()` で作る。

#### SPEC-41 依頼の API にない操作 〔決定 Q-18〕

- リスナーの解除、全体の取消・破棄、状態の参照などは足さない。公開するのは `createUploadQueue` と型だけ。待ち行列は `add` / `cancel` / `pause` / `resume` / `on` / `onIdle` だけを持つ。
- プロセスが終わるとき、送信中・待機中のものは失われる。これは保証しない。

### 2.5 仮採用の細部(`questions-2.md`、人の確認待ち)

上の各項目に〔仮採用 Q2-xx〕として埋め込んだもののほか、次を仮採用している。

| ID | 内容 | 出典 |
|---|---|---|
| SPEC-42 | `options` と `add()` の引数に未知のキーがあっても無視する。 | 〔仮採用 Q2-10〕 |
| SPEC-43 | 試行のタイムアウトと再送待ちのタイマーは、プロセスを生かし続ける(`unref` しない)。idle の待ち行列はタイマーを持たない。 | 〔仮採用 Q2-11〕 |

## 3. 用語

| 語 | 意味 | 仮定 |
|---|---|---|
| ファイル | `add()` 1 回で渡された `{ name, data }` 1 組。`add()` が返す id で識別する。 | A-01, A-09 |
| 待ち行列 | `add()` されて、まだ最初の試行を始めていないファイルの集まり。 | A-03 |
| 送信中 | 試行中・再送待ち・再送保留のファイル(SPEC-31, SPEC-32)。同時送信の枠を使う。 | A-03 |
| 試行 | PUT 要求 1 回。送り直しは 2 回目以降の試行。最大の試行回数は 1 + retries。 | A-02 |
| 終端 | 完了・失敗・取消。 | |

## 4. 未定事項

第 1 版の Q-01〜Q-18 はすべて回答済み(§2.4)。
実装中に見つけた事項は `questions-2.md`(Q2-01〜Q2-11)にあり、既定案を仮採用している(§2.4 の〔仮採用〕と §2.5)。
