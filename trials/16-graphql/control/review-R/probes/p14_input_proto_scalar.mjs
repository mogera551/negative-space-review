// 何でも受け取るカスタムスカラーのフィールド名が constructor のとき、省略しても値が入るか
import { graphql, GraphQLSchema, GraphQLObjectType, GraphQLInputObjectType, GraphQLScalarType, GraphQLString, GraphQLNonNull } from 'graphql';
const Any = new GraphQLScalarType({ name: 'Any', coerceInputValue: (v) => v, coerceOutputValue: (v) => v, coerceInputLiteral: (n) => n.value });
const I = new GraphQLInputObjectType({ name: 'I', fields: { constructor: { type: new GraphQLNonNull(Any) }, name: { type: GraphQLString } } });
const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: {
  echo: { type: GraphQLString, args: { i: { type: I } }, resolve: (_, { i }) => `keys=${Object.keys(i)} typeof constructor=${typeof i.constructor} value=${String(i.constructor).slice(0, 30)}` },
} }) });
console.log(JSON.stringify(await graphql({ schema, source: 'query($i: I) { echo(i: $i) }', variableValues: { i: { name: 'n' } } })));
console.log(JSON.stringify(await graphql({ schema, source: '{ echo(i: {name: "n"}) }' })));
