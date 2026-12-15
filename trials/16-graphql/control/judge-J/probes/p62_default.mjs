// J-62: memoized coerced default values shared across requests; J-51: same variable object shared between siblings
import { G } from './_g.mjs';
const { buildSchema, graphql, printSchema, GraphQLSchema, GraphQLObjectType, GraphQLList, GraphQLInt, GraphQLString } = G;
const schema = buildSchema(`
  input Filter { tags: [String] ownerId: String }
  input I { tags: [String] = [] }
  type Query { items(filter: Filter = { tags: [] }): String list(xs: [Int] = [1, 2]): String inp(i: I): String f(xs: [Int]): String }
`);
const rootValue = {
  items: ({ filter }, ctx) => { if (!filter.ownerId) filter.ownerId = ctx.user; return filter.ownerId; },
  list: ({ xs }) => { xs.push(xs.length + 1); return JSON.stringify(xs); },
  inp: ({ i }) => { i.tags.push('t'); return JSON.stringify(i.tags); },
  f: ({ xs }) => { xs.push(99); return JSON.stringify(xs); },
};
for (const user of ['alice', 'bob', 'carol']) {
  const r = await graphql({ schema, source: '{ items }', rootValue, contextValue: { user } });
  const lit = await graphql({ schema, source: '{ items(filter: { tags: [] }) }', rootValue, contextValue: { user } });
  console.log(`user=${user}: default -> ${r.data.items}; literal -> ${lit.data.items}`);
}
for (let n = 0; n < 3; n++) console.log('list default:', (await graphql({ schema, source: '{ list }', rootValue })).data.list);
for (let n = 0; n < 2; n++) console.log('input field default (variable {}):', (await graphql({ schema, source: 'query($i: I) { inp(i: $i) }', rootValue, variableValues: { i: {} } })).data.inp);
for (let n = 0; n < 2; n++) console.log('input field default (literal {}):', (await graphql({ schema, source: '{ inp(i: {}) }', rootValue })).data.inp);
// programmatic schema defaultValue
const Q = new GraphQLObjectType({ name: 'Query', fields: { f: { type: GraphQLString, args: { xs: { type: new GraphQLList(GraphQLInt), defaultValue: [1, 2] } }, resolve: (_, { xs }) => { xs.push(7); return JSON.stringify(xs); } } } });
const s2 = new GraphQLSchema({ query: Q });
for (let n = 0; n < 2; n++) console.log('programmatic default:', (await graphql({ schema: s2, source: '{ f }' })).data.f);
console.log('printSchema after:', printSchema(s2).split('\n').find((l) => l.includes('f(')));
// J-51 / same variable twice
const r = await graphql({ schema, source: 'query($l: [Int]) { a: f(xs: $l) b: f(xs: $l) }', rootValue, variableValues: { l: [1] } });
console.log('same variable two fields:', JSON.stringify(r.data));
const r2 = await graphql({ schema, source: '{ a: f(xs: [1]) b: f(xs: [1]) }', rootValue });
console.log('literals two fields:', JSON.stringify(r2.data));
