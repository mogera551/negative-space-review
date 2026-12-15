// J-11, J-27: Object-typed field returns a non-object
import { G } from './_g.mjs';
const { buildSchema, graphql, GraphQLObjectType, GraphQLString, GraphQLSchema } = G;
const schema = buildSchema('type O { name: String id: ID } type Query { o1: O o2: O o3: O o4: O }');
const r = await graphql({ schema, source: '{ o1 { name id } o2 { name id } o3 { name id } o4 { name id } }', rootValue: { o1: 42, o2: 'abc', o3: true, o4: [1, 2] } });
console.log('no isTypeOf:', JSON.stringify(r));
const O = new GraphQLObjectType({ name: 'O', isTypeOf: (v) => typeof v === 'object' && v !== null && !Array.isArray(v), fields: { name: { type: GraphQLString } } });
const s2 = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { o: { type: O } } }) });
console.log('with isTypeOf:', JSON.stringify(await graphql({ schema: s2, source: '{ o { name } }', rootValue: { o: 42 } })));
