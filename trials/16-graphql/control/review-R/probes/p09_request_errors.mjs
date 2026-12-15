// 要求エラーと実行エラーの境目(検証を通さずに execute を呼ぶ)
import { execute, subscribe, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { a: String }`);
const show = (t, r) => console.log(t, '=>', JSON.stringify(r), 'hasDataKey=', r && 'data' in r);
show('mutation without Mutation type', await execute({ schema, document: parse('mutation { a }') }));
show('subscription without Subscription type (subscribe)', await subscribe({ schema, document: parse('subscription { a }') }));
show('subscription without Subscription type (execute)', await execute({ schema, document: parse('subscription { a }') }));
show('unknown field at root', await execute({ schema, document: parse('{ a zzz }'), rootValue: { a: 'A' } }));
show('fragment spread to missing fragment', await execute({ schema, document: parse('{ a ...Missing }'), rootValue: { a: 'A' } }));
show('variables not an object (array)', await execute({ schema, document: parse('query($v: String) { a }'), variableValues: ['x'] }));
show('operationName given, single op, name mismatch', await execute({ schema, document: parse('query Q { a }'), operationName: 'R' }));
show('two anonymous ops, no name', await execute({ schema, document: parse('{ a } { a }') }));
try { show('subscribe() with a query', await subscribe({ schema, document: parse('{ a }') })); } catch (e) { console.log('subscribe() with a query THROWS:', e.constructor.name, e.message); }
show('no operations', await execute({ schema, document: parse('fragment F on Query { a }') }));
