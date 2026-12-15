// J-55: sibling resolvers with shared mutable state
import { G, sleep } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type Query { a: Int b: Int }');
for (const [da, db] of [[5, 10], [10, 5]]) {
  let counter = 0;
  const r = await graphql({ schema, source: '{ a b }', rootValue: { a: async () => { await sleep(da); return ++counter; }, b: async () => { await sleep(db); return ++counter; } } });
  console.log(`a@${da} b@${db}:`, JSON.stringify(r.data));
}
