import fs from 'node:fs';
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const L = fs.readFileSync('candidates-clauses.tsv', 'utf8').trim().split('\n').map(l => l.split('\t')); const head = L.shift();
const bad = [['M1a', 'M6a'], ['S1a', 'S7a'], ['S2b', 'S7b']];
const out = [head.join('\t')];
for (const [spec, seed] of [['M', 20261701], ['S', 20261702]]) {
  const r = rng(seed); const types = [...new Set(L.filter(x => x[1] === spec).map(x => x[2]))];
  for (let n = 1; ; n++) {
    const pick = types.map(t => { const c = L.filter(x => x[1] === spec && x[2] === t); return c[Math.floor(r() * c.length)]; });
    const ids = pick.map(p => p[0]); if (bad.some(([a, b]) => ids.includes(a) && ids.includes(b))) { console.log(spec, n, ids.join(' '), '引き直し'); continue; }
    console.log(spec, n, ids.join(' ')); out.push(...pick.map(p => p.join('\t'))); break;
  }
}
fs.writeFileSync('selected-clauses.tsv', out.join('\n') + '\n');
