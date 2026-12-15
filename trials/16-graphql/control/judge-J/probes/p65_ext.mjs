// J-65: request extensions in execute()/graphql()
import { G } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type Query { a: String }');
let seen;
const r = await graphql({ schema, source: '{ a }', extensions: 'not a map', rootValue: { a: (_args, _ctx, info) => { seen = Object.keys(info).join(','); return 'A'; } } });
console.log('graphql() with extensions:"not a map":', JSON.stringify(r), '| info keys:', seen);
