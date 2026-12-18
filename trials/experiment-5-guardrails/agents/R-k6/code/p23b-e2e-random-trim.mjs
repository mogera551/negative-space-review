// p23 で F-10(送るときに前後の空白が取り除かれる)による差を除いて比べ直す版
// HTTP を通した端から端までの比較: サーバーがランダムな位置で分けて書いて終える → クライアントの message 列・lastEventId・
// 次のリクエストの Last-Event-ID を、全文を一度に処理する参照の結果と比べる
import { startServer, createEventStream, EventStreamParser, sleep } from './lib.mjs';
const enc = new TextEncoder();
let seed = Number(process.argv[2] ?? 99);
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const tokens = ['data: ', 'data:', 'id: ', 'id:', 'event: ', 'x', 'y1', 'é', '日本', '😀', '\n', '\r\n', '\r', '\n\n', ': c\n', 'retry: 7\n'];

function referenceOf(bytes) {
  const events = [];
  const p = new EventStreamParser({ onEvent: (e) => events.push(e) });
  p.push(bytes); // 1 回で全部(パーサー単体の正しさは p18 で確認済み)
  p.end();
  return { events, lastId: p.lastEventId };
}

let bad = 0;
const N = Number(process.argv[3] ?? 60);
for (let n = 0; n < N; n++) {
  let s = '';
  for (let i = 0, len = 5 + Math.floor(rnd() * 40); i < len; i++) s += pick(tokens);
  // 非 ASCII の id は F-01 で再接続が壊れるので、この検査では id に ASCII だけが来るようにする
  s = s.replace(/id: ?[^\r\n]*/g, (m) => m.replace(/[^\x00-\x7f]/g, 'z'));
  const bytes = enc.encode(s);
  const cuts = [];
  for (let i = 1; i < bytes.length; i++) if (rnd() < 0.15) cuts.push(i);
  const server = await startServer([
    async (_q, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.flushHeaders();
      let prev = 0;
      for (const c of [...cuts, bytes.length]) { res.write(bytes.subarray(prev, c)); prev = c; if (rnd() < 0.3) await sleep(1); }
      res.end();
    },
    (_q, res) => { res.writeHead(204).end(); },
  ]);
  const st = createEventStream(server.url, { retryMs: 1 });
  const got = [];
  st.on('message', (e) => got.push(e));
  await new Promise((r) => st.on('close', r));
  const ref = referenceOf(bytes);
  const sentId = server.reqs[1]?.headers['last-event-id'] ?? '';
  const a = JSON.stringify({ events: ref.events, lastId: ref.lastId, sent: ref.lastId.replace(/^[ \t]+|[ \t]+$/g, '') });
  const b = JSON.stringify({ events: got, lastId: st.lastEventId, sent: sentId });
  if (a !== b) { bad++; if (bad <= 3) console.log('MISMATCH', JSON.stringify(s), '\n ref', a, '\n got', b); }
  await server.close();
}
console.log(`cases=${N} mismatches=${bad}`);
