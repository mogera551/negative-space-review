/**
 * 実際の node:http サーバーと、実際の fetch を使う結合テスト。
 * 偽の fetch では確かめられないこと(通信路の上のヘッダー、切断の観測、実時間の待ち)を確かめる。
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createEventStream, type EventStream } from '../src/index.js';
import { record } from './helpers/record.js';

interface Observed {
  url: string;
  path: string;
  headers: http.IncomingHttpHeaders;
  at: number;
}

interface TestServer {
  base: string;
  requests: Observed[];
  maxActive: number;
  closed: Array<Promise<void>>;
  stop(): Promise<void>;
}

const servers: TestServer[] = [];
const streams: EventStream[] = [];

afterEach(async () => {
  for (const s of streams.splice(0)) s.close();
  await Promise.all(servers.splice(0).map((s) => s.stop()));
});

async function serve(handler: (req: http.IncomingMessage, res: http.ServerResponse, n: number) => void): Promise<TestServer> {
  let active = 0;
  const state: TestServer = {
    base: '',
    requests: [],
    maxActive: 0,
    closed: [],
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  const server = http.createServer((req, res) => {
    active++;
    state.maxActive = Math.max(state.maxActive, active);
    state.requests.push({ url: req.url ?? '', path: (req.url ?? '').split('?')[0] ?? '', headers: req.headers, at: performance.now() });
    state.closed.push(
      new Promise<void>((resolve) =>
        res.on('close', () => {
          active--;
          resolve();
        }),
      ),
    );
    handler(req, res, state.requests.length);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  state.base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  servers.push(state);
  return state;
}

function track(stream: EventStream): EventStream {
  streams.push(stream);
  return stream;
}

const sse = { 'content-type': 'text/event-stream' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function until(cond: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting for condition');
    await sleep(5);
  }
}

describe('結合: 実際の HTTP サーバー', () => {
  it('P-22: 生成中にはイベントを配信せず、戻った直後に登録したリスナーが open を受け取る', async () => {
    const srv = await serve((_req, res) => {
      res.writeHead(200, sse);
      res.write('data: hi\n\n');
    });
    const stream = track(createEventStream(`${srv.base}/`));
    const { log } = record(stream);
    expect(log).toEqual([]);
    await until(() => log.length >= 2);
    expect(log).toEqual(['open@open', 'message:{"event":"message","data":"hi"}@open']);
  });

  it('P-03: 応答待ち(C-REQ)で close() すると、サーバー側で切断を観測する', async () => {
    const srv = await serve(() => {
      /* 応答しない */
    });
    const stream = track(createEventStream(`${srv.base}/`));
    await until(() => srv.requests.length === 1);
    stream.close();
    expect(stream.readyState).toBe('closed');
    await srv.closed[0];
  });

  it('P-03: 受信中(OPEN)で close() すると、サーバー側で切断を観測する', async () => {
    const srv = await serve((_req, res) => {
      res.writeHead(200, sse);
      res.write(': hold\n');
    });
    const stream = track(createEventStream(`${srv.base}/`));
    const { log } = record(stream);
    await until(() => log.includes('open@open'));
    stream.close();
    await srv.closed[0];
    await sleep(20);
    expect(log).toEqual(['open@open', 'close@closed']);
  });

  it('P-05 / P-09 / P-11: EOF のたびに retry 間隔以上あけて 1 本ずつ再接続し、同時接続は 1 以下', async () => {
    const srv = await serve((_req, res, n) => {
      res.writeHead(200, sse);
      res.end(`retry: 40\nid: ${n}\ndata: ${n}\n\n`);
    });
    const stream = track(createEventStream(`${srv.base}/`, { retryMs: 5 }));
    const { log } = record(stream);
    await until(() => srv.requests.length >= 4, 5000);
    stream.close();
    const at = srv.requests.map((r) => r.at);
    for (let i = 1; i < at.length; i++) {
      // retry: 40 を受け取ったあとの間隔(タイマーの丸めの分だけ 2 ms の許容幅)
      expect((at[i] ?? 0) - (at[i - 1] ?? 0)).toBeGreaterThanOrEqual(38);
    }
    expect(srv.maxActive).toBe(1);
    expect(log.filter((e) => e.startsWith('error'))).toHaveLength(log.filter((e) => e.startsWith('open')).length);
  });

  it('P-10: 日本語の id は UTF-8 のバイト列として Last-Event-ID に載る(通信路の上で確認)', async () => {
    const srv = await serve((_req, res, n) => {
      res.writeHead(200, sse);
      res.end(n === 1 ? 'id: 日本-é-😀\ndata: x\n\n' : '');
    });
    const stream = track(createEventStream(`${srv.base}/`, { retryMs: 1 }));
    await until(() => srv.requests.length >= 2);
    stream.close();
    expect(srv.requests[0]?.headers['last-event-id']).toBeUndefined();
    const raw = String(srv.requests[1]?.headers['last-event-id'] ?? '');
    // Node の http は値を latin1 で文字列にするので、バイト列に戻して UTF-8 として読む
    expect(Buffer.from(raw, 'latin1').toString('utf8')).toBe('日本-é-😀');
  });

  it('P-14: 空行が来ないまま切れたブロックの id は、次の要求に使わない', async () => {
    const srv = await serve((_req, res, n) => {
      res.writeHead(200, sse);
      res.end(n === 1 ? 'id: ok\ndata: a\n\nid: partial\ndata: b\n' : '');
    });
    const stream = track(createEventStream(`${srv.base}/`, { retryMs: 1 }));
    await until(() => srv.requests.length >= 2);
    stream.close();
    expect(srv.requests[1]?.headers['last-event-id']).toBe('ok');
  });

  it('P-29: Accept は text/event-stream、利用者のヘッダーと Last-Event-ID の初期値が通信路に載る', async () => {
    const srv = await serve((_req, res) => {
      res.writeHead(200, sse);
      res.end();
    });
    const stream = track(createEventStream(`${srv.base}/`, { retryMs: 1000, headers: { accept: 'text/html', 'x-token': 't', 'last-event-id': 'resume-1' } }));
    await until(() => srv.requests.length >= 1);
    stream.close();
    const h = srv.requests[0]?.headers;
    expect(h?.accept).toBe('text/event-stream');
    expect(h?.['x-token']).toBe('t');
    expect(h?.['last-event-id']).toBe('resume-1');
  });

  it('P-02: close() のあとは、retry 間隔の何倍待っても要求が来ない', async () => {
    const srv = await serve((_req, res) => {
      res.writeHead(200, sse);
      res.end('retry: 10\n\n');
    });
    const stream = track(createEventStream(`${srv.base}/`));
    await until(() => srv.requests.length >= 2);
    stream.close();
    const count = srv.requests.length;
    await sleep(100);
    expect(srv.requests).toHaveLength(count);
  });

  it('B-15b / P-09: 503 のあとは再接続し、200 で open になる', async () => {
    const srv = await serve((_req, res, n) => {
      if (n === 1) {
        res.writeHead(503, { 'content-type': 'text/plain' });
        res.end('busy');
        return;
      }
      res.writeHead(200, sse);
      res.write('data: ok\n\n');
    });
    const stream = track(createEventStream(`${srv.base}/`, { retryMs: 10 }));
    const { log } = record(stream);
    await until(() => log.length >= 3);
    expect(log).toEqual(['error:http-status:503@connecting', 'open@open', 'message:{"event":"message","data":"ok"}@open']);
  });

  it('B-15a: 204 では再接続せずに閉じる', async () => {
    const srv = await serve((_req, res) => {
      res.writeHead(204);
      res.end();
    });
    const stream = track(createEventStream(`${srv.base}/`, { retryMs: 1 }));
    const { log } = record(stream);
    await until(() => log.includes('close@closed'));
    await sleep(30);
    expect(log).toEqual(['error:http-status:204@closed', 'close@closed']);
    expect(srv.requests).toHaveLength(1);
  });

  it('SPEC-35: リダイレクトを追い、再接続はリダイレクト前の URL に送る', async () => {
    const srv = await serve((req, res) => {
      if (req.url === '/start') {
        res.writeHead(307, { location: '/stream' });
        res.end();
        return;
      }
      res.writeHead(200, sse);
      res.end('data: x\n\n');
    });
    const stream = track(createEventStream(`${srv.base}/start`, { retryMs: 1 }));
    await until(() => srv.requests.length >= 4);
    stream.close();
    expect(srv.requests.slice(0, 4).map((r) => r.path)).toEqual(['/start', '/stream', '/start', '/stream']);
  });

  it('B-13b: 接続を拒否されたらネットワークエラーとして再接続を続ける', async () => {
    const srv = await serve(() => {});
    const url = `${srv.base}/`;
    await srv.stop();
    servers.splice(servers.indexOf(srv), 1);
    const stream = track(createEventStream(url, { retryMs: 5 }));
    const { log, errors } = record(stream);
    await until(() => errors.length >= 3);
    stream.close();
    expect(errors.every((e) => e.kind === 'network')).toBe(true);
    expect(log.slice(0, 3)).toEqual(['error:network@connecting', 'error:network@connecting', 'error:network@connecting']);
  });

  it('B-20c: サーバーが接続を途中で壊したら、読み取りエラーとして再接続する', async () => {
    const srv = await serve((_req, res, n) => {
      res.writeHead(200, sse);
      res.write('data: a\n\n');
      if (n === 1) setTimeout(() => res.socket?.destroy(), 20);
    });
    const stream = track(createEventStream(`${srv.base}/`, { retryMs: 5 }));
    const { log } = record(stream);
    await until(() => log.filter((e) => e.startsWith('open')).length >= 2);
    stream.close();
    expect(log.slice(0, 4)).toEqual(['open@open', 'message:{"event":"message","data":"a"}@open', 'error:stream-error@connecting', 'open@open']);
  });
});
