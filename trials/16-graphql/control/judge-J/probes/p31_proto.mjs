// J-31: input object fields named like Object.prototype members; J-40: default resolver and prototype methods
import { G } from './_g.mjs';
const { buildSchema, graphql, GraphQLSchema } = G;
const schema = buildSchema(`
  scalar Any
  input I { constructor: String toString: String valueOf: Int name: String }
  input J { constructor: Any! name: String }
  type O { name: String toString: String valueOf: String constructor: String hasOwnProperty: String isPrototypeOf: String }
  type Query { f(i: I): String g(j: J): String o: O }
`);
const rootValue = { f: ({ i }) => JSON.stringify(i), g: ({ j }) => `constructor=${typeof j.constructor === 'function' ? 'function ' + j.constructor.name : JSON.stringify(j.constructor)}`, o: () => ({ name: 'n' }) };
const vars = JSON.parse('{"i": {"name": "n"}, "j": {"name": "n"}}');
let r = await graphql({ schema, source: 'query($i: I) { f(i: $i) }', rootValue, variableValues: vars });
console.log('I via variable:', JSON.stringify(r));
r = await graphql({ schema, source: '{ f(i: { name: "n" }) }', rootValue });
console.log('I via literal:', JSON.stringify(r));
r = await graphql({ schema, source: 'query($j: J) { g(j: $j) }', rootValue, variableValues: vars });
console.log('J (constructor: Any!) via variable:', JSON.stringify(r));
r = await graphql({ schema, source: '{ g(j: { name: "n" }) }', rootValue });
console.log('J via literal:', JSON.stringify(r));
r = await graphql({ schema, source: '{ o { name toString valueOf constructor hasOwnProperty isPrototypeOf } }', rootValue });
console.log('J-40:', JSON.stringify(r));
