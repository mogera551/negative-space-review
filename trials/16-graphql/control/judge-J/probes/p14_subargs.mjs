// J-14: argument coercion failure in CreateSourceEventStream
import { G } from './_g.mjs';
const { buildSchema, subscribe, graphql, parse, validate } = G;
const schema = buildSchema('type Query { q(x: Int!): String } type Subscription { s(x: Int!): String }');
async function* gen() { yield { s: 'S' }; }
const sdoc = parse('subscription($v: Int = 1) { s(x: $v) }');
console.log('validate:', validate(schema, sdoc).map((e) => e.message));
console.log('subscribe v=null:', JSON.stringify(await subscribe({ schema, document: sdoc, variableValues: { v: null }, rootValue: { s: () => gen() } })));
console.log('query v=null:', JSON.stringify(await graphql({ schema, source: 'query($v: Int = 1) { q(x: $v) }', variableValues: { v: null }, rootValue: { q: 'Q' } })));
