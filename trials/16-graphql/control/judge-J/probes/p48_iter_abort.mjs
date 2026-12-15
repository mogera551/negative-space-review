// J-48 / J-64: infinite async iterator (no error) stopped by abortSignal?
import { G, sleep, race } from './_g.mjs';
const { buildSchema, execute, parse } = G;
const schema = buildSchema('type Query { inf: [String] }');
const tick = () => new Promise((r) => setImmediate(r));
// (a) iterator that yields to the macrotask queue each item
{
  let reads = 0; let returned = false;
  const it = { [Symbol.asyncIterator]() { return this; }, async next() { reads++; await tick(); return { done: false, value: 'x' }; }, async return() { returned = true; return { done: true }; } };
  const ac = new AbortController();
  const p = execute({ schema, document: parse('{ inf }'), rootValue: { inf: () => it }, abortSignal: ac.signal });
  setTimeout(() => ac.abort(new Error('timeout')), 50);
  const r = await race(Promise.resolve(p), 300);
  await sleep(20);
  console.log('(a) macrotask-yielding async iterator + abort@50ms:', JSON.stringify(r), 'reads=', reads, 'return called=', returned);
}
// (b) without abortSignal
{
  const it = { [Symbol.asyncIterator]() { return this; }, async next() { await tick(); return { done: false, value: 'y' }; } };
  const r = await race(Promise.resolve(execute({ schema, document: parse('{ inf }'), rootValue: { inf: () => it } })), 300);
  console.log('(b) same iterator, no abortSignal:', JSON.stringify(r));
}
console.log('(c) iterator whose next() resolves immediately (microtasks only): the abort timer never fires; process had to be killed by timeout (see note in p48_iter_abort.out)');
process.exit(0);
