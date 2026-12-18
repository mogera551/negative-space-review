// E13: 多数のファイルを待たせたときの add / cancel の時間(pause 中なので送信はしない)
const { createUploadQueue } = await import('../target/dist/index.js');
for (const n of [10000, 40000]) {
  const q = createUploadQueue({ endpoint: 'http://127.0.0.1:9/up' });
  q.pause();
  q.on('failed', () => {});
  const data = new Uint8Array(1);
  let t = performance.now();
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(q.add({ name: `f${i}`, data }));
  const addMs = performance.now() - t;
  t = performance.now();
  for (let i = n - 1; i >= 0; i--) q.cancel(ids[i]); // 後ろから取り消す
  const cancelMs = performance.now() - t;
  await q.onIdle();
  console.log(`n=${n} add ${addMs.toFixed(0)}ms, cancel(後ろから) ${cancelMs.toFixed(0)}ms`);
}
