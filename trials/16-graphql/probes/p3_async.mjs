import { G, run, sleep, timeout } from './h.mjs';
const { buildSchema, parse, execute, graphql } = G;
const never = () => new Promise(() => {});
const s = buildSchema(`
  type Query { a: String  b: String  l: [String]  obj: Obj  objs: [Obj!]  u: U  i: I  self: Query  again: String }
  type Obj { v: String  w: String  x: String! }
  type A implements I { n: String } type B implements I { n: String } type C { n: String }
  interface I { n: String }
  union U = A | B
  type Mutation { m1: String  m2: String!  m3: String  slow: String  hang: String }
`);
const ex = (q, rootValue, extra={}) => execute({ schema: s, document: parse(q), rootValue, ...extra });
await run('W-01 never resolves', () => timeout(ex('{ a b }', { a: never, b: 'B' }), 500));
await run('W-01 never resolves + abortSignal', async () => { const ac = new AbortController(); const p = ex('{ a b }', { a: never, b: 'B' }, { abortSignal: ac.signal }); setTimeout(() => ac.abort(new Error('client gone')), 100); try { return await timeout(p, 1000); } catch (e) { return { rejected: e.constructor.name, message: e.message }; } });
await run('W-03 list item never', () => timeout(ex('{ l b }', { l: [Promise.resolve('x'), never()], b: 'B' }), 500));
let calls = [];
const mroot = { m1: async () => { calls.push('m1'); return 'M1'; }, m2: async () => { calls.push('m2'); return null; }, m3: async () => { calls.push('m3'); return 'M3'; }, hang: () => { calls.push('hang'); return never(); }, slow: async () => { calls.push('slow-start'); await sleep(50); calls.push('slow-end'); return 'S'; } };
calls = [];
await run('F-38 serial error in middle (nullable)', async () => ({ r: await ex('mutation { m1 hang: m3 m3 }', { ...mroot, m3: async () => { calls.push('m3'); throw new Error('m3fail'); } }), calls }));
calls = [];
await run('F-39 serial NN null then later mutation', async () => ({ r: await ex('mutation { m1 m2 m3 }', mroot), calls }));
calls = [];
await run('F-39 control: same with nullable m3 error (no NN)', async () => ({ r: await ex('mutation { m1 m3 }', { ...mroot, m1: async () => { calls.push('m1'); throw new Error('x'); } }), calls }));
calls = [];
await run('F-39 query parallel: NN null at root, siblings run?', async () => { const c = []; const sq = buildSchema('type Query{ a: String! b: String }'); const r = await execute({ schema: sq, document: parse('{ a b }'), rootValue: { a: async () => { c.push('a'); return null; }, b: async () => { await sleep(20); c.push('b'); return 'B'; } } }); await sleep(40); return { r, c }; });
calls = [];
await run('W-12 serial hang blocks later', async () => ({ r: await timeout(ex('mutation { hang m1 }', mroot), 300), calls }));
calls = [];
await run('W-05/serial order', async () => ({ r: await ex('mutation { slow m1 }', mroot), calls }));
calls = [];
await run('F-56 textual vs collected order', async () => ({ r: await ex('mutation { ...F m1 } fragment F on Mutation { m3 }', mroot), calls, valid: G.validate(s, parse('mutation { ...F m1 } fragment F on Mutation { m3 }')).length }));
// sibling cancellation / errors after propagation (F-40, V-11)
await run('F-40/V-11 sibling error after propagation', async () => { const c = []; const sq = buildSchema('type Query{ p: P } type P { a: String!  b: String  c: C } type C { d: String }'); const r = await execute({ schema: sq, document: parse('{ p { a b c { d } } }'), rootValue: { p: { a: async () => { c.push('a'); return null; }, b: async () => { await sleep(20); c.push('b-ran'); throw new Error('b-late'); }, c: async () => { await sleep(10); c.push('c-ran'); return { d: () => { c.push('d-ran'); throw new Error('d-err'); } }; } } } }); await sleep(50); return { r, c }; });
await run('F-40 control: same w/o propagation', async () => { const c = []; const sq = buildSchema('type Query{ p: P } type P { a: String  b: String } '); const r = await execute({ schema: sq, document: parse('{ p { a b } }'), rootValue: { p: { a: async () => null, b: async () => { await sleep(20); throw new Error('b-late'); } } } }); return { r }; });
await run('V-16 NN list async: item0 null, item1 later error', async () => { const r = await ex('{ objs { v } }', { objs: [ (async () => null)(), { v: async () => { await sleep(10); throw new Error('item1-later'); } } ] }); return r; });
await run('F-57 error order (async, reversed timing)', async () => ex('{ a b }', { a: async () => { await sleep(20); throw new Error('a'); }, b: async () => { await sleep(1); throw new Error('b'); } }));
// abstract types
await run('C-06 resolveType not possible (C)', () => execute({ schema: s, document: parse('{ u { ... on A { n } } }'), rootValue: { u: { __typename: 'C' } } }));
await run('C-07 resolveType null', () => ex('{ u { ... on A { n } } }', { u: {} }));
await run('C-07 unknown type name', () => ex('{ u { ... on A { n } } }', { u: { __typename: 'Zzz' } }));
await run('C-07 resolveType throws', () => execute({ schema: s, document: parse('{ u { ... on A { n } } }'), rootValue: { u: {} }, typeResolver: () => { throw new Error('rt-throw'); } }));
await run('C-08 resolveType never', () => timeout(Promise.resolve(execute({ schema: s, document: parse('{ u { ... on A { n } } b }'), rootValue: { u: {}, b: 'B' }, typeResolver: () => never() })), 500));
await run('C-02 no resolver -> default prop', () => ex('{ a }', { a: 'prop' }));
await run('C-02 default prop is function', () => ex('{ a }', { a: (args, ctx, info) => 'fn:' + typeof args }));
await run('C-03 reentrant execute from resolver', async () => { const r = await ex('{ a b }', { a: async () => { const inner = await ex('{ b }', { b: 'INNER' }); return JSON.stringify(inner); }, b: 'OUTER' }); return r; });
await run('C-04 alias twice calls twice', async () => { let n = 0; const r = await ex('{ x: a y: a }', { a: () => ++n }); return { r, n }; });
await run('C-05 promise-like resolves twice', () => ex('{ a }', { a: () => ({ then(res) { res('first'); res('second'); } }) }));
await run('C-05 thenable calls reject after resolve', () => ex('{ a }', { a: () => ({ then(res, rej) { res('first'); rej(new Error('late')); } }) }));
await run('C-20 resolver mutates parent object', async () => ex('{ obj { v w } }', { obj: { v(_a, _c, info) { this.w = 'MUTATED'; return 'V'; }, w: 'orig' } }));
await run('C-20 resolver mutates args', async () => { const sq = buildSchema('input In { k: String } type Query { a(x: In): String b(x: In): String }'); return execute({ schema: sq, document: parse('query($v: In) { a(x: $v) b(x: $v) }'), variableValues: { v: { k: 'orig' } }, rootValue: { a: ({ x }) => { x.k = 'MUT'; return x.k; }, b: ({ x }) => x.k } }); });
await run('V-04 same response name diff fields (unvalidated)', () => ex('{ x: a x: b }', { a: 'A', b: 'B' }));
await run('V-05 same name diff args (unvalidated)', () => execute({ schema: buildSchema('type Query{ e(v: Int): String }'), document: parse('{ e(v: 1) e(v: 2) }'), rootValue: { e: ({ v }) => 'v' + v } }));
await run('V-02 fragment visited then type mismatch', () => execute({ schema: s, document: parse('{ i { ... on A { ...F } ... on B { ...F } } } fragment F on I { n }'), rootValue: { i: { __typename: 'B', n: 'bn' } } }));
await run('V-02b same fragment twice: first spread type mismatch', () => execute({ schema: s, document: parse('{ i { ...FA ...FB } } fragment FA on A { n } fragment FB on B { n }'), rootValue: { i: { __typename: 'B', n: 'bn' } } }));
await run('V-02c named frag spread twice in same set, first under skipped inline? ', () => execute({ schema: s, document: parse('{ i { ... on A { ...F } ...F } } fragment F on I { n }'), rootValue: { i: { __typename: 'B', n: 'bn' } } }));
await run('V-01 fragment reused under another field', () => ex('{ obj { ...F } o2: obj { ...F } } fragment F on Obj { v }', { obj: { v: 'V' } }));
await run('S-02 missing fragment (unvalidated)', () => ex('{ a ...Missing }', { a: 'A' }));
await run('S-03 duplicate fragment names', () => ex('{ ...F } fragment F on Query { a } fragment F on Query { b }', { a: 'A', b: 'B' }));
await run('S-04 fragment cycle (unvalidated)', () => ex('{ ...F } fragment F on Query { a ...G } fragment G on Query { b ...F }', { a: 'A', b: 'B' }));
await run('S-01 deep inline nesting', () => { const depth = 20000; const q = '{ ' + '... on Query { '.repeat(depth) + 'a' + ' }'.repeat(depth) + ' }'; try { const d = parse(q); return ex2(d); } catch (e) { return { parseErr: e.message.slice(0, 120) }; } function ex2(d) { try { return execute({ schema: s, document: d, rootValue: { a: 'A' } }); } catch (e) { return { thrown: e.constructor.name + ':' + e.message.slice(0, 80) }; } } });
await run('S-01 deep inline nesting w maxTokens off', () => { const depth = 20000; const q = '{ ' + '... on Query { '.repeat(depth) + 'a' + ' }'.repeat(depth) + ' }'; let d; try { d = parse(q, { maxTokens: 1e9 }); } catch (e) { return { parseErr: e.constructor.name + ':' + e.message.slice(0, 120) }; } try { return execute({ schema: s, document: d, rootValue: { a: 'A' } }); } catch (e) { return { thrown: e.constructor.name + ':' + e.message.slice(0, 80) }; } });
await run('S-01 graphql() deep nesting', async () => { const depth = 20000; const q = '{ ' + '... on Query { '.repeat(depth) + 'a' + ' }'.repeat(depth) + ' }'; try { const r = await graphql({ schema: s, source: q, rootValue: { a: 'A' } }); return { errors: r.errors?.map(e => e.message.slice(0, 100)), data: r.data }; } catch (e) { return { thrown: e.constructor.name + ':' + e.message.slice(0, 80) }; } });
