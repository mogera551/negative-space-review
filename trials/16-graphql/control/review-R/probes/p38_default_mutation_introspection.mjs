// プログラムで書いたスキーマの defaultValue をリゾルバーが書き換えると、イントロスペクションにも現れるか
import { graphql, GraphQLSchema, GraphQLObjectType, GraphQLList, GraphQLInt, printSchema } from 'graphql';
const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: {
  f: { type: new GraphQLList(GraphQLInt), args: { xs: { type: new GraphQLList(GraphQLInt), defaultValue: [1, 2] } }, resolve: (_, { xs }) => { xs.push(7); return xs; } },
} }) });
const intro = async () => (await graphql({ schema, source: '{ __type(name: "Query") { fields { args { name defaultValue } } } }' })).data.__type.fields[0].args[0].defaultValue;
console.log('introspection before:', await intro());
console.log('query:', JSON.stringify((await graphql({ schema, source: '{ f }' })).data));
console.log('query:', JSON.stringify((await graphql({ schema, source: '{ f }' })).data));
console.log('introspection after:', await intro());
console.log(printSchema(schema).split('\n').find(l => l.includes('f(')));
