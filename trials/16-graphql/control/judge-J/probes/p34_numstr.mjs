// J-34: Int/Float result coercion from strings
import { G } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type Query { f(k: String): Float i(k: String): Int fb: Float }');
const rootValue = { f: ({ k }) => k, i: ({ k }) => k, fb: () => 9007199254740993n };
const cases = ['9007199254740993', '1' + '0'.repeat(30) + '1', '0x10', '0b101', ' 7 \n', '1e3', '', '  ', 'Infinity', '1.5'];
for (const k of cases) {
  const r = await graphql({ schema, source: 'query($k: String) { f(k: $k) i(k: $k) }', rootValue, variableValues: { k } });
  console.log(JSON.stringify(k).padEnd(36), 'Float ->', JSON.stringify(r.data?.f), ' Int ->', JSON.stringify(r.data?.i), r.errors ? ' errors: ' + r.errors.map((e) => e.message).join(' | ') : '');
}
const r = await graphql({ schema, source: '{ fb }', rootValue });
console.log('BigInt 9007199254740993n -> Float:', JSON.stringify(r));
