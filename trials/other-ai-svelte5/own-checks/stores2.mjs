// S10: one subscriber throws during set; afterwards, do unrelated stores still notify? Separate process.
import { writable, derived, get } from 'svelte/store';
const a = writable(0), b = writable(0), c = writable(0);
const logB = [], logC = [];
const offA = a.subscribe(v => { if (v === 1) throw new Error('boom'); });
b.subscribe(v => logB.push(v));
let caught = null;
try { a.set(1); } catch (e) { caught = e.message; }
offA();
b.set(1); b.set(2);
// a store created after the exception
const d = writable(0); const logD = []; d.subscribe(v => logD.push(v)); d.set(5);
// derived store created after the exception
const dd = derived(d, x => x * 2); const logDD = []; dd.subscribe(v => logDD.push(v)); d.set(6);
console.log(JSON.stringify({ caught, logB, valueB: get(b), logD, valueD: get(d), logDD, valueDD: get(dd) }));
// how many sets does it take to recover? (never, if the queue is never drained)
for (let i = 0; i < 1000; i++) b.set(100 + i);
console.log(JSON.stringify({ afterThousandSets: logB.length, lastSeen: logB[logB.length - 1], value: get(b) }));
