// SPEC-19(リスナーの中の close() で同じイベントの残りは呼ばない)と、
// SPEC-46(閉じる失敗の 'error' は 'closed' の後に出す)の重なり
import { createEventStream, server, delay } from './lib.mjs';

const srv = await server((req, res) => { res.writeHead(404); res.end(); });
const s = createEventStream(srv.url);
const order = [];
s.on('error', (e) => { order.push('error1 state=' + s.readyState + ' willRetry=' + e.willRetry); s.close(); order.push('after close() state=' + s.readyState); });
s.on('error', () => order.push('error2 (SPEC-19 の字面では呼ばれないはず)'));
s.on('close', () => order.push('close'));
await delay(150);
srv.close();
console.log(order);

// 比べるため: 再接続する失敗(503)では error2 は呼ばれない
const srv2 = await server((req, res) => { res.writeHead(503); res.end(); });
const s2 = createEventStream(srv2.url, { retryMs: 1000 });
const order2 = [];
s2.on('error', () => { order2.push('error1'); s2.close(); });
s2.on('error', () => order2.push('error2'));
s2.on('close', () => order2.push('close'));
await delay(150);
srv2.close();
console.log(order2);
process.exit(0);
