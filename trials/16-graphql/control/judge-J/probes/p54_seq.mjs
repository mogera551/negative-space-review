// J-54: subscription event execution is sequential
import { G, sleep } from './_g.mjs';
const { buildSchema, subscribe, parse } = G;
const schema = buildSchema('type Query { q: String } type Subscription { s: Int }');
const log = [];
async function* src() { for (let i = 0; i < 3; i++) { log.push(`emit ${i}`); yield i; } }
const rs = await subscribe({ schema, document: parse('subscription { s }'), rootValue: { s: () => src() },
  fieldResolver: async (p) => { log.push(`start ${p}`); await sleep(30 - p * 10); log.push(`end ${p}`); return p; } });
const outs = await Promise.all([rs.next(), rs.next(), rs.next()]);
console.log('results (3 next() requested concurrently):', outs.map((o) => o.value.data.s).join(','));
console.log('log:', log.join(' | '));
