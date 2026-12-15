// J-48, J-52: sync/async iterators for list fields, errors, infinite iterators
import { G, sleep, race } from './_g.mjs';
const { buildSchema, graphql, execute, parse } = G;
const schema = buildSchema('type Query { l: [String!] la: [String!] inf: [String] }');
// J-52: sync generator, item 0 null, count reads and return()
{
  let reads = 0, returned = false;
  function* gen() { try { yield null; for (let i = 1; i < 100000; i++) { reads++; yield 'x'; } } finally { returned = true; } }
  const r = await graphql({ schema, source: '{ l }', rootValue: { l: () => gen() } });
  console.log('sync gen, item0 null:', JSON.stringify(r.data), 'items read after error =', reads, 'finally ran (generator exhausted or returned) =', returned);
}
{
  let reads = 0; let returnCalled = false;
  const it = { [Symbol.iterator]() { return this; }, next() { reads++; if (reads === 1) return { done: false, value: null }; if (reads > 2000000) throw new Error('safety cap'); return { done: false, value: 'x' }; }, return() { returnCalled = true; return { done: true }; } };
  const t = Date.now();
  const r = await graphql({ schema, source: '{ l }', rootValue: { l: () => it } });
  console.log('infinite sync iterator, item0 null:', JSON.stringify(r.data), 'reads =', reads, 'return() called =', returnCalled, 'ms =', Date.now() - t);
}
// async iterator, item0 null
{
  let reads = 0, returnCalled = false;
  const it = { [Symbol.asyncIterator]() { return this; }, async next() { reads++; if (reads === 1) return { done: false, value: null }; return { done: false, value: 'x' }; }, async return() { returnCalled = true; return { done: true }; } };
  const r = await graphql({ schema, source: '{ la }', rootValue: { la: () => it } });
  await sleep(10);
  console.log('infinite async iterator, item0 null:', JSON.stringify(r.data), 'reads =', reads, 'return() called =', returnCalled);
}
// (abort with an infinite async iterator: see p48_iter_abort.mjs)
