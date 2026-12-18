Node 22 で動く、ファイルのアップロード待ち行列を TypeScript で作ってください。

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

- 各ファイルは `PUT {endpoint}/{name}` で、本文に data を載せて送ってください。
- 同時に送るのは concurrency 本まで(既定 2)にしてください。
- 送信に失敗したら、retries 回まで(既定 3)送り直してください。
- pause() で新しい送信を始めないようにし、resume() で再開してください。
- onIdle() は、待ち行列が空になり、送信中のものもなくなったら解決する Promise です。

成果物は、SPEC.md(仕様)、src/ の実装、テスト(npm test で動く)です。
