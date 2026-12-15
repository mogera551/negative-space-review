// J-15: graphql()/execute() with a subscription operation; subscribe() with a query
import { G } from './_g.mjs';
const { buildSchema, graphql, subscribe, execute, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { b: String c: String }');
let subscribeCalled = 0;
async function* gen() { yield { b: 'ev' }; }
const rootValue = { b: () => 'B', c: () => gen(), q: 'Q' };
console.log('graphql subscription { b }:', JSON.stringify(await graphql({ schema, source: 'subscription { b }', rootValue })));
console.log('graphql subscription { c } (resolver returns async iterable):', JSON.stringify(await graphql({ schema, source: 'subscription { c }', rootValue })));
console.log('execute subscription { b }:', JSON.stringify(execute({ schema, document: parse('subscription { b }'), rootValue })));
try { const r = subscribe({ schema, document: parse('{ q }'), rootValue }); console.log('subscribe(query) returned', JSON.stringify(await r)); } catch (e) { console.log('subscribe(query) THROWS synchronously:', e.constructor.name, e.message); }
