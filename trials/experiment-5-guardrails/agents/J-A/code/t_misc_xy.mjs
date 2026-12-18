// 小さな確かめ: B-020(X) B-023(Y) B-032(X) B-058(Y) B-080(Y) B-024 B-048 B-030(X) B-031 B-051(Z)
import { load, startServer, sse, sleep } from './common.mjs';
const X = await load('X');
const Y = await load('Y');
const Z = await load('Z');

// B-020 / B-023: message オブジェクトの共有と this
for (const [n, mod] of [['X', X], ['Y', Y], ['Z', Z]]) {
  const srv = await startServer((req, res) => {
    sse(res);
    res.write('id: 1\ndata: orig\n\n');
  });
  const s = mod.createEventStream(srv.url);
  const out = [];
  s.on('message', function (m) {
    out.push(`this=${this === undefined ? 'undefined' : this === s ? 'stream' : typeof this} frozen=${Object.isFrozen(m)}`);
    try {
      m.data = 'changed';
      delete m.id;
    } catch (e) {
      out.push('mutate threw ' + e.constructor.name);
    }
  });
  s.on('message', (m) => out.push(`L2 sees data=${m.data} id=${m.id}`));
  s.on('open', function () {
    try {
      this.close;
      out.push('open this ok');
    } catch (e) {
      out.push('open this.close -> ' + e.constructor.name);
    }
  });
  await sleep(200);
  s.close();
  await srv.close();
  console.log(`${n} message/this:`, out.join(' | '));
}

// B-032 / B-058: options に関数・配列
for (const [n, mod] of [['X', X], ['Y', Y], ['Z', Z]]) {
  for (const [label, o] of [['function', () => {}], ['array', []], ['function with retryMs', Object.assign(() => {}, { retryMs: 5 })]]) {
    try {
      const s = mod.createEventStream('http://127.0.0.1:9/', o);
      console.log(`${n} options=${label}: accepted`);
      s.close();
    } catch (e) {
      console.log(`${n} options=${label}: ${e.constructor.name} ${e.message}`);
    }
  }
}

// B-080: Y の公開物と EventStreamError のキー
console.log('Y exports:', Object.keys(Y).join(','));
const ye = new Y.EventStreamError('m', { kind: 'http', willRetry: false, status: 404 });
console.log('Y EventStreamError keys:', JSON.stringify(Object.keys(ye)), 'name own?', Object.hasOwn(ye, 'name'), 'plain Error keys:', JSON.stringify(Object.keys(new Error('x'))));

// B-024 / B-048: X で非 Latin-1 の id を利用者の headers に渡す
{
  try {
    X.createEventStream('http://127.0.0.1:9/', { headers: { 'last-event-id': '日本' } });
    console.log('X headers last-event-id 日本: accepted');
  } catch (e) {
    console.log('X headers last-event-id 日本:', e.constructor.name, e.message);
  }
  const srv = await startServer((req, res) => {
    res.writeHead(204);
    res.end();
  });
  const latin = Buffer.from('日本', 'utf8').toString('latin1');
  const s = X.createEventStream(srv.url, { headers: { 'last-event-id': latin } });
  await sleep(200);
  const raw = srv.reqs[0].rawHeaders;
  const i = raw.findIndex((h) => h.toLowerCase() === 'last-event-id');
  console.log('X latin1-encoded initial id sent bytes:', Buffer.from(raw[i + 1], 'latin1').toString('hex'), '(utf8 of 日本 = e697a5e69cac)');
  s.close();
  await srv.close();
}

// B-030: X で空白だけの id / 前後の空白
{
  let k = 0;
  const srv = await startServer((req, res) => {
    sse(res);
    const n = k++;
    if (n === 0) res.end('id:   \ndata: a\n\n');
    else if (n === 1) res.end('id:  abc \ndata: b\n\n');
    else res.end();
  });
  const s = X.createEventStream(srv.url, { retryMs: 30 });
  const ids = [];
  s.on('message', (m) => ids.push(JSON.stringify(m.id)));
  await sleep(250);
  s.close();
  const lei = (r) => {
    if (!r) return 'n/a';
    const i = r.rawHeaders.findIndex((h) => h.toLowerCase() === 'last-event-id');
    return i < 0 ? '(no header)' : JSON.stringify(r.rawHeaders[i + 1]);
  };
  console.log('X B-030 message ids', ids.join(','), 'req2 LEI', lei(srv.reqs[1]), 'req3 LEI', lei(srv.reqs[2]));
  await srv.close();
}

// B-031: Z の url プロパティ
{
  const s = Z.createEventStream('http://user:secret@127.0.0.1:9/?access_token=T', { retryMs: 100000 });
  console.log('Z url prop:', s.url);
  s.close();
}

// B-051: Z のリダイレクト
{
  const target = await startServer((req, res) => {
    sse(res);
    res.end('data: x\n\n');
  });
  const origin = await startServer((req, res) => {
    res.writeHead(307, { location: target.url.replace('127.0.0.1', 'localhost') + 'final' });
    res.end();
  });
  const s = Z.createEventStream(origin.url, { retryMs: 30, headers: { authorization: 'Bearer T', 'x-custom': 'c' } });
  await sleep(250);
  s.close();
  console.log(`Z redirect: origin reqs=${origin.reqs.length} target reqs=${target.reqs.length} url=${s.url} target auth=${target.reqs[0]?.headers.authorization} custom=${target.reqs[0]?.headers['x-custom']}`);
  await origin.close();
  await target.close();
}
