// エラーの path と重複、伝播後の兄弟のエラー
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`
  type Query { a: A  l: [String!]  l2: [String]!  nn: String!  x: String  m: [A!] }
  type A { b: String!  c: String  d: String }
`);
const delay = (ms, v, err) => new Promise((res, rej) => setTimeout(() => err ? rej(new Error(err)) : res(v), ms));
const cases = {
  // c が先にエラー(非同期)、b が後で非 null エラーで a を null にする
  'sibling error recorded before parent nulled': [`{ a { c b } }`, { a: { c: () => delay(5, null, 'c failed'), b: () => delay(20, null, 'b failed') } }],
  // b が先に a を null にし、c が後で失敗
  'sibling error after parent nulled': [`{ a { b c } }`, { a: { b: () => delay(5, null, 'b failed'), c: () => delay(20, null, 'c failed') } }],
  // リストの要素が 2 つ失敗
  'two list items fail (non-null items)': [`{ l }`, { l: () => [delay(5, null, 'i0'), delay(10, null, 'i1')] }],
  'nullable item errors then non-null fail (sync)': [`{ m { b } }`, { m: () => [{ b: () => { throw new Error('m0'); } }, null] }],
  'nn at root null -> data null': [`{ x nn }`, { x: 'X', nn: () => null }],
  'same field twice via alias error': [`{ x1: x x2: x }`, { x: () => { throw new Error('boom'); } }],
};
for (const [name, [src, root]] of Object.entries(cases)) {
  const r = await graphql({ schema, source: src, rootValue: root });
  console.log(name, '\n  ', JSON.stringify(r));
}
