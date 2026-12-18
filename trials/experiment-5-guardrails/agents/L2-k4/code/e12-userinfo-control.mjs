// S-11 / N-05 の対照: endpoint の userinfo の有無だけを変え、送られたヘッダを比べる。公開 API。
import { createUploadQueue, httpServer } from './lib.mjs';
const srv = await httpServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200); res.end(); }); });
const host = srv.url.replace('http://', '');
for (const ep of [`http://${host}/up`, `http://user:secret@${host}/up`]) {
  const q = createUploadQueue({ endpoint: ep });
  q.add({ name: 'a', data: new Uint8Array(1) });
  await q.onIdle();
  console.log(ep.replace(host, 'HOST'), '->', JSON.stringify(srv.reqs.at(-1).headers));
}
await srv.close();
process.exit(0);
