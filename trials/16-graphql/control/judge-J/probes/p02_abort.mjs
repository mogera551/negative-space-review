// J-02: abortSignal in execute()
import { G, show, sleep, race } from './_g.mjs';
const { buildSchema, execute, parse, graphql } = G;
const schema = buildSchema('type Query { a: String b: String }');
const rootValue = { a: () => 'A', b: () => sleep(50).then(() => 'B') };
// 1. pre-aborted
{
  const ac = new AbortController(); ac.abort(new Error('pre'));
  try { const r = execute({ schema, document: parse('{ a }'), rootValue, abortSignal: ac.signal }); console.log('pre-aborted sync: returned', r); }
  catch (e) { console.log('pre-aborted sync execute: THROWS synchronously:', e?.constructor?.name, e?.message); }
  try { const r = await graphql({ schema, source: '{ a }', rootValue, abortSignal: ac.signal }); console.log('pre-aborted graphql(): resolved', JSON.stringify(r)); }
  catch (e) { console.log('pre-aborted graphql(): rejected:', e?.constructor?.name, e?.message); }
}
// 2. abort mid-flight
{
  const ac = new AbortController();
  const p = execute({ schema, document: parse('{ a b }'), rootValue, abortSignal: ac.signal });
  setTimeout(() => ac.abort(new Error('mid')), 10);
  try { const r = await p; console.log('mid abort: resolved', JSON.stringify(r)); }
  catch (e) { console.log('mid abort: REJECTED with', e?.constructor?.name, e?.message, 'abortedResult' in e ? 'has abortedResult' : '', Object.keys(e)); try { console.log('  abortedResult =', JSON.stringify(await e.abortedResult)); } catch (x) { console.log('  abortedResult rejects', String(x)); } }
}
