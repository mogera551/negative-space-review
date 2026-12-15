// 入力オブジェクトのフィールドの既定値は、引数をリテラルや変数で渡しても共有されるか
import { createRequire } from 'node:module';
const require = createRequire(process.argv[2] + '/');
const { graphql, buildSchema, version } = require('graphql');
const schema = buildSchema(`input Filter { tags: [String!] = [] ownerId: String }
type Query { items(filter: Filter!): String }`);
const root = { items: (args, ctx) => { args.filter.tags.push(ctx.user); return JSON.stringify(args.filter); } };
for (const user of ['alice', 'bob']) {
  const r = await graphql({ schema, source: '{ items(filter: {}) }', rootValue: root, contextValue: { user } });
  console.log(version, 'literal-outer', user, r.data?.items ?? JSON.stringify(r.errors));
}
for (const user of ['carol', 'dave']) {
  const r = await graphql({ schema, source: 'query($f: Filter!){ items(filter: $f) }', variableValues: { f: { ownerId: user } }, rootValue: root, contextValue: { user } });
  console.log(version, 'variable-outer', user, r.data?.items ?? JSON.stringify(r.errors));
}
