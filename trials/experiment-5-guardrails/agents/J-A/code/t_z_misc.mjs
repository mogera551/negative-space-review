// Z の小さな確かめ: B-009 B-078 B-010 B-053 B-042 B-069 B-035 B-047 B-066 B-050 B-075
import { load, startServer, sse, sleep, errInfo, record } from './common.mjs';
const Z = await load('Z');

// B-009/B-078: 配信中に off した後ろのリスナー
{
  const srv = await startServer((req, res) => {
    sse(res);
    res.write('data: a\n\n');
  });
  const s = Z.createEventStream(srv.url);
  const log = [];
  const l2 = (m) => log.push('L2 ' + m.data);
  s.on('message', (m) => {
    log.push('L1 ' + m.data);
    s.off('message', l2);
  });
  s.on('message', l2);
  await sleep(300);
  s.close();
  await srv.close();
  console.log('B-009 off during dispatch:', log.join(' | '));
}
// B-010/B-053: off の名前
{
  const s = Z.createEventStream('http://127.0.0.1:1/', { retryMs: 100000 });
  for (const n of ['foo', 'Message', undefined, 'toString', '__proto__']) {
    try {
      s.off(n, () => {});
      console.log(`off(${String(n)}): no throw`);
    } catch (e) {
      console.log(`off(${String(n)}): ${e.constructor.name}: ${e.message}`);
    }
  }
  for (const n of ['foo', 'toString', '__proto__', 'constructor']) {
    try {
      s.on(n, () => {});
      console.log(`on(${String(n)}): no throw`);
    } catch (e) {
      console.log(`on(${String(n)}): ${e.constructor.name}: ${e.message}`);
    }
  }
  // 打ち間違えた off でリスナーが外れない
  s.close();
}
// B-042: headers の値 undefined / B-069: Last-Event-ID を 2 回
{
  const srv = await startServer((req, res) => {
    res.writeHead(204);
    res.end();
  });
  const s = Z.createEventStream(srv.url, { headers: { 'x-u': undefined } });
  await sleep(200);
  console.log('B-042 x-u header sent:', JSON.stringify(srv.reqs[0]?.headers['x-u']));
  const s2 = Z.createEventStream(srv.url, { headers: [['last-event-id', 'a'], ['Last-Event-ID', 'b']] });
  console.log('B-069 lastEventId:', JSON.stringify(s2.lastEventId));
  await sleep(200);
  console.log('B-069 sent last-event-id:', JSON.stringify(srv.reqs[1]?.headers['last-event-id']));
  try {
    Z.createEventStream(srv.url, { headers: { 'last-event-id': '日本' } });
    console.log('B-069 non-latin1 initial: no throw');
  } catch (e) {
    console.log('B-069 non-latin1 initial:', e.constructor.name, e.message.slice(0, 80));
  }
  s.close();
  s2.close();
  await srv.close();
}
// B-035: url の書き換え
{
  const srvA = await startServer((req, res) => res.end());
  const srvB = await startServer((req, res) => res.end());
  const s = Z.createEventStream(srvA.url, { retryMs: 50 });
  let threw = null;
  try {
    s.url = srvB.url;
  } catch (e) {
    threw = e.message;
  }
  try {
    s.readyState = 'open';
  } catch (e) {
    console.log('B-035 assign readyState:', e.constructor.name);
  }
  await sleep(300);
  s.close();
  console.log('B-035 assign url threw:', threw, 'reqs A:', srvA.reqs.length, 'reqs B:', srvB.reqs.length, 'url now', s.url);
  await srvA.close();
  await srvB.close();
}
// B-047/B-066: end() の後に push
{
  const got = [];
  const p = new Z.EventStreamParser({ onEvent: (e) => got.push(e) });
  const enc = new TextEncoder();
  p.push(enc.encode('id: dropped\ndata: x\n'));
  p.end();
  p.push(enc.encode('data: y\n\n'));
  console.log('B-047 after end() push:', JSON.stringify(got));
}
// B-050: 前後に空白のある id / B-075: Latin-1 の id
{
  let n = 0;
  const srv = await startServer((req, res) => {
    sse(res);
    if (n++ === 0) res.end('id:  spaced\t\ndata: a\n\n');
    else if (n === 2) res.end('id: café\ndata: b\n\n');
    else res.end();
  });
  const s = Z.createEventStream(srv.url, { retryMs: 30 });
  const msgs = [];
  s.on('message', (m) => msgs.push({ ...m, last: s.lastEventId }));
  await sleep(300);
  s.close();
  console.log('B-050 msgs', JSON.stringify(msgs));
  const raw1 = srv.reqs[1]?.rawHeaders;
  const raw2 = srv.reqs[2]?.rawHeaders;
  const lei = (raw) => {
    if (!raw) return undefined;
    const i = raw.findIndex((h) => h.toLowerCase() === 'last-event-id');
    return i < 0 ? '(none)' : Buffer.from(raw[i + 1], 'latin1').toString('hex') + ' ' + JSON.stringify(raw[i + 1]);
  };
  console.log('B-050 2nd req LEI:', lei(raw1));
  console.log('B-075 3rd req LEI bytes:', lei(raw2));
  await srv.close();
  const s3 = Z.createEventStream('http://127.0.0.1:1/', { headers: { 'Last-Event-ID': '  pad  ' } });
  console.log('B-050 initial lastEventId', JSON.stringify(s3.lastEventId));
  s3.close();
}
