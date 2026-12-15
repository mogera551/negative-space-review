// 別の文書の nodes を持つ GraphQLError(path なし)をリゾルバーが投げたときの locations
import { graphql, buildSchema, GraphQLError, parse } from 'graphql';
const schema = buildSchema(`type Query { a: String }`);
const other = parse('\n\n\n\n     { somethingElse }');
const foreign = new GraphQLError('downstream failed', { nodes: other.definitions[0] });
const r = await graphql({ schema, source: '{ a }', rootValue: { a: () => { throw foreign; } } });
console.log(JSON.stringify(r));
