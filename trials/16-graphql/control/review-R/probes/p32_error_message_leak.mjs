// 結果の強制の失敗で、内部の値がエラーメッセージに出るか
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { name: String  o: O  ids: [ID] } type O { x: String }`);
const user = { name: 'alice', passwordHash: '$2b$10$secretsecretsecret', apiKey: 'sk_live_123', nested: { token: 'tkn' } };
const r = await graphql({ schema, source: '{ name ids }', rootValue: { name: user, ids: [user] } });
console.log(JSON.stringify(r.errors.map(e => e.message), null, 1));
