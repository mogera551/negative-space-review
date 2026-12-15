// 変数の強制のエラーが、スキーマの名前(列挙値、入力フィールド)を候補として返すか
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`enum Role { ADMIN_INTERNAL_ONLY USER } input I { secretFlagForStaff: Boolean } type Query { f(r: Role, i: I): String }`);
const r = await graphql({ schema, source: 'query($r: Role, $i: I) { f(r: $r, i: $i) }', variableValues: { r: 'ADMIN', i: { secretFlag: true } } });
console.log(JSON.stringify(r.errors.map(e => e.message), null, 1));
const r2 = await graphql({ schema, source: 'query($r: Role, $i: I) { f(r: $r, i: $i) }', variableValues: { r: 'ADMIN', i: { secretFlag: true } }, hideSuggestions: true });
console.log('hideSuggestions:', JSON.stringify(r2.errors.map(e => e.message), null, 1));
