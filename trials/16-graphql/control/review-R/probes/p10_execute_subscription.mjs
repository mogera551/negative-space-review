// execute() に subscription 操作を渡したとき
import { execute, graphql, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String b: String }`);
async function* gen() { yield { a: 'event' }; }
const rootValue = { a: () => gen(), b: 'B' };
console.log('execute:', JSON.stringify(await execute({ schema, document: parse('subscription { a }'), rootValue })));
console.log('execute, 2 root fields:', JSON.stringify(await execute({ schema, document: parse('subscription { b }'), rootValue })));
console.log('graphql():', JSON.stringify(await graphql({ schema, source: 'subscription { b }', rootValue })));
