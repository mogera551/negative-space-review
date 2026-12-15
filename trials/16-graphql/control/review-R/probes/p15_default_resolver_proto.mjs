// 既定のリゾルバーが Object.prototype のメソッドを呼ぶか(値を持たないオブジェクト)
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { o: O } type O { name: String toString: String valueOf: String constructor: String hasOwnProperty: Boolean isPrototypeOf: Boolean }`);
const r = await graphql({ schema, source: '{ o { name toString valueOf constructor hasOwnProperty isPrototypeOf } }', rootValue: { o: { name: 'n' } } });
console.log(JSON.stringify(r));
