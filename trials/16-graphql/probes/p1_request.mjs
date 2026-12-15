import { G, run } from './h.mjs';
const { buildSchema, parse, execute, graphql, validate, subscribe } = G;
const schema = buildSchema(`
  type Query { a: String  b: String  n(x: Int!): String  d(x: Int! = 5): String  f(x: Float): Float  s(x: String): String
    nn: String!  echo(x: Int): String  echoNN(x: Int! = 7): String }
  type Mutation { m1: String  m2: String!  m3: String }
`);
let calls = [];
const root = {
  a: () => { calls.push('a'); return 'A'; }, b: () => 'B',
  n: ({x}) => `n:${x}`, d: ({x}) => `d:${JSON.stringify(x)}`, f: ({x}) => x, s: ({x}) => x,
  echo: (args) => `echo:${JSON.stringify(args)}:has=${'x' in args}`,
  echoNN: (args) => `echoNN:${JSON.stringify(args)}`,
  m1: () => { calls.push('m1'); return 'M1'; }, m2: () => { calls.push('m2'); return null; }, m3: () => { calls.push('m3'); return 'M3'; },
};
const ex = (q, variableValues, operationName) => execute({ schema, document: parse(q), rootValue: root, variableValues, operationName });
await run('F-01 frag only', () => ex('fragment X on Query { a }'));
await run('F-02 dup names exec', () => ex('query Q { a } query Q { b }', undefined, 'Q'));
await run('F-02 dup names validate', () => validate(schema, parse('query Q { a } query Q { b }')).map(e => e.message));
await run('F-03 empty opname anon', () => ex('{ a }', undefined, ''));
await run('F-04 anon with name', () => ex('{ a }', undefined, 'Foo'));
await run('F-06 no mutation root', () => execute({ schema: buildSchema('type Query{a:String}'), document: parse('mutation { a }') }));
await run('F-06 validate', () => validate(buildSchema('type Query{a:String}'), parse('mutation { a }')).map(e=>e.message));
await run('F-10 bad default', () => ex('query($v: Int = "x") { echo(x: $v) }', {}));
await run('F-10 validate', () => validate(schema, parse('query($v: Int = "x") { echo(x: $v) }')).map(e=>e.message));
await run('F-11 NN default null', () => ex('query($v: Int! = null) { echo(x: $v) }', {}));
await run('F-11 validate', () => validate(schema, parse('query($v: Int! = null) { echo(x: $v) }')).map(e=>e.message));
await run('F-12 NN with default explicit null', () => ex('query($v: Int! = 3) { echo(x: $v) }', {v: null}));
await run('F-13 unknown var', () => ex('query($v: Int) { echo(x: $v) }', {v: 1, zzz: 2}));
await run('F-14 nullable absent', () => ex('query($v: Int) { echo(x: $v) }', {}));
await run('F-14 nullable null', () => ex('query($v: Int) { echo(x: $v) }', {v: null}));
await run('F-15 var non-input type', () => ex('query($v: Query) { a }', {v: 1}));
await run('F-16 multi bad vars', () => ex('query($v: Int!, $w: Int!) { a }', {v: 'x', w: 'y'}));
await run('F-17 var absent arg default', () => ex('query($v: Int) { echoNN(x: $v) }', {}));
await run('V-06/V-07 var null into NN arg w default', () => ex('query($v: Int) { echoNN(x: $v) }', {v: null}));
await run('F-18 multi args', () => execute({ schema: buildSchema('type Query{ t(a:Int, b:Int): String }'), document: parse('{ t(a: 1) }'), rootValue: { t: (args) => JSON.stringify(args) + ' hasB=' + ('b' in args) } }));
await run('F-20 unknown arg exec', () => ex('{ echo(x: 1, y: 2) }'));
await run('F-21 Int var into Float arg exec', () => ex('query($v: Int) { f(x: $v) }', {v: 3}));
await run('F-21 validate', () => validate(schema, parse('query($v: Int) { f(x: $v) }')).map(e=>e.message));
await run('F-21b String var 123 into String', () => ex('query($v: String) { s(x: $v) }', {v: 123}));
await run('F-21c ID var into String arg exec (unvalidated)', () => execute({schema: buildSchema('type Query{ s(x:String):String }'), document: parse('query($v: ID) { s(x: $v) }'), variableValues: {v: 123}, rootValue:{s:({x})=>typeof x + ':' + x}}));
// skip/include
calls = [];
await run('F-22 skip var absent (nullable, unvalidated)', async () => ({ r: await ex('query($v: Boolean) { a @skip(if: $v) b }', {}), calls }));
calls = [];
await run('F-23 include var absent (unvalidated)', async () => ({ r: await ex('query($v: Boolean) { a @include(if: $v) b }', {}), calls }));
await run('F-22/23 validate', () => validate(schema, parse('query($v: Boolean) { a @skip(if: $v) b }')).map(e=>e.message));
calls = [];
await run('S-19 skip var=null w default (validated)', async () => ({ valid: validate(schema, parse('query($v: Boolean = true) { a @skip(if: $v) b }')).length, r: await ex('query($v: Boolean = true) { a @skip(if: $v) b }', {v: null}), calls }));
calls = [];
await run('S-19 include var=null w default (validated)', async () => ({ valid: validate(schema, parse('query($v: Boolean = true) { a @include(if: $v) b }')).length, r: await ex('query($v: Boolean = true) { a @include(if: $v) b }', {v: null}), calls }));
calls = [];
await run('S-19 control: skip var=false', async () => ({ r: await ex('query($v: Boolean = true) { a @skip(if: $v) b }', {v: false}), calls }));
await run('S-19 nested include null', async () => ex('query($v: Boolean = true) { __typename ... @include(if: $v) { a } b }', {v: null}));
calls = [];
await run('F-24 double skip', async () => ({ r: await ex('{ a @skip(if: false) @skip(if: true) b }'), calls }));
await run('F-24 validate', () => validate(schema, parse('{ a @skip(if: false) @skip(if: true) b }')).map(e=>e.message));
calls = [];
await run('S-20 skip if string literal (unvalidated)', async () => ({ r: await ex('{ a @skip(if: "true") b }'), calls }));
await run('N-05 skip one keep other', async () => { calls = []; const r = await ex('{ a @skip(if: true) a }'); return { r, calls }; });
await run('F-54 omit variableValues NN var', () => ex('query($v: Int!) { echo(x: $v) }'));
await run('S-16 variableValues array', () => ex('query($v: Int) { echo(x: $v) }', [1]));
await run('S-16 variableValues string', () => ex('query($v: Int) { echo(x: $v) }', 'abc'));
await run('S-16 variableValues null', () => ex('query($v: Int) { echo(x: $v) }', null));
await run('S-17 operationName number', () => ex('query Q { a }', undefined, 5));
await run('S-17 operationName array', () => ex('query Q { a } query R { b }', undefined, ['Q']));
await run('F-53 initialValue omitted', () => execute({ schema: buildSchema('type Query{ r: String }'), document: parse('{ r }'), fieldResolver: (src) => 'src=' + String(src) }));
await run('F-08 graphql() validation error shape', () => graphql({ schema, source: '{ zzz }' }));
await run('F-52 parse error shape', () => graphql({ schema, source: '{ a ' }));
await run('F-05 op kind bogus', () => { const doc = parse('{ a }'); doc.definitions[0] = { ...doc.definitions[0], operation: 'bogus' }; return execute({ schema, document: doc, rootValue: root }); });
await run('F-25 bogus selection kind', () => { const doc = parse('{ a b }'); const sel = doc.definitions[0].selectionSet.selections; sel[0] = { ...sel[0], kind: 'Bogus' }; return execute({ schema, document: doc, rootValue: root }); });
