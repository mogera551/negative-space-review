import fs from 'node:fs'; import path from 'node:path';
import {makeAjv, ids, SPEC} from './harness.mjs';
const dir = path.join(SPEC,'test/cases'); const ajv = makeAjv();
const strip = o => Array.isArray(o) ? o.map(strip) : (o && typeof o === 'object') ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'returnType').map(([k,v]) => [k, strip(v)])) : o;
let n=0, flips=0;
for (const f of fs.readdirSync(dir).sort()) { if(!f.endsWith('.json')) continue; const d=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
  if (d.schema==='catalog_definition.json') continue; const v = ajv.getSchema(d.schema==='agent_to_renderer.json'?ids.a2r:ids.r2a); if(!v) continue;
  for (const t of d.tests) { if (/returnType/.test(t.description) && t.valid===false) { n++; const before=v(t.data); const after=v(strip(t.data)); if(after) flips++; console.log(f, '|', t.description, '| そのまま:', before?'通る':'通らない', '| returnType のキーを外す:', after?'通る':'通らない'); } } }
console.log(JSON.stringify({n, flips}));
