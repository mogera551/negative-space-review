// 非 null 要素のリストで要素がエラーになったあと、同期イテレーターの残りを読み続けるか
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { l: [String!]  ln: [String] }`);
for (const field of ['l', 'ln']) {
  let pulled = 0, returned = false;
  function* gen() { try { for (let i = 0; i < 100000; i++) { pulled++; yield i === 0 ? null : 'v' + i; } } finally { returned = true; } }
  const t = Date.now();
  const r = await graphql({ schema, source: `{ ${field} }`, rootValue: { [field]: () => gen() } });
  const s = JSON.stringify(r);
  console.log(field, 'pulled', pulled, 'finally ran', returned, 'ms', Date.now() - t, s.slice(0, 160));
}
// 対照: 例外で止まる場合と、無限のイテレーター(上限付きで確認)
{
  let pulled = 0;
  const it = { [Symbol.iterator]() { return this; }, next() { pulled++; if (pulled > 2000000) throw new Error('safety stop'); return { value: pulled === 1 ? null : 'x', done: false }; }, return() { console.log('return() called'); return { done: true }; } };
  const t = Date.now();
  const r = await graphql({ schema, source: '{ l }', rootValue: { l: () => it } });
  console.log('infinite-ish iterator, item0 null: pulled', pulled, 'ms', Date.now() - t, JSON.stringify(r));
}
