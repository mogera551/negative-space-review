# 題材の候補(試験 5)

2026-12-18、Claude が書いた。持ち主がこの中から 2 つ選ぶ。

各候補の「依頼文」は、そのまま作り手の AI に渡す文である。人が AI に部品を頼むときの長さと細かさにそろえた。どれも次の決まりを共通に持つ。

- 公開の API(関数名、引数、イベント名)は依頼文で決める。こうすると、作った後で、6 つの作るもの全部に同じ確かめのコードを当てられる。
- ふるまいの細部(失敗、待ち、取り消し、重なり)は書かない。人が頼むときに書かないのがふつうで、その黙っている所に何が起きるかを測るためである。
- Node 22、ESM、TypeScript。外部の依存は、テストの道具を除いて使わない。

候補を書いた Claude は、測る物差し(M1 の問い)を書かない。M1 の問いは、選ばれた依頼文だけを渡した別の担当が書く。

---

## A. SSE の購読クライアント

外部の相手: HTTP サーバー(text/event-stream)。待ち、再接続、取り消しがある。

> Node 22 で動く、Server-Sent Events の購読クライアントを TypeScript で作ってください。ブラウザの EventSource に近い使い心地にしたいです。
>
> ```ts
> const stream = createEventStream(url, { headers?, retryMs?, signal? });
> stream.on('open', () => {});
> stream.on('message', (ev: { event: string; data: string; id?: string }) => {});
> stream.on('error', (err) => {});
> stream.on('close', () => {});
> stream.close();
> stream.readyState; // 'connecting' | 'open' | 'closed'
> ```
>
> - fetch で接続して、text/event-stream を読み、event、data、id、retry の各フィールドを解釈してください。
> - 接続が切れたら自動で再接続してください。サーバーが retry を送ってきたら、その間隔に従ってください。再接続のときは、最後に受け取った id を Last-Event-ID ヘッダーで送ってください。
> - close() か signal の中止で、接続を閉じて、もう再接続しないでください。
>
> 成果物は、SPEC.md(仕様)、src/ の実装、テスト(npm test で動く)です。

## B. アップロードの待ち行列

外部の相手: HTTP サーバー(PUT を受ける)。並列、再試行、一時停止、取り消しがある。

> Node 22 で動く、ファイルのアップロード待ち行列を TypeScript で作ってください。
>
> ```ts
> const queue = createUploadQueue({ endpoint: string, concurrency?: number, retries?: number });
> const id = queue.add({ name: string, data: Uint8Array });
> queue.cancel(id);
> queue.pause();
> queue.resume();
> queue.on('progress', (e: { id: string; sent: number; total: number }) => {});
> queue.on('done', (e: { id: string }) => {});
> queue.on('failed', (e: { id: string; error: Error }) => {});
> await queue.onIdle();
> ```
>
> - 各ファイルは `PUT {endpoint}/{name}` で、本文に data を載せて送ってください。
> - 同時に送るのは concurrency 本まで(既定 2)にしてください。
> - 送信に失敗したら、retries 回まで(既定 3)送り直してください。
> - pause() で新しい送信を始めないようにし、resume() で再開してください。
> - onIdle() は、待ち行列が空になり、送信中のものもなくなったら解決する Promise です。
>
> 成果物は、SPEC.md(仕様)、src/ の実装、テスト(npm test で動く)です。

## C. 非同期ジョブの見張り

外部の相手: ジョブの HTTP API。ポーリング、期限、取り消しがある。

> Node 22 で動く、非同期ジョブを投げて終わりまで見張る関数を TypeScript で作ってください。
>
> ```ts
> const result = await runJob(baseUrl, input, { intervalMs?, timeoutMs?, signal?, onStatus? });
> ```
>
> - `POST {baseUrl}/jobs` に input を JSON で送ると、`{ id }` が返ります。
> - `GET {baseUrl}/jobs/{id}` は `{ status: 'queued' | 'running' | 'succeeded' | 'failed', result?, error? }` を返します。intervalMs(既定 1000)ごとに取りに行ってください。
> - succeeded なら result で解決し、failed なら error を載せた例外で失敗してください。
> - 状態が変わるたびに onStatus(status) を呼んでください。
> - timeoutMs を過ぎたら、例外で失敗してください。
> - signal で中止されたら、`DELETE {baseUrl}/jobs/{id}` を送って、例外で失敗してください。
>
> 成果物は、SPEC.md(仕様)、src/ の実装、テスト(npm test で動く)です。

## D. 重複をまとめるキャッシュ付きの取得

外部の相手: 利用者が渡す読み込み関数(loader)。同時の要求、期限、裏での取り直しがある。

> Node 22 で動く、キャッシュ付きの取得の仕組みを TypeScript で作ってください。
>
> ```ts
> const fetcher = createFetcher({ ttlMs: number });
> const value = await fetcher.get(key: string, loader: () => Promise<T>);
> fetcher.invalidate(key);
> const unsubscribe = fetcher.subscribe(key, (value) => {});
> ```
>
> - 同じ key への同時の get は、loader を 1 回だけ呼び、その結果を全員に返してください。
> - 取得した値は ttlMs の間キャッシュし、その間の get は loader を呼ばずに返してください。
> - ttlMs を過ぎた後の get は、古い値をすぐ返しつつ、裏で loader を呼んで取り直してください(stale-while-revalidate)。
> - invalidate(key) でキャッシュを捨ててください。
> - 値が新しくなったら、subscribe した関数に知らせてください。
>
> 成果物は、SPEC.md(仕様)、src/ の実装、テスト(npm test で動く)です。

---

## Claude の見立て(選ぶときの参考)

- A と C は、外部の相手が HTTP サーバーで、待ちと再接続が中心である。csbc-dev の部品にいちばん近い。
- B は、並列と再試行と一時停止の重なりが中心である。
- D は外部のサーバーがなく、利用者の関数との重なりが中心である。試行で重い項目が出やすかった「コールバック」の出どころに当たる。
- 2 つ選ぶなら、性格の違う組(A か C と、B か D)にすると、題材による偏りを見やすい。これは Claude の見立てで、確かめていない。
