const DIST = process.argv[2];
const {MessageProcessor} = await import(DIST + '/src/processing/message-processor.js');
const {basicCatalog} = await import(DIST + '/src/catalogs/basic/v1/catalog.js');
const CAT = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';
for (const root of [[1, 2], 'x', null, {a: 1}]) {
  const p = new MessageProcessor([basicCatalog]);
  p.processMessages([{version: '1.0', createSurface: {surfaceId: 's1', catalogId: CAT, sendDataModel: true}}]);
  p.processMessages([{version: '1.0', updateDataModel: {surfaceId: 's1', path: '/', value: root}}]);
  let out;
  try { out = p.getRendererDataModel(); } catch (e) { out = `!${e.constructor.name}: ${e.message}`; }
  console.log('typescript', JSON.stringify(root), '->', JSON.stringify(out));
}
