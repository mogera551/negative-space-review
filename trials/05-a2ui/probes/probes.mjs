import {makeAjv, ids} from './harness.mjs';
const ajv = makeAjv(); const va = ajv.getSchema(ids.a2r), vr = ajv.getSchema(ids.r2a), vc = ajv.getSchema(ids.rendcap), vac = ajv.getSchema(ids.agentcap), vd = ajv.getSchema(ids.rdm);
const CAT = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';
const T = (id, text) => ({id, component: 'Text', text});
const cs = o => ({version: '1.0', createSurface: {surfaceId: 's1', catalogId: CAT, ...o}});
const uc = comps => ({version: '1.0', updateComponents: {surfaceId: 's1', components: comps}});
const udm = o => ({version: '1.0', updateDataModel: {surfaceId: 's1', ...o}});
const crf = (o, cf) => ({version: '1.0', callRendererFunction: {functionCallId: 'c1', callFunction: cf || {'@call': 'formatNumber', catalogId: CAT, args: {value: 1}}, ...o}});
const btn = action => ({id: 'b', component: 'Button', child: 'l', action});
const act = o => ({version: '1.0', action: {name: 'n', surfaceId: 's1', sourceComponentId: 'b', timestamp: '2026-12-14T00:00:00Z', context: {}, ...o}});
const P = [
 // [row, description, validator, data]
 ['F-03', 'version がない', va, {createSurface: {surfaceId: 's1'}}],
 ['F-03', 'version が 0.9', va, {version: '0.9', createSurface: {surfaceId: 's1'}}],
 ['F-03', 'version が 2.0', va, {version: '2.0', createSurface: {surfaceId: 's1'}}],
 ['F-03', 'version が数値の 1.0', va, {version: 1.0, createSurface: {surfaceId: 's1'}}],
 ['F-02', 'キーが 2 つ(createSurface と deleteSurface)', va, {version: '1.0', createSurface: {surfaceId: 's1'}, deleteSurface: {surfaceId: 's1'}}],
 ['F-02', '知らないキーが追加である', va, {version: '1.0', createSurface: {surfaceId: 's1'}, foo: 1}],
 ['F-02', 'メッセージのキーがない', va, {version: '1.0'}],
 ['F-08', 'catalogId のない createSurface', va, {version: '1.0', createSurface: {surfaceId: 's1'}}],
 ['F-11', 'theme を持つ createSurface', va, cs({theme: {primaryColor: '#fff'}})],
 ['F-12', '同じ id が 2 回ある', va, uc([T('root', 'a'), T('root', 'b')])],
 ['F-21', 'id が user-card', va, uc([T('user-card', 'a')])],
 ['F-21', 'id が 1st_item', va, uc([T('1st_item', 'a')])],
 ['F-21', 'id が空文字', va, uc([T('', 'a')])],
 ['F-18', '自分自身を子にする Card', va, uc([{id: 'root', component: 'Card', child: 'root'}])],
 ['F-19', '2 つの親が同じ子を参照する', va, uc([{id: 'root', component: 'Column', children: ['a', 'b']}, {id: 'a', component: 'Card', child: 'x'}, {id: 'b', component: 'Card', child: 'x'}, T('x', 't')])],
 ['W-01', 'root のない components', va, uc([T('a', 't')])],
 ['F-17', 'カタログにない component の型', va, uc([{id: 'root', component: 'Foo'}])],
 ['F-13', 'updateDataModel に value がない', va, udm({path: '/a'})],
 ['F-13', '根(path なし)を null にする', va, udm({value: null})],
 ['F-13', '根(/)を配列にする', va, udm({path: '/', value: [1, 2]})],
 ['F-13', '根(/)を文字列にする', va, udm({path: '/', value: 'x'})],
 ['F-13', 'createSurface の dataModel が配列', va, cs({dataModel: [1]})],
 ['F-26', 'path が空文字', va, udm({path: '', value: 1})],
 ['F-42', 'path が先頭に / のない相対パス', va, udm({path: 'a/b', value: 1})],
 ['F-25', '配列の要素に null を書く', va, udm({path: '/items/0', value: null})],
 ['F-25', 'path が /items/-(RFC 6901 の末尾)', va, udm({path: '/items/-', value: 1})],
 ['W-07', 'callRendererFunction に surfaceId がない', va, crf({})],
 ['F-30', 'callRendererFunction に catalogId がない', va, crf({}, {'@call': 'formatNumber', args: {value: 1}})],
 ['F-30', 'callRendererFunction が基本カタログにない関数を呼ぶ(本文の例の getScreenResolution)', va, crf({}, {'@call': 'getScreenResolution', catalogId: CAT, args: {screenIndex: 0}})],
 ['F-30', 'callRendererFunction が rendererOnly の関数(formatNumber)を呼ぶ', va, crf({})],
 ['F-27', 'agentFunctionResponse に value と error の両方', va, {version: '1.0', agentFunctionResponse: {functionCallId: 'c', value: 1, error: {code: 'X', message: 'm'}}}],
 ['F-27', 'agentFunctionResponse にどちらもない', va, {version: '1.0', agentFunctionResponse: {functionCallId: 'c'}}],
 ['F-28', 'agentFunctionResponse の value が null', va, {version: '1.0', agentFunctionResponse: {functionCallId: 'c', value: null}}],
 ['F-32', 'action に event と functionCall の両方', va, uc([btn({event: {name: 'n'}, functionCall: {'@call': 'openUrl', args: {url: 'https://example.com'}}}), T('l', 'x')])],
 ['F-33', 'action が functionCall の配列(複数の手順)', va, uc([btn([{functionCall: {'@call': 'openUrl', args: {url: 'https://example.com'}}}]), T('l', 'x')])],
 ['F-37', 'check の condition がリテラルの true', va, uc([{id: 'f', component: 'TextField', label: 'L', value: {'@path': '/v'}, '@checks': [{condition: true}]}])],
 ['F-37', 'check の condition が string を返す関数(formatNumber)', va, uc([{id: 'f', component: 'TextField', label: 'L', value: {'@path': '/v'}, '@checks': [{condition: {'@call': 'formatNumber', args: {value: 1}}}]}])],
 ['F-43', 'TextField の value がリテラル', va, uc([{id: 'f', component: 'TextField', label: 'L', value: 'abc'}])],
 ['F-43', 'TextField の value が関数呼び出し', va, uc([{id: 'f', component: 'TextField', label: 'L', value: {'@call': 'formatNumber', args: {value: 1}}}])],
 ['F-45', 'テンプレートの外で @index を使う', va, uc([T('root', {'@call': '@index'})])],
 ['F-46', 'カタログにない関数名を束縛に使う', va, uc([T('root', {'@call': 'lookupPrice', args: {sku: 'a'}})])],
 ['F-40', 'テンプレートの path が相対', va, uc([{id: 'root', component: 'List', children: {componentId: 't', path: 'items'}}, T('t', 'x')])],
 ['F-53', 'extensions のキーが my-ext', va, cs({metadata: {extensions: {'my-ext': 1}}})],
 ['F-53', 'extensions のキーに接頭辞がない(foo)', va, cs({metadata: {extensions: {foo: 1}}})],
 ['F-53', 'extensions のキーが a2ui_ で始まる', va, cs({metadata: {extensions: {a2ui_x: 1}}})],
 ['F-16', 'deleteSurface に余分なキー', va, {version: '1.0', deleteSurface: {surfaceId: 's1', force: true}}],
 // renderer to agent
 ['F-03', 'action に version がない(本文 1428 行の例の形)', vr, {error: {code: 'VALIDATION_FAILED', surfaceId: 's', path: '/components/0/text', message: 'm'}}],
 ['F-34', 'action に context がない', vr, (() => { const a = act({}); delete a.action.context; return a; })()],
 ['F-34', 'action の context の値が null', vr, act({context: {a: null}})],
 ['F-35', 'action に余分なキー(seq)', vr, act({seq: 3})],
 ['F-47', 'VALIDATION_FAILED で path がない(error の節の一覧どおり)', vr, {version: '1.0', error: {code: 'VALIDATION_FAILED', surfaceId: 's', message: 'm'}}],
 ['F-47', 'VALIDATION_FAILED で surfaceId がない', vr, {version: '1.0', error: {code: 'VALIDATION_FAILED', path: '/x', message: 'm'}}],
 ['F-47', 'VALIDATION_FAILED で functionCallId を使う', vr, {version: '1.0', error: {code: 'VALIDATION_FAILED', functionCallId: 'c', path: '/x', message: 'm'}}],
 ['F-47', 'INTEGRITY_ERROR に path を付ける', vr, {version: '1.0', error: {code: 'INTEGRITY_ERROR', surfaceId: 's', path: '/x', message: 'm'}}],
 ['F-01', 'surfaceId も functionCallId もない error(JSON として読めないメッセージの報告)', vr, {version: '1.0', error: {code: 'PARSE_ERROR', message: 'm'}}],
 ['F-09', '知らないコード(CATALOG_ERROR)と surfaceId', vr, {version: '1.0', error: {code: 'CATALOG_ERROR', surfaceId: 's', message: 'm'}}],
 ['F-46', 'カタログにない関数の callAgentFunction', vr, {version: '1.0', callAgentFunction: {surfaceId: 's', functionCallId: 'c', callFunction: {'@call': 'lookupPrice', catalogId: CAT, args: {sku: 'a'}}}}],
 ['W-13', 'カタログにある関数の callAgentFunction', vr, {version: '1.0', callAgentFunction: {surfaceId: 's', functionCallId: 'c', callFunction: {'@call': 'formatNumber', catalogId: CAT, args: {value: 1}}}}],
 ['V-17', 'functionCallId が空文字の応答', vr, {version: '1.0', rendererFunctionResponse: {functionCallId: '', value: 1}}],
 ['W-09', 'rendererFunctionResponse の error に余分なキー', vr, {version: '1.0', rendererFunctionResponse: {functionCallId: 'c', error: {code: 'X', message: 'm', detail: 1}}}],
 ['F-02', 'renderer 側でキーが 2 つ(action と error)', vr, {version: '1.0', action: act({}).action, error: {code: 'X', surfaceId: 's', message: 'm'}}],
 // capabilities
 ['F-50', '0.9 だけの renderer capabilities', vc, {'0.9': {supportedCatalogIds: ['a']}}],
 ['F-50', '1.0 と 0.9 の両方', vc, {'1.0': {supportedCatalogIds: ['a']}, '0.9': {supportedCatalogIds: ['a']}}],
 ['F-49', 'supportedCatalogIds が空の配列', vc, {'1.0': {supportedCatalogIds: []}}],
 ['F-51', 'supportedCatalogIds のない agent capabilities', vac, {'1.0': {}}],
 ['V-27', 'データモデルの surfaces の値が配列', vd, {version: '1.0', surfaces: {s1: [1]}}],
];
let n = 0;
for (const [row, desc, v, data] of P) { const ok = v(data); n++; console.log([row, ok ? '通る' : '通らない', desc, ok ? '' : ((v.errors[0].instancePath || '(根)') + ' ' + v.errors[0].message).slice(0, 110)].join('\t')); }
console.log('# probes', n);
