// 入力の構造まわり: S-32 SharedArrayBuffer / S-31 部分ビュー / S-30 別 realm / S-11 userinfo / S-09 空の query /
// S-03 継承したキー / S-10 空白・大文字スキーム / S-17 retries -0 / S-08 空の fragment / F-16 add 失敗後の待ち行列
import vm from 'node:vm';
import { createUploadQueue, httpServer, record, race } from './lib.mjs';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); process.exit(3); });
const bodies = [];
const srv = await httpServer((req, res, i) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => { bodies[i] = Buffer.concat(chunks); res.writeHead(200); res.end(); });
});
const host = srv.url.replace('http://', '');
const tryCreate = (label, opts) => { try { createUploadQueue(opts); console.log(label, 'accepted'); } catch (e) { console.log(label, e.name); } };

// S-31 部分ビュー
{
  const q = createUploadQueue({ endpoint: srv.url });
  const whole = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);
  q.add({ name: 'sub', data: whole.subarray(2, 5) });
  await q.onIdle();
  console.log('S-31 subarray body =', [...bodies[srv.reqs.length - 1]], 'header CL =', srv.reqs.at(-1).headers['content-length']);
}
// S-30 別 realm
{
  const q = createUploadQueue({ endpoint: srv.url });
  const other = vm.runInNewContext('new Uint8Array([9,9])');
  try { q.add({ name: 'realm', data: other }); await q.onIdle(); console.log('S-30 other realm accepted, body =', [...bodies[srv.reqs.length - 1]]); } catch (e) { console.log('S-30', e.name, e.message); }
}
// S-11 userinfo
{
  const q = createUploadQueue({ endpoint: `http://user:pa%20ss@${host}/up` });
  q.add({ name: 'u', data: new Uint8Array(1) });
  await q.onIdle();
  const h = srv.reqs.at(-1).headers;
  console.log('S-11 headers sent:', Object.keys(h).join(','), 'authorization=', h.authorization);
}
// S-09 空の query
{
  const q = createUploadQueue({ endpoint: `${srv.url}/up?` });
  q.add({ name: 'q', data: new Uint8Array(1) });
  await q.onIdle();
  console.log('S-09 empty query -> request url:', srv.reqs.at(-1).url);
}
// S-03 継承したキー
{
  const proto = { concurrency: 1, retries: 0 };
  const opts = Object.create(proto); opts.endpoint = srv.url;
  const q = createUploadQueue(opts);
  console.log('S-03 inherited keys accepted (no throw)');
  tryCreate('S-03 inherited concurrency:"x" ->', Object.assign(Object.create({ concurrency: 'x' }), { endpoint: srv.url }));
}
// S-10
tryCreate('S-10 "  HTTP://h/  " ->', { endpoint: `  HTTP://${host}/x\n` });
tryCreate('S-10 "ht\\ntp://h" ->', { endpoint: `ht\ntp://${host}/x` });
// S-08
tryCreate('S-08 empty fragment ->', { endpoint: `${srv.url}/x#` });
// S-17 / S-16
tryCreate('S-17 retries -0 ->', { endpoint: srv.url, retries: -0 });
tryCreate('S-16 concurrency -0 ->', { endpoint: srv.url, concurrency: -0 });
tryCreate('S-14 concurrency new Number(2) ->', { endpoint: srv.url, concurrency: new Number(2) });
// F-16
{
  const q = createUploadQueue({ endpoint: srv.url });
  const before = srv.reqs.length;
  for (const name of ['', '.', '..', '\uD800']) { try { q.add({ name, data: new Uint8Array(1) }); } catch (e) { /* */ } }
  console.log('F-16 after rejected adds: onIdle', await race(q.onIdle(), 200), 'requests added:', srv.reqs.length - before);
}
// S-32 SharedArrayBuffer(最後に。落ちるかもしれない)
{
  const q = createUploadQueue({ endpoint: srv.url, retries: 0 });
  const ev = record(q);
  const sab = new Uint8Array(new SharedArrayBuffer(4)); sab.set([1, 2, 3, 4]);
  try { q.add({ name: 'sab', data: sab }); } catch (e) { console.log('S-32 add threw', e.name); }
  const r = await race(q.onIdle(), 2000);
  console.log('S-32 SAB onIdle', r, 'events', JSON.stringify(ev), 'body', bodies[srv.reqs.length - 1] ? [...bodies[srv.reqs.length - 1]] : null);
}
await srv.close();
process.exit(0);
