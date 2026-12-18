// 偽のサーバー(node:http)。親プロセスで動き、問いの 1 回ごとに新しいポート(0 番を渡して OS に選ばせる)で立てる。
// 受けた要求、書いたもの、ソケットの開け閉めを、絶対時刻(ミリ秒のエポック)で記録する。

import http from 'node:http';

export const epoch = () => performance.timeOrigin + performance.now();

const hexOf = (buf, max = 256) => {
  const b = buf.subarray(0, max).toString('hex').replace(/(..)/g, '$1 ').trim();
  return buf.length > max ? b + ' …' : b;
};

// notify(ev, extra): 子へ IPC で知らせる(P53, P55, P52/P57 が使う)
export async function startServer(probe, notify) {
  const st = {
    requests: [],
    sockets: [],
    log: [],
    openRequests: 0,
    openSockets: 0,
    maxOpenRequests: 0,
    closing: false,
    closedAt: null,
    timers: new Set(),
    harnessErrors: [],
  };
  const perPath = new Map();
  let sockSeq = 0;

  const server = http.createServer((req, res) => {
    const t = epoch();
    st.openRequests += 1;
    st.maxOpenRequests = Math.max(st.maxOpenRequests, st.openRequests);
    const path = req.url;
    const nPath = (perPath.get(path) || 0) + 1;
    perPath.set(path, nPath);
    const sock = req.socket;
    const rec = {
      n: st.requests.length + 1,
      nPath,
      t,
      method: req.method,
      path,
      httpVersion: req.httpVersion,
      rawHeaders: pairs(req.rawHeaders),
      bodyLength: 0,
      bodyEnded: false,
      openRequestsAtArrival: st.openRequests,
      openSocketsAtArrival: st.openSockets,
      socketId: sock.__id,
      status: null,
      headAt: null,
      writes: [],
      scriptDoneAt: null,
      endedAt: null,
      cutAt: null,
      closedAt: null,
      closedBy: null,
      notes: [],
    };
    st.requests.push(rec);
    req.on('data', (c) => (rec.bodyLength += c.length));
    req.on('end', () => (rec.bodyEnded = true));
    let closed = false;
    res.on('close', () => {
      closed = true;
      st.openRequests -= 1;
      rec.closedAt = epoch();
      rec.closedBy = rec.cutAt != null ? 'server-cut' : rec.endedAt != null && res.writableFinished ? 'server-end' : st.closing ? 'harness' : 'client';
      notify('res-close', { n: rec.n, closedBy: rec.closedBy });
    });
    notify('request', { n: rec.n, path });

    const sleep = (ms) =>
      new Promise((r) => {
        const tm = setTimeout(() => {
          st.timers.delete(tm);
          r();
        }, ms);
        st.timers.add(tm);
      });
    const alive = () => !closed && !res.destroyed && !st.closing;
    const c = {
      n: rec.n,
      nPath,
      path,
      sleep,
      isClosed: () => !alive(),
      note: (s) => rec.notes.push({ t: epoch(), s }),
      head(status = 200, headers = { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }) {
        if (!alive()) return rec.notes.push({ t: epoch(), s: 'head: 閉じていたので送らず' });
        res.writeHead(status, headers);
        res.flushHeaders();
        rec.status = status;
        rec.headAt = epoch();
        notify('head', { n: rec.n, status });
      },
      write(data) {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
        if (!alive()) {
          rec.notes.push({ t: epoch(), s: `write: 閉じていたので ${buf.length} バイトを送らず` });
          return Promise.resolve(false);
        }
        const w = { t: epoch(), bytes: buf.length, hex: hexOf(buf), doneAt: null };
        rec.writes.push(w);
        return new Promise((r) =>
          res.write(buf, (err) => {
            w.doneAt = epoch();
            if (err) w.err = String(err.message);
            r(true);
          }),
        );
      },
      end() {
        if (!alive()) return;
        res.end();
        rec.endedAt = epoch();
        notify('end', { n: rec.n });
      },
      // 送って切る: 書き終わりのあと 20ms 置いてソケットを壊す
      async cut() {
        await sleep(20);
        if (!alive()) return;
        rec.cutAt = epoch();
        sock.__cutByServer = true;
        sock.destroy();
        notify('cut', { n: rec.n });
      },
      // 何も送らずに即座に切る
      drop() {
        if (!alive()) return;
        rec.cutAt = epoch();
        sock.__cutByServer = true;
        sock.destroy();
        notify('cut', { n: rec.n });
      },
      status(code) {
        if (!alive()) return;
        if (code === 204) res.writeHead(204);
        else res.writeHead(code, { 'Content-Type': 'text/plain' });
        rec.status = code;
        rec.headAt = epoch();
        res.end(code === 204 ? undefined : `status ${code}\n`);
        rec.endedAt = epoch();
        notify('head', { n: rec.n, status: code });
      },
      redirect(code, location) {
        if (!alive()) return;
        res.writeHead(code, { Location: location, 'Content-Length': '0' });
        res.end();
        rec.status = code;
        rec.headAt = epoch();
        rec.endedAt = epoch();
        notify('head', { n: rec.n, status: code });
      },
      scriptDone() {
        rec.scriptDoneAt = epoch();
        notify('script-done', { n: rec.n });
      },
    };
    Promise.resolve()
      .then(() => probe.server(c, req, res))
      .catch((e) => st.harnessErrors.push({ t: epoch(), n: rec.n, error: String(e && e.stack) }));
  });

  server.on('connection', (sock) => {
    sock.setNoDelay(true);
    sock.__id = ++sockSeq;
    st.openSockets += 1;
    const srec = { id: sock.__id, openedAt: epoch(), closedAt: null, closedBy: null, hadError: null, remotePort: sock.remotePort };
    st.sockets.push(srec);
    sock.on('close', (hadError) => {
      st.openSockets -= 1;
      srec.closedAt = epoch();
      srec.hadError = hadError;
      srec.closedBy = sock.__cutByServer ? 'server' : st.closing ? 'harness' : 'client';
    });
  });
  // 解析できない要求(ヘッダーに NUL など)。聞き手を置くと Node は自動で閉じないので、既定と同じく 400 を返して閉じる。
  server.on('clientError', (err, sock) => {
    st.log.push({ t: epoch(), kind: 'clientError', code: err.code, message: String(err.message), socketId: sock.__id, rawPacketHex: err.rawPacket ? hexOf(err.rawPacket, 512) : null });
    notify('clientError', { code: err.code });
    if (sock.writable) sock.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    else sock.destroy();
  });

  // 二巡目で足した: Node の http サーバーは既定で、使われていない keep-alive の接続を 5 秒で自分から閉じる。
  // これは台本にない「サーバーが接続を閉じる」動きになり、上限が 5 秒を超える問い(P31, P32, P33, P43)や、
  // 再接続の間隔が長い部品で、部品に余計な切断を見せうる。0 にしてこの時間切れを止める(接続は後片付けで閉じる)。
  server.keepAliveTimeout = 0;

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  async function close() {
    if (st.closedAt) return;
    st.closing = true;
    for (const tm of st.timers) clearTimeout(tm);
    st.timers.clear();
    const closed = new Promise((r) => server.close(() => r()));
    server.closeAllConnections();
    await Promise.race([closed, new Promise((r) => setTimeout(r, 2000))]);
    st.closedAt = epoch();
  }

  return { port, state: st, close };
}

// 誰も待ち受けていないポートを得る(一度 0 番で開いてすぐ閉じる)
export async function freePort() {
  const s = http.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  await new Promise((r) => s.close(r));
  return port;
}

// rawHeaders を [名前, 値, 値の生バイト(latin1 で受けた値を 16 進)] の並びにする
function pairs(raw) {
  const out = [];
  for (let i = 0; i < raw.length; i += 2) {
    const v = raw[i + 1];
    const item = { name: raw[i], value: v };
    if (/[^\x20-\x7e]/.test(v)) item.bytesHex = hexOf(Buffer.from(v, 'latin1'));
    out.push(item);
  }
  return out;
}
