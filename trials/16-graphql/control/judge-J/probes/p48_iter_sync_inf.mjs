// J-48: infinite sync iterator without error blocks the event loop (run with timeout)
import { G } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type Query { inf: [String] }');
let reads = 0;
setTimeout(() => console.log('timer fired (event loop alive)'), 100);
const it = { [Symbol.iterator]() { return this; }, next() { reads++; if (reads % 5000000 === 0) process.stdout.write(`reads=${reads}\n`); return { done: false, value: 'x' }; } };
graphql({ schema, source: '{ inf }', rootValue: { inf: () => it } }).then(() => console.log('done'));
