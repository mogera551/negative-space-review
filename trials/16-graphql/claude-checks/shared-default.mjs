// 引数の既定値の共有: 既定値を使う要求でリゾルバーが引数に書き込むと次の要求に残るか
import { graphql, buildSchema } from 'graphql';
import { version } from 'graphql';
const schema = buildSchema(`input Filter { tags: [String!] ownerId: String }
type Query { items(filter: Filter = { tags: [] }): String }`);
const root = { items: (args, ctx) => { args.filter.ownerId ??= ctx.user; return JSON.stringify(args.filter); } };
for (const user of ['alice', 'bob', 'carol']) {
  const r = await graphql({ schema, source: '{ items }', rootValue: root, contextValue: { user } });
  console.log(version, 'default ', user, r.data.items);
}
// 対照: 既定値を使わずリテラルで同じ値を渡す
for (const user of ['alice', 'bob']) {
  const r = await graphql({ schema, source: '{ items(filter: { tags: [] }) }', rootValue: root, contextValue: { user } });
  console.log(version, 'literal ', user, r.data.items);
}
