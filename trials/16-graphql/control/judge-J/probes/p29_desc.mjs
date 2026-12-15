// J-29: descriptions counted in maxTokens; J-38: descriptions change locations
import { G } from './_g.mjs';
const { parse, buildSchema, graphql } = G;
const plain = 'query { a }';
const withDesc = '"desc" query { a }';
const withComment = '# comment\nquery { a }';
for (const [n, s] of [['plain', plain], ['desc', withDesc], ['comment', withComment]]) {
  try { parse(s, { maxTokens: 4 }); console.log(n, 'maxTokens:4 -> parsed'); } catch (e) { console.log(n, 'maxTokens:4 ->', e.message); }
}
const schema = buildSchema('type Query { a(x: Int): String }');
const q1 = 'query Q(\n  $v: Int!\n) { a(x: $v) }';
const q2 = 'query Q(\n  "the v" $v: Int!\n) { a(x: $v) }';
for (const q of [q1, q2]) {
  const r = await graphql({ schema, source: q, rootValue: { a: 'A' }, variableValues: {} });
  console.log(JSON.stringify(q), '->', JSON.stringify(r.errors.map((e) => e.locations)));
}
const r3 = await graphql({ schema, source: '"op desc"\nmutation { a }', rootValue: {} });
console.log('op with description, mutation on schema without Mutation (validation error location):', JSON.stringify(r3.errors.map((e) => [e.message, e.locations])));
{
  const { execute, parse } = G;
  const r = execute({ schema, document: parse('"op desc" mutation { a }'), rootValue: {} });
  console.log('execute (no validation) op with description:', JSON.stringify(r.errors.map((e) => e.locations)), '(mutation keyword is at column 11)');
}
