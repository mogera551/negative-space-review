// J-43: resolveType returning invalid results
import { G } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type A { x: String } type B { x: String } union U = A input In { y: Int } type Query { u: U }');
for (const rt of [undefined, 42, 'Nope', 'In', 'B', 'A']) {
  const r = await graphql({ schema, source: '{ u { __typename } }', rootValue: { u: {} }, typeResolver: () => rt });
  console.log(JSON.stringify(rt), '->', JSON.stringify(r.errors?.map((e) => e.message) ?? r.data));
}
