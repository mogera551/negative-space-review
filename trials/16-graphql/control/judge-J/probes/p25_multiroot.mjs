// J-25, J-32: subscription with 2 or 0 root fields, no validation
import { G } from './_g.mjs';
const { buildSchema, subscribe, parse, validate } = G;
const schema = buildSchema('type Query { q: String } type Subscription { a: String b: String }');
const calls = [];
async function* src(n) { yield { a: 'A1', b: 'B1' }; }
const rootValue = { a: () => { calls.push('a-subscribe'); return src('a'); }, b: () => { calls.push('b-subscribe'); return src('b'); } };
const d2 = parse('subscription { a b }');
console.log('validate 2 fields:', validate(schema, d2).map((e) => e.message));
const rs = await subscribe({ schema, document: d2, rootValue });
console.log('2 fields: stream?', typeof rs.next === 'function', 'event:', JSON.stringify((await rs.next()).value), 'subscribe calls:', calls);
const d0 = parse('subscription { a @skip(if: true) }');
console.log('validate 0 fields:', validate(schema, d0).map((e) => e.message));
console.log('0 fields:', JSON.stringify(await subscribe({ schema, document: d0, rootValue })));
