// J-47: info.path passed to resolveType / isTypeOf for list items
import { G } from './_g.mjs';
const { GraphQLSchema, GraphQLObjectType, GraphQLUnionType, GraphQLString, GraphQLList, graphql, responsePathAsArray } = G;
const seen = [];
const A = new GraphQLObjectType({ name: 'A', fields: { x: { type: GraphQLString, resolve: (s, a, c, info) => JSON.stringify(responsePathAsArray(info.path)) } },
  isTypeOf: (v, c, info) => { seen.push(['A.isTypeOf', responsePathAsArray(info.path)]); return true; } });
const U = new GraphQLUnionType({ name: 'U', types: [A], resolveType: (v, c, info) => { seen.push(['resolveType', responsePathAsArray(info.path)]); return 'A'; } });
const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { us: { type: new GraphQLList(U), resolve: () => [{}, {}] }, as: { type: new GraphQLList(A), resolve: () => [{}, {}] } } }) });
const r = await graphql({ schema, source: '{ us { ... on A { x } } as { x } }' });
console.log(JSON.stringify(r));
for (const s of seen) console.log(JSON.stringify(s));
