// J-56, J-58: abortSignal and subscription source closing
import { G, sleep, race } from './_g.mjs';
const { buildSchema, subscribe, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { s: String }');
function src(log) {
  let first = true;
  const it = {
    [Symbol.asyncIterator]() { return it; },
    next() { log.push('next'); if (first) { first = false; return Promise.resolve({ done: false, value: { s: 'first' } }); } return new Promise(() => {}); },
    return() { log.push('source.return'); return Promise.resolve({ done: true, value: undefined }); },
  };
  return it;
}
// 1. abort while waiting for event
{
  const log = []; const ac = new AbortController();
  const rs = await subscribe({ schema, document: parse('subscription { s }'), abortSignal: ac.signal, rootValue: { s: () => src(log) } });
  await rs.next(); const p = rs.next(); await sleep(5); ac.abort(new Error('stop'));
  console.log('1 pending next:', JSON.stringify(await race(p)), '| later next:', JSON.stringify(await race(rs.next())));
  await sleep(50); console.log('1 log after 50ms:', log.join(','));
  console.log('1 then user calls rs.return():', JSON.stringify(await race(rs.return())), 'log:', log.join(','));
}
// 2. abort while subscribe resolver promise pending
{
  const log = []; const ac = new AbortController();
  const resP = subscribe({ schema, document: parse('subscription { s }'), abortSignal: ac.signal, rootValue: { s: () => sleep(30).then(() => { log.push('source created'); return src(log); }) } });
  await sleep(5); ac.abort(new Error('stop'));
  console.log('2 subscribe result:', JSON.stringify(await resP));
  await sleep(60); console.log('2 log after source arrived:', log.join(','));
}
// 3. pre-aborted signal
{
  const log = []; const ac = new AbortController(); ac.abort(new Error('pre'));
  let res;
  try { res = await subscribe({ schema, document: parse('subscription { s }'), abortSignal: ac.signal, rootValue: { s: () => { log.push('resolver called'); return src(log); } } }); }
  catch (e) { console.log('3 subscribe threw', e.message); }
  if (res) {
    console.log('3 subscribe returned', typeof res.next === 'function' ? 'a stream' : JSON.stringify(res));
    if (res.next) console.log('3 first next:', JSON.stringify(await race(res.next())));
    await sleep(20); console.log('3 log:', log.join(','));
  }
}
// 3b. pre-aborted signal, source with no immediate event
{
  const log = []; const ac = new AbortController(); ac.abort(new Error('pre'));
  const hanging = { [Symbol.asyncIterator]() { return this; }, next() { log.push('next'); return new Promise(() => {}); }, return() { log.push('source.return'); return Promise.resolve({ done: true }); } };
  const res = await subscribe({ schema, document: parse('subscription { s }'), abortSignal: ac.signal, rootValue: { s: () => { log.push('resolver called'); return hanging; } } });
  console.log('3b first next:', JSON.stringify(await race(res.next())));
  await sleep(20); console.log('3b log:', log.join(','));
}
