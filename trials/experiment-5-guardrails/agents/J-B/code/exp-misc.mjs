// 設定・検証・イベントまわりの小さな確かめ。使い方: node exp-misc.mjs <case>
import { makeQueue, makePublic, httpServer, record, idleOr, sleep, summarize } from './lib.mjs';

const [c] = process.argv.slice(2);
const out = (...a) => console.log(...a);

async function ok200(status = 200) {
  return httpServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.statusCode = typeof status === 'function' ? status(req) : status;
      res.end();
    });
  });
}

switch (c) {
  case 'port0': {
    for (const P of ['X', 'Y', 'Z']) {
      try {
        const q = await makeQueue(P, { endpoint: 'http://127.0.0.1:0/up', retries: 0 });
        const log = record(q);
        q.add({ name: 'a', data: new Uint8Array(3) });
        await idleOr(q, 3000);
        out(P, 'created; ', summarize(log));
      } catch (e) {
        out(P, 'threw', e.name, e.message);
      }
    }
    break;
  }
  case 'userinfo': {
    const srv = await ok200(404);
    const ep = srv.url.replace('http://', 'http://user:secret@');
    for (const P of ['X', 'Y', 'Z']) {
      const q = await makeQueue(P, { endpoint: ep, retries: 0 });
      const log = record(q);
      q.add({ name: 'a', data: new Uint8Array(3) });
      await idleOr(q, 3000);
      const h = srv.reqs.at(-1).headers;
      out(P, 'headers:', JSON.stringify(h), '| events:', summarize(log));
    }
    srv.close();
    break;
  }
  case 'badurl': {
    for (const P of ['X', 'Y', 'Z']) {
      try {
        await makeQueue(P, { endpoint: 'http://user:secret@127.0.0.1:99999/up' });
        out(P, 'accepted');
      } catch (e) {
        out(P, 'threw', e.name, e.message);
      }
    }
    break;
  }
  case 'Ztypes': {
    for (const v of ['2', null, true]) {
      try {
        await makeQueue('Z', { endpoint: 'http://127.0.0.1:1/', concurrency: v });
        out('Z concurrency', JSON.stringify(v), 'accepted');
      } catch (e) {
        out('Z concurrency', JSON.stringify(v), e.name);
      }
    }
    for (const P of ['X', 'Y', 'Z']) {
      try {
        const q = await makeQueue(P, { endpoint: 'http://127.0.0.1:1/', retries: Number.MAX_SAFE_INTEGER });
        out(P, 'retries MAX_SAFE_INTEGER accepted');
      } catch (e) {
        out(P, 'retries MAX_SAFE_INTEGER', e.name);
      }
    }
    break;
  }
  case 'Zlistener': {
    process.on('uncaughtException', (e) => out('uncaughtException:', e.message));
    const srv = await ok200();
    const q = await makeQueue('Z', { endpoint: srv.url });
    try {
      q.on('done', 123);
      out('on(done, 123) accepted');
    } catch (e) {
      out('on threw', e.name);
    }
    const f = () => out('listener f called');
    q.on('done', f);
    q.on('done', f);
    q.add({ name: 'a', data: new Uint8Array(1) });
    await idleOr(q, 2000);
    await sleep(50);
    for (const P of ['X', 'Y']) {
      const q2 = await makeQueue(P, { endpoint: srv.url });
      try {
        q2.on('done', 123);
        out(P, 'on(done,123) accepted');
      } catch (e) {
        out(P, 'on(done,123) threw', e.name);
      }
    }
    srv.close();
    break;
  }
  case 'surrogate': {
    for (const P of ['X', 'Y', 'Z']) {
      const q = await makeQueue(P, { endpoint: 'http://127.0.0.1:1/' });
      try {
        q.add({ name: 'a\uD800b', data: new Uint8Array(1) });
        out(P, 'accepted');
      } catch (e) {
        out(P, 'threw', e.name, e.constructor.name, e instanceof TypeError);
      }
      q.pause();
    }
    break;
  }
  case 'Zorder': {
    // a, b が失敗して再送待ちに入り、pause 中に待ちが明ける。resume 後の送り直しの順。
    let n = 0;
    const order = [];
    const srv = await ok200((req) => {
      order.push(req.url);
      n++;
      return n <= 2 ? 500 : 200;
    });
    const q = await makeQueue('Z', { endpoint: srv.url, concurrency: 2, retries: 1 }, { retryDelay: 100 });
    q.add({ name: 'a', data: new Uint8Array(1) });
    await sleep(20);
    q.add({ name: 'b', data: new Uint8Array(1) });
    await sleep(50);
    q.pause();
    await sleep(300);
    q.resume();
    await idleOr(q, 3000);
    out('Z 到着順:', order.join(' '));
    srv.close();
    break;
  }
  case 'Ytag': {
    const srv = await ok200();
    const q = await makeQueue('Y', { endpoint: srv.url });
    const dv = new DataView(new ArrayBuffer(8));
    Object.defineProperty(dv, Symbol.toStringTag, { value: 'Uint8Array' });
    try {
      q.add({ name: 'dv', data: dv });
      out('Y DataView 偽装: accepted');
    } catch (e) {
      out('Y DataView 偽装: threw', e.name);
    }
    const u16 = new Uint16Array([0x1234, 0x5678]);
    Object.defineProperty(u16, Symbol.toStringTag, { value: 'Uint8Array' });
    try {
      q.add({ name: 'u16', data: u16 });
      out('Y Uint16Array 偽装: accepted');
    } catch (e) {
      out('Y Uint16Array 偽装: threw', e.name);
    }
    class Sub extends Uint8Array {
      get [Symbol.toStringTag]() {
        return 'Sub';
      }
    }
    try {
      q.add({ name: 'sub', data: new Sub(4) });
      out('Y 派生(toStringTag 変更): accepted');
    } catch (e) {
      out('Y 派生(toStringTag 変更): threw', e.name, e.message);
    }
    await idleOr(q, 2000);
    out('Y 届いた content-length:', srv.reqs.map((r) => r.url + '=' + r.headers['content-length']).join(' '));
    srv.close();
    break;
  }
  case 'Ypayload': {
    const srv = await ok200();
    const q = await makeQueue('Y', { endpoint: srv.url });
    q.on('progress', (e) => {
      e.sent = -999;
    });
    q.on('progress', (e) => out('2 番目のリスナーが見た sent:', e.sent));
    q.add({ name: 'a', data: new Uint8Array(1) });
    await idleOr(q, 2000);
    srv.close();
    break;
  }
  case 'Ycancel-pause': {
    // 一時停止中に送信中を取り消しても、待ちの項目は始まらない
    const srv = await httpServer((req, res) => {
      req.resume();
      if (req.url.endsWith('/a')) setTimeout(() => res.end(), 2000);
      else res.end();
    });
    const q = await makeQueue('Y', { endpoint: srv.url, concurrency: 1 });
    const a = q.add({ name: 'a', data: new Uint8Array(1) });
    q.add({ name: 'b', data: new Uint8Array(1) });
    await sleep(100);
    q.pause();
    q.cancel(a);
    await sleep(300);
    out('Y pause 中の取消の後に届いた要求:', srv.reqs.map((r) => r.url).join(' '));
    q.resume();
    await idleOr(q, 3000);
    srv.close();
    break;
  }
  case 'Ycancel-done': {
    const srv = await ok200();
    const q = await makeQueue('Y', { endpoint: srv.url });
    const log = record(q);
    const ids = [];
    q.on('done', (e) => {
      // a の done の中で b を取り消す(b の done はすでに積まれているか)
      if (e.id === ids[0]) {
        q.cancel(ids[1]);
        out('cancel(b) returned without throw');
      }
    });
    ids.push(q.add({ name: 'a', data: new Uint8Array(1) }));
    ids.push(q.add({ name: 'b', data: new Uint8Array(1) }));
    await idleOr(q, 2000);
    out(summarize(log));
    srv.close();
    break;
  }
  case 'zero': {
    const srv = await ok200((req) => 503);
    for (const P of ['X', 'Y', 'Z']) {
      const q = await makeQueue(P, { endpoint: srv.url, retries: 1 });
      const log = record(q);
      q.add({ name: 'z', data: new Uint8Array(0) });
      await idleOr(q, 3000);
      out(P, summarize(log));
    }
    srv.close();
    break;
  }
  case 'idleleak': {
    for (const P of ['X', 'Y', 'Z']) {
      const q = await makeQueue(P, { endpoint: 'http://127.0.0.1:1/' });
      q.pause();
      q.add({ name: 'a', data: new Uint8Array(1) });
      global.gc?.();
      const before = process.memoryUsage().heapUsed;
      for (let i = 0; i < 200000; i++) {
        await Promise.race([q.onIdle(), Promise.resolve()]);
      }
      global.gc?.();
      const after = process.memoryUsage().heapUsed;
      out(P, 'onIdle 20 万回の race の後のヒープ増分(MB):', ((after - before) / 1e6).toFixed(1));
    }
    break;
  }
  case 'pendingorder': {
    // 同じ listener を二度登録すると何回呼ばれるか(X, Y)
    const srv = await ok200();
    for (const P of ['X', 'Y', 'Z']) {
      const q = await makeQueue(P, { endpoint: srv.url });
      let calls = 0;
      const f = () => calls++;
      q.on('done', f);
      q.on('done', f);
      q.add({ name: 'a', data: new Uint8Array(1) });
      await idleOr(q, 2000);
      out(P, '同じ listener 2 回登録 → 呼ばれた回数', calls);
    }
    srv.close();
    break;
  }
}
process.exit(0);
