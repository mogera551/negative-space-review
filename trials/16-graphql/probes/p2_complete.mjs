import { G, run, sleep, timeout } from './h.mjs';
const { buildSchema, parse, execute, graphql, GraphQLSchema, GraphQLObjectType, GraphQLString, GraphQLInt, GraphQLFloat, GraphQLEnumType, GraphQLList, GraphQLNonNull, GraphQLInterfaceType, GraphQLUnionType, GraphQLScalarType } = G;
const s = buildSchema(`
  type Query { o: O  oo: O!  l: [String]  lnn: [String!]  lnnn: [String!]!  i: Int  f: Float  e: E  ll: [[Int]]  obj: Obj  str: String  nnStr: String!  nested: Nested  list: [Obj] }
  type O { x: String!  y: String  z: String }
  type Obj { v: String  self: Obj }
  type Nested { nn: String!  other: String  inner: Nested }
  enum E { A B }
`);
const ex = (q, rootValue, extra={}) => execute({ schema: s, document: parse(q), rootValue, ...extra });
await run('F-29 NN inner error count', () => ex('{ oo { x } }', { oo: { x: () => { throw new Error('boom'); } } }));
await run('F-29 NN null count', () => ex('{ oo { x } }', { oo: { x: null } }));
await run('F-30 NaN as Float', () => ex('{ f }', { f: NaN }));
await run('F-30 undefined missing key', () => ex('{ str }', { }));
await run('F-31 string as list', () => ex('{ l }', { l: 'abc' }));
await run('F-31 Map as list', () => ex('{ l }', { l: new Map([['k','v']]) }));
await run('F-31 Set as list', () => ex('{ l }', { l: new Set(['p','q']) }));
await run('F-32 number for object', () => ex('{ obj { v } }', { obj: 42 }));
await run('F-32 string for object', () => ex('{ obj { v } }', { obj: 'hello' }));
await run('F-35 scalar serialize throws', () => execute({ schema: new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { c: { type: new GraphQLScalarType({ name: 'C', serialize: () => { throw new Error('ser'); } }), resolve: () => 1 } } }) }), document: parse('{ c }') }));
await run('C-09 scalar serialize returns undefined', () => execute({ schema: new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { c: { type: new GraphQLScalarType({ name: 'C', serialize: () => undefined }), resolve: () => 1 } } }) }), document: parse('{ c }') }));
await run('C-09 scalar serialize returns null', () => execute({ schema: new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { c: { type: new GraphQLScalarType({ name: 'C', serialize: () => null }), resolve: () => 1 } } }) }), document: parse('{ c }') }));
await run('C-09 control: serialize returns 1', () => execute({ schema: new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { c: { type: new GraphQLScalarType({ name: 'C', serialize: () => 1 }), resolve: () => 1 } } }) }), document: parse('{ c }') }));
await run('C-09 serialize returns object', () => execute({ schema: new GraphQLSchema({ query: new GraphQLObjectType({ name: 'Query', fields: { c: { type: new GraphQLScalarType({ name: 'C', serialize: () => ({a: 1}) }), resolve: () => 1 } } }) }), document: parse('{ c }') }));
await run('F-36 enum unknown', () => ex('{ e }', { e: 'Z' }));
await run('C-21 scalar promise value', () => ex('{ str }', { str: () => [Promise.resolve('x')][0] }));
await run('C-21 Int gets promise inside list', () => ex('{ ll }', { ll: [[Promise.resolve(1), 2]] }));
await run('C-21 String gets object w promise (serialize)', () => ex('{ str }', { str: { then: undefined, toString() { return 'obj'; } } }));
await run('F-34 empty subselection (unvalidated)', () => { const d = parse('{ obj { v } }'); d.definitions[0].selectionSet.selections[0].selectionSet.selections.length = 0; return execute({ schema: s, document: d, rootValue: { obj: {} } }); });
await run('F-27 unknown field exec (unvalidated)', () => ex('{ zzz str }', { str: 'S' }));
await run('V-13 unknown field order', () => ex('{ i zzz str }', { i: 1, str: 'S' }).then ? null : ex('{ i zzz str }', { i: 1, str: 'S' }));
await run('F-28 __typename', () => ex('{ __typename obj { __typename } }', { obj: {} }));
await run('F-42 multiple list item errors', () => ex('{ lnn }', { lnn: [() => null, 'a', null, null].map(x => typeof x === 'function' ? null : x) }));
await run('F-42 multiple errors nullable list item', () => ex('{ list { v } }', { list: [{ v: () => { throw new Error('e0'); } }, { v: () => { throw new Error('e1'); } }] }));
await run('V-16 sibling error after nn item null (sync)', () => ex('{ lnn }', { lnn: [null, 'ok', null] }));
await run('V-16 async: item0 null, item1 later error deeper', () => ex('{ list { self { v } } }', { list: [{ self: async () => null }, { self: async () => ({ v: async () => { await sleep(10); throw new Error('later'); } }) }] }));
await run('F-41 root NN propagated', () => execute({ schema: buildSchema('type Query{ a: String!  b: String }'), document: parse('{ a b }'), rootValue: { a: null, b: 'B' } }));
await run('F-43 data null with errors', () => execute({ schema: buildSchema('type Query{ a: String! }'), document: parse('{ a }'), rootValue: { a: null } }));
await run('N-09/V-14 propagation error count', () => ex('{ nested { inner { nn } } }', { nested: { inner: { nn: null } } }));
await run('N-09 NN chain', () => execute({ schema: buildSchema('type Query{ p: P } type P { q: Q! } type Q { r: String! }'), document: parse('{ p { q { r } } }'), rootValue: { p: { q: { r: null } } } }));
await run('S-21 empty NN list', () => ex('{ lnnn }', { lnnn: [] }));
await run('F-44 internal exception (getter throws in resolver result)', () => ex('{ obj { v } }', { obj: { get v() { throw new TypeError('internal'); } } }));
await run('F-64 message has stack?', async () => { const r = await ex('{ str }', { str: () => { const e = new Error('secret-detail'); return Promise.reject(e); } }); return { msg: r.errors[0].message, keys: Object.keys(r.errors[0].toJSON()) }; });
await run('C-01 sync throw', () => ex('{ str i }', { str: () => { throw new Error('sync'); }, i: 1 }));
await run('W-02 reject', () => ex('{ str i }', { str: () => Promise.reject(new Error('rej')), i: 1 }));
await run('W-02 reject non-Error', () => ex('{ str }', { str: () => Promise.reject('plain string') }));
await run('W-02 return Error instance', () => ex('{ str }', { str: () => new Error('returned') }));
await run('S-10 Infinity Float', () => ex('{ f }', { f: Infinity }));
await run('S-11 Int above 2^31', () => ex('{ i }', { i: 2 ** 31 }));
await run('S-05 cyclic nested list', async () => { const a = []; a.push(a); return timeout(Promise.resolve(ex('{ ll }', { ll: a })), 1000); });
await run('S-05 cyclic object w selection', () => { const o = { v: 'x' }; o.self = o; return ex('{ obj { self { self { v } } } }', { obj: o }); });
await run('S-22 infinite iterator (sync generator) w timeout', async () => { function* inf() { let i = 0; while (true) { yield String(i++); if (i > 2e6) { yield 'CAP'; return; } } } const t0 = Date.now(); const r = ex('{ l }', { l: inf() }); return { syncReturned: !(r instanceof Promise), len: r.data?.l?.length, ms: Date.now() - t0 }; });
await run('S-22 infinite async iterator exit?', async () => { async function* inf() { let i = 0; while (true) { await sleep(1); yield String(i++); } } const ac = new AbortController(); const p = ex('{ l }', { l: inf() }, { abortSignal: ac.signal }); const r1 = await timeout(p, 300); ac.abort(new Error('stop')); let r2; try { r2 = await timeout(p, 300); } catch (e) { r2 = 'rejected:' + e.message; } return { before: r1, afterAbort: r2 }; });
