// J-33, J-45: response stream return() depends on the source settling its pending next()
import { G, sleep, race } from './_g.mjs';
const { buildSchema, subscribe, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { s: String }');
function src(honor, log, returnHangs = false) {
  let pending = null; let first = true;
  const it = {
    [Symbol.asyncIterator]() { return it; },
    next() { if (first) { first = false; return Promise.resolve({ done: false, value: { s: 'x' } }); } return new Promise((r) => { pending = r; }); },
    return() { log.push('source.return called'); if (returnHangs) return new Promise(() => {}); if (honor && pending) pending({ done: true, value: undefined }); return Promise.resolve({ done: true, value: undefined }); },
  };
  return it;
}
for (const [label, honor, hang] of [['source honors cancel', true, false], ['source ignores cancel', false, false], ['source.return never settles', true, true]]) {
  const log = [];
  const rs = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => src(honor, log, hang) } });
  await rs.next();
  const pending = rs.next(); await sleep(10);
  const ret = rs.return();
  console.log(label.padEnd(30), 'return():', JSON.stringify(await race(ret)), '| pending next:', JSON.stringify(await race(pending)), '|', log.join(','));
}
