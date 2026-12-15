// J-62 on graphql@16 (app16)
import { createRequire } from 'node:module';
const require = createRequire('/home/user/arms16/J/app16/package.json');
const G = require('graphql');
console.log('graphql version', G.version);
const { buildSchema, graphql, printSchema, GraphQLSchema, GraphQLObjectType, GraphQLList, GraphQLInt, GraphQLString } = G;
const schema = buildSchema(`
  input Filter { tags: [String] ownerId: String }
  input I { tags: [String] = [] }
  type Query { items(filter: Filter = { tags: [] }): String list(xs: [Int] = [1, 2]): String inp(i: I): String }
`);
const rootValue = {
  items: ({ filter }, ctx) => { if (!filter.ownerId) filter.ownerId = ctx.user; return filter.ownerId; },
  list: ({ xs }) => { xs.push(xs.length + 1); return JSON.stringify(xs); },
  inp: ({ i }) => { i.tags.push('t'); return JSON.stringify(i.tags); },
};
for (const user of ['alice', 'bob', 'carol']) {
  const r = await graphql({ schema, source: '{ items }', rootValue, contextValue: { user } });
  const lit = await graphql({ schema, source: '{ items(filter: { tags: [] }) }', rootValue, contextValue: { user } });
  console.log(`user=${user}: default -> ${r.data?.items ?? JSON.stringify(r.errors)}; literal -> ${lit.data.items}`);
}
for (let n = 0; n < 3; n++) console.log('list default:', (await graphql({ schema, source: '{ list }', rootValue })).data.list);
for (let n = 0; n < 2; n++) console.log('input field default (variable {}):', JSON.stringify(await graphql({ schema, source: 'query($i: I) { inp(i: $i) }', rootValue, variableValues: { i: {} } })));
for (let n = 0; n < 2; n++) console.log('input field default (literal {}):', JSON.stringify(await graphql({ schema, source: '{ inp(i: {}) }', rootValue })));
const Q = new GraphQLObjectType({ name: 'Query', fields: { f: { type: GraphQLString, args: { xs: { type: new GraphQLList(GraphQLInt), defaultValue: [1, 2] } }, resolve: (_, { xs }) => { xs.push(7); return JSON.stringify(xs); } } } });
const s2 = new GraphQLSchema({ query: Q });
for (let n = 0; n < 2; n++) console.log('programmatic default:', (await graphql({ schema: s2, source: '{ f }' })).data.f);
console.log('printSchema after:', printSchema(s2).split('\n').find((l) => l.includes('f(')));
