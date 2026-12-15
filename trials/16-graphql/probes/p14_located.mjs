import { G, run } from './h.mjs';
const { buildSchema, parse, execute, GraphQLError } = G;
const s = buildSchema('type Query { a: String  b: String  inner: String }');
await run('X-14 A: resolver rethrows error from an inner execute (already has path)', async () => { const r = await execute({ schema: s, document: parse('{ b a }'), rootValue: { b: 'B', a: async () => { const inner = await execute({ schema: s, document: parse('query {\n\n  inner }'), rootValue: { inner: () => { throw new Error('inner-fail'); } } }); throw inner.errors[0]; } } }); return r; });
await run('X-14 B (control: GraphQLError without path)', async () => execute({ schema: s, document: parse('{ b a }'), rootValue: { b: 'B', a: () => { throw new GraphQLError('no-path'); } } }));
await run('X-14 C: GraphQLError with explicit foreign path', async () => execute({ schema: s, document: parse('{ b a }'), rootValue: { b: 'B', a: () => { throw new GraphQLError('foreign', { path: ['zzz', 9] }); } } }));
await run('X-14 D: two fields throw same pre-located error', async () => { const e = new GraphQLError('shared', { path: ['x'] }); return execute({ schema: s, document: parse('{ a b }'), rootValue: { a: () => { throw e; }, b: () => { throw e; } } }); });
