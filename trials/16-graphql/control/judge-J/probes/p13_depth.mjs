// J-13: deep nesting
import { G } from './_g.mjs';
const { buildSchema, graphql, parse, execute, Kind } = G;
const schema = buildSchema('type Query { a: String }');
const N = 20000;
const src = '{ ' + '... on Query { '.repeat(N) + 'a' + ' }'.repeat(N) + ' }';
try { parse(src); console.log('parse ok'); } catch (e) { console.log('parse threw:', e.constructor.name, e.message.slice(0, 60)); }
const r = await graphql({ schema, source: src, rootValue: { a: 'A' } });
console.log('graphql():', JSON.stringify(r).slice(0, 200));
// build AST directly
let sel = { kind: Kind.SELECTION_SET, selections: [{ kind: Kind.FIELD, name: { kind: Kind.NAME, value: 'a' } }] };
for (let i = 0; i < N; i++) sel = { kind: Kind.SELECTION_SET, selections: [{ kind: Kind.INLINE_FRAGMENT, selectionSet: sel }] };
const doc = { kind: Kind.DOCUMENT, definitions: [{ kind: Kind.OPERATION_DEFINITION, operation: 'query', selectionSet: sel }] };
try { const r2 = execute({ schema, document: doc, rootValue: { a: 'A' } }); console.log('execute(AST):', JSON.stringify(r2).slice(0, 200)); } catch (e) { console.log('execute threw:', e.constructor.name, e.message); }
console.log('process still alive');
