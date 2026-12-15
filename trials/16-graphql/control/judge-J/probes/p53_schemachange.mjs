// J-37, J-53: document validated against old schema, executed against new schema
import { G } from './_g.mjs';
const { buildSchema, execute, parse, validate } = G;
const oldS = buildSchema('type Query { a: String b: String f(x: Int): String }');
const newS = buildSchema('type Query { a: String f: String }');
const doc = parse('{ a b f(x: 1) }');
console.log('validate old:', validate(oldS, doc).map((e) => e.message));
console.log('validate new:', validate(newS, doc).map((e) => e.message));
console.log('execute new:', JSON.stringify(execute({ schema: newS, document: doc, rootValue: { a: 'A', f: (args) => JSON.stringify(args) } })));
