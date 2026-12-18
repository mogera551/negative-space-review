// fetch が「何度やっても失敗する」理由で例外を投げる場合の扱い
import { startServer, sse, createEventStream, sleep } from './lib.mjs';

async function run(label, makeUrl, opts = {}, handler = (_q, res) => { sse(res); res.write('data: ok\n\n'); }) {
  const server = await startServer(handler);
  let s;
  try {
    s = createEventStream(makeUrl(server), { retryMs: 20, ...opts });
  } catch (e) {
    console.log(label, '-> sync throw', e.constructor.name, e.message);
    await server.close();
    return;
  }
  const errs = [];
  s.on('error', (e) => errs.push(`${e.code}/${e.willReconnect}/${e.cause?.message ?? ''}${e.cause?.cause ? ' <- ' + e.cause.cause.message : ''}`));
  let opened = 0;
  s.on('open', () => opened++);
  await sleep(400);
  console.log(label, `-> readyState=${s.readyState} opened=${opened} requestsAtServer=${server.reqs.length} errors=${errs.length}`, errs[0]);
  s.close();
  await server.close();
}

await run('URL with credentials', (sv) => `http://user:pass@127.0.0.1:${sv.port}/events`);
await run('header Connection: foo', (sv) => sv.url, { headers: { Connection: 'foo' } });
await run('header Transfer-Encoding', (sv) => sv.url, { headers: { 'Transfer-Encoding': 'chunked' } });
await run('header Expect', (sv) => sv.url, { headers: { Expect: '100-continue' } });
await run('redirect loop', (sv) => sv.url, {}, (_q, res) => { res.writeHead(302, { location: '/events' }).end(); });
