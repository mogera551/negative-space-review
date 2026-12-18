// X-06: 致命的/再試行の応答で、本文が終わらない(送り続ける・黙る)とき、error/close は出るか(body.cancel() の待ち)
import { createEventStream, server, rec, show, sleep } from './lib.mjs';
for (const [label, st, ct] of [['404 silent body', 404, 'text/html'], ['503 silent body', 503, 'text/html'], ['200 html silent body', 200, 'text/html'], ['404 ended (control)', 404, 'text/html']]) {
  const s0 = await server((q, r) => { r.writeHead(st, { 'content-type': ct }); r.write('<html>'); if (label.includes('control')) r.end(); });
  const s = createEventStream(s0.url, { retryMs: 5000 });
  const log = rec(s);
  await sleep(300);
  show(label, { log: log.map((x) => x[0] + ':' + (x[1]?.code ?? x[1])), state: s.readyState });
  s.close(); s0.close();
}
process.exit(0);
