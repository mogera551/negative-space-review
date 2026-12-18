// 四巡目の追試
// B-035(Z): url に不正な値を代入すると network を永久に繰り返すか
// B-004(b)(Y): body null の 200 で止まったあと、close() で抜けられるか
// B-001(Y): union の名前で 'open' に message 用のリスナーを付けると、実行時に引数なしで呼ばれるか
// B-091(X): 生成時に fetch がない環境でも、最初の error が失われるか
// B-072(Z): close() 後に onRetry も反映されるか(lastEventId は三巡目までに確認済み)
import { load, startServer, sse, sleep, record } from './common.mjs';
const realFetch = globalThis.fetch;
const events = [];
process.on('unhandledRejection', (e) => events.push(`unhandledRejection ${e?.constructor?.name}`));
process.on('uncaughtException', (e) => events.push(`uncaughtException ${e?.constructor?.name}: ${String(e?.message).slice(0, 60)}`));

// B-035
{
  const Z = await load('Z');
  const srv = await startServer((req, res) => res.end());
  const s = Z.createEventStream(srv.url, { retryMs: 50 });
  s.url = 'not a url';
  const log = record(s);
  await sleep(400);
  s.close();
  await srv.close();
  const errs = log.filter((l) => l.includes(' error '));
  console.log(`B-035 Z url='not a url': reqs=${srv.reqs.length} errors=${errs.length} first=${(errs[0] ?? '').slice(0, 160)}`);
}

// B-004(b)
{
  const Y = await load('Y');
  globalThis.fetch = async () => new Response(null, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const s = Y.createEventStream('http://127.0.0.1:8080/');
  const log = record(s);
  await sleep(200);
  const before = s.readyState;
  s.close();
  await sleep(50);
  globalThis.fetch = realFetch;
  console.log(`B-004(b) Y body null: rs before close=${before} after close=${s.readyState} log=${log.join(' | ')} process=${events.join(' ; ')}`);
  events.length = 0;
}

// B-001
{
  const Y = await load('Y');
  const srv = await startServer((req, res) => {
    sse(res);
  });
  const s = Y.createEventStream(srv.url);
  const name = ['open'][0];
  s.on(name, (ev) => events.push(`listener got ev=${String(ev)}; ev.data -> ${(() => { try { return ev.data; } catch (e) { return e.constructor.name; } })()}`));
  await sleep(200);
  s.close();
  await srv.close();
  console.log('B-001 Y runtime:', events.join(' ; '));
  events.length = 0;
}

// B-091 fetch がない環境
{
  const X = await load('X');
  globalThis.fetch = undefined;
  const s = X.createEventStream('http://127.0.0.1:8080/', { retryMs: 100 });
  let n = 0;
  s.on('error', () => n++);
  await sleep(250);
  s.close();
  globalThis.fetch = realFetch;
  console.log(`B-091 X fetch undefined at creation: errors received in 250ms=${n} (attempts expected 3: t=0,100,200)`);
}

// B-072 onRetry after close
{
  const Z = await load('Z');
  const srv = await startServer((req, res) => {
    sse(res);
    res.write('data: a\n\nretry: 12345\nid: 9\n\n');
  });
  const s = Z.createEventStream(srv.url, { retryMs: 100 });
  s.on('message', () => s.close());
  await sleep(200);
  console.log(`B-072 Z after close: lastEventId=${s.lastEventId} (retry は非公開のため観測できず、コードで onRetry が isCurrent を見ないことを確認)`);
  await srv.close();
}
