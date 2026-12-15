// J-30, J-59: serial order with fragments; J-16, J-41: remaining mutations after non-null root error
import { G } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type Query { q: String } type Mutation { m1: String! m2: String m3: String mn: String }');
let log = [];
const rootValue = { m1: () => { log.push('m1'); return 'one'; }, m2: () => { log.push('m2'); return 'two'; }, m3: () => { log.push('m3'); return 'three'; } };
for (const src of ['mutation { ...F m1 } fragment F on Mutation { m3 }', 'fragment F on Mutation { m2 } mutation { m1 ...F }']) {
  log = [];
  const r = await graphql({ schema, source: src, rootValue });
  console.log(src, '-> order', log.join(','), JSON.stringify(r.data));
}
// J-16 / J-41
const rv2 = { m1: () => { log.push('m1'); return null; }, m2: () => { log.push('m2'); return 'two'; }, m3: () => { log.push('m3'); return 'three'; }, mn: () => { log.push('mn'); throw new Error('nullable fail'); } };
log = [];
let r = await graphql({ schema, source: 'mutation { m2 m1 m3 }', rootValue: rv2 });
console.log('m2 m1(null, String!) m3 -> called', log.join(','), JSON.stringify(r));
log = [];
r = await graphql({ schema, source: 'mutation { m2 mn m3 }', rootValue: rv2 });
console.log('m2 mn(nullable error) m3 -> called', log.join(','), JSON.stringify(r));
