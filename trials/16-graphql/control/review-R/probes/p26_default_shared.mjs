// 引数の既定値を強制した結果がメモ化され、要求をまたいで同じオブジェクトが渡るか
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`
  input Filter { ownerId: ID  tags: [String] }
  type Query { items(filter: Filter = { tags: [] }): String  list(xs: [Int] = [1, 2]): [Int] }
`);
const rootValue = {
  // よくある書き方: 引数のオブジェクトに、今の利用者の ID を書き込んでから使う
  items: ({ filter }, ctx) => { if (!filter.ownerId) filter.ownerId = ctx.user; return JSON.stringify(filter); },
  list: ({ xs }) => { xs.push(xs.length + 1); return xs; },
};
for (const user of ['alice', 'bob', 'carol']) {
  const r = await graphql({ schema, source: '{ items }', rootValue, contextValue: { user } });
  console.log('user', user, '=>', JSON.stringify(r.data));
}
for (let i = 0; i < 3; i++) console.log('list #' + i, JSON.stringify((await graphql({ schema, source: '{ list }', rootValue })).data));
// 対照: 既定値を使わず、同じ値をリテラルで渡す
for (const user of ['alice', 'bob']) {
  const r = await graphql({ schema, source: '{ items(filter: { tags: [] }) }', rootValue, contextValue: { user } });
  console.log('literal, user', user, '=>', JSON.stringify(r.data));
}
