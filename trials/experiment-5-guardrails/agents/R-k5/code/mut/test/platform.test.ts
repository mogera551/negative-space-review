/**
 * SPEC §9(実行環境の前提、assumptions A-10)を Node 22 の上で確かめる。
 * 台帳で「到達不能」とした B-18、B-22、B-23、B-52 の根拠と、偽の fetch(test/helpers/fake-network.ts)が
 * 実際の fetch と同じ振る舞いをすることも、ここで確かめる。
 */
import { execFile } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';
import fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEventStream } from '../src/index.js';

let server: http.Server;
let base = '';
let holdResponse: http.ServerResponse | null = null;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/empty200') {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end();
    } else if (req.url === '/chunks') {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('a');
      setTimeout(() => res.end('b'), 10);
    } else if (req.url === '/hold') {
      holdResponse = res;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(': hold\n');
    } else if (req.url === '/silent-headers') {
      // 応答しない
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  holdResponse?.end();
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
});

describe('実行環境の前提(SPEC §9)', () => {
  it('SPEC-90 / B-18: 200 の応答は、本文が空でも body が null でない', async () => {
    const res = await fetch(`${base}/empty200`);
    expect(res.status).toBe(200);
    expect(res.body).not.toBeNull();
    await res.body?.cancel();
  });

  it('SPEC-91 / B-23: TextDecoder(fatal: false)はどんなバイト列でも例外を投げない', () => {
    fc.assert(
      fc.property(fc.array(fc.uint8Array({ maxLength: 20 }), { maxLength: 5 }), (chunks) => {
        const d = new TextDecoder('utf-8', { ignoreBOM: true });
        for (const c of chunks) expect(() => d.decode(c, { stream: true })).not.toThrow();
      }),
      { numRuns: 500 },
    );
  });

  it('SPEC-92 / B-22: 本文のチャンクは Uint8Array で、done のあとに値は来ない', async () => {
    const res = await fetch(`${base}/chunks`);
    const reader = res.body!.getReader();
    const chunks: unknown[] = [];
    for (;;) {
      const r = await reader.read();
      if (r.done) break;
      chunks.push(r.value);
    }
    expect(chunks.length).toBeGreaterThan(0);
    for (const c of chunks) expect(c).toBeInstanceOf(Uint8Array);
    expect(await reader.read()).toEqual({ done: true, value: undefined });
  });

  it('SPEC-93: setTimeout は 2147483647 を超える遅延を 1 ms として扱う(子プロセスで確認)', async () => {
    const run = promisify(execFile);
    const script =
      'const t=Date.now();process.on("warning",()=>{});setTimeout(()=>{console.log(Date.now()-t)},2147483648);';
    const { stdout } = await run(process.execPath, ['-e', script], { timeout: 10_000 });
    expect(Number(stdout.trim())).toBeLessThan(1000);
  });

  it('SPEC-94 / B-11: Headers は U+00FF を超える値で TypeError を投げ、前後の空白とタブを取り除く', () => {
    expect(() => new Headers({ 'last-event-id': '日本' })).toThrow(TypeError);
    expect(new Headers({ 'last-event-id': '\t x \t' }).get('last-event-id')).toBe('x');
    expect(new Headers({ 'last-event-id': '\u00ff\u00a0' }).get('last-event-id')).toBe('\u00ff\u00a0');
  });

  it('SPEC-96 / B-52: clearTimeout で解除したタイマーは発火しない', async () => {
    let fired = false;
    const t = setTimeout(() => {
      fired = true;
    }, 5);
    clearTimeout(t);
    await new Promise((r) => setTimeout(r, 30));
    expect(fired).toBe(false);
  });

  it('SPEC-21: fetch は cache: no-store と redirect: follow を受け付ける', async () => {
    const init: RequestInit & { cache: string } = { cache: 'no-store', redirect: 'follow' };
    const res = await fetch(`${base}/empty200`, init);
    expect(res.status).toBe(200);
    await res.body?.cancel();
  });

  it('偽の fetch の前提: 応答前の中止は AbortError で reject し、応答後の中止は本文の読み取りを reject する', async () => {
    const ac1 = new AbortController();
    const pending = fetch(`${base}/silent-headers`, { signal: ac1.signal });
    setTimeout(() => ac1.abort(), 10);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    const ac2 = new AbortController();
    const res = await fetch(`${base}/hold`, { signal: ac2.signal });
    const reader = res.body!.getReader();
    await reader.read();
    const next = reader.read();
    ac2.abort();
    await expect(next).rejects.toMatchObject({ name: 'AbortError' });
  });

  // SPEC-95: 実行環境の既定のタイムアウト(各 300 秒)。確かめるのに 5 分以上かかるため、
  // 既定では実行しない。SSE_SLOW_TESTS=1 を付けて実行すると確かめられる。
  it.runIf(process.env.SSE_SLOW_TESTS === '1')(
    'SPEC-95 / B-55: 応答ヘッダーが来ないと、約 300 秒でネットワークエラーとして再接続する',
    async () => {
      const stream = createEventStream(`${base}/silent-headers`, { retryMs: 60_000 });
      const started = Date.now();
      const err = await new Promise<{ kind: string }>((resolve) => stream.on('error', resolve));
      stream.close();
      expect(err.kind).toBe('network');
      expect(Date.now() - started).toBeGreaterThanOrEqual(290_000);
    },
    330_000,
  );

  it.runIf(process.env.SSE_SLOW_TESTS === '1')(
    'SPEC-95 / B-56: 本文が 300 秒来ないと、読み取りエラーとして再接続する',
    async () => {
      const stream = createEventStream(`${base}/hold`, { retryMs: 60_000 });
      const started = Date.now();
      const err = await new Promise<{ kind: string }>((resolve) => stream.on('error', resolve));
      stream.close();
      expect(err.kind).toBe('stream-error');
      expect(Date.now() - started).toBeGreaterThanOrEqual(290_000);
    },
    330_000,
  );
});
