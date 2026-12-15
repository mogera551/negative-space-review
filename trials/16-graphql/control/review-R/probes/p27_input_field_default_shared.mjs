// 入力オブジェクトのフィールドの既定値も、変数経由で要求をまたいで共有されるか
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`input I { tags: [String] = [] } type Query { f(i: I): String }`);
const rootValue = { f: ({ i }, ctx) => { i.tags.push(ctx.user); return JSON.stringify(i.tags); } };
for (const user of ['alice', 'bob', 'carol']) {
  const r = await graphql({ schema, source: 'query($i: I) { f(i: $i) }', variableValues: { i: {} }, rootValue, contextValue: { user } });
  console.log('variables, user', user, '=>', JSON.stringify(r.data));
}
for (const user of ['dave', 'erin']) {
  const r = await graphql({ schema, source: '{ f(i: {}) }', rootValue, contextValue: { user } });
  console.log('literal {}, user', user, '=>', JSON.stringify(r.data));
}
