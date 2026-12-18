// ledger.md §1.10 仕様に列挙されていないイベント、および補助の確かめ

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import { assert as assertReachable, assertNever, UnreachableError } from '../src/assert.js';
import * as publicApi from '../src/index.js';
import { ATTEMPT_IDLE_TIMEOUT_MS, CHUNK_SIZE, DEFAULT_CONCURRENCY, DEFAULT_RETRIES } from '../src/policy.js';
import { defaultDeps } from '../src/queue.js';
import { bytes, controlledResponder, delay, makeQueue, recordEvents, startServer, terminalEvents, waitFor, within } from './helpers.js';

describe('列挙外のイベント', () => {
  test('B-101 タイムアウトと応答が重なる → 先に処理したタイムアウトを採り、後の応答は捨てる(終端の通知は 1 回)', async () => {
    const server = await startServer(async ({ res, readBody }) => {
      await readBody();
      await delay(120);
      res.writeHead(200);
      res.end();
    });
    try {
      const queue = makeQueue({ endpoint: server.url, retries: 0 }, { timeoutMs: 100 });
      const events = recordEvents(queue);
      const id = queue.add({ name: 'race', data: bytes(3) });
      await within(queue.onIdle());
      await delay(100);
      const terminal = terminalEvents(events, id);
      assert.equal(terminal.length, 1);
      assert.equal(terminal[0]?.type === 'failed' ? terminal[0].error.name : '', 'TimeoutError');
    } finally {
      await server.close();
    }
  });

  test('B-102 全体の取消・破棄などの操作は足さない: 待ち行列は 6 つの操作だけ、公開するのは createUploadQueue だけ', () => {
    const queue = publicApi.createUploadQueue({ endpoint: 'http://127.0.0.1:9/' });
    assert.deepEqual(Object.keys(queue).sort(), ['add', 'cancel', 'on', 'onIdle', 'pause', 'resume']);
    assert.ok(Object.isFrozen(queue));
    assert.deepEqual(Object.keys(publicApi), ['createUploadQueue']);
  });

  test('B-104 送信中にプロセスが終わる → 送信中・待機中のものは失われ、done も failed も出ない', async () => {
    const control = controlledResponder();
    const server = await startServer(control.responder);
    try {
      const script = fileURLToPath(new URL('./fixtures/exit-while-sending.js', import.meta.url));
      const child = spawn(process.execPath, [script, String(server.port)], { stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        stdout += chunk;
      });
      const code = await within(
        new Promise<number | null>((resolve) => child.on('exit', (c) => resolve(c))),
        20_000,
        'child exit',
      );
      assert.equal(code, 0);
      assert.deepEqual(
        stdout.trim().split('\n').map((l) => JSON.parse(l) as unknown),
        [{ event: 'exiting' }],
      );
      await waitFor(() => server.requests[0]?.closed === true, 5_000, 'connection closed by exit');
      assert.equal(server.requests.length, 1, '待機中のファイルは送られない');
    } finally {
      control.releaseAll();
      await server.close();
    }
  });
});

describe('補助の確かめ', () => {
  test('到達不能の道具: assert は偽で UnreachableError、assertNever は常に UnreachableError', () => {
    assert.doesNotThrow(() => assertReachable(true, 'ok'));
    assert.throws(() => assertReachable(false, 'x'), UnreachableError);
    assert.throws(() => assertNever('x' as never, 'y'), UnreachableError);
  });

  test('既定値: concurrency 2 / retries 3(SPEC-18, SPEC-20)、タイムアウト 30 秒(SPEC-29)、塊 64 KiB(SPEC-35)', () => {
    assert.equal(DEFAULT_CONCURRENCY, 2);
    assert.equal(DEFAULT_RETRIES, 3);
    assert.equal(ATTEMPT_IDLE_TIMEOUT_MS, 30_000);
    assert.equal(CHUNK_SIZE, 65_536);
    assert.equal(defaultDeps.timeoutMs, 30_000);
    assert.equal(defaultDeps.chunkSize, 65_536);
    assert.equal(defaultDeps.retryDelayMs(1), 500);
  });
});
