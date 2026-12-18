// E7: URL の組み立て(サーバーで実際に受けた req.url を見る)
import { serve, readBody } from './lib.mjs';
const { createUploadQueue } = await import('../target/dist/index.js');

const got = [];
const s = await serve(async (req, res) => {
  await readBody(req);
  got.push(req.url);
  res.end();
});
const base = `http://127.0.0.1:${s.port}`;
const cases = [
  [`${base}/up?token=a%20b&x=1#frag`, 'f.txt'],
  [`${base}/up/?token=1`, 'f.txt'],
  [`${base}`, 'f.txt'],
  [`${base}/`, 'f.txt'],
  [`${base}/a/b//`, 'f.txt'],
  [`${base}/up%2F`, 'f.txt'],
  [`${base}/up`, "it's (1)*!.txt"],
  [`${base}/up`, '...'],
  [`${base}/up`, '.hidden'],
  [`${base}/up`, '%2e%2e'],
  [`${base}/up`, 'a\\b'],
  [`${base}/up`, '\u00e9'],
  [`${base}/up`, 'e\u0301'],
  [`${base}/up?`, 'q'],
  [`${base}/./up/../up2`, 'f'],
];
for (const [endpoint, name] of cases) {
  got.length = 0;
  const q = createUploadQueue({ endpoint });
  q.on('failed', (e) => got.push('FAILED ' + e.error.message));
  q.add({ name, data: new Uint8Array(1) });
  await q.onIdle();
  console.log(JSON.stringify(endpoint.replace(base, '')), JSON.stringify(name), '=>', got.join(' '));
}
await s.close();
