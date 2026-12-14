import fs from 'node:fs'; import path from 'node:path';
import {makeAjv, ids, rd, SPEC, REPO} from './harness.mjs';
const dir = path.join(SPEC,'test/cases');
let pass=0, fail=0, skipped=[];
for (const f of fs.readdirSync(dir).sort()) {
  if (!f.endsWith('.json')) continue;
  const d = rd(path.join(dir,f));
  const key = {'agent_to_renderer.json':ids.a2r,'renderer_to_agent.json':ids.r2a,'catalog_definition.json':ids.catdef,'agent_capabilities.json':ids.agentcap}[d.schema];
  let cat = d.catalog ? [path.join(SPEC,'test',d.catalog), path.join(REPO,d.catalog)].find(p=>fs.existsSync(p)) : undefined;
  const ajv = makeAjv(cat);
  const v = ajv.getSchema(key);
  if (!v) { skipped.push(f+':'+d.schema); continue; }
  for (const t of d.tests) {
    const ok = v(t.data);
    if (ok === t.valid) pass++; else { fail++; console.log('MISMATCH', f, '|', t.description, '| expected', t.valid, 'got', ok, JSON.stringify(v.errors&&v.errors[0]).slice(0,200)); }
  }
}
// jsonl example
const ajv = makeAjv(); const v = ajv.getSchema(ids.a2r);
const lines = fs.readFileSync(path.join(dir,'contact_form_example.jsonl'),'utf8').split('\n').filter(Boolean);
let lp=0, lf=0; for (const l of lines) { v(JSON.parse(l)) ? lp++ : lf++; }
console.log(JSON.stringify({pass, fail, skipped, jsonl_pass: lp, jsonl_fail: lf}));
