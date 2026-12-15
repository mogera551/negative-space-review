// J-22: defaultTypeResolver sync vs async isTypeOf; J-57: isTypeOf call counts
import { G } from './_g.mjs';
const { GraphQLSchema, GraphQLObjectType, GraphQLUnionType, GraphQLString, GraphQLList, graphql } = G;
function build(aAsync, aResult = true, bResult = true) {
  const calls = { A: 0, B: 0 };
  const A = new GraphQLObjectType({ name: 'A', fields: { x: { type: GraphQLString, resolve: () => 'from A' } },
    isTypeOf: (v) => { calls.A++; return aAsync ? Promise.resolve(aResult) : aResult; } });
  const B = new GraphQLObjectType({ name: 'B', fields: { x: { type: GraphQLString, resolve: () => 'from B' } },
    isTypeOf: (v) => { calls.B++; return typeof bResult === 'function' ? bResult(v) : bResult; } });
  const U = new GraphQLUnionType({ name: 'U', types: [A, B] });
  const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { u: { type: U, resolve: () => ({ k: 1 }) }, us: { type: new GraphQLList(U), resolve: () => [{}, {}] } } }) });
  return { schema, calls };
}
for (const aAsync of [false, true]) {
  const { schema, calls } = build(aAsync);
  const r = await graphql({ schema, source: '{ u { __typename } }' });
  console.log(`A.isTypeOf ${aAsync ? 'async' : 'sync'} (both true):`, JSON.stringify(r.data));
}
// J-57: value is B; count calls
{
  const { schema, calls } = build(false, false, true);
  const r = await graphql({ schema, source: '{ u { __typename ... on B { x } } }' });
  console.log("J-57 value is B:", JSON.stringify(r), 'calls', JSON.stringify(calls));
}
