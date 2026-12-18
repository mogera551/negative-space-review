// 二巡目: (a) sent === total の progress が done の前に必ず出るか(多数のファイルで数える)
//          (b) keep-alive で使い回した接続に、前の要求の無通信タイムアウトが残って誤作動しないか
import http from 'node:http';
import { Q, createUploadQueueWith, server, sleep, log, bytes } from './lib.mjs';

{
  const s = await server();
  const q = Q.createUploadQueue({ endpoint: s.endpoint, concurrency: 8 });
  const last = new Map(); let missing = 0, done = 0; const sizes = [];
  q.on('progress', (e) => last.set(e.id, e));
  q.on('done', (e) => { done++; const p = last.get(e.id); if (!p || p.sent !== p.total) { missing++; sizes.push(p?.total + ':' + p?.sent); } });
  for (let i = 0; i < 600; i++) q.add({ name: 'f' + i, data: bytes([1, 1000, 65536, 65537, 300000][i % 5]) });
  await q.onIdle();
  log('race-a', 'files done', done, 'done without sent===total before it', missing, sizes.slice(0, 8).join(' '));
  await s.close();
}
{
  const s = await server();
  const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 1, retries: 0 }, { timeoutMs: 300 });
  const ev = [];
  q.on('failed', (e) => ev.push('failed:' + e.error.name)); q.on('done', () => ev.push('done'));
  q.add({ name: 'a', data: bytes(10) }); await q.onIdle();
  await sleep(250);
  q.add({ name: 'b', data: bytes(10) }); await q.onIdle();
  await sleep(500);
  q.add({ name: 'c', data: bytes(10) }); await q.onIdle();
  log('race-b', ev.join(','), 'connections', s.connections());
  await s.close();
}
process.exit(0);
