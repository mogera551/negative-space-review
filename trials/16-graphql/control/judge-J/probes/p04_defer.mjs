// J-04: user-defined @defer directive
import { G } from './_g.mjs';
const { buildSchema, execute, executeSync, graphql, parse } = G;
const schema = buildSchema('directive @defer(reason: String) on FIELD_DEFINITION\ntype Query { a: String @defer(reason: "x") }');
const rootValue = { a: 'A' };
try { console.log('execute:', JSON.stringify(execute({ schema, document: parse('{ a }'), rootValue }))); } catch (e) { console.log('execute THROWS:', e.message.slice(0, 80)); }
try { console.log('graphql:', JSON.stringify(await graphql({ schema, source: '{ a }', rootValue }))); } catch (e) { console.log('graphql REJECTS:', e.message.slice(0, 80)); }
try { console.log('executeSync:', JSON.stringify(executeSync({ schema, document: parse('{ a }'), rootValue }))); } catch (e) { console.log('executeSync THROWS:', e.message.slice(0, 80)); }
