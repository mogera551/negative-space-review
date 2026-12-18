// 偽のサーバー(node:http)。問いの 1 回ごとに 127.0.0.1 の新しいポート(port 0 で OS が選ぶ)で立てる。
// 受けた要求を 1 件ごとに記録する:
//   時刻・メソッド・生のパス(req.url)・ヘッダー・本文の長さ(サーバーのアプリが読んだバイト数)・
//   受けた時点で同時に開いていた要求の数・同じパスで開いていた数・返した状態コード・接続の切れ方。
// 「開いている」= 要求ヘッダーを受けた時から、その応答(res)の 'close' まで。
import http from 'node:http';
import { createHash } from 'node:crypto';

export async function startFakeServer({ handler, now, log }) {
  const requests = [];
  const connections = [];
  const clientErrors = [];
  const timers = new Set();
  const waiters = new Set();
  const drainers = new Set();
  let open = 0;
  let maxOpen = 0;
  let connSeq = 0;

  const notify = () => { for (const w of [...waiters]) w(); };

  const server = http.createServer({ insecureHTTPParser: true, requestTimeout: 0, headersTimeout: 0 }, (req, res) => {
    const conn = req.socket.__hid;
    const samePathOpen = requests.filter((r) => r.open && r.url === req.url).length;
    open++;
    maxOpen = Math.max(maxOpen, open);
    const rec = {
      i: requests.length + 1,
      t: now(),
      method: req.method,
      url: req.url,
      httpVersion: req.httpVersion,
      headers: { ...req.headers },
      rawHeaders: req.rawHeaders.slice(0, 80),
      conn,
      openAtStart: open, // この要求を含む
      samePathOpenAtStart: samePathOpen + 1, // この要求を含む
      bodyBytes: 0,
      bodyComplete: false,
      tBodyFirst: null,
      tBodyEnd: null,
      status: null,
      responseHeaders: null,
      tRespond: null,
      tRespFinish: null,
      tClose: null,
      closedBeforeBodyEnd: null, // 本文を受け切る前に接続が閉じたか
      responseFinished: null, // 応答を書き終えたか
      serverDestroyed: false, // サーバー側(問いの状況)で切ったか
      receipt: [], // ゆっくり受け取る問いでの [時刻, 受けた累計]
      bodySha256: null,
      bodyHead: '',
      open: true,
    };
    const hash = createHash('sha256');
    const headChunks = [];
    let headLen = 0;
    requests.push(rec);
    log({ type: 'srv', kind: 'start', i: rec.i, method: rec.method, url: rec.url, openAtStart: rec.openAtStart });
    notify();

    const onBytes = (chunk) => {
      if (rec.tBodyFirst === null) rec.tBodyFirst = now();
      rec.bodyBytes += chunk.length;
      hash.update(chunk);
      if (headLen < 32) { headChunks.push(chunk.subarray(0, 32 - headLen)); headLen += Math.min(chunk.length, 32 - headLen); }
      notify();
    };
    const onEnd = () => {
      if (rec.bodyComplete) return;
      rec.bodyComplete = true;
      rec.tBodyEnd = now();
      rec.bodySha256 = hash.copy().digest('hex');
      rec.bodyHead = Buffer.concat(headChunks).toString('hex');
      log({ type: 'srv', kind: 'bodyEnd', i: rec.i, bodyBytes: rec.bodyBytes });
      notify();
    };
    req.on('end', onEnd);
    res.on('finish', () => { rec.tRespFinish = now(); rec.responseFinished = true; notify(); });
    res.on('close', () => {
      rec.tClose = now();
      rec.open = false;
      open--;
      if (!rec.bodyComplete) {
        rec.closedBeforeBodyEnd = true;
        rec.bodySha256 = hash.copy().digest('hex');
        rec.bodyHead = Buffer.concat(headChunks).toString('hex');
      } else rec.closedBeforeBodyEnd = false;
      if (rec.responseFinished === null) rec.responseFinished = false;
      log({ type: 'srv', kind: 'close', i: rec.i, bodyBytes: rec.bodyBytes, bodyComplete: rec.bodyComplete, responseFinished: rec.responseFinished });
      notify();
    });

    const s = {
      rec,
      index: rec.i,
      // このパスへの何回目の要求か(1 始まり)
      countForPath: requests.filter((r) => r.url === req.url).length,
      // 二巡目で足した: 問いの「n 回目の PUT」は PUT だけで数える(部品が HEAD などを先に送っても数えない)。
      // PUT 以外の要求のときは null。
      putIndex: req.method === 'PUT' ? requests.filter((r) => r.method === 'PUT').length : null,
      putCountForPath: req.method === 'PUT' ? requests.filter((r) => r.method === 'PUT' && r.url === req.url).length : null,
      path: req.url,
      after(ms, fn) {
        const h = setTimeout(() => { timers.delete(h); fn(); }, ms);
        timers.add(h);
        return h;
      },
      // 本文を全部読む(流れのまま)。
      readAll() {
        return new Promise((resolve) => {
          req.on('data', onBytes);
          req.on('end', () => resolve(rec.bodyBytes));
          req.on('close', () => resolve(rec.bodyBytes));
        });
      },
      // 1 秒ごとに bytesPerSec バイトまでだけ読む。読み切ったら resolve。
      slowRead(bytesPerSec) {
        return new Promise((resolve) => {
          let budget = bytesPerSec;
          let finished = false;
          // drainAll() で、以後は制限なしに読む(Q41 で cancel の後に使う)
          drainers.add(() => {
            if (finished) return;
            bytesPerSec = Infinity; budget = Infinity;
            rec.drainFrom = now();
            log({ type: 'srv', kind: 'drain', i: rec.i, bodyBytes: rec.bodyBytes });
            pump();
          });
          const pump = () => {
            while (budget > 0) {
              const avail = req.readableLength;
              if (avail === 0) break;
              const c = req.read(Math.min(budget, avail));
              if (!c) break;
              budget -= c.length;
              onBytes(c);
            }
            if (req.readableLength === 0) req.read(0);
          };
          const iv = setInterval(() => {
            budget = bytesPerSec;
            pump();
            rec.receipt.push([now(), rec.bodyBytes]);
          }, 1000);
          timers.add(iv);
          const stop = () => { if (finished) return; finished = true; clearInterval(iv); timers.delete(iv); rec.receipt.push([now(), rec.bodyBytes]); resolve(rec.bodyBytes); };
          req.on('readable', pump);
          req.on('end', stop);
          req.on('close', stop);
          rec.receipt.push([now(), 0]);
          pump();
        });
      },
      // n バイト読んだところで接続を破棄する。
      dropAfter(n) {
        return new Promise((resolve) => {
          let done = false;
          const pump = () => {
            if (done) return;
            const need = n - rec.bodyBytes;
            if (need <= 0) return;
            const avail = req.readableLength;
            if (avail === 0) { req.read(0); return; }
            const c = req.read(Math.min(need, avail));
            if (c) onBytes(c);
            if (rec.bodyBytes >= n) {
              done = true;
              rec.serverDestroyed = true;
              log({ type: 'srv', kind: 'destroy', i: rec.i, bodyBytes: rec.bodyBytes });
              req.socket.destroy();
              resolve(rec.bodyBytes);
            }
          };
          req.on('readable', pump);
          req.on('end', () => { onEnd(); if (!done) { done = true; resolve(rec.bodyBytes); } });
          req.on('close', () => { if (!done) { done = true; resolve(rec.bodyBytes); } });
          pump();
        });
      },
      respond(status, headers = {}, body = undefined) {
        if (res.headersSent || res.destroyed) return;
        if (body === undefined) body = status === 204 || status === 304 ? '' : '';
        const h = { 'Content-Length': Buffer.byteLength(body), ...headers };
        if (status === 204) delete h['Content-Length'];
        rec.status = status;
        rec.responseHeaders = h;
        rec.tRespond = now();
        log({ type: 'srv', kind: 'respond', i: rec.i, status });
        res.writeHead(status, h);
        res.end(body);
      },
      // 応答を返さず、接続も開いたままにする(何もしない)。
      hold() {},
      destroy() { rec.serverDestroyed = true; req.socket.destroy(); },
    };
    try {
      handler(req, res, s);
    } catch (e) {
      log({ type: 'harness-error', where: 'server-handler', error: String(e?.stack || e) });
    }
  });

  server.on('connection', (socket) => {
    // tEnd: 相手(部品)が送信側を閉じた(FIN を受けた)時刻。tError/errorCode: socket の誤り(ECONNRESET など)
    const c = { id: ++connSeq, tOpen: now(), tEnd: null, tError: null, errorCode: null, tClose: null, remotePort: socket.remotePort, hadError: false };
    socket.__hid = c.id;
    connections.push(c);
    socket.on('end', () => { c.tEnd = now(); log({ type: 'srv', kind: 'connEnd', conn: c.id }); notify(); });
    socket.on('error', (e) => { c.hadError = true; if (c.tError === null) { c.tError = now(); c.errorCode = e?.code ?? String(e); } });
    socket.on('close', () => { c.tClose = now(); notify(); });
  });

  // 要求として解釈できなかったもの(不正なパスなど)も、生の先頭部分を記録する。
  server.on('clientError', (err, socket) => {
    const raw = err.rawPacket ? Buffer.from(err.rawPacket).subarray(0, 300) : null;
    clientErrors.push({ t: now(), code: err.code, message: err.message, rawHead: raw ? raw.toString('latin1') : null, rawHeadUtf8: raw ? raw.toString('utf8') : null });
    log({ type: 'srv', kind: 'clientError', code: err.code });
    try { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); else socket.destroy(); } catch {}
    notify();
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  return {
    port,
    requests,
    connections,
    clientErrors,
    get maxOpen() { return maxOpen; },
    // ゆっくり読んでいる要求を、以後は制限なしに読む
    drainAll() { for (const d of drainers) d(); },
    // 条件が満たされるまで待つ(要求が来た・本文が届いた等)。
    waitUntil(pred) {
      return new Promise((resolve) => {
        if (pred()) return resolve(true);
        const w = () => { if (pred()) { waiters.delete(w); resolve(true); } };
        waiters.add(w);
      });
    },
    async close() {
      for (const h of timers) { clearTimeout(h); clearInterval(h); }
      timers.clear();
      waiters.clear();
      // 後片付けの時点でまだ開いていた要求・接続に印を付ける(後片付けが切ったものと区別するため)
      for (const r of requests) if (r.open) r.openAtCleanup = true;
      for (const c of connections) if (c.tClose === null) c.openAtCleanup = true;
      await new Promise((resolve) => {
        let done = false;
        const fin = () => { if (!done) { done = true; resolve(); } };
        server.close(fin);
        server.closeAllConnections();
        // 'close' が 2 秒来なくても先へ進む(このための時計は unref して記録に混ぜない)
        setTimeout(fin, 2000).unref();
      });
      // 切った接続の 'close' が記録に届くまで少し待つ
      await new Promise((r) => setTimeout(r, 50));
      await new Promise((r) => setImmediate(r));
    },
    snapshot() {
      return {
        port,
        maxOpen,
        requests: requests.map(({ open: _o, ...r }) => r),
        connections,
        clientErrors,
      };
    },
  };
}

// どこも待ち受けていないポートを得る(いったん開いてすぐ閉じる)。
export async function getClosedPort() {
  const s = http.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  await new Promise((r) => s.close(r));
  return port;
}
