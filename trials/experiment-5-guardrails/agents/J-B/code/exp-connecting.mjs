// (1) Z: 接続の確立を待つ間(connecting)に無通信タイムアウトが効くか。
//     globalAgent.createConnection を、接続中のまま終わらないソケットを返すものに差し替えて疑似的に作る。
// (2) X: globalAgent.maxSockets = 1 で別の要求がソケットを使っている間、X の試行が 1 バイトも送らずに TimeoutError になるか。
// 使い方: node exp-connecting.mjs <Zconnect|Xagent|Zagent|Yconnect>
import http from 'node:http';
import net from 'node:net';
import { makeQueue, httpServer, record, idleOr, summarize, sleep } from './lib.mjs';
const [c] = process.argv.slice(2);
if (c === 'Zconnect' || c === 'Xconnect') {
  const orig = http.globalAgent.createConnection;
  http.globalAgent.createConnection = function () {
    const s = new net.Socket();
    s.connecting = true; // 接続中のまま
    return s;
  };
  const q = await makeQueue(c[0], { endpoint: 'http://127.0.0.1:9/up', retries: 0 }, { timeoutMs: 300 });
  const log = record(q);
  q.add({ name: 'a', data: new Uint8Array(10) });
  const resolved = await idleOr(q, 3000);
  console.log(c, 'timeout 300ms, 3 秒待って onIdle resolved:', resolved, '|', summarize(log));
  process.exit(0);
}
if (c === 'Xagent' || c === 'Zagent') {
  http.globalAgent.maxSockets = 1;
  const srv = await httpServer((req, res) => {
    req.resume();
    if (req.url === '/slow') setTimeout(() => res.end(), 2000);
    else req.on('end', () => res.end());
  });
  // アプリの別の要求が唯一のソケットを 2 秒使う
  http.get(`http://127.0.0.1:${srv.port}/slow`, (r) => r.resume());
  await sleep(50);
  const q = await makeQueue(c[0], { endpoint: srv.url, retries: 0 }, { timeoutMs: 500 });
  const log = record(q);
  q.add({ name: 'a', data: new Uint8Array(10) });
  const resolved = await idleOr(q, 4000);
  console.log(c, 'resolved', resolved, '| サーバーに届いた要求:', srv.reqs.map((r) => r.url).join(' '), '|', summarize(log));
  srv.close();
  process.exit(0);
}
