import fs from 'node:fs'; import path from 'node:path';
import {makeAjv, ids, SPEC} from './harness.mjs';
const A2R = ['createSurface','updateComponents','updateDataModel','deleteSurface','callRendererFunction','agentFunctionResponse'];
const R2A = ['action','callAgentFunction','rendererFunctionResponse','error'];
const ajv = makeAjv(); const va = ajv.getSchema(ids.a2r), vr = ajv.getSchema(ids.r2a);
const docs = ['docs/a2ui_protocol.md','extensions/a2a/docs/a2ui_extension_specification.md','extensions/mcp/docs/a2ui_extension_specification.md','docs/evolution_guide.md','docs/a2ui_custom_functions.md','docs/sdks_spec.md'];
const out = [];
function visit(o, doc, line, depth=0) {
  if (Array.isArray(o)) { o.forEach(x => visit(x, doc, line, depth+1)); return; }
  if (!o || typeof o !== 'object') return;
  const ka = A2R.filter(k => k in o), kr = R2A.filter(k => k in o);
  if ('version' in o || (ka.length + kr.length) > 0 && depth <= 3) {
    if (ka.length && typeof o[ka[0]] === 'object') { const ok = va(o); out.push({doc, line, kind: ka.join('+'), ok, err: ok ? '' : summarize(va.errors)}); return; }
    if (kr.length && typeof o[kr[0]] === 'object' && !('jsonrpc' in o)) { const ok = vr(o); out.push({doc, line, kind: kr.join('+'), ok, err: ok ? '' : summarize(vr.errors)}); return; }
  }
  for (const v of Object.values(o)) {
    if (typeof v === 'string' && v.trim().startsWith('[{')) { try { visit(JSON.parse(v), doc, line, depth+1); } catch {} }
    else visit(v, doc, line, depth+1);
  }
}
function summarize(errs) { const e = errs[errs.length-1] || errs[0]; return (errs[0].instancePath + ' ' + errs[0].message + ' ' + JSON.stringify(errs[0].params)).slice(0,220); }
let blocks = 0, parsed = 0, unparsed = [];
for (const d of docs) {
  const lines = fs.readFileSync(path.join(SPEC, d), 'utf8').split('\n');
  let i = 0;
  while (i < lines.length) {
    const m = /^\s*```(json|jsonl)\s*$/.exec(lines[i]);
    if (m) {
      const start = i + 1; let j = start; while (j < lines.length && !/^\s*```\s*$/.test(lines[j])) j++;
      const body = lines.slice(start, j).join('\n'); blocks++;
      const tryParse = s => { try { return [JSON.parse(s)]; } catch { return null; } };
      let vals = m[1] === 'jsonl' ? body.split('\n').filter(x=>x.trim()).map(x => { try { return JSON.parse(x); } catch { return undefined; } }) : tryParse(body);
      if (!vals || vals.some(x => x === undefined)) { unparsed.push(d + ':' + (start+1)); }
      else { parsed++; vals.forEach(v => visit(v, d, start+1)); }
      i = j + 1;
    } else i++;
  }
}
const bad = out.filter(x => !x.ok);
console.log(JSON.stringify({blocks, parsed, unparsed, messages: out.length, valid: out.length - bad.length, invalid: bad.length}));
for (const b of bad) console.log('INVALID', b.doc + ':' + b.line, b.kind, '|', b.err);
const by = {}; for (const o of out) { by[o.doc] = by[o.doc] || [0,0]; by[o.doc][o.ok?0:1]++; } console.log(JSON.stringify(by));
