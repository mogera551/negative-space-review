// J-17, J-46: @skip/@include with variable explicitly null
import { G } from './_g.mjs';
const { buildSchema, execute, parse, validate } = G;
const schema = buildSchema('type O { x: String y: String } type Query { a: String b: String o: O }');
const rootValue = { a: 'A', b: 'B', o: { x: 'X', y: 'Y' } };
for (const q of [
  'query($v: Boolean = true) { a @include(if: $v) b }',
  'query($v: Boolean = true) { a @skip(if: $v) b }',
  'query($v: Boolean = true) { b o { x @include(if: $v) y } }',
]) {
  const doc = parse(q);
  console.log(q);
  console.log('  validate:', validate(schema, doc).map((e) => e.message));
  console.log('  v=null :', JSON.stringify(execute({ schema, document: doc, rootValue, variableValues: { v: null } })));
  console.log('  v unset:', JSON.stringify(execute({ schema, document: doc, rootValue })));
}
