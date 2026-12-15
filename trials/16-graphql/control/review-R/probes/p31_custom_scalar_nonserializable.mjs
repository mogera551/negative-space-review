// カスタムスカラーの結果の強制が、JSON にできない値を返したとき(非 null のフィールド)
import { graphql, GraphQLSchema, GraphQLObjectType, GraphQLScalarType, GraphQLNonNull } from 'graphql';
const Any = new GraphQLScalarType({ name: 'Any', coerceOutputValue: (v) => v });
const values = { nan: NaN, inf: Infinity, fn: () => 1, sym: Symbol('s'), undef_in_obj: { a: undefined }, big: 10n };
const fields = {};
for (const [k, v] of Object.entries(values)) fields[k] = { type: new GraphQLNonNull(Any), resolve: () => v };
const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields }) });
for (const k of Object.keys(values)) {
  const r = await graphql({ schema, source: `{ ${k} }` });
  let json; try { json = JSON.stringify(r); } catch (e) { json = 'JSON.stringify FAILED: ' + e.message; }
  console.log(`${k}: Any! =>`, json);
}
