// J-10, J-36: errors that already carry a `path` pass through locatedError unchanged
import { G } from './_g.mjs';
const { buildSchema, graphql, execute, parse, GraphQLError } = G;
const schema = buildSchema('type Query { a: String b: String c: String d: String inner: String }');
// 1. plain Error with path array
{
  const r = await graphql({ schema, source: '{ a }', rootValue: { a: () => { const e = new Error('Invalid email'); e.path = ['input', 'email']; throw e; } } });
  console.log('1 plain Error with path:', JSON.stringify(r), '| is GraphQLError:', r.errors[0] instanceof GraphQLError, '| has toJSON:', typeof r.errors[0].toJSON);
}
// 2. rethrow GraphQLError from inner execution
{
  const innerDoc = parse('\n\n\n\n    { inner }');
  const inner = await graphql({ schema, source: '\n\n\n\n    { inner }', rootValue: { inner: () => { throw new Error('inner failed'); } } });
  const innerErr = inner.errors[0];
  const r = await graphql({ schema, source: '{ a b }', rootValue: { a: () => { throw innerErr; }, b: () => { throw innerErr; } } });
  console.log('2 rethrown inner error in a and b:', JSON.stringify(r));
}
// 3. GraphQLError without path but with nodes from another document
{
  const otherNode = parse('\n\n\n\n{ other }').definitions[0];
  const r = await graphql({ schema, source: '{ a }', rootValue: { a: () => { throw new GraphQLError('foreign nodes', { nodes: otherNode }); } } });
  console.log('3 foreign nodes:', JSON.stringify(r));
}
