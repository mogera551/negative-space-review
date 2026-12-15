import { G, run } from './h.mjs';
const { buildSchema, parse, execute, validate } = G;
const s1 = buildSchema('type Query { a: String  secret: String }');
const s2 = buildSchema('type Query { a: String }');
const d = parse('{ a secret }');
await run('F-09 validated on s1, executed on s2 (schema changed)', () => ({ validOnS1: validate(s1, d).length, validOnS2: validate(s2, d).map(e => e.message), exec: execute({ schema: s2, document: d, rootValue: { a: 'A', secret: 'S' } }) }));
const s3 = buildSchema('type Query { a(x: Int!): String }');
await run('F-09b arg became required after validation', () => execute({ schema: s3, document: parse('{ a }'), rootValue: { a: () => 'A' } }));
