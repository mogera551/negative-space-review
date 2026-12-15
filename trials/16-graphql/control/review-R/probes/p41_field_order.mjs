// 応答のキーの順が CollectFields の順になっているか(問題がないことの確認)
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { a: String b: String c: String d: String }`);
const delay = (v, ms) => new Promise(r => setTimeout(() => r(v), ms));
const rootValue = { a: () => delay('A', 30), b: 'B', c: () => delay('C', 5), d: 'D' };
for (const src of ['{ b ...F a } fragment F on Query { a c }', '{ a @skip(if: true) b a }', '{ d ... on Query { c b } a }']) {
  const r = await graphql({ schema, source: src, rootValue });
  console.log(src, '=>', JSON.stringify(r.data));
}
