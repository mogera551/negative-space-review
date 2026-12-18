// ledger.md §1.8 イベント on(event, listener)

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import type { UploadQueueEventName } from '../src/types.js';
import { bytes, failedError, isPendingAfter, makeQueue, progressOf, recordEvents, respondStatus, startServer, terminalEvents, within } from './helpers.js';

const fixture = (name: string): string => fileURLToPath(new URL(`./fixtures/${name}.js`, import.meta.url));

function runFixture(name: string): { status: number | null; lines: Array<Record<string, unknown>>; stderr: string } {
  const result = spawnSync(process.execPath, [fixture(name)], { encoding: 'utf8', timeout: 30_000 });
  const lines = result.stdout
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);
  return { status: result.status, lines, stderr: result.stderr };
}

describe('on() の引数', () => {
  const queue = makeQueue({ endpoint: 'http://127.0.0.1:9/' });

  test('B-82 イベント名が 3 種以外(他の文字列 / string 以外)→ TypeError', () => {
    for (const event of ['finish', 'Progress', '', 1, undefined]) {
      assert.throws(() => queue.on(event as UploadQueueEventName, () => {}), TypeError);
    }
  });

  test('B-83 リスナーが関数でない → TypeError', () => {
    for (const listener of [undefined, null, 'f', {}]) {
      assert.throws(() => queue.on('done', listener as unknown as () => void), TypeError);
    }
  });

  test('on() の戻り値は undefined(仮採用 Q2-09)', () => {
    assert.equal(queue.on('done', () => {}), undefined);
  });
});

describe('リスナーの呼び出し', () => {
  test('B-84 リスナーが例外を投げた → 残りのリスナーも呼び、待ち行列も続ける。例外は報告口へ渡す', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const reported: unknown[] = [];
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 }, { reportListenerError: (e) => reported.push(e) });
      const boom = new Error('listener boom');
      queue.on('done', () => {
        throw boom;
      });
      const events = recordEvents(queue);
      queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(terminalEvents(events).length, 2);
      assert.deepEqual(reported, [boom, boom]);
    } finally {
      await server.close();
    }
  });

  test('B-84 既定の報告口: 例外は後で非同期に投げ直され、プロセスの uncaughtException になる', () => {
    const { status, lines } = runFixture('listener-throws');
    assert.equal(status, 0);
    assert.deepEqual(lines.at(-1), { uncaught: ['listener boom', 'listener boom'], done: 2, idle: true });
  });

  test('B-85 リスナーが Promise を返しても待たない', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      const never = new Promise<void>(() => {});
      queue.on('done', () => never);
      const events = recordEvents(queue);
      queue.add({ name: 'a', data: bytes(3) });
      queue.add({ name: 'b', data: bytes(3) });
      await within(queue.onIdle());
      assert.equal(terminalEvents(events).length, 2);
      assert.ok(await isPendingAfter(never, 1));
    } finally {
      await server.close();
    }
  });

  test('B-85 リスナーが返した Promise の reject は扱わない(プロセスの unhandledRejection になる)', () => {
    const { status, lines } = runFixture('listener-rejects');
    assert.equal(status, 0);
    assert.deepEqual(lines.at(-1), { unhandled: ['listener rejected'], done: 1, idle: true });
  });

  test('B-86 同じリスナーを 2 回登録 → 2 回呼ぶ。呼ぶ順は登録順', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const calls: string[] = [];
      const twice = (): void => {
        calls.push('twice');
      };
      queue.on('done', twice);
      queue.on('done', () => calls.push('other'));
      queue.on('done', twice);
      queue.add({ name: 'a', data: bytes(3) });
      await within(queue.onIdle());
      assert.deepEqual(calls, ['twice', 'other', 'twice']);
    } finally {
      await server.close();
    }
  });

  test('B-118 通知の途中で登録されたリスナーは、その通知では呼ばれず、次の通知から呼ばれる', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url, concurrency: 1 });
      const lateCalls: string[] = [];
      let registered = false;
      queue.on('done', () => {
        if (!registered) {
          registered = true;
          queue.on('done', (e) => lateCalls.push(e.id));
        }
      });
      queue.add({ name: 'a', data: bytes(3) });
      const b = queue.add({ name: 'b', data: bytes(3) });
      await within(queue.onIdle());
      assert.deepEqual(lateCalls, [b]);
    } finally {
      await server.close();
    }
  });

  test('B-87 リスナーの中で add → 受け付け、idle の判定はその後(onIdle() は追加分が終わるまで解決しない)', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const order: string[] = [];
      let added = false;
      queue.on('done', (e) => {
        order.push(`done:${e.id === secondId ? 'second' : 'first'}`);
        if (!added) {
          added = true;
          secondId = queue.add({ name: 'second', data: bytes(3) });
          queue.pause();
          queue.resume();
        }
      });
      let secondId = '';
      queue.add({ name: 'first', data: bytes(3) });
      await within(queue.onIdle().then(() => order.push('idle')));
      assert.deepEqual(order, ['done:first', 'done:second', 'idle']);
      assert.equal(server.requests.length, 2);
    } finally {
      await server.close();
    }
  });
});

describe('progress と error の中身', () => {
  test('B-88 progress は 64 KiB の塊ごと。単位はバイト、total は data.byteLength', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      const total = 200_000;
      const id = queue.add({ name: 'p', data: bytes(total) });
      await within(queue.onIdle());
      assert.deepEqual(progressOf(events, id), [
        { sent: 65536, total },
        { sent: 131072, total },
        { sent: 196608, total },
        { sent: total, total },
      ]);
    } finally {
      await server.close();
    }
  });

  test('B-89 0 バイトのファイル → 空の本文で PUT し、{ sent: 0, total: 0 } を 1 回出す', async () => {
    const server = await startServer(respondStatus(200));
    try {
      const queue = makeQueue({ endpoint: server.url });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'empty', data: new Uint8Array(0) });
      await within(queue.onIdle());
      assert.deepEqual(progressOf(events, id), [{ sent: 0, total: 0 }]);
      assert.equal(server.requests[0]?.headers['content-length'], '0');
      assert.equal(server.requests[0]?.body.length, 0);
      assert.deepEqual(
        events.map((e) => e.type),
        ['progress', 'done'],
      );
    } finally {
      await server.close();
    }
  });

  test('B-90 failed の error: HTTP は name=HttpError・数値の status・message に状態コード。最後の試行のもの', async () => {
    let n = 0;
    const server = await startServer(async ({ res, readBody }) => {
      await readBody();
      n += 1;
      res.writeHead(n === 1 ? 500 : 503);
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 1 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'e', data: bytes(3) });
      await within(queue.onIdle());
      const error = failedError(events, id) as Error & { status?: number };
      assert.ok(error instanceof Error);
      assert.equal(error.name, 'HttpError');
      assert.equal(error.status, 503, '最後の試行のエラー');
      assert.match(error.message, /503/);
    } finally {
      await server.close();
    }
  });
});
