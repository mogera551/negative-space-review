// J-18, J-24: @experimental_disableErrorPropagation not declared in schema
import { G } from './_g.mjs';
const { buildSchema, execute, parse, validate } = G;
const schema = buildSchema('type Query { a: String! b: String }');
console.log('schema has directive?', !!schema.getDirective('experimental_disableErrorPropagation'));
const rootValue = { a: () => null, b: 'B' };
for (const q of ['{ a b }', 'query @experimental_disableErrorPropagation { a b }']) {
  const doc = parse(q);
  console.log(q, '\n  validate:', validate(schema, doc).map((e) => e.message), '\n  execute:', JSON.stringify(execute({ schema, document: doc, rootValue })));
}
