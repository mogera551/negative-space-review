// 状態行を細工した応答(生のバイトを req.socket に書く)。case 名を引数で選ぶ。
import { server, queue, record, withTimeout, sleep } from './h.mjs';

const cases = {
  // 3 桁未満の状態コード
  s099: (req) => req.on('end', () => req.socket.end('HTTP/1.1 099 X\r\nContent-Length: 0\r\n\r\n')),
  s000: (req) => req.on('end', () => req.socket.end('HTTP/1.1 000 X\r\nContent-Length: 0\r\n\r\n')),
  // Upgrade ヘッダーのない 101
  s101: (req) => req.on('end', () => req.socket.write('HTTP/1.1 101 Switching\r\nContent-Length: 0\r\n\r\n')),
  // Upgrade ヘッダー付きの 101
  s101up: (req) => req.on('end', () => req.socket.write('HTTP/1.1 101 Switching\r\nUpgrade: x\r\nConnection: upgrade\r\n\r\n')),
  // 103 の後に 404
  s103_404: (req) => req.on('end', () => req.socket.end('HTTP/1.1 103 Early\r\nLink: </a>\r\n\r\nHTTP/1.1 404 NF\r\nContent-Length: 0\r\n\r\n')),
  // 103 だけ受け取り、切れる(F-05)
  s103cut: (req) => req.on('end', () => { req.socket.write('HTTP/1.1 103 Early\r\nLink: </a>\r\n\r\n'); setTimeout(() => req.socket.destroy(), 50); }),
  // 状態行 404 だけ届き、ヘッダーの途中で止まる(P-11)
  s404stall: (req) => req.on('end', () => req.socket.write('HTTP/1.1 404 NF\r\nX-a: ')),
  // 状態行 404 とヘッダーの途中まで届いて切れる(P-11 / SPEC-75)
  s404cut: (req) => req.on('end', () => { req.socket.write('HTTP/1.1 404 NF\r\nX-a: '); setTimeout(() => req.socket.destroy(), 50); }),
  // 本文を受け取った後、102 Processing を 100 ms ごとに送り、1 秒後に 200(受け取りは進んでいる)
  s102: (req, res) => req.on('end', () => {
    const t = setInterval(() => res.writeProcessing(), 100);
    setTimeout(() => { clearInterval(t); res.end('ok'); }, 1000);
  }),
  // 対照: 102 を送らず 1 秒後に 200
  s102ctl: (req, res) => req.on('end', () => setTimeout(() => res.end('ok'), 1000)),
  // 対照: 102 を送るが 200 ms 後に 200(時間切れの 300 ms より前)
  s102fast: (req, res) => req.on('end', () => { res.writeProcessing(); setTimeout(() => res.end('ok'), 200); }),
  // 対照: 正常な 200
  s200: (req, res) => req.on('end', () => res.end('ok')),
};

const name = process.argv[2];
const srv = await server((req, res) => { req.resume(); cases[name](req, res); });
const q = queue({ endpoint: srv.url, retries: Number(process.argv[3] ?? 1) }, { idle: 300 });
const ev = record(q);
const t0 = Date.now();
q.add({ name: 'a', data: new Uint8Array(10) });
const r = await withTimeout(q.onIdle(), 4000);
await sleep(100);
console.log(JSON.stringify({ case: name, onIdle: r, ms: Date.now() - t0, requests: srv.log.length, events: ev.filter((e) => e[0] !== 'progress') }));
srv.close();
process.exit();
