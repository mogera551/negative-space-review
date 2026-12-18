// E22: CommonJS から require() で読み込めるか(Node 22 の require(esm))
const m = require('../target/dist/index.js');
console.log(process.version, Object.keys(m));
const q = m.createUploadQueue({ endpoint: 'http://127.0.0.1:9/' });
q.onIdle().then(() => console.log('onIdle ok'));
