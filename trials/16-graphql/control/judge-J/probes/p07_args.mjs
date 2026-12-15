// J-07, J-39: CoerceArgumentValues hasValue carry-over (graphql-js behavior)
import { G } from './_g.mjs';
const { buildSchema, execute, parse } = G;
const schema = buildSchema('type Query { f(x: String, y: String): String }');
const rootValue = { f: (args) => JSON.stringify(args) };
// x provided via variable, y not provided at all -> if hasValue/value leaked, y would get x's value
const r = execute({ schema, document: parse('query($v: String) { f(x: $v) }'), variableValues: { v: 'X' }, rootValue });
console.log(JSON.stringify(r));
const r2 = execute({ schema, document: parse('{ f(x: "lit") }'), rootValue });
console.log(JSON.stringify(r2));
