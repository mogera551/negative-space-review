// B-92: 再接続待ちのタイマーはプロセスを生かす(unref しない)。
// ほかに何も動いていない状態で再接続待ちに入っても、プロセスが終わらずに再接続することを確かめる。
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { createEventStream } from '../../src/index.js';

const probe = net.createServer();
probe.listen(0, '127.0.0.1', () => {
  const { port } = probe.address() as AddressInfo;
  probe.close(() => {
    // 誰も待ち受けていないポート。接続はすぐ拒否され、再接続待ちだけが残る
    const stream = createEventStream(`http://127.0.0.1:${port}/`, { retryMs: 200 });
    let errors = 0;
    stream.on('error', () => {
      errors += 1;
      if (errors === 3) {
        stream.close();
      }
    });
    process.on('exit', () => {
      console.log(JSON.stringify({ errors }));
    });
  });
});
