// 以前に検証した文書を、変わったスキーマで実行する(検証を省く運用)
import { execute, validate, parse, buildSchema } from 'graphql';
const oldSchema = buildSchema(`type Query { a: String b: String f(x: Int): String }`);
const newSchema = buildSchema(`type Query { a: String f: String }`);
const doc = parse('{ a b f(x: 1) }');
console.log('validate against old schema:', validate(oldSchema, doc).length, 'errors');
console.log('validate against new schema:', validate(newSchema, doc).map(e => e.message));
const r = await execute({ schema: newSchema, document: doc, rootValue: { a: 'A', b: 'B', f: (args) => JSON.stringify(args) } });
console.log('execute against new schema:', JSON.stringify(r));
