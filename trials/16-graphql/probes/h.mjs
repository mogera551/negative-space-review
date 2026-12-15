import * as G from '../app/node_modules/graphql/index.mjs';
export { G };
export const out = (id, v) => console.log(id + '\t' + JSON.stringify(v, (k, x) => x instanceof Error ? {message: x.message, path: x.path, locations: x.locations} : (typeof x === 'number' && !Number.isFinite(x) ? String(x) : x)));
export async function run(id, fn) { try { out(id, await fn()); } catch (e) { out(id, { THROWN: e?.constructor?.name, message: e?.message }); } }
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export function timeout(p, ms, label='TIMEOUT') { return Promise.race([p, sleep(ms).then(() => label)]); }
