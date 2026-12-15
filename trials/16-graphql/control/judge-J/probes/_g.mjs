import { createRequire } from 'node:module';
const require = createRequire('/home/user/arms16/J/app/package.json');
export const G = require('graphql');
export const show = (label, v) => console.log(label, JSON.stringify(v, (k, x) => typeof x === 'bigint' ? `${x}n` : x));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const race = (p, ms = 200) => Promise.race([p.then((v) => ({ settled: 'resolved', v }), (e) => ({ settled: 'rejected', e: String(e) })), sleep(ms).then(() => ({ settled: 'PENDING after ' + ms + 'ms' }))]);
