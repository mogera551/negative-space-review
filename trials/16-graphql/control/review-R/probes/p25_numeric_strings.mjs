// 文字列から Int / Float への結果の強制で、情報を失う変換や数値以外の書き方を受け入れるか
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { i: Int f: Float }`);
const cases = [['i', '0x10'], ['i', ' 7 \n'], ['i', '1e3'], ['i', '0b101'], ['i', '-0'], ['f', '9007199254740993'], ['f', '0x1F'], ['f', '1' + '0'.repeat(30) + '1'], ['f', 2n ** 53n + 1n]];
for (const [k, v] of cases) {
  const r = await graphql({ schema, source: `{ ${k} }`, rootValue: { [k]: v } });
  console.log(k, JSON.stringify(typeof v === 'bigint' ? v.toString() + 'n' : v), '=>', JSON.stringify(r.data), r.errors ? r.errors[0].message : '');
}
