// J-05, J-67: sibling errors after non-null propagation
import { G, sleep } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type A { b: String! c: String } type Query { a: A l: [String!] }');
async function run(bDelay, cDelay) {
  let cRan = false;
  const rootValue = { a: () => ({
    b: async () => { await sleep(bDelay); throw new Error('b failed'); },
    c: async () => { await sleep(cDelay); cRan = true; throw new Error('c failed'); },
  }) };
  const r = await graphql({ schema, source: '{ a { b c } }', rootValue });
  console.log(`b@${bDelay}ms c@${cDelay}ms`, 'cRan=', cRan, JSON.stringify(r));
}
await run(20, 5);
await run(5, 20);
await sleep(50);
// sync [String!] with two nulls
const r2 = await graphql({ schema, source: '{ l }', rootValue: { l: ['x', null, 'y', null] } });
console.log('sync [String!] two nulls:', JSON.stringify(r2));
// async items
const r3 = await graphql({ schema, source: '{ l }', rootValue: { l: [Promise.resolve(null), sleep(10).then(() => null)] } });
console.log('async items two nulls:', JSON.stringify(r3));
// confirm c continues after the response was returned
{
  let cRan = false;
  const rootValue = { a: () => ({ b: async () => { await sleep(5); throw new Error('b failed'); }, c: async () => { await sleep(20); cRan = true; throw new Error('c failed'); } }) };
  const r = await graphql({ schema, source: '{ a { b c } }', rootValue });
  console.log('at response: cRan=', cRan, 'errors=', r.errors.length);
  await sleep(40);
  console.log('40ms later: cRan=', cRan, '(c executed, its error is not in the response)');
}
