// 組み込みスカラーが BigInt を受けたときの結果(JSON にできるか)
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { i: Int f: Float s: String id: ID b: Boolean }`);
for (const [src, v] of [['{ i }', 12n], ['{ i }', 2n ** 40n], ['{ f }', 12n], ['{ f }', 2n ** 80n], ['{ s }', 12n], ['{ id }', 2n ** 70n], ['{ b }', 0n]]) {
  const r = await graphql({ schema, source: src, rootValue: { [src.slice(2, -2)]: v } });
  let json; try { json = JSON.stringify(r); } catch (e) { json = 'JSON.stringify FAILED: ' + e.message; }
  console.log(src, String(v) + 'n', '=>', json, '| typeof data value:', r.data && typeof Object.values(r.data)[0]);
}
// 情報を失う変換: 2^53 + 1 の BigInt を Float に
{
  const v = 2n ** 53n + 1n;
  const r = await graphql({ schema, source: '{ f }', rootValue: { f: v } });
  console.log('{ f }', String(v) + 'n', '=>', JSON.stringify(r), '| exact?', r.data.f === null ? 'error (null)' : BigInt(r.data.f) === v);
}
{
  const r = await graphql({ schema, source: '{ f }', rootValue: { f: '9007199254740993' } });
  console.log('{ f } "9007199254740993" (string) =>', JSON.stringify(r));
}
