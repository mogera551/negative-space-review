// 値の完成: スカラー、列挙、リストに想定外の値が来たとき
import { graphql, buildSchema, GraphQLSchema, GraphQLObjectType, GraphQLScalarType, GraphQLList, GraphQLString } from 'graphql';
const schema = buildSchema(`
  enum E { RED GREEN }
  type Query { i: Int f: Float s: String b: Boolean id: ID e: E ls: [String] lli: [[Int]] }
`);
const cases = [
  ['{ i }', { i: 2 ** 31 }], ['{ i }', { i: 1.5 }], ['{ i }', { i: '12' }], ['{ i }', { i: true }],
  ['{ f }', { f: NaN }], ['{ f }', { f: Infinity }], ['{ f }', { f: '1.5' }],
  ['{ s }', { s: { a: 1 } }], ['{ s }', { s: [1, 2] }], ['{ s }', { s: Symbol('x') }], ['{ s }', { s: 12n }],
  ['{ b }', { b: 'true' }], ['{ b }', { b: 0 }],
  ['{ id }', { id: 1.5 }], ['{ id }', { id: 12n }],
  ['{ e }', { e: 'BLUE' }], ['{ e }', { e: 'red' }],
  ['{ ls }', { ls: 'abc' }], ['{ ls }', { ls: new Map([['k', 'v']]) }], ['{ ls }', { ls: new Set(['a', 'a', 'b']) }],
  ['{ ls }', { ls: { length: 2, 0: 'a', 1: 'b' } }],
  ['{ ls }', { ls: (function* () { yield 'g1'; yield 'g2'; })() }],
  ['{ s }', { s: new Error('returned error object') }],
  ['{ ls }', { ls: ['ok', new Error('item error obj')] }],
  ['{ s }', { s: () => Promise.resolve(new Error('resolved to error')) }],
  ['{ lli }', { lli: [[1, 'x'], 3] }],
];
for (const [src, root] of cases) {
  const r = await graphql({ schema, source: src, rootValue: root });
  const v = Object.values(root)[0];
  console.log(src, (typeof v === 'object' && v !== null) ? (v.constructor?.name) : String(v), '=>', JSON.stringify(r, (k, x) => typeof x === 'bigint' ? x.toString() + 'n' : x));
}
