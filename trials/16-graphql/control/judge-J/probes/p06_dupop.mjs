// J-06: duplicate operation / fragment names without validation
import { G } from './_g.mjs';
const { buildSchema, execute, parse, validate } = G;
const schema = buildSchema('type Query { a: String b: String }');
const rootValue = { a: 'A', b: 'B' };
const d1 = parse('query Q { a } query Q { b }');
console.log('validate:', validate(schema, d1).map((e) => e.message));
console.log('opName Q:', JSON.stringify(execute({ schema, document: d1, operationName: 'Q', rootValue })));
console.log('anon two ops:', JSON.stringify(execute({ schema, document: parse('{ a } { b }'), rootValue })));
const d2 = parse('{ ...F } fragment F on Query { a } fragment F on Query { b }');
console.log('dup fragments:', JSON.stringify(execute({ schema, document: d2, rootValue })));
