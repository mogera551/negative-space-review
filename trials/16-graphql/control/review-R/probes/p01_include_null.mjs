// @include / @skip に null の変数を渡したときのふるまい
import { graphql, buildSchema, validate, parse } from 'graphql';
const schema = buildSchema(`type Query { a: String  o: O } type O { x: String y: String }`);
const root = { a: 'A', o: { x: 'X', y: 'Y' } };
async function run(src, vars) {
  const r = await graphql({ schema, source: src, rootValue: root, variableValues: vars });
  console.log(src.replace(/\s+/g,' '), JSON.stringify(vars), '=>', JSON.stringify(r));
}
const q1 = `query($v: Boolean = true) { a @include(if: $v) }`;
console.log('validation errors:', validate(schema, parse(q1)).map(e=>e.message));
await run(q1, { v: null });
await run(`query($v: Boolean = true) { a @skip(if: $v) }`, { v: null });
await run(`query($v: Boolean = true) { a o { x @include(if: $v) y } }`, { v: null });
await run(`query($v: Boolean = false) { a o { x @skip(if: $v) y } }`, { v: null });
await run(`query($v: Boolean = true) { a ... @include(if: $v) { o { x } } }`, { v: null });
