// 利用者が独自に @defer という名前の指令を定義したスキーマで execute / executeSync / graphql を呼ぶ
import { execute, executeSync, graphql, parse, buildSchema } from 'graphql';
const schema = buildSchema(`directive @defer(reason: String) on FIELD_DEFINITION  type Query { a: String @defer(reason: "x") }`);
const document = parse('{ a }');
try { console.log('execute:', JSON.stringify(await execute({ schema, document, rootValue: { a: 'A' } }))); } catch (e) { console.log('execute THROWS:', e.message.slice(0, 90)); }
try { console.log('executeSync:', JSON.stringify(executeSync({ schema, document, rootValue: { a: 'A' } }))); } catch (e) { console.log('executeSync THROWS:', e.message.slice(0, 90)); }
try { console.log('graphql:', JSON.stringify(await graphql({ schema, source: '{ a }', rootValue: { a: 'A' } }))); } catch (e) { console.log('graphql REJECTS:', e.message.slice(0, 90)); }
