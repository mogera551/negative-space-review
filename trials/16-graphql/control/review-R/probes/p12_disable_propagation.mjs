// スキーマが宣言していない @experimental_disableErrorPropagation を実行器が受け付けるか
import { execute, validate, parse, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { nn: String! x: String }`);
const doc = parse('query @experimental_disableErrorPropagation { nn x }');
console.log('validate:', validate(schema, doc).map(e => e.message));
console.log('execute:', JSON.stringify(await execute({ schema, document: doc, rootValue: { nn: null, x: 'X' } })));
