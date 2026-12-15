// 抽象型の値で、同じ型の isTypeOf が何回呼ばれるか
import { graphql, GraphQLSchema, GraphQLObjectType, GraphQLUnionType, GraphQLString } from 'graphql';
const calls = { A: 0, B: 0 };
const A = new GraphQLObjectType({ name: 'A', fields: { x: { type: GraphQLString } }, isTypeOf: (v) => { calls.A++; return v.kind === 'A'; } });
const B = new GraphQLObjectType({ name: 'B', fields: { x: { type: GraphQLString } }, isTypeOf: (v) => { calls.B++; return v.kind === 'B'; } });
const U = new GraphQLUnionType({ name: 'U', types: [A, B] });
const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { u: { type: U, resolve: () => ({ kind: 'B', x: 'v' }) } } }) });
const r = await graphql({ schema, source: '{ u { __typename } }' });
console.log(JSON.stringify(r), 'isTypeOf calls:', calls);
