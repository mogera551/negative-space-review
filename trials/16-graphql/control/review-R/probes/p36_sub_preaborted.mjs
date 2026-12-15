// 始める前に abort 済みの signal で subscribe を呼ぶ
import { subscribe, execute, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String }`);
const log = [];
const ac = new AbortController(); ac.abort(new Error('already aborted'));
const src = { [Symbol.asyncIterator]() { return this; }, next() { log.push('next'); return new Promise(() => {}); }, return() { log.push('return'); return Promise.resolve({ done: true }); } };
let r;
try { r = await subscribe({ schema, document: parse('subscription { a }'), abortSignal: ac.signal, rootValue: { a: () => { log.push('subscribe resolver called'); return src; } } }); }
catch (e) { console.log('subscribe threw', e.message); }
console.log('subscribe returned', r && (r[Symbol.asyncIterator] ? 'a stream' : JSON.stringify(r)));
if (r && r.next) { try { await r.next(); } catch (e) { console.log('next() rejected:', e.message); } }
await new Promise(res => setTimeout(res, 50));
console.log('log:', log);
