import { execute, graphql, parse, buildSchema } from 'graphql';
// S: オブジェクト型のフィールドが、オブジェクトでない値を返したとき
{
  const schema = buildSchema(`type Query { o: O  os: [O] } type O { name: String  id: ID }`);
  for (const v of [42, 'abc', true, [1, 2]]) {
    const r = await graphql({ schema, source: '{ o { name id } }', rootValue: { o: v } });
    console.log('S object field returns', JSON.stringify(v), '=>', JSON.stringify(r));
  }
}
// C: mutation の直列の順は「文書で最初に現れるフィールド」か、CollectFields の順か
{
  const schema = buildSchema(`type Query { q: String } type Mutation { m1: String m2: String }`);
  const order = [];
  const rootValue = { m1: () => { order.push('m1'); return '1'; }, m2: () => { order.push('m2'); return '2'; } };
  const r = await graphql({ schema, source: 'fragment F on Mutation { m2 }\nmutation { m1 ...F }', rootValue });
  console.log('C order (fragment textually first):', order, JSON.stringify(r));
}
// L: 同じ名前の操作が 2 つ(検証なし)
{
  const schema = buildSchema(`type Query { a: String b: String }`);
  const r = await execute({ schema, document: parse('query Q { a } query Q { b }'), operationName: 'Q', rootValue: { a: 'A', b: 'B' } });
  console.log('L duplicate op name =>', JSON.stringify(r));
}
// L2: 同じ名前のフラグメントが 2 つ(検証なし)
{
  const schema = buildSchema(`type Query { a: String b: String }`);
  const r = await execute({ schema, document: parse('{ ...F } fragment F on Query { a } fragment F on Query { b }'), rootValue: { a: 'A', b: 'B' } });
  console.log('L2 duplicate fragment name =>', JSON.stringify(r));
}
