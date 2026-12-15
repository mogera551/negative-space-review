// source stream が [Symbol.asyncIterator]() のたびに新しいイテレーターを作る場合
import { subscribe, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String }`);
function makeIterable(log) {
  let created = 0;
  return {
    [Symbol.asyncIterator]() {
      const id = ++created; log.push(`create#${id}`);
      let n = 0;
      return {
        next() { n++; log.push(`#${id}.next`); return n <= 2 ? Promise.resolve({ value: { a: `#${id}-${n}` }, done: false }) : new Promise(() => {}); },
        return() { log.push(`#${id}.return`); return Promise.resolve({ done: true }); },
      };
    },
  };
}
{
  const log = [];
  const r = await subscribe({ schema, document: parse('subscription { a }'), rootValue: { a: () => makeIterable(log) } });
  console.log('1st', JSON.stringify((await r.next()).value));
  await r.return();
  console.log('A: return while suspended at yield. log:', log);
}
{
  const log = [];
  const r = await subscribe({ schema, document: parse('subscription { a }'), rootValue: { a: () => makeIterable(log) } });
  await r.next(); await r.next();
  const pending = r.next(); // 3 回目: source の next が終わらない
  await new Promise(res => setTimeout(res, 10));
  const rp = r.return();
  const t = await Promise.race([rp.then(() => 'return resolved'), new Promise(res => setTimeout(() => res('return() still pending after 200ms'), 200))]);
  console.log('B: return while waiting:', t, 'log:', log);
}
