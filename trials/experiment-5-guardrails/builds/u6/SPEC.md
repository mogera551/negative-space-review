# アップロード待ち行列 仕様

Node 22 で動く、ファイルのアップロード待ち行列。TypeScript / ESM。実行時の依存はない(`node:http` / `node:https` / `node:crypto` のみ使用)。

## 使い方

```ts
import { createUploadQueue } from 'upload-queue';

const queue = createUploadQueue({ endpoint: 'https://example.com/upload', concurrency: 2, retries: 3 });
queue.on('progress', (e) => console.log(e.id, e.sent, '/', e.total));
queue.on('done', (e) => console.log('done', e.id));
queue.on('failed', (e) => console.error('failed', e.id, e.error));

const id = queue.add({ name: 'photo.jpg', data: bytes });
await queue.onIdle();
```

## 公開 API

入口は `src/index.ts`(ビルド後は `dist/index.js`)。

### `createUploadQueue(options): UploadQueue`

| オプション    | 型       | 既定 | 意味 |
|---------------|----------|------|------|
| `endpoint`    | `string` | 必須 | 送信先の基点 URL。`http:` か `https:` のみ。 |
| `concurrency` | `number` | `2`  | 同時に送る最大本数。1 以上の整数。 |
| `retries`     | `number` | `3`  | 失敗したときに送り直す最大回数。0 以上の整数。送信は最大 `retries + 1` 回。 |

誤った値は作成時にすぐ例外にする(`endpoint` の型・形式の誤りは `TypeError`、`concurrency` / `retries` の範囲外は `RangeError`)。

### `queue.add({ name, data }): string`

- ファイルを待ち行列の末尾に加え、そのファイルの id(`crypto.randomUUID()` による文字列)を返す。
- 同じ `name` を何度加えてもよい。それぞれ別の id を持つ別のファイルとして扱う。
- `name` は空でない文字列。`"."` と `".."` は URL の正規化で上の階層を指してしまうため受け付けない。
- `data` は `Uint8Array`(`Buffer` など派生型も可)。**複製しない**ので、送信が終わるまで中身を書き換えないこと。
- 誤った引数は `TypeError` を投げ、待ち行列には何も入らない。
- 送信の開始はマイクロタスクで行うため、`add()` が id を返す前にイベントが出ることはない。

### `queue.cancel(id): boolean`

- 待ち・送信中・再送待ちのファイルを取り消す。取り消したら `true`。知らない id や、すでに終わった(done / failed / 取り消し済み)id では何もせず `false`。
- 送信中なら接続を切って中断する。再送もしない。
- 取り消したファイルには、その場で(同期的に)`failed` イベントを `UploadCancelledError`(`name === 'AbortError'`)付きで出す。これにより、**`add()` したファイルには必ず `done` か `failed` のどちらか一方がちょうど 1 回出る**。
- 送信中を取り消すと枠が空くので、次のファイルが始まる(pause 中でなければ)。

### `queue.pause()` / `queue.resume()`

- `pause()` 後は新しい送信を始めない。**再送も新しい送信として扱う**ので、pause 中は再送も始めない(再送待ちの時間が過ぎたファイルは待ち行列の先頭に戻って待つ)。
- すでに送信中のものは中断せず、最後まで送る(成功すれば `done`、失敗すれば再送待ちへ)。
- `resume()` で再開する。どちらも何度呼んでもよい。
- pause 中でも `add()` / `cancel()` はできる。

### `queue.on(event, listener)` / `queue.off(event, listener)`

戻り値は `queue` 自身(つなげて書ける)。`off` は依頼にない追加 API で、登録を外す。知らないイベント名は `TypeError`。

| イベント   | 内容 | 出るとき |
|------------|------|----------|
| `progress` | `{ id, sent, total }` | 各送信の開始時に `sent: 0` を 1 回、その後は本文 64 KiB ごとに、OS に渡し終えた累計バイト数を出す。最後は `sent === total`。 |
| `done`     | `{ id }` | サーバーが 2xx を返し、応答本文を読み終えたとき。 |
| `failed`   | `{ id, error }` | 再送しても成功しなかったとき(`error` は最後の送信のエラー)、送り直さない失敗のとき、または取り消したとき。 |

- `total` は `data.byteLength`。空のデータでは `{ sent: 0, total: 0 }` が 1 回出る。
- **再送すると `sent` は 0 からやり直す**(進み具合が戻ることがある)。
- `sent` は「OS に渡したバイト数」であり、相手が受け取ったことまでは保証しない。完了の判定には `done` を使うこと。
- リスナーが例外を投げても待ち行列の状態は壊れない。例外は握りつぶさず、マイクロタスクで投げ直す(Node の `uncaughtException` になる)。
- リスナーの中から `add` / `cancel` / `pause` / `resume` を呼んでよい。

### `queue.onIdle(): Promise<void>`

- 待ち・送信中・再送待ちのファイルが 1 つもなくなったら解決する。すでにそうなら、すぐ解決する。
- **pause 中に待ちが残っていれば解決しない**(待ち行列が空ではないため)。`resume()` するか、残りを `cancel()` すれば解決する。
- reject はしない。個々の失敗は `failed` イベントで知る。
- `done` / `failed` のリスナーの中で `add()` したファイルも待つ。
- 解決した後も待ち行列は使い続けられる。何度呼んでもよい。

## 送信

- 各ファイルは `PUT {endpoint}/{name}` で、本文に `data` を載せて送る。
  - ヘッダー: `Content-Type: application/octet-stream`、`Content-Length: data.byteLength`。
  - `name` は `encodeURIComponent` で符号化し、URL の**最後の 1 区切り**とする(`a/b.txt` → `.../a%2Fb.txt`)。
  - `endpoint` 末尾の `/` は 1 つにまとめる(`https://h/up/` でも `https://h/up` でも `https://h/up/{name}`)。クエリ文字列(`?token=...`)は残し、`#` 以降は捨てる。
- 2xx を成功とする。リダイレクト(3xx)は追わず、失敗として扱う。
- 本文はバックプレッシャーに従って 64 KiB ずつ書き込む(大きなファイルでもメモリ上で余計な複製をしない)。
- ソケットが 30 秒間無通信のままなら `UploadTimeoutError` で失敗とする。

### 順番と同時送信数

- 追加した順(FIFO)に送り始める。同時に送るのは `concurrency` 本まで。
- 再送待ちのファイルは枠を使わない(その間ほかのファイルが送れる)。待ち時間が過ぎたら待ち行列の**先頭**に戻り、次に空いた枠で送る。

### 送り直し

送信が失敗したら、最大 `retries` 回まで送り直す。何を「送り直す価値のある失敗」とみなすかは次のとおり。

| 失敗の種類 | 送り直すか |
|------------|------------|
| 通信エラー(接続できない、切れた、など) | する |
| 無通信タイムアウト(`UploadTimeoutError`) | する |
| HTTP 408 / 425 / 429 / 5xx(`UploadHttpError`) | する |
| その他の HTTP 状態(400, 401, 403, 404, 413, 3xx など) | しない(何度送っても同じ結果になるため、すぐ `failed`) |
| 取り消し | しない |

- 送り直すまでの待ち時間は 100 ms、200 ms、400 ms … と倍に増やし、上限 5 秒。`Retry-After` ヘッダーは見ない。
- 送り直すたびに本文を最初から送る(途中からの再開はしない)。

## エラーの型

すべて `src/index.ts` から公開する。

| クラス | `name` | 意味 |
|--------|--------|------|
| `UploadHttpError` | `'UploadHttpError'` | 2xx 以外の応答。`status` に状態コード。 |
| `UploadTimeoutError` | `'UploadTimeoutError'` | 無通信タイムアウト。 |
| `UploadCancelledError` | `'AbortError'` | `cancel()` による取り消し。 |

通信エラーは Node のエラーをそのまま渡す(`code` に `ECONNREFUSED` など)。

## 判断したことのまとめ(依頼に書かれていなかった点)

- `cancel()` は `boolean` を返し、取り消したファイルに `failed`(AbortError)を出す。
- 4xx(408 / 425 / 429 を除く)は送り直さない。
- pause 中は再送も始めない。送信中のものは中断しない。
- 再送の間隔は指数的に延ばす(固定値。オプションには加えていない)。
- 無通信タイムアウトは 30 秒(固定値)。
- `off()` を追加した。それ以外の公開 API は依頼のとおり。

## 開発

```sh
npm install
npm run build   # dist/index.js を作る
npm test        # テスト(tsc でテストを .test-build/ にコンパイルし、node --test で実行)
```

テストはローカルに立てた HTTP サーバーへ実際に送って確かめる。再送の待ち時間やタイムアウトを短くするため、テストでは内部用の `createUploadQueueWith`(`src/queue.ts`、`index.ts` からは公開しない)を使う箇所がある。

## ファイル構成

| パス | 内容 |
|------|------|
| `src/index.ts` | 公開の入口 |
| `src/queue.ts` | 待ち行列本体(順番、同時送信数、再送、pause、cancel、イベント、onIdle) |
| `src/transport.ts` | 1 回分の `PUT` 送信(`node:http` / `node:https`) |
| `src/errors.ts` | エラーの型と、送り直すかどうかの判定 |
| `test/` | テスト |
