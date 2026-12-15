// 既定の型解決で、isTypeOf が同期か非同期かによって選ばれる型が変わるか
import { graphql, GraphQLSchema, GraphQLObjectType, GraphQLUnionType, GraphQLString } from 'graphql';
for (const aAsync of [false, true]) {
  const A = new GraphQLObjectType({ name: 'A', fields: { x: { type: GraphQLString } }, isTypeOf: (v) => aAsync ? Promise.resolve(true) : true });
  const B = new GraphQLObjectType({ name: 'B', fields: { x: { type: GraphQLString } }, isTypeOf: () => true });
  const U = new GraphQLUnionType({ name: 'U', types: [A, B] });
  const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { u: { type: U, resolve: () => ({ x: 'v' }) } } }) });
  const r = await graphql({ schema, source: '{ u { __typename } }' });
  console.log(`A.isTypeOf async=${aAsync} =>`, JSON.stringify(r));
}
