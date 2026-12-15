// J-23: column unit of error locations with astral characters
import { G } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type Query { a(s: String): String }');
const r = await graphql({ schema, source: '{ x: a(s: "😀") b }', rootValue: {} });
console.log(JSON.stringify(r.errors.map((e) => e.locations)));
// "b" starts at code point index 19 (1-based col 19) if counting scalar values; 20 if UTF-16
console.log('codepoint column of b =', [...'{ x: a(s: "😀") b }'].indexOf('b') + 1, 'utf16 column =', '{ x: a(s: "😀") b }'.indexOf(' b ') + 2);
