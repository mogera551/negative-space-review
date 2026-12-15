// J-44: two subscriptions sharing one source iterator
import { G, sleep, race } from './_g.mjs';
const { buildSchema, subscribe, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { s: String }');
const log = [];
let i = 0;
const shared = { [Symbol.asyncIterator]() { return this; }, next() { i++; return i < 100 ? Promise.resolve({ done: false, value: { s: 'e' + i } }) : new Promise(() => {}); }, return() { log.push('shared.return'); i = 1000; return Promise.resolve({ done: true }); } };
async function* sharedGen() { while (true) { yield { s: 'g' }; await sleep(5); } }
const rs1 = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => shared } });
const rs2 = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => shared } });
console.log('rs1', JSON.stringify((await rs1.next()).value), 'rs2', JSON.stringify((await rs2.next()).value));
await rs1.return();
console.log('after rs1.return():', log.join(','), '| rs2.next():', JSON.stringify(await race(rs2.next(), 50)));
// shared async generator
const g = sharedGen();
const a = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => g } });
const b = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => g } });
await a.next(); await b.next();
await a.return();
console.log('shared async generator: b.next() after a.return():', JSON.stringify(await race(b.next(), 50)));
