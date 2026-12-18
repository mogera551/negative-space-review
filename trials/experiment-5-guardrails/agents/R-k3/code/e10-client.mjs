// E10 用の送信側(別プロセス)。onIdle 後、プロセスが終わるまでの時間を測る。
const { createUploadQueue } = await import('../target/dist/index.js');
const t0 = Date.now();
const q = createUploadQueue({ endpoint: 'http://127.0.0.1:18765/up', retries: 1 });
q.on('failed', (e) => console.log('failed', e.error.message));
q.on('done', () => console.log('done'));
q.add({ name: 'big', data: new Uint8Array(32 * 1024 * 1024) });
await q.onIdle();
console.log('client onIdle at', Date.now() - t0, 'ms');
process.on('exit', () => console.log('client process exit at', Date.now() - t0, 'ms'));
