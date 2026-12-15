// 入力オブジェクトの省略可能なフィールドの名前が Object.prototype の名前と同じとき
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`
  input I { constructor: String  toString: String  valueOf: Int  name: String }
  type Query { echo(i: I): String }
`);
const rootValue = { echo: ({ i }) => JSON.stringify(i) };
const q = 'query($i: I) { echo(i: $i) }';
console.log('vars {name}:', JSON.stringify(await graphql({ schema, source: q, rootValue, variableValues: { i: { name: 'n' } } })));
console.log('vars {} :', JSON.stringify(await graphql({ schema, source: q, rootValue, variableValues: { i: {} } })));
console.log('vars null-proto {} :', JSON.stringify(await graphql({ schema, source: q, rootValue, variableValues: { i: Object.assign(Object.create(null), { name: 'n' }) } })));
console.log('literal {name:"n"}:', JSON.stringify(await graphql({ schema, source: '{ echo(i: {name: "n"}) }', rootValue })));
