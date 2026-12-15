// エラーの extensions が map でないとき
import { graphql, buildSchema, GraphQLError } from 'graphql';
const schema = buildSchema(`type Query { a: String b: String c: String }`);
const r = await graphql({ schema, source: '{ a b c }', rootValue: {
  a: () => { throw Object.assign(new Error('arr ext'), { extensions: ['x', 'y'] }); },
  b: () => { throw new GraphQLError('string ext', { extensions: 'oops' }); },
  c: () => { throw Object.assign(new Error('fn ext'), { extensions: { code: 'X', toJSON() { return 42; } } }); },
} });
console.log(JSON.stringify(r));
// 実行結果の extensions(結果全体)は execute が付けるか
console.log('top-level keys:', Object.keys(r));
