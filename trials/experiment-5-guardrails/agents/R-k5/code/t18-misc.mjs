// 三巡目の雑多な確認。
import { createRequire } from 'node:module';
import { serve, record, sleep, createEventStream } from './util.mjs';

// (1) 同じ message オブジェクトがリスナー間で共有され、書き換えが次のリスナーに見えるか。リスナーの this は何か
{
  const srv = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('id: 5\ndata: orig\n\n'); });
  const s = createEventStream(`${srv.base}/`);
  const seen = [];
  await new Promise((resolve) => {
    s.on('message', function (m) { seen.push(`1st this=${this === s ? 'stream' : String(this)} data=${m.data}`); m.data = 'mutated'; delete m.id; });
    s.on('message', (m) => { seen.push(`2nd data=${m.data} id=${m.id}`); resolve(); });
  });
  s.close();
  console.log('(1) shared message:', seen);
  await srv.stop();
}

// (2) CommonJS からパッケージ名で require できるか(exports に require 条件がない)
{
  const require = createRequire(new URL('../target/package.json', import.meta.url));
  try {
    const m = require('sse-event-stream');
    console.log('(2) require by name: OK', typeof m.createEventStream);
  } catch (e) {
    console.log('(2) require by name:', e.code ?? e.name, String(e.message).split('\n')[0]);
  }
}

// (3) 長い id(32 KB): 次の要求がサーバーの上限に当たったとき
{
  const srv = await serve((req, res, n) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(n === 1 ? `id: ${'a'.repeat(32 * 1024)}\ndata: x\n\n` : 'data: y\n\n');
  });
  const s = createEventStream(`${srv.base}/`, { retryMs: 10 });
  const log = record(s);
  await sleep(300);
  s.close();
  await sleep(10);
  console.log('(3) 32KB id: server-recorded requests', srv.requests.length, 'log', log.map((l) => l.slice(0, 60)));
  await srv.stop();
}

// (4) 大きなメッセージ(data 20 MB、64 KB ずつ)の処理時間
{
  const MB = 1024 * 1024;
  const srv = await serve((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ');
    const chunk = 'x'.repeat(64 * 1024);
    let sent = 0;
    const pump = () => {
      while (sent < 20 * MB) { sent += chunk.length; if (!res.write(chunk)) { res.once('drain', pump); return; } }
      res.write('\n\n');
    };
    pump();
  });
  const s = createEventStream(`${srv.base}/`);
  const t0 = Date.now();
  const len = await new Promise((r) => s.on('message', (m) => r(m.data.length)));
  console.log('(4) 20MB message: length', len, 'in', Date.now() - t0, 'ms');
  s.close();
  await srv.stop();
}

// (5) 多数の短い data 行(1 行 1 チャンクで 20 万行)の処理時間
{
  const srv = await serve((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: a\n'.repeat(200000) + '\n');
  });
  const s = createEventStream(`${srv.base}/`);
  const t0 = Date.now();
  const len = await new Promise((r) => s.on('message', (m) => r(m.data.length)));
  console.log('(5) 200k data lines: length', len, 'in', Date.now() - t0, 'ms');
  s.close();
  await srv.stop();
}
