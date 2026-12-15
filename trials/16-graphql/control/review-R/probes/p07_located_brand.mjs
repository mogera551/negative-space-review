// locatedError は path が配列のエラーをそのまま通す。その影響
import { graphql, buildSchema, GraphQLError } from 'graphql';
const schema = buildSchema(`type Query { a: String b: String l: [String] }`);
// 1) 普通の Error に path 配列が付いている(検証ライブラリなどで起こりうる)
const e1 = Object.assign(new Error('validation failed'), { path: ['input', 'email'] });
// 2) 別の実行で得た GraphQLError(path 付き)を投げ直す
const e2 = new GraphQLError('from downstream', { path: ['downstream', 0, 'name'] });
const r1 = await graphql({ schema, source: '{ a b }', rootValue: { a: () => { throw e1; }, b: () => 'B' } });
console.log('1:', JSON.stringify(r1));
console.log('1: error is GraphQLError?', r1.errors[0] instanceof GraphQLError, 'has locations?', 'locations' in r1.errors[0]);
const r2 = await graphql({ schema, source: '{ a b }', rootValue: { a: () => { throw e2; }, b: () => { throw e2; } } });
console.log('2:', JSON.stringify(r2));
// 3) 同じ path なしの GraphQLError を 2 つの位置で投げる(DataLoader のように同じ拒否を共有)
const shared = new GraphQLError('batch failed');
const r3 = await graphql({ schema, source: '{ a b }', rootValue: { a: () => Promise.reject(shared), b: () => Promise.reject(shared) } });
console.log('3:', JSON.stringify(r3));
// 4) リストの要素で path 付きのエラー
const r4 = await graphql({ schema, source: '{ l }', rootValue: { l: () => [Promise.reject(e2), 'ok'] } });
console.log('4:', JSON.stringify(r4));
// 5) path が空配列
const e5 = new GraphQLError('empty path', { path: [] });
const r5 = await graphql({ schema, source: '{ a }', rootValue: { a: () => { throw e5; } } });
console.log('5:', JSON.stringify(r5));
