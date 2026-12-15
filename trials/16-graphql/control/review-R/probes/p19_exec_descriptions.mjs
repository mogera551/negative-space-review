// 実行可能文書の説明文が、応答(エラーの locations)に影響するか
import { execute, parse, buildSchema, validate } from 'graphql';
const schema = buildSchema(`type Query { a: String }`);
for (const src of ['mutation M { a }', '"""\nA long\ndescription\n"""\nmutation M { a }']) {
  let doc;
  try { doc = parse(src); } catch (e) { console.log('parse error:', e.message); continue; }
  console.log(JSON.stringify(src), '=>', JSON.stringify(await execute({ schema, document: doc })));
}
// 変数定義の説明文と変数の強制のエラー
for (const src of ['query Q($v: String!) { a }', 'query Q(\n  "the v"\n  $v: String!) { a }']) {
  const doc = parse(src);
  console.log(JSON.stringify(src), 'validate:', validate(schema, doc).length, '=>', JSON.stringify(await execute({ schema, document: doc, variableValues: {} })));
}
