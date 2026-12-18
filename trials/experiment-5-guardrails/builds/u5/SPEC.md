# SPEC.md — Server-Sent Events 購読クライアント 仕様

状態: **第 2 版**。`questions.md` の Q-01〜Q-27 は、すべて既定案を採用すると決まりました(人間の決定)。実装中に見つけた台帳にない分岐は `questions-2.md` の Q2-01〜 に書き、既定案で進めています(作業の指示による)。仮定は `assumptions.md`、分岐は `ledger.md` にあります。

## 出典の記法

| 記法 | 意味 |
|---|---|
| [依頼] | 依頼文に書かれていること |
| [決まり] | 「作業の決まり」に書かれていること |
| [WHATWG] | WHATWG HTML Living Standard「Server-sent events」の event stream の定義(この形式を採ることは仮定 A-01) |
| [補 A-xx] | 下書きで補った定義(`assumptions.md`) |
| [決定 Q-xx] | `questions.md` の Q-xx の既定案を、人間が採用したもの |
| [既定 Q2-xx] | `questions-2.md` の Q2-xx。実装中に見つけ、指示に従って既定案で進めたもの(確認待ち) |

---

## 1. 範囲と環境

- **SPEC-01** Node 22 で動く。TypeScript で、ESM で書く。[依頼][決まり]
- **SPEC-02** 実行時の依存は使わない。開発時の依存(TypeScript、テストの道具など)は使ってよい。[決まり]
- **SPEC-03** 入口は `src/index.ts`。`npm run build` で `dist/index.js` ができる。[決まり]
- **SPEC-04** テストは `npm test` で動く。[依頼]

## 2. 公開 API

```ts
function createEventStream(url: string | URL, options?: EventStreamOptions): EventStream;

interface EventStreamOptions {
  headers?: HeadersInit;   // Record<string,string> | Headers | [string,string][]
  retryMs?: number;
  signal?: AbortSignal;
}

interface EventStream {
  readonly readyState: 'connecting' | 'open' | 'closed';
  on(name: 'open', listener: () => void): void;
  on(name: 'message', listener: (ev: { event: string; data: string; id?: string }) => void): void;
  on(name: 'error', listener: (err: EventStreamError) => void): void;
  on(name: 'close', listener: () => void): void;
  close(): void;
}

class EventStreamError extends Error {
  readonly kind: 'network' | 'http' | 'content-type' | 'end';
  readonly status?: number;
  readonly willRetry: boolean;
  // cause は Error の標準のプロパティ
}
```

- **SPEC-10** `createEventStream(url, options)` はストリームのオブジェクトを返す。url は string か URL。options は省略でき、省略は `{}` と同じ。options の 3 項目はすべて省略でき、`undefined` は省略と同じ。[依頼][決定 Q-14]
  - url が URL のときは、生成の時点で写しを取る。後から元の URL を書き換えても影響しない。[既定 Q2-10]
- **SPEC-11** `stream.on(name, listener)` でリスナーを登録する。[依頼][決定 Q-21]
  - name は `'open' | 'message' | 'error' | 'close'`。ほかの名前は TypeError を投げる。
  - listener が関数でなければ TypeError を投げる。[既定 Q2-09]
  - 名前と listener の検査は、'closed' の後でも行う。[既定 Q2-09]
  - 同じ name に同じ関数を 2 回以上登録しても、1 回だけ呼ぶ。
  - 配信の途中で登録したリスナーは、次の配信から呼ぶ。
  - 戻り値はない(void)。登録を外す `off()` は作らない。
- **SPEC-12** `'message'` のリスナーは `{ event, data, id? }` を受け取る。[依頼]
  - type が "message" 以外の名前付きイベントも含め、すべてのイベントを `'message'` に届ける。`event` に type を入れる。[決定 Q-01]
  - `id` は配信の時点の last event ID(SPEC-55)。前のイベントから引き継いだ値も含む。一度も id を受け取っていないときと、空文字のときは `undefined`(プロパティを持たない)。[決定 Q-02]
  - 1 つのメッセージにつき、凍結した(Object.freeze)オブジェクトを 1 つ作り、全リスナーに同じものを渡す。[既定 Q2-17]
- **SPEC-13** `'error'` のリスナーは `EventStreamError` を 1 つ受け取る。発火の条件は SPEC-60。[依頼][決定 Q-05]
- **SPEC-14** `'open'` と `'close'` のリスナーは引数を受け取らない。[依頼]
- **SPEC-15** `stream.close()` で購読を終える(SPEC-40)。[依頼]
- **SPEC-16** `stream.readyState` は `'connecting' | 'open' | 'closed'` のどれか。[依頼]
- **SPEC-17** 最初の接続は `createEventStream` の呼び出しで始める。[補 A-06]
- **SPEC-18** 生成時の引数の検査。次のときは `createEventStream` が同期に例外を投げ、接続しない。[決定 Q-14][決定 Q-12]
  - url が string でも URL でもない: TypeError
  - url が URL として解釈できない、または http: と https: 以外のスキーム: TypeError
  - options が object でない(null、数値、文字列など): TypeError
  - headers が `new Headers(headers)` で受け付けられない: TypeError(Headers の投げたもの)
  - retryMs が number でない: TypeError
  - retryMs が 0 以上 2147483647 以下の整数でない(負、NaN、±Infinity、小数、2147483647 を超える): RangeError
  - signal が AbortSignal でない: TypeError
- **SPEC-19** リスナーの呼び出し [決定 Q-19][決定 Q-20][補 A-07]
  - 呼び出しは同期で、登録した順。配信を始めた時点のリスナーの一覧に対して呼ぶ。
  - リスナーが同期に例外を投げたら、捕まえて、ほかのリスナーの呼び出しと読み取りを続ける。例外は `queueMicrotask` で投げ直す(Node の EventTarget と同じ。処理されなければ uncaughtException になる)。
  - リスナーの戻り値は待たない。戻り値が reject する Promise(thenable)なら、その理由を `queueMicrotask` で投げ直す。
  - その名前のリスナーがないときは何もしない。`'error'` も同じ。
  - リスナーの中で `close()` が呼ばれたら、同じイベントの残りのリスナーも呼ばない(`'close'` のリスナーは除く)。[既定 Q2-18]

## 3. 接続

- **SPEC-20** `fetch` で接続する。メソッドは GET、リクエストの本文はない。接続先は、最初も再接続も、生成時の url(リダイレクトの後の url ではない)。リダイレクトは fetch の既定のとおり追う。[依頼][補 A-13][決定 Q-24]
- **SPEC-21** 応答の本文を text/event-stream として読む。応答は、SPEC-24 のステータスの検査、SPEC-25 の Content-Type の検査の順に調べ、両方を通ったら受け入れる。[依頼][決定 Q-08][決定 Q-09][既定 Q2-02]
- **SPEC-22** 応答を受け入れるたびに(再接続も含む)、`readyState` を `'open'` にし、`'open'` を発火する。[補 A-04][決定 Q-03]
- **SPEC-23** 同時に存在する接続は 1 本まで。再接続は前の接続が切れた後に始める。[補 A-05]
- **SPEC-24** HTTP ステータスの扱い [決定 Q-08][既定 Q2-01]

  | ステータス | 扱い | 'error' の kind |
  |---|---|---|
  | 200 | 次の検査(SPEC-25)へ | — |
  | 204 | 閉じる | 'http' |
  | 408、429、500〜599 | 再接続する | 'http' |
  | 200 と 204 以外の 2xx、3xx(fetch が追わなかったもの)、408 と 429 以外の 4xx、600 以上 | 閉じる | 'http' |

  fetch は 1xx の応答を返さない(Fetch の規格)。200 だけを受け入れるので、受け入れた応答の body は null にならない(Fetch の規格: null の body は 101、103、204、205、304 だけ)。
  Retry-After ヘッダーは使わない。
- **SPEC-25** Content-Type の扱い。値の最初の `;` より前を取り、前後の空白を除き、大文字小文字を区別せずに `text/event-stream` と比べる。一致しないとき、ヘッダーがないときは閉じる('error' の kind は 'content-type')。[決定 Q-09]
- **SPEC-26** リクエストのヘッダー [決定 Q-23][決定 Q-22]
  - 利用者の headers は、生成の時点で写しを取る。後から元の Headers を書き換えても影響しない。
  - 利用者が Accept を指定していなければ `Accept: text/event-stream` を付ける。Cache-Control は付けない。
  - Last-Event-ID は次の表で決める(last event ID は SPEC-55)。

  | last event ID | 利用者の headers に Last-Event-ID | 送る Last-Event-ID |
  |---|---|---|
  | まだ id を受け取っていない(最初の接続を含む) | ある | 利用者の値 |
  | まだ id を受け取っていない | ない | 付けない |
  | 空文字(`id:` でリセットされた) | ある・ない | 付けない [既定 Q2-05] |
  | 空白(U+0020)とタブだけでできている | ある・ない | 付けない [既定 Q2-04] |
  | それ以外の値 | ある・ない | 受け取った値(SPEC-27 で符号化) |

- **SPEC-27** Last-Event-ID の値は、id を UTF-8 のバイト列にし、1 バイトを 1 文字(U+0000〜U+00FF)にした文字列として送る。送られるバイトはブラウザと同じになる。U+0080 以上の文字はすべてこの方法で送る。値の前後の空白とタブは fetch が取り除く。これは fetch の制約として受け入れる。[決定 Q-22][既定 Q2-03]
- **SPEC-28** タイムアウトは置かない。応答のヘッダーを待つ時間にも、無通信の時間にも上限を設けない。[決定 Q-10]
  - 理由: SSE のストリームは長い無通信が正常であり、ブラウザの EventSource も置かない。公開 API は依頼どおりとし、利用者は `signal`(`AbortSignal.timeout()` など)で全体に上限を掛けられる。
  - 注意: TCP が半開きになると、止まったまま気づけない。
- **SPEC-29** 受け入れなかった応答の本文は捨てる(cancel)。[補 A-12]

## 4. 再接続

- **SPEC-30** 次のときに再接続する。[依頼][補 A-02][決定 Q-07][決定 Q-08]
  - 本文の読み取りが失敗した('error' の kind は 'network')[既定 Q2-06]
  - サーバーが本文を終えた(kind は 'end')
  - fetch がネットワークの理由で reject した。リダイレクトの回数の超過も含む(kind は 'network')
  - SPEC-24 で「再接続する」としたステータス(kind は 'http')
- **SPEC-31** 再接続間隔の初期値は `retryMs`(ミリ秒)。既定は 3000。[補 A-03][決定 Q-12]
- **SPEC-32** サーバーが retry を送ってきたら、以降の再接続間隔はその値(ミリ秒)に従う。値は後の再接続にも持ち越す。値が空なら無視する。2147483647 を超える値は 2147483647 にする。[依頼][WHATWG][決定 Q-13]
- **SPEC-33** 再接続のときは、最後に受け取った id を `Last-Event-ID` ヘッダーで送る。詳しくは SPEC-26 と SPEC-27。[依頼][補 A-08]
- **SPEC-34** 切断してから次の fetch を始めるまでの間(再接続待ち)の `readyState` は `'connecting'`。[決定 Q-04]
- **SPEC-35** 再接続の回数に上限を置かず、間隔は伸ばさない(固定)。間隔が 0 でも最低の待ち時間は足さない。[決定 Q-11]
  - 理由: 依頼は自動の再接続を求め、止める手段として `close()` と `signal` を用意している。サーバーの retry にはそのまま従う。ブラウザの EventSource も上限を置かない。
  - 注意: `retry: 0` とすぐ失敗する接続が重なると、間を置かずに再接続を続ける。
  - 再接続待ちのタイマーは Node のプロセスを生かし続ける(unref しない)。[既定 Q2-08]
- **SPEC-36** 再接続の後に同じ id のイベントが来ても、取り除かずに配信する。[決定 Q-26]

## 5. 終了

- **SPEC-40** `close()` で接続を閉じ、もう再接続しない。接続中(fetch の応答待ち)、受信中、再接続待ちのどの時点でも同じ。`readyState` は `'closed'` になる。`'close'` は `close()` の中で同期に発火する。[依頼][決定 Q-06]
- **SPEC-41** `signal` の中止は `close()` と同じ扱い。どちらも `'error'` は出さない。[依頼][決定 Q-17]
- **SPEC-42** `'closed'` は終わりの状態で、ほかの状態には戻らない。[依頼]
- **SPEC-43** `'close'` は、`readyState` が `'closed'` になったときに全体で 1 回だけ発火する。`'closed'` の後の `close()` と signal の中止は何もしない。[決定 Q-06][決定 Q-16]
- **SPEC-44** 生成の時点で signal が中止済みなら、接続しない。`readyState` は最初から `'closed'`。`'close'` を次のマイクロタスクで 1 回発火する。[決定 Q-15]
- **SPEC-45** `'closed'` になった後は、`'close'` のほかに何も発火しない。[決定 Q-18]
  - リスナーの中で `close()` が呼ばれたら、同じチャンクに残っているイベントは配信しない。
  - `'close'` を出し終えた後に `on()` で登録したリスナーは呼ばない(登録はする)。
  - 閉じてから `'close'` を出すまでの間(中止済みの signal で生成した直後、閉じる失敗の `'error'` のリスナーの中)に登録した `'close'` のリスナーは呼ぶ。[既定 Q2-19]
- **SPEC-46** 閉じる失敗(SPEC-24 と SPEC-25 の「閉じる」)のときは、`readyState` を `'closed'` にしてから `'error'`(willRetry: false)を発火し、続けて `'close'` を発火する。[決定 Q-05][決定 Q-06][既定 Q2-07]
  - 再接続する失敗(SPEC-30)のときは、再接続待ちに移り、タイマーを掛けてから `'error'`(willRetry: true)を発火する。リスナーの中の `close()` はタイマーを止める。[既定 Q2-07]
- **SPEC-47** 後始末(本文や reader の cancel)の失敗は捨て、どこにも知らせない。[決定 Q-27]

## 6. イベントストリームの解釈 [WHATWG]

この節は仮定 A-01 に基づきます。

- **SPEC-50** 本文は UTF-8 として逐次復号する。不正なバイト列は U+FFFD に置き換える。マルチバイト文字がチャンクの境目で分かれていても、正しく復号する。Content-Type の charset は使わない。
- **SPEC-51** 各接続の本文の先頭にある U+FEFF(BOM)を 1 つだけ取り除く。先頭以外の U+FEFF は取り除かない。
- **SPEC-52** 行末は CRLF、LF、CR のどれか。CR と LF がチャンクの境目で分かれていても、1 つの行末として扱う。
- **SPEC-53** 行の解釈
  - a. 空行: イベントを配信する(SPEC-55)。
  - b. `:` で始まる行: コメントとして無視する。
  - c. `:` を含む行: 最初の `:` より前をフィールド名、後を値とする。値の先頭が U+0020 なら 1 つだけ取り除く。
  - d. `:` を含まない行: 行全体をフィールド名とし、値は空文字とする。
- **SPEC-54** フィールドの処理。名前は大文字と小文字を区別し、完全に一致したものだけを扱う。
  - `event`: event type バッファを値で置き換える。
  - `data`: data バッファに、値と LF を足す。
  - `id`: 値に U+0000 を含まなければ、last event ID バッファを値で置き換える(空文字なら空にする)。含むなら無視する。
  - `retry`: 値が 1 文字以上の ASCII 数字(0〜9)だけなら、10 進の整数として再接続間隔をその値にする(SPEC-32 の上限を適用)。イベントの配信は待たない。空、または数字以外を含むなら無視する。[決定 Q-13]
  - 上のどれでもない名前: 無視する。
- **SPEC-55** 配信(空行のとき)
  1. last event ID を last event ID バッファの値にする(data バッファが空でも行う)。
  2. data バッファが空なら、data バッファと event type バッファを空にして終わる(配信しない)。
  3. data バッファの末尾の LF を 1 つ取り除く。
  4. type は、event type バッファが空なら `"message"`、空でなければその値。
  5. `'message'` に配信する(SPEC-12)。
  6. data バッファと event type バッファを空にする。last event ID バッファはそのまま残す。
- **SPEC-56** 本文が終わったら(切断も含む)、空行で閉じられていないフィールドと、行末のない行は捨てる。配信も last event ID の更新もしない。
- **SPEC-57** last event ID と再接続間隔は、再接続をまたいで持ち越す。data バッファ、event type バッファ、行の途中の文字、復号の途中のバイトは、接続ごとに空から始める。last event ID バッファは、新しい接続の始めに last event ID の値に戻す。[WHATWG][補 A-08]
- **SPEC-58** 行と data バッファの長さに上限を置かない。[決定 Q-25] 注意: おかしなサーバーがメモリを使い切らせることがある。

## 7. エラー

- **SPEC-60** `'error'` は、接続の失敗と切断のたびに発火する(再接続するときも、閉じるときも、サーバーが本文を正常に終えたときも)。`close()` と signal の中止では発火しない。[決定 Q-05][決定 Q-17]

  | 起きたこと | kind | status | willRetry | cause |
  |---|---|---|---|---|
  | fetch がネットワークの理由で reject | 'network' | なし | true | fetch が投げたもの |
  | 本文の読み取りが失敗 | 'network' | なし | true | reader が投げたもの |
  | サーバーが本文を終えた | 'end' | なし | true | なし |
  | ステータスが「再接続する」 | 'http' | ステータス | true | なし |
  | ステータスが「閉じる」 | 'http' | ステータス | false | なし |
  | Content-Type が一致しない | 'content-type' | 200 | false | なし |

- **SPEC-61** `EventStreamError` は `Error` を継承し、`name` は `'EventStreamError'`。`src/index.ts` から公開する。[決定 Q-05]
