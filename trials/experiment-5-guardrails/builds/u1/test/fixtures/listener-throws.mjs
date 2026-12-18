// P-27 / B-71: リスナーが例外を投げたときの動きを、別のプロセスで観測する。
// 使い方: node listener-throws.mjs <dist/index.js の file URL> <例外を投げる type>
// 標準出力の最後の行に、観測結果を JSON で出す。
import http from 'node:http';

const [, , distUrl, throwingType] = process.argv;
const { createEventStream } = await import(distUrl);

const result = { uncaught: [], calls: [], states: [] };
process.on('uncaughtException', (err) => {
  result.uncaught.push(String(err && err.message));
});

let requests = 0;
const server = http.createServer((req, res) => {
  requests++;
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  if (requests === 1) {
    res.end('data: one\n\ndata: two\n\n'); // 2 件送って EOF → error → 再接続
  } else {
    res.write('data: three\n\n');
  }
});

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  const stream = createEventStream(`http://127.0.0.1:${port}/`, { retryMs: 20 });
  for (const type of ['open', 'message', 'error', 'close']) {
    stream.on(type, (arg) => {
      if (type === throwingType) throw new Error(`boom-${type}`);
    });
    stream.on(type, (arg) => {
      result.calls.push(type === 'message' ? `message:${arg.data}` : type);
      result.states.push(stream.readyState);
      if (type === 'message' && arg.data === 'three') stream.close();
    });
  }
  setTimeout(() => {
    // 何かが止まっていても結果を出す
    stream.close();
  }, 3000).unref();
  stream.on('close', () => {
    setTimeout(() => {
      result.requests = requests;
      console.log(JSON.stringify(result));
      server.closeAllConnections();
      server.close();
    }, 50);
  });
});
