// G-46(試行 16 の P-02)の確認。使い方: node p02.mjs <graphql を入れたフォルダの絶対パス>
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const req = createRequire(pathToFileURL(process.argv[2] + '/x.js'));
const G = req('graphql');
const timeout = (p, ms) => Promise.race([Promise.resolve(p).then(v => ({ ok: v }), e => ({ reject: e.message })), new Promise(r => setTimeout(() => r('TIMEOUT'), ms))]);
const mk = (subscribe) => new G.GraphQLSchema({
  query: new G.GraphQLObjectType({ name: 'Query', fields: { q: { type: G.GraphQLString } } }),
  subscription: new G.GraphQLObjectType({ name: 'Subscription', fields: { ev: { type: G.GraphQLString, subscribe, resolve: p => p } } }) });
function source(log, { items = [], throws = true, syncThrow = false } = {}) {
  let i = 0;
  return { [Symbol.asyncIterator]() { return this; },
    next() { log.push('next'); if (i >= items.length) return new Promise(() => {}); const v = items[i++]; return v instanceof Error ? Promise.reject(v) : Promise.resolve({ done: false, value: v }); },
    return() { log.push('return'); if (throws && syncThrow) throw new Error('boom'); return throws ? Promise.reject(new Error('boom')) : Promise.resolve({ done: true, value: undefined }); } };
}
const cases = [
  ['A: next なし、return() が reject', { before: 'none' }],
  ['B: 1 件受け取った後、return() が reject', { before: 'one', items: ['a'] }],
  ['C: next() が保留中、return() が reject', { before: 'pending' }],
  ['D: B の対照(return() は正常)', { before: 'one', items: ['a'], throws: false }],
  ['E: C の対照(return() は正常)', { before: 'pending', throws: false }],
  ['F: B で return() が同期に throw', { before: 'one', items: ['a'], syncThrow: true }],
  ['H: next() が誤りを出す(return() も reject)', { before: 'one', items: [new Error('src-err')] }],
  ['G: A で return() が同期に throw', { before: 'none', syncThrow: true }],
];
console.log('graphql', G.version, 'node', process.version);
for (const [name, o] of cases) {
  const log = [];
  const rs = await G.subscribe({ schema: mk(() => source(log, o)), document: G.parse('subscription { ev }') });
  let pending;
  let first;
  if (o.before === 'one') first = await timeout(rs.next(), 300);
  if (o.before === 'pending') { pending = rs.next(); pending.catch(() => {}); await new Promise(r => setTimeout(r, 10)); }
  const ret = await timeout(rs.return(), 300);
  const pend = pending ? await timeout(pending, 300) : undefined;
  const after = await timeout(rs.next(), 300);
  console.log(JSON.stringify({ name, first, ret, pend, after, log }));
}
