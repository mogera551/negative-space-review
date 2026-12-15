// J-09: source [Symbol.asyncIterator]() called twice; return() goes to the unused one
import { G, sleep, race } from './_g.mjs';
const { buildSchema, subscribe, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { s: String }');
function makeSource(log, opts = {}) {
  let n = 0;
  return {
    [Symbol.asyncIterator]() {
      const id = ++n; log.push(`create#${id}`);
      let pendingResolve = null; let closed = false; let count = 0;
      return {
        next() { log.push(`next#${id}`); if (closed) return Promise.resolve({ done: true, value: undefined });
          if (opts.finite && count >= 1) return Promise.resolve({ done: true, value: undefined });
          if (count === 0 || opts.finite) { count++; return Promise.resolve({ done: false, value: { s: `ev from #${id}` } }); }
          return new Promise((r) => { pendingResolve = r; }); },
        return() { log.push(`return#${id}`); closed = true; if (pendingResolve) { pendingResolve({ done: true, value: undefined }); } return Promise.resolve({ done: true, value: undefined }); },
      };
    },
  };
}
// case A: return() while waiting for the 2nd next(); source honors return by resolving pending next
{
  const log = [];
  const rs = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => makeSource(log) } });
  console.log('A first event:', JSON.stringify((await rs.next()).value));
  const pending = rs.next();
  await sleep(10);
  const ret = rs.return();
  console.log('A return():', JSON.stringify(await race(ret)), 'pending next:', JSON.stringify(await race(pending)));
  console.log('A log:', log.join(' '));
}
// case B: finite source completing normally
{
  const log = [];
  const rs = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => makeSource(log, { finite: true }) } });
  const a = await rs.next(); const b = await rs.next();
  console.log('B events:', JSON.stringify(a), JSON.stringify(b), 'log:', log.join(' '));
}
// case C: return() while generator is paused at yield (no pending next)
{
  const log = [];
  const rs = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => makeSource(log) } });
  await rs.next();
  console.log('C return():', JSON.stringify(await race(rs.return())), 'log:', log.join(' '));
}
// control: async generator source (Symbol.asyncIterator returns itself)
{
  const log = [];
  async function* gen() { try { yield { s: 'g1' }; await new Promise(() => {}); } finally { log.push('gen finally'); } }
  const rs = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => gen() } });
  await rs.next(); const pending = rs.next(); await sleep(10);
  console.log('D (async generator, return during pending next):', JSON.stringify(await race(rs.return())), 'pending:', JSON.stringify(await race(pending)), 'log:', log.join(' '));
}
