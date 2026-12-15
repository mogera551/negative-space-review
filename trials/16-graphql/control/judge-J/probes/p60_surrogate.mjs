// J-60: lone surrogates in String variable and result
import { G } from './_g.mjs';
const { buildSchema, graphql, parse } = G;
const schema = buildSchema('type Query { echo(x: String): String out: String }');
let received;
const rootValue = { echo: ({ x }) => { received = x; return 'ok'; }, out: () => 'a\uD800b' };
const vars = JSON.parse('{"x": "z\\uD800"}');
const r = await graphql({ schema, source: 'query($x: String) { echo(x: $x) out }', rootValue, variableValues: vars });
console.log('result:', JSON.stringify(r), 'errors:', r.errors?.length ?? 0);
console.log('resolver received well-formed?', received.isWellFormed(), 'codeunits', [...received].map((c) => c.charCodeAt(0).toString(16)));
console.log('out well-formed?', r.data.out.isWellFormed());
try { parse('{ echo(x: "z\\uD800") }'); console.log('literal \\uD800 parsed'); } catch (e) { console.log('literal \\uD800 ->', e.message); }
