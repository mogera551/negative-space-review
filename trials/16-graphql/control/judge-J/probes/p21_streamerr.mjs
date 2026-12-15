// J-21, J-42: source stream completes with error
import { G } from './_g.mjs';
const { buildSchema, subscribe, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { s: String }');
async function* src() { yield { s: 'one' }; throw new Error('source broke'); }
const rs = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => src() } });
console.log('1:', JSON.stringify(await rs.next()));
try { console.log('2:', JSON.stringify(await rs.next())); } catch (e) { console.log('2: next() REJECTED with', e.constructor.name, e.message, 'isGraphQLError=', e instanceof G.GraphQLError); }
console.log('3:', JSON.stringify(await rs.next()));
