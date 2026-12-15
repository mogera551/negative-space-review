// J-03: error extensions as array
import { G, show } from './_g.mjs';
const { buildSchema, graphql, GraphQLError } = G;
const schema = buildSchema('type Query { a: String b: String c: String d: String }');
const rootValue = {
  a: () => { const e = new Error('arr'); e.extensions = ['x', 'y']; throw e; },
  b: () => { throw new GraphQLError('gqlstr', { extensions: 'str' }); },
  c: () => { const e = new Error('str'); e.extensions = 'str'; throw e; },
  d: () => { throw new GraphQLError('gqlarr', { extensions: ['p', 'q'] }); },
};
const r = await graphql({ schema, source: '{ a b c d }', rootValue });
console.log(JSON.stringify(r));
