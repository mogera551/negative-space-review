// J-64: no default timeout; abortSignal ends waits
import { G, sleep, race } from './_g.mjs';
const { buildSchema, execute, subscribe, parse } = G;
const schema = buildSchema('type A { x: String } union U = A type Query { a: String l: [String] u: U } type Mutation { m: String } type Subscription { s: String }');
const never = () => new Promise(() => {});
const rootValue = { a: never, l: () => [never()], u: () => ({}), m: never, s: never };
const typeResolver = () => never();
for (const [label, fn, doc] of [['resolver', execute, '{ a }'], ['list item', execute, '{ l }'], ['type resolution', execute, '{ u { ... on A { x } } }'], ['serial mutation', execute, 'mutation { m }'], ['subscription establishment', subscribe, 'subscription { s }']]) {
  const r1 = await race(Promise.resolve(fn({ schema, document: parse(doc), rootValue, typeResolver })), 200);
  const ac = new AbortController();
  const p = Promise.resolve(fn({ schema, document: parse(doc), rootValue, typeResolver, abortSignal: ac.signal }));
  setTimeout(() => ac.abort(new Error('timeout')), 20);
  const r2 = await race(p, 200);
  console.log(label.padEnd(28), 'no signal:', r1.settled.padEnd(20), '| with abort:', r2.settled, r2.e ?? JSON.stringify(r2.v ?? ''));
}
process.exit(0);
