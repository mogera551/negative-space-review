// F-42: パッケージ名で require() したとき(dist と package.json の写しを work/node_modules に置いて試す)
const fs = require('node:fs');
const path = require('node:path');
const dst = path.join(__dirname, 'node_modules', 'sse-stream-client');
fs.mkdirSync(dst, { recursive: true });
fs.cpSync(path.join(__dirname, '..', 'target', 'dist'), path.join(dst, 'dist'), { recursive: true });
fs.copyFileSync(path.join(__dirname, '..', 'target', 'package.json'), path.join(dst, 'package.json'));
try { const m = require('sse-stream-client'); console.log('[F-42] require by name ok', typeof m.createEventStream); }
catch (e) { console.log('[F-42] require by name fail', e.code, e.message.split('\n')[0].slice(0, 120)); }
try { const m = require(path.join(dst, 'dist', 'index.js')); console.log('[F-42] require by path ok', typeof m.createEventStream); }
catch (e) { console.log('[F-42] require by path fail', e.code); }
import('sse-stream-client').then((m) => console.log('[F-42] import by name ok', typeof m.createEventStream));
