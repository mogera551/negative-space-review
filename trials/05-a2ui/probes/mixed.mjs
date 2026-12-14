import fs from 'node:fs'; import path from 'node:path';
import {makeAjv, ids, SPEC, REPO} from './harness.mjs';
const msg = {version:'1.0', updateComponents:{surfaceId:'recipe-form', components:[{id:'submit_button', component:'Button', child:'submit_button_text', variant:'primary', action:{functionCall:{'@call':'callMcpTool', catalogId:'https://a2ui.org/specification/v1_0/catalogs/mcp/catalog.json', args:{name:'get_recipe_a2ui', arguments:{cookingStyle:{'@path':'/cookingStyle'}, protein:{'@path':'/protein'}}, targetDataPath:'/lastRecipeResult'}}}}]}};
for (const c of ['catalogs/basic/v1/catalog.json','catalogs/mcp/v1/catalog.json']) {
  const v = makeAjv(path.join(REPO,c)).getSchema(ids.a2r);
  console.log(c, v(msg) ? '通る' : '通らない');
}
// tests whose description mentions returnType
let n=0, all=0; const dir=path.join(SPEC,'test/cases');
for (const f of fs.readdirSync(dir)) { if(!f.endsWith('.json')) continue; const d=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')); for (const t of d.tests){ all++; if(/returnType/.test(t.description) && t.valid===false && d.schema!=='catalog_definition.json'){ n++; } } }
console.log('tests', all, 'named invalid returnType (wire):', n);
// same call as the "invalid returnType in check" test, without the extra key
const v = makeAjv().getSchema(ids.a2r);
const base = {version:'1.0', updateComponents:{surfaceId:'test_1', components:[{id:'tf', component:'TextField', label:'Name', value:{'@path':'/formData/name'}, '@checks':[{condition:{'@call':'formatString', args:{value:'Hello ${/formData/name}'}}, message:'m'}]}]}};
console.log('check の condition が formatString(string を返す):', v(base) ? '通る' : '通らない');
const withRT = JSON.parse(JSON.stringify(base)); withRT.updateComponents.components[0]['@checks'][0].condition.returnType='string';
console.log('同じ呼び出しに returnType のキーを足す(付属のテストの形):', v(withRT) ? '通る' : '通らない');
