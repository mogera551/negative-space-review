// source stream がエラーで終わったとき、response stream で利用者に何が届くか
import { subscribe, parse, buildSchema, GraphQLError } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String }`);
async function* src() { yield { a: 'one' }; throw new Error('source broke'); }
const r = await subscribe({ schema, document: parse('subscription { a }'), rootValue: { a: () => src() } });
console.log('1st', JSON.stringify(await r.next()));
try { console.log('2nd', JSON.stringify(await r.next())); } catch (e) { console.log('2nd rejected with', e.constructor.name, e instanceof GraphQLError, e.message); }
console.log('3rd', JSON.stringify(await r.next()));
