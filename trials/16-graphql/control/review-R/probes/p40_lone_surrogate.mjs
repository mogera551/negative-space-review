// String の結果に、Unicode として正しくない文字列(対になっていないサロゲート)を返す
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { s: String id: ID e(x: String): String }`);
const r = await graphql({ schema, source: '{ s id }', rootValue: { s: 'a\uD800b', id: '\uDC00' } });
console.log(JSON.stringify(r), '| well-formed?', r.data.s.isWellFormed(), r.data.id.isWellFormed());
const r2 = await graphql({ schema, source: 'query($x: String) { e(x: $x) }', variableValues: { x: 'z\uD800' }, rootValue: { e: ({ x }) => `got ${x.isWellFormed() ? 'well-formed' : 'ILL-formed'} string` } });
console.log('input via variable =>', JSON.stringify(r2));
// 対照: 文書の中のリテラルでは字句解析が弾く
import { parse } from 'graphql';
try { parse(String.raw`{ e(x: "z\uD800") }`); console.log('literal parsed OK'); } catch (e) { console.log('literal rejected:', e.message); }
