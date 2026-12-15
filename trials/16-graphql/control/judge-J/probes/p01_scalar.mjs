// J-01, J-66: custom scalar coerceOutputValue identity
import { G, show } from './_g.mjs';
const { GraphQLSchema, GraphQLObjectType, GraphQLScalarType, GraphQLNonNull, execute, parse } = G;
const Any = new GraphQLScalarType({ name: 'Any', coerceOutputValue: (v) => v });
const vals = { nan: NaN, inf: Infinity, fn: () => 1, sym: Symbol('s'), big: 10n, obj: { a: 1 }, undef: undefined };
const fields = {};
for (const k of Object.keys(vals)) fields[k] = { type: new GraphQLNonNull(Any), resolve: () => vals[k] };
const schema = new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields }) });
for (const k of Object.keys(vals)) {
  const r = execute({ schema, document: parse(`{ ${k} }`) });
  let json;
  try { json = JSON.stringify(r); } catch (e) { json = 'JSON.stringify threw: ' + e.message; }
  console.log(k, 'errors:', r.errors?.length ?? 0, 'typeof data value:', r.data ? typeof r.data[k] : 'data=' + r.data, 'json:', json);
}
