import fs from 'node:fs';
const DIST = process.argv[3];
const {MessageProcessor, STRICT_VALIDATION, RELAXED_VALIDATION} = await import(DIST + '/src/processing/message-processor.js');
const {basicCatalog} = await import(DIST + '/src/catalogs/basic/v1/catalog.js');
const S = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const CAT = S.catalogId;
function expand(step) {
  const k = step[0];
  if (k === 'CS') return {version: '1.0', createSurface: {surfaceId: 's1', catalogId: CAT}};
  if (k === 'UC') return {version: '1.0', updateComponents: {surfaceId: 's1', components: step[1]}};
  if (k === 'UDM') return {version: '1.0', updateDataModel: {surfaceId: 's1', ...step[1]}};
  if (k === 'DS') return {version: '1.0', deleteSurface: {surfaceId: 's1'}};
  if (k === 'RAW') return JSON.parse(JSON.stringify(step[1]).replaceAll('"CAT"', JSON.stringify(CAT)));
  throw new Error(k);
}
function run(sc, mode) {
  const errs = [];
  const opts = {errorHandler: e => errs.push(e)};
  if (mode === 'strict') opts.validationConfig = STRICT_VALIDATION; if (mode === 'relaxed') opts.validationConfig = RELAXED_VALIDATION;
  const p = new MessageProcessor([basicCatalog], undefined, opts);
  const out = [];
  for (const st of sc.steps) {
    try { p.processMessages([expand(st)]); out.push('ok'); }
    catch (e) { out.push(`${e?.constructor?.name}: ${String(e?.message).slice(0, 150)}`); }
  }
  const res = {steps: out};
  const codes = errs.map(e => (e.error ?? e).code);
  if (codes.length) res.errorCodes = codes;
  const s = p.getSurface('s1');
  if (s) {
    if (sc.read) {
      res.read = {};
      for (const path of sc.read) {
        try { res.read[path] = s.dataModel.get(path); } catch (e) { res.read[path] = `!${e?.constructor?.name}: ${e.message}`; }
      }
    }
    try {
      const cm = s.componentsModel;
      let ids = null;
      if (cm?.entries) ids = [...cm.entries].map(e => Array.isArray(e) ? e[0] : e.id).sort();
      else if (cm?.components) ids = [...cm.components.keys()].sort();
      res.componentIds = ids;
    } catch (e) { res.componentIds = `!${e.message}`; }
  } else res.surface = null;
  return res;
}
for (const sc of S.scenarios) for (const mode of ['default', 'relaxed', 'strict']) {
  let r;
  try { r = run(sc, mode); } catch (e) { r = {crash: `${e?.constructor?.name}: ${e.message}`}; }
  console.log(JSON.stringify({impl: 'typescript', mode, row: sc.row, name: sc.name, ...r}));
}
