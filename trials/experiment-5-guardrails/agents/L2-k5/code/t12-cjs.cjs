// F-40: CommonJS から require できるか(パッケージ名経由と、ファイルの直接指定)。
// work/node_modules/sse-event-stream に target の dist と package.json の写しを置いて確かめる。
for (const spec of ['sse-event-stream', '../target/dist/index.js']) {
  try { const m = require(spec); console.log(`require('${spec}') ->`, typeof m.createEventStream); }
  catch (e) { console.log(`require('${spec}') ->`, e.code ?? e.name, String(e.message).split('\n')[0].slice(0, 90)); }
}
import('sse-event-stream').then((m) => console.log("import('sse-event-stream') ->", typeof m.createEventStream));
