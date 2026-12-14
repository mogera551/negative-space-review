import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
const SPEC = process.argv[2];           // .../specification/v1_0
const REPO = path.resolve(SPEC, '../..');
const rd = p => JSON.parse(fs.readFileSync(p, 'utf8'));
export function makeAjv(catalogPath) {
  const ajv = new Ajv2020({strict: false, allErrors: false});
  addFormats.default ? addFormats.default(ajv) : addFormats(ajv);
  for (const n of ['common_types.json','agent_to_renderer.json','renderer_to_agent.json','catalog_definition.json','agent_capabilities.json','renderer_capabilities.json','renderer_data_model.json']) {
    ajv.addSchema(rd(path.join(SPEC,'json',n)));
  }
  const cat = rd(catalogPath || path.join(REPO,'catalogs/basic/v1/catalog.json'));
  const m = /^(https:\/\/a2ui\.org\/specification\/v\d+_\d+\/)/.exec(cat.$id || '');
  if (m) cat.$id = m[1] + 'catalog.json';
  ajv.addSchema(cat);
  return ajv;
}
export const ids = {
  a2r: 'https://a2ui.org/specification/v1_0/agent_to_renderer.json',
  r2a: 'https://a2ui.org/specification/v1_0/renderer_to_agent.json',
  catdef: 'https://a2ui.org/specification/v1_0/catalog_definition.json',
  agentcap: 'https://a2ui.org/specification/v1_0/agent_capabilities.json',
  rendcap: 'https://a2ui.org/specification/v1_0/renderer_capabilities.json',
  rdm: 'https://a2ui.org/specification/v1_0/renderer_data_model.json',
};
export {rd, SPEC, REPO};
