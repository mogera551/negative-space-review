// リストの要素で resolveType / isTypeOf に渡る info.path
import { graphql, buildSchema, GraphQLSchema } from 'graphql';
const schema = buildSchema(`union U = A | B type A { a: String } type B { b: String } type Query { us: [U] }`);
const seen = [];
schema.getType('U').resolveType = (v, ctx, info) => { seen.push(JSON.stringify(pathArr(info.path))); return v.kind; };
function pathArr(p) { const out = []; while (p) { out.unshift(p.key); p = p.prev; } return out; }
const r = await graphql({ schema, source: '{ us { ... on A { a } ... on B { b } } }', rootValue: { us: [{ kind: 'A', a: 'x' }, { kind: 'B', b: 'y' }] } });
console.log(JSON.stringify(r), 'resolveType saw paths:', seen);
