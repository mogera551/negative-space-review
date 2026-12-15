// 購読の根のフィールドの非 null 引数に、既定値付きの変数で null を渡す
// CoerceArgumentValues は「実行エラー」と書くが、CreateSourceEventStream の中なので要求エラーになるはず
import { subscribe, graphql, validate, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q(x: Int!): String } type Subscription { s(x: Int!): String }`);
async function* gen() { yield { s: 'v' }; }
const doc = parse('subscription($v: Int = 1) { s(x: $v) }');
console.log('validate:', validate(schema, doc).length, 'errors');
const r = await subscribe({ schema, document: doc, variableValues: { v: null }, rootValue: { s: () => gen() } });
console.log('subscribe =>', JSON.stringify(r), 'hasData=', 'data' in r);
const q = await graphql({ schema, source: 'query($v: Int = 1) { q(x: $v) }', variableValues: { v: null }, rootValue: { q: () => 'ok' } });
console.log('same thing in a query =>', JSON.stringify(q));
