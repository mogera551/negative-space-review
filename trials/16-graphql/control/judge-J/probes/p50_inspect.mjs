// J-50: internal values in error messages
import { G } from './_g.mjs';
const { buildSchema, graphql } = G;
const schema = buildSchema('type O { x: String } type Query { name: String o: O many: String tj: String }');
const user = { name: 'alice', passwordHash: 'pbkdf2$SECRET', apiKey: 'sk-SECRET', nested: { token: 'tok-SECRET', deeper: { k: { z: 1 } } } };
const many = {}; for (let i = 0; i < 30; i++) many['k' + i] = 'v' + i;
const tj = { toJSON: () => ({ leaked: 'via toJSON' }) };
const r = await graphql({ schema, source: '{ name many tj }', rootValue: { name: user, many, tj } });
for (const e of r.errors) console.log(e.message);
