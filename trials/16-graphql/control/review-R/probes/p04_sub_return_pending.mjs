// next() が待っている間に return() を呼ぶ。source の next が return 後も解決しない場合
import { subscribe, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String }`);
for (const honor of [false, true]) {
  const log = [];
  let pendingResolve;
  const src = {
    [Symbol.asyncIterator]() { return this; },
    next() { log.push('next'); return new Promise(r => { pendingResolve = r; }); },
    return() { log.push('source.return'); if (honor) pendingResolve({ value: undefined, done: true }); return Promise.resolve({ done: true }); },
  };
  const r = await subscribe({ schema, document: parse('subscription { a }'), rootValue: { a: () => src } });
  const p = r.next();
  const rp = r.return();
  const timeout = (x) => new Promise(res => setTimeout(() => res('PENDING after 200ms'), 200));
  const [a, b] = await Promise.all([Promise.race([p.then(JSON.stringify), timeout()]), Promise.race([rp.then(JSON.stringify), timeout()])]);
  console.log(`source honors return=${honor}: pending next ->`, a, '; return() ->', b, log);
}
