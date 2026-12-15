// J-26: errors order depends on timing
import { G, sleep } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type Query { a: String b: String }');
for (const [da, db] of [[5, 20], [20, 5]]) {
  const rootValue = { a: async () => { await sleep(da); throw new Error('a err'); }, b: async () => { await sleep(db); throw new Error('b err'); } };
  const r = await graphql({ schema, source: '{ a b }', rootValue });
  console.log(`a@${da} b@${db}:`, r.errors.map((e) => e.message).join(', '), '| data keys order:', Object.keys(r.data).join(','));
}
