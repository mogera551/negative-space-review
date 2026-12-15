// 同じ変数を使う 2 つのフィールドに、同じオブジェクトが渡るか(1 つの要求の中)
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { f(xs: [Int]): [Int] }`);
const rootValue = { f: ({ xs }) => { xs.push(99); return xs; } };
const r = await graphql({ schema, source: 'query($l: [Int]) { a: f(xs: $l) b: f(xs: $l) }', variableValues: { l: [1] }, rootValue });
console.log(JSON.stringify(r));
const r2 = await graphql({ schema, source: '{ a: f(xs: [1]) b: f(xs: [1]) }', rootValue });
console.log('literal control:', JSON.stringify(r2));
