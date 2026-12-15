// 購読の response stream を abortSignal で止めたとき、source stream が閉じられるか
import { subscribe, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String }`);
function makeSource(log) {
  let i = 0;
  return {
    [Symbol.asyncIterator]() { return this; },
    next() { i++; log.push('next' + i); if (i === 1) return Promise.resolve({ value: { a: 'v1' }, done: false }); return new Promise(() => {}); },
    return() { log.push('source.return'); return Promise.resolve({ value: undefined, done: true }); },
  };
}
// A: abortSignal で止める
{
  const log = [];
  const ac = new AbortController();
  const r = await subscribe({ schema, document: parse('subscription { a }'), rootValue: { a: () => makeSource(log) }, abortSignal: ac.signal });
  console.log('A first', JSON.stringify(await r.next()));
  const p = r.next();
  setTimeout(() => ac.abort(new Error('stop')), 20);
  try { console.log('A second', await p); } catch (e) { console.log('A second rejected:', e.message); }
  await new Promise(r => setTimeout(r, 50));
  console.log('A log after abort (no explicit return):', log);
  try { const n = await r.next(); console.log('A third', JSON.stringify(n)); } catch (e) { console.log('A third rejected:', e.message); }
  console.log('A log:', log);
}
// B: return() で止める(比較)
{
  const log = [];
  const r = await subscribe({ schema, document: parse('subscription { a }'), rootValue: { a: () => makeSource(log) } });
  await r.next();
  const p = r.next();
  setTimeout(() => r.return(), 20);
  const t = await Promise.race([p.then(x => 'pending next settled: ' + JSON.stringify(x)), new Promise(r => setTimeout(() => r('pending next still pending after 100ms'), 100))]);
  console.log('B', t, log);
}
