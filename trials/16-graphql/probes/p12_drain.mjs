import { G, run, sleep } from './h.mjs';
const { buildSchema, parse, execute } = G;
const s = buildSchema('type Query { l: [String!]  ln: [String] }');
function mk(log, n, firstNull) { return (function* () { try { for (let i = 0; i < n; i++) { log.push('pull' + i); yield (i === 0 && firstNull) ? null : 's' + i; } } finally { log.push('finally'); } })(); }
await run('X-13 A: NN list, item0 null, lazy generator of 5', async () => { const log = []; const r = await execute({ schema: s, document: parse('{ l }'), rootValue: { l: mk(log, 5, true) } }); return { r, log }; });
await run('X-13 B (control: item0 not null)', async () => { const log = []; const r = await execute({ schema: s, document: parse('{ l }'), rootValue: { l: mk(log, 5, false) } }); return { r: r.data.l.length, log }; });
await run('X-13 C: NN list item0 null, infinite generator capped at 1e6', async () => { let pulls = 0; function* inf() { while (true) { pulls++; if (pulls > 1e6) return; yield pulls === 1 ? null : 'x'; } } const t0 = Date.now(); const r = await execute({ schema: s, document: parse('{ l }'), rootValue: { l: inf() } }); return { errors: r.errors.length, pulls, ms: Date.now() - t0 }; });
await run('X-13 D: async iterable, item0 null -> return() called?', async () => { const log = []; async function* g() { try { for (let i = 0; i < 5; i++) { log.push('pull' + i); yield i === 0 ? null : 's' + i; } } finally { log.push('finally'); } } const r = await execute({ schema: s, document: parse('{ l }'), rootValue: { l: g() } }); await sleep(10); return { r, log }; });
