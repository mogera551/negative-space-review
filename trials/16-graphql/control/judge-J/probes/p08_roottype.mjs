// J-08, J-12, J-61: errors before field execution but after "operation execution" begins
import { G } from './_g.mjs';
const { buildSchema, execute, subscribe, parse, validate } = G;
const schema = buildSchema('type Query { a: String }');
const rootValue = { a: 'A' };
console.log('validate mutation:', validate(schema, parse('mutation { a }')).map((e) => e.message));
console.log('execute mutation w/o Mutation type:', JSON.stringify(execute({ schema, document: parse('mutation { a }'), rootValue })));
console.log('subscribe w/o Subscription type:', JSON.stringify(await subscribe({ schema, document: parse('subscription { a }'), rootValue })));
console.log('execute subscription op w/o Subscription type:', JSON.stringify(execute({ schema, document: parse('subscription { a }'), rootValue })));
