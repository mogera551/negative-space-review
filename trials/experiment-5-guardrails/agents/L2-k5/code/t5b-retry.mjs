// V-25 と V-01/S-60 のやり直し(t5 は要求番号を全体で数えていた誤りがあった)。
import { createEventStream, startServer, sse, sleep } from './lib.mjs';

for (const [label, body1, retryMs] of [
  ['V-25 空行なしで終わるブロックの retry: 300', 'retry: 300\ndata: x', 20],
  ['V-25 対照(retry なし)', 'data: x', 20],
  ['V-01/S-60 retry: 40(retryMs 5000 より短い)', 'retry: 40\n\n', 5000],
]) {
  let k = 0;
  const srv = await startServer((req, res) => { k++; sse(res); res.end(k === 1 ? body1 : ''); });
  const s = createEventStream(`${srv.base}/`, { retryMs });
  const t0 = Date.now(); const opens = [];
  s.on('open', () => opens.push(Date.now() - t0));
  await sleep(250); s.close();
  console.log(`${label}: 250ms の間の open の時刻(ms)= ${opens.join(',')}`);
  await srv.close();
}
