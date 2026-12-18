# SSE 購読クライアント 仕様

Node 22 で動く Server-Sent Events (SSE) の購読クライアント。ブラウザの `EventSource` に近い使い心地にする。
ストリームの解釈は WHATWG HTML 標準の
[Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) に従う。
標準と違う動きをするところは「標準との違い」にまとめた。

- 実行環境: Node.js 22 以上。ESM のみ。
- 実行時の依存はない(グローバルの `fetch`、`Headers`、`TextDecoder`、`AbortController` だけを使う)。
- 入口: `src/index.ts`(ビルド後は `dist/index.js`)。

## 1. API

```ts
import { createEventStream } from 'sse-stream-client';

const stream = createEventStream(url, { headers?, retryMs?, signal? });
stream.on('open', () => {});
stream.on('message', (ev: { event: string; data: string; id?: string }) => {});
stream.on('error', (err) => {});
stream.on('close', () => {});
stream.close();
stream.readyState; // 'connecting' | 'open' | 'closed'
```

### 1.1 `createEventStream(url, options?)`

| 引数 | 型 | 説明 |
|---|---|---|
| `url` | `string \| URL` | 接続先。`http:` か `https:` の絶対 URL。 |
| `options.headers` | `Headers` / オブジェクト / `[name, value][]` | 追加のリクエストヘッダー。 |
| `options.retryMs` | `number` | 再接続までの待ち時間の初期値(ミリ秒)。省略時は `3000`(`DEFAULT_RETRY_MS`)。`0` も可。 |
| `options.signal` | `AbortSignal` | 中止すると `close()` と同じ動きになる。 |

- 戻り値は `EventStream`。呼んだ直後の `readyState` は `'connecting'`。
- 実際の接続はマイクロタスクで始める。だから、`createEventStream()` のすぐ後に `on()` で登録したリスナーは、最初のイベントから受け取れる。
- 次の場合は、同期的に `TypeError` を投げる。
  - `url` が URL として解釈できない、相対 URL である、`http:`/`https:` 以外である。
  - `retryMs` が数値でない、有限でない、負である。
  - `signal` が `AbortSignal` でない。

### 1.2 `EventStream`

| メンバー | 説明 |
|---|---|
| `on(name, listener)` | リスナーを登録する。戻り値は `this` なので、続けて書ける。同じ関数を二重に登録しても 1 回として扱う。 |
| `off(name, listener)` | リスナーを外す。戻り値は `this`。 |
| `close()` | 接続を閉じ、以後は再接続しない。何回呼んでもよい(2 回目以降は何もしない)。 |
| `readyState` | `'connecting'` / `'open'` / `'closed'`。 |
| `lastEventId` | 最後に受け取ったイベント ID。ない場合は `''`。 |
| `url` | 正規化した接続先 URL(`URL#href`)。 |

イベント名は `open`、`message`、`error`、`close` の 4 つ。これ以外の名前を渡すと `TypeError` を投げる。

### 1.3 イベント

| イベント | 引数 | いつ起きるか |
|---|---|---|
| `open` | なし | 接続に成功したとき(200 応答で、Content-Type が `text/event-stream`)。再接続のたびに起きる。 |
| `message` | `{ event, data, id? }` | イベントを 1 つ受け取ったとき。`event:` で名前の付いたイベントも、すべてここに来る。 |
| `error` | `EventStreamError` | 接続に失敗したとき、または接続が切れたとき。再接続するかどうかは `err.willReconnect` で分かる。 |
| `close` | なし | 閉じた状態(`'closed'`)になったとき。1 つのストリームで必ず 1 回だけ起きる。 |

`message` の中身:

- `event`: `event:` フィールドの値。送られてこなかったときや空のときは `'message'`。
- `data`: `data:` 行の値を `\n` でつないだもの。
- `id`: そのイベントを送り出した時点の「最後のイベント ID」。`EventSource` の `lastEventId` と同じで、前のイベントで受け取った ID も引き継ぐ。空のときはプロパティ自体を付けない。

### 1.4 `EventStreamError`

`Error` を継承する。

| プロパティ | 説明 |
|---|---|
| `code` | `'network'`: fetch が失敗した、または読み込みの途中で接続が切れた。<br>`'disconnected'`: サーバーがレスポンスを正常に終えた。<br>`'http_status'`: ステータスが 200 でなかった。<br>`'content_type'`: Content-Type が `text/event-stream` でなかった。 |
| `status` | HTTP ステータス(`http_status` と `content_type` のとき)。 |
| `willReconnect` | `true` なら、このあと再接続する。`false` ならもう閉じている。 |
| `cause` | 元になった例外(`network` のとき)。 |

## 2. 状態遷移

```
             create
               │
               ▼
        ┌─ connecting ◄──────────────┐
        │      │ 200 + event-stream   │ 切断 / ネットワークエラー /
        │      ▼                      │ 再試行するステータス
        │     open ───────────────────┘  (error → retry の時間だけ待つ)
        │      │
        ▼      ▼
       closed  ◄── close() / signal の中止 / 致命的な応答
```

- `open` リスナーが呼ばれる時点で、`readyState` はもう `'open'` になっている。
- 再接続する場合: まず `readyState` を `'connecting'` にし、`error` を出してから、待ち時間を計り始める。
- 致命的なエラーの場合: まず `readyState` を `'closed'` にし、`error` を出し、続けて `close` を出す。
- `close()` を呼んだ場合: `readyState` を `'closed'` にし、`close` をその場で(同期的に)出す。`error` は出さない。

## 3. 接続

- `fetch(url, { method: 'GET', headers, redirect: 'follow', signal })` で接続する。
- リクエストヘッダー:
  - `Accept: text/event-stream`(利用者が `Accept` を渡したときは、そちらを使う)
  - `Cache-Control: no-store`(利用者が `Cache-Control` を渡したときは、そちらを使う)
  - 利用者が渡した `headers`
  - `Last-Event-ID`(最後のイベント ID が空でないときだけ。4 章を参照)
- 応答の扱い:

| 応答 | 動き |
|---|---|
| 200 で、Content-Type の本体部分が `text/event-stream`(大文字小文字は区別せず、`; charset=...` などの引数は無視) | 開く(`open`)。 |
| 408 / 429 / 500 / 502 / 503 / 504 | `error`(`http_status`、`willReconnect: true`)を出して再接続する。 |
| 上記以外のステータス(204、3xx の最終応答、4xx、そのほかの 5xx など) | `error`(`http_status`、`willReconnect: false`)を出して閉じる。 |
| 200 だが Content-Type が違う、または付いていない | `error`(`content_type`、`willReconnect: false`)を出して閉じる。 |
| fetch が例外を投げた(DNS 失敗、接続拒否など) | `error`(`network`、`willReconnect: true`)を出して再接続する。 |
| 開いたあと、本文の読み込みが例外で終わった(接続リセットなど) | `error`(`network`、`willReconnect: true`)を出して再接続する。 |
| 開いたあと、本文が正常に終わった | `error`(`disconnected`、`willReconnect: true`)を出して再接続する。 |

## 4. 再接続と Last-Event-ID

- 再接続までの待ち時間は、最初は `options.retryMs`(省略時は 3000ms)。
- ストリームで正しい `retry:` フィールドを受け取ったら、それ以降の待ち時間はその値になる。この値は、そのあとの接続でも使い続ける。
- 待ち時間は毎回同じで、指数バックオフはしない(サーバーが指定した間隔にそのまま従うため)。
- 再接続の回数に上限はない。止めるには `close()` を呼ぶか、`signal` を中止する。
- 最後のイベント ID:
  - 初期値は、`options.headers` に入っている `Last-Event-ID` の値(ヘッダー名の大文字小文字は問わない)。ない場合は `''`。これを使うと、前回の続きから購読し直せる。
  - イベントの区切り(空行)に来たとき、そのブロックに `id:` があれば、その値で更新する。`data` がなく、イベントを送り出さないブロックでも更新する。
  - `id:` の値が空なら `''` に戻る。それ以降は `Last-Event-ID` を送らない。
  - 再接続のときは、その時点の値が空でなければ `Last-Event-ID` ヘッダーとして送る。

## 5. ストリームの解釈(`EventStreamParser`)

WHATWG の「Interpreting an event stream」に従う。

- バイト列は UTF-8 として逐次デコードする。チャンクの境目で分かれた多バイト文字も正しく扱う。不正なバイトは U+FFFD に置き換える。先頭の BOM は 1 つだけ取り除く。
- 行の終わりは CRLF、LF、CR のどれでもよく、混ざっていてもよい。CRLF の CR と LF が別のチャンクに分かれていても、改行 1 つとして扱う。
- 1 行ごとの扱い:
  - 空行: イベントを送り出す(下記)。
  - `:` で始まる行: コメントとして捨てる。
  - `:` を含む行: 最初の `:` より前がフィールド名、後ろが値。値の先頭が空白 1 つなら、その 1 つだけを取り除く。
  - `:` を含まない行: 行全体をフィールド名とし、値は空文字にする。
- フィールド(名前は大文字小文字を区別する):
  - `event`: イベント名のバッファーに入れる。
  - `data`: データのバッファーに追加する。2 行目以降は前に `\n` をはさむ。
  - `id`: 値に NULL(U+0000)が入っていなければ、ID のバッファーに入れる。
  - `retry`: 値が ASCII 数字だけ(1 文字以上)のときに限り、再接続の待ち時間(ミリ秒)にする。それ以外は無視する。
  - それ以外: 無視する。
- イベントの送り出し:
  1. 最後のイベント ID を、ID のバッファーの値で更新する。
  2. このブロックに `data` が 1 行もなければ、イベント名のバッファーを空にして終わる(イベントは送り出さない)。
  3. それ以外なら `{ event, data, id? }` を送り出し、データとイベント名のバッファーを空にする。
- ストリームの終わりに、まだ空行で区切られていないイベントが残っていたら捨てる。そのブロックの `id:` も反映しない。

## 6. 閉じる

- `close()`、または `signal` の中止で、次のことをする。
  - 通信中の fetch や本文の読み込みを中止する(`AbortController`)。
  - 予約していた再接続のタイマーを取り消す。
  - `signal` に付けた `abort` リスナーを外す。
  - `readyState = 'closed'` にして、`close` を 1 回出す。
- これ以降は、`open`、`message`、`error` は出ない。`message` リスナーの中で `close()` を呼んだ場合、同じチャンクに入っていた残りのイベントも送り出さない。
- 作成した時点で `signal` がもう中止されていた場合は、接続しない。マイクロタスクで `close` を出す。

## 7. リスナーの例外

- リスナーが例外を投げても、ほかのリスナーの呼び出しやストリームの処理は続ける。
- その例外は、マイクロタスクで投げ直して「捕まえられなかった例外」として報告する(Node の `EventTarget` と同じ考え方)。黙って捨てることはしない。
- `error` リスナーが 1 つもなくても、例外は投げない(Node の `EventEmitter` とは違う)。

## 8. 標準(`EventSource`)との違い

| 項目 | `EventSource` | このクライアント | 理由 |
|---|---|---|---|
| 名前付きイベント | イベント名ごとに `addEventListener(name)` | すべて `message` に来て、`ev.event` で区別する | 依頼された API の形に合わせた。 |
| 5xx などの応答 | 閉じる | 408/429/500/502/503/504 は再接続する | サーバーの再起動中などで、すぐに購読が止まってしまうのを避けるため。 |
| 閉じたことの通知 | なし | `close` イベント | 依頼された API の形に合わせた。 |
| エラーの中身 | 情報のない `Event` | `EventStreamError`(`code`/`status`/`willReconnect`) | 呼び出し側で判断できるようにするため。 |
| 任意のヘッダー | 送れない | `options.headers` で送れる | Node から認証ヘッダーなどを付けたいため。 |
| `withCredentials` | あり | なし | Node には関係しない。 |

## 9. やらないこと

- GET 以外のメソッドや、リクエストボディを付けること。
- 受信がしばらくないときのタイムアウト(ハートビートの監視)。
- `Retry-After` ヘッダーを解釈すること。
- 1 行やイベント 1 つの大きさを制限すること(信頼できないサーバーにつなぐ場合は、利用者側で対策する)。
- 指数バックオフや、再接続の回数の上限。

## 10. ビルドとテスト

- `npm run build`: `src/` を `dist/` にコンパイルする(`dist/index.js` と型定義)。
- `npm test`: `src/` と `test/` を `build-test/` にコンパイルし、`node --test` で実行する。
  - `test/parser.test.ts`: パーサーの単体テスト(改行の種類、チャンクの分かれ方、UTF-8、BOM、コメント、id/retry の扱いなど)。
  - `test/client.test.ts`: ローカルの `node:http` サーバーを相手にした結合テスト(open/message、ヘッダー、再接続、retry、Last-Event-ID、応答ステータスごとの扱い、close/signal、引数の検証、リスナーの例外)。
