// 購読の根の選択が 1 つでないとき(検証を通さずに subscribe を呼ぶ)
import { subscribe, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Subscription { a: String b: String }`);
async function* gen(tag) { yield { a: tag, b: tag }; }
const rootValue = { a: () => gen('fromA'), b: () => gen('fromB') };
for (const src of [
  `subscription { a b }`,
  `subscription { b a }`,
  `subscription($s: Boolean = true) { a @skip(if: $s) }`,
  `subscription { a @skip(if: true) }`,
]) {
  const r = await subscribe({ schema, document: parse(src), rootValue });
  if (r[Symbol.asyncIterator]) {
    const first = await r.next();
    console.log(src, '=> stream; first event:', JSON.stringify(first.value));
    await r.return();
  } else console.log(src, '=>', JSON.stringify(r));
}
