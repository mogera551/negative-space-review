// J-51: argument objects shared between siblings and across subscription events
import { G } from './_g.mjs';
const { buildSchema, graphql, subscribe, parse } = G;
const schema = buildSchema('input F { n: Int } type Query { f(x: F): String } type Subscription { s: String e(x: F): String }');
const rootValue = { f: ({ x }) => { x.n = (x.n ?? 0) + 1; return String(x.n); } };
let r = await graphql({ schema, source: 'query($v: F) { a: f(x: $v) b: f(x: $v) }', rootValue, variableValues: { v: {} } });
console.log('siblings same variable:', JSON.stringify(r.data));
r = await graphql({ schema, source: '{ a: f(x: {}) b: f(x: {}) }', rootValue });
console.log('siblings literal:', JSON.stringify(r.data));
r = await graphql({ schema, source: 'query($v: F) { a: f(x: $v) }', rootValue, variableValues: { v: {} } });
console.log('next request same variable:', JSON.stringify(r.data));
async function* src() { yield {}; yield {}; yield {}; }
const rs = await subscribe({ schema, document: parse('subscription($v: F) { s e(x: $v) }'), variableValues: { v: {} },
  rootValue: { s: () => src() }, fieldResolver: (src, args, ctx, info) => { if (info.fieldName === 'e') { args.x.n = (args.x.n ?? 0) + 1; return String(args.x.n); } return 'S'; } });
for (let i = 0; i < 3; i++) console.log('event', i, JSON.stringify((await rs.next()).value));
const rs2 = await subscribe({ schema, document: parse('subscription { s e(x: {}) }'),
  rootValue: { s: () => src() }, fieldResolver: (src, args, ctx, info) => { if (info.fieldName === 'e') { args.x.n = (args.x.n ?? 0) + 1; return String(args.x.n); } return 'S'; } });
for (let i = 0; i < 2; i++) console.log('literal event', i, JSON.stringify((await rs2.next()).value));
