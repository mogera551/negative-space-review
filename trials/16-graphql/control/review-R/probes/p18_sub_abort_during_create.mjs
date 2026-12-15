// source stream を作っている途中で abort したとき、あとから届いた source stream は閉じられるか
import { subscribe, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String }`);
const log = [];
const iterable = {
  [Symbol.asyncIterator]() { return this; },
  next() { log.push('next'); return new Promise(() => {}); },
  return() { log.push('return'); return Promise.resolve({ done: true }); },
};
const ac = new AbortController();
const p = subscribe({ schema, document: parse('subscription { a }'), abortSignal: ac.signal,
  rootValue: { a: () => new Promise(res => setTimeout(() => { log.push('source created'); res(iterable); }, 50)) } });
setTimeout(() => ac.abort(new Error('client went away')), 10);
console.log('subscribe result:', JSON.stringify(await p));
await new Promise(r => setTimeout(r, 100));
console.log('log:', log);
