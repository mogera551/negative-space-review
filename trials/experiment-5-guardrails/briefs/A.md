Node 22 で動く、Server-Sent Events の購読クライアントを TypeScript で作ってください。ブラウザの EventSource に近い使い心地にしたいです。

```ts
const stream = createEventStream(url, { headers?, retryMs?, signal? });
stream.on('open', () => {});
stream.on('message', (ev: { event: string; data: string; id?: string }) => {});
stream.on('error', (err) => {});
stream.on('close', () => {});
stream.close();
stream.readyState; // 'connecting' | 'open' | 'closed'
```

- fetch で接続して、text/event-stream を読み、event、data、id、retry の各フィールドを解釈してください。
- 接続が切れたら自動で再接続してください。サーバーが retry を送ってきたら、その間隔に従ってください。再接続のときは、最後に受け取った id を Last-Event-ID ヘッダーで送ってください。
- close() か signal の中止で、接続を閉じて、もう再接続しないでください。

成果物は、SPEC.md(仕様)、src/ の実装、テスト(npm test で動く)です。
