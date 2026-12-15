// J-63: events after return(); source.return call count; abortSignal contrast
import { G, sleep, race } from './_g.mjs';
const { buildSchema, subscribe, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { s: String }');
function src(log) {
  let pending = null; let first = true;
  const it = {
    [Symbol.asyncIterator]() { return it; },
    next() { if (first) { first = false; return Promise.resolve({ done: false, value: { s: 'first' } }); } return new Promise((r) => { pending = r; }); },
    return() { log.push('source.return'); return Promise.resolve({ done: true, value: undefined }); },
    emit(v) { if (pending) { const p = pending; pending = null; p({ done: false, value: v }); } },
  };
  return it;
}
for (const mode of ['return()', 'abortSignal']) {
  const log = []; let source;
  const ac = new AbortController();
  const rs = await subscribe({ schema, document: parse('subscription { s }'), abortSignal: mode === 'abortSignal' ? ac.signal : undefined,
    rootValue: { s: () => (source = src(log)) }, fieldResolver: (p) => { log.push(`resolver ran for ${p.s}`); return p.s; } });
  await rs.next();
  const pending = rs.next(); await sleep(10);
  let ret;
  if (mode === 'return()') ret = rs.return(); else ac.abort(new Error('stop'));
  await sleep(10);
  source.emit({ s: 'late event' });
  console.log(mode.padEnd(12), 'return:', ret ? JSON.stringify(await race(ret)) : '-', '| pending next:', JSON.stringify(await race(pending)), '|', log.join(', '));
}
