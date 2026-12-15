// J-19: Map / Set / string returned for list type
import { G } from './_g.mjs';
const { buildSchema, execute, parse } = G;
const schema = buildSchema('type Query { m: [String] s: [String] str: [String] mj: [[String]] }');
const rootValue = { m: new Map([['k', 'v']]), s: new Set(['a', 'b']), str: 'abc', mj: new Map([['k', 'v']]) };
console.log(JSON.stringify(execute({ schema, document: parse('{ m s str mj }'), rootValue })));
