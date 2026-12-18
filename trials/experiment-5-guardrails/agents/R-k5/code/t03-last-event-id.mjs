// Last-Event-ID の表現: 利用者が headers で渡した値、サーバーの id、空白だけの id。
import { serve, record, sleep, createEventStream } from './util.mjs';

const hex = (s) => Buffer.from(s ?? '', 'latin1').toString('hex');

// (1) 利用者が受け取った message.id を、次のプロセスで headers に渡して再開したい場合
{
  const srv = await serve((req, res, n) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(n === 1 ? 'id: é\ndata: x\n\n' : '');
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 10 });
  let gotId;
  s.on('message', (m) => { gotId = m.id; });
  while (srv.requests.length < 2) await sleep(5);
  s.close();
  console.log('server id "é": message.id =', JSON.stringify(gotId), 'wire bytes on reconnect =', hex(srv.requests[1].headers['last-event-id']));

  // 同じ値を headers で渡して再開
  const before = srv.requests.length;
  const s2 = createEventStream(`${srv.base}/`, { retryMs: 100000, headers: { 'last-event-id': gotId } });
  const log2 = record(s2);
  while (srv.requests.length < before + 1) await sleep(5);
  s2.close();
  console.log('user header "é": wire bytes =', hex(srv.requests[before].headers['last-event-id']));
  await srv.stop();
}

// (2) 日本語の id を受け取った利用者は、headers に渡せない
{
  try {
    createEventStream('http://127.0.0.1:1/', { headers: { 'last-event-id': '日本' } });
    console.log('no throw');
  } catch (e) {
    console.log('user header "日本":', e.name, e.message);
  }
}

// (3) 空白だけの id: 空のヘッダーを送るか
{
  const srv = await serve((req, res, n) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(n === 1 ? 'id:   \ndata: x\n\n' : '');
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 10 });
  let gotId = 'unset';
  s.on('message', (m) => { gotId = 'id' in m ? JSON.stringify(m.id) : '(none)'; });
  while (srv.requests.length < 2) await sleep(5);
  s.close();
  const raw = srv.requests[1].rawHeaders;
  const idx = raw.findIndex((h) => h.toLowerCase() === 'last-event-id');
  console.log('whitespace id: message.id =', gotId, '; header present on wire =', idx !== -1, idx !== -1 ? JSON.stringify(raw[idx + 1]) : '');
  await srv.stop();
}

// (4) id の前後の空白: message.id と送る値が違う
{
  const srv = await serve((req, res, n) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(n === 1 ? 'id:  abc \ndata: x\n\n' : '');
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 10 });
  let gotId;
  s.on('message', (m) => { gotId = m.id; });
  while (srv.requests.length < 2) await sleep(5);
  s.close();
  console.log('padded id: message.id =', JSON.stringify(gotId), '; sent =', JSON.stringify(srv.requests[1].headers['last-event-id']));
  await srv.stop();
}
