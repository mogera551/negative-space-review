// B-015(Y) B-077(X) の追試: ソケット単位で同時に開いている数を数える。終わらない本文の 503 と、比較として本文を終える 503
import http from 'node:http';
import { load, sleep } from './common.mjs';
for (const endBody of [false, true]) {
  for (const n of ['X', 'Y', 'Z']) {
    const mod = await load(n);
    let openSockets = 0, maxSockets = 0, reqs = 0, reqsWhileOtherOpen = 0;
    const live = new Set();
    const srv = http.createServer((req, res) => {
      reqs++;
      // この要求のソケット以外に、まだ開いている要求ソケットがあるか
      for (const s of live) if (s !== req.socket && !s.destroyed) { reqsWhileOtherOpen++; break; }
      live.add(req.socket);
      req.socket.once('close', () => live.delete(req.socket));
      res.writeHead(503, { 'content-type': 'text/plain' });
      if (endBody) res.end('x');
      else res.write('x'.repeat(100));
    });
    srv.on('connection', (s) => {
      openSockets++;
      maxSockets = Math.max(maxSockets, openSockets);
      s.on('close', () => openSockets--);
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const s = mod.createEventStream(`http://127.0.0.1:${srv.address().port}/`, { retryMs: 0 });
    await sleep(300);
    s.close();
    await sleep(100);
    srv.closeAllConnections();
    srv.close();
    console.log(`${n} 503 ${endBody ? 'ended body' : 'endless body'}: reqs=${reqs} maxOpenSockets=${maxSockets} requestsArrivedWhileAnotherRequestSocketOpen=${reqsWhileOtherOpen}`);
  }
}
