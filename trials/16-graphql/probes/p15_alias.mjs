import { G, run } from './h.mjs';
const { buildSchema, parse, execute, validate } = G;
const s = buildSchema('type Query { a: String  o: O  l: [O] } type O { x: String }');
const show = (r) => ({ keys: Object.keys(r.data ?? {}), json: JSON.stringify(r), errors: r.errors?.map(e => e.message) });
await run('X-15 alias __proto__ sync', async () => ({ valid: validate(s, parse('{ __proto__: a b: a }')).map(e => e.message), r: show(await execute({ schema: s, document: parse('{ __proto__: a b: a }'), rootValue: { a: 'A' } })) }));
await run('X-15 alias __proto__ async', async () => show(await execute({ schema: s, document: parse('{ __proto__: a b: a }'), rootValue: { a: async () => 'A' } })));
await run('X-15 alias __proto__ object async nested', async () => show(await execute({ schema: s, document: parse('{ o { __proto__: x y: x } }'), rootValue: { o: async () => ({ x: async () => 'X' }) } })));
await run('X-15 alias constructor/toString async', async () => show(await execute({ schema: s, document: parse('{ constructor: a toString: a hasOwnProperty: a }'), rootValue: { a: async () => 'A' } })));
await run('X-15 alias __proto__ with error', async () => show(await execute({ schema: s, document: parse('{ __proto__: a }'), rootValue: { a: async () => { throw new Error('e'); } } })));
