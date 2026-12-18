// 生の応答: F-17(1xx)/ F-43(100 未満・4 桁)/ F-18(ヘッダ途中の切断)/ F-19(HTTP として読めない)/ F-38(304)/ P-16(HTTP/2 の前置き)
// 差し替え口(timeoutMs 500、再送待ち 20ms、retries 1)で、試行回数・結果・かかった時間を見る。
import { createUploadQueueWith, tcpServer, record, race, fastDeps } from './lib.mjs';
process.on('uncaughtException', (e) => { console.log('UNCAUGHT', e.name, e.message); process.exit(3); });
const cases = {
  '100-then-200': 'HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n',
  '103-then-200': 'HTTP/1.1 103 Early Hints\r\nLink: </a>\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n',
  '101-alone': 'HTTP/1.1 101 Switching Protocols\r\nUpgrade: foo\r\nConnection: Upgrade\r\n\r\n',
  '100-alone-close': 'HTTP/1.1 100 Continue\r\n\r\n',
  '099': 'HTTP/1.1 099 Low\r\nContent-Length: 0\r\n\r\n',
  '1000': 'HTTP/1.1 1000 Big\r\nContent-Length: 0\r\n\r\n',
  '600': 'HTTP/1.1 600 X\r\nContent-Length: 0\r\n\r\n',
  'truncated-headers': 'HTTP/1.1 200 OK\r\nContent-Le',
  'garbage': 'hello world\r\n\r\n',
  '304': 'HTTP/1.1 304 Not Modified\r\n\r\n',
  'h2-preface-like': '\x00\x00\x12\x04\x00\x00\x00\x00\x00',
};
const which = process.argv[2];
for (const [name, payload] of Object.entries(cases)) {
  if (which && which !== name) continue;
  const srv = await tcpServer((s) => {
    let got = 0;
    s.on('data', (d) => { got += d.length; if (got > 0 && !s.sent) { s.sent = true; setTimeout(() => { s.write(payload); if (name.includes('close') || name === 'truncated-headers' || name === 'garbage' || name === 'h2-preface-like') s.end(); }, 20); } });
    s.on('error', () => {});
  });
  const q = createUploadQueueWith({ endpoint: srv.url, retries: 1 }, fastDeps({ timeoutMs: 500 }));
  const ev = record(q);
  const t0 = Date.now();
  q.add({ name: 'a', data: new Uint8Array(4) });
  const r = await race(q.onIdle(), 4000);
  console.log(name.padEnd(18), 'onIdle', r, 'attempts', srv.count, 'ms', Date.now() - t0, JSON.stringify(ev.filter((e) => e[0] !== 'progress')));
  await srv.close();
}
process.exit(0);
