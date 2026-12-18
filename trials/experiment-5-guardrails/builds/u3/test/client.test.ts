import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createEventStream, EventStreamError, DEFAULT_RETRY_MS, type EventStream } from '../src/index.js';
import { Recorder, sleep, sseHead, startServer, withTimeout, type TestServer } from './helpers.js';

/** Run `fn` with a server and guarantee cleanup of both the stream(s) and the server. */
async function withServer(
  handlers: Parameters<typeof startServer>[0],
  fn: (server: TestServer, track: (s: EventStream) => EventStream) => Promise<void>,
): Promise<void> {
  const server = await startServer(handlers);
  const streams: EventStream[] = [];
  try {
    await fn(server, (s) => {
      streams.push(s);
      return s;
    });
  } finally {
    for (const s of streams) s.close();
    await server.close();
  }
}

describe('createEventStream: basics', () => {
  it('connects, emits open and messages, and exposes readyState', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.write(': hello\n\n');
        res.write('data: first\n\n');
        res.write('event: update\ndata: {"n":2}\nid: 2\n\n');
        res.write('data: line1\ndata: line2\n\n');
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url, { headers: { 'X-Token': 'abc' } }));
        assert.equal(stream.readyState, 'connecting');
        const rec = new Recorder(stream);

        await rec.waitFor('message', 3);
        assert.equal(stream.readyState, 'open');
        assert.deepEqual(rec.types, ['open', 'message', 'message', 'message']);
        assert.deepEqual(rec.messages, [
          { event: 'message', data: 'first' },
          { event: 'update', data: '{"n":2}', id: '2' },
          { event: 'message', data: 'line1\nline2', id: '2' },
        ]);
        assert.equal(stream.lastEventId, '2');

        const headers = server.requests[0]!;
        assert.equal(headers['accept'], 'text/event-stream');
        assert.equal(headers['cache-control'], 'no-store');
        assert.equal(headers['x-token'], 'abc');
        assert.equal(headers['last-event-id'], undefined);

        stream.close();
        assert.equal(stream.readyState, 'closed');
        assert.equal(rec.count('close'), 1);
      },
    );
  });

  it('accepts a URL object and a Headers instance', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.write('data: ok\n\n');
      },
      async (server, track) => {
        const stream = track(
          createEventStream(new URL(server.url), { headers: new Headers([['accept', 'text/event-stream, */*']]) }),
        );
        const rec = new Recorder(stream);
        await rec.waitFor('message');
        assert.equal(stream.url, server.url);
        assert.equal(server.requests[0]!['accept'], 'text/event-stream, */*');
      },
    );
  });

  it('handles events split across many small writes', async () => {
    await withServer(
      async (_req, res) => {
        sseHead(res);
        const payload = 'event: chunked\r\ndata: 日本語のデータ\r\nid: c1\r\n\r\n';
        const bytes = Buffer.from(payload, 'utf8');
        for (let i = 0; i < bytes.length; i += 3) {
          res.write(bytes.subarray(i, i + 3));
          await sleep(1);
        }
      },
      async (server, track) => {
        const rec = new Recorder(track(createEventStream(server.url)));
        await rec.waitFor('message');
        assert.deepEqual(rec.messages, [{ event: 'chunked', data: '日本語のデータ', id: 'c1' }]);
      },
    );
  });

  it('on() is chainable and off() removes a listener', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.write('data: 1\n\n');
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url));
        let removedCalls = 0;
        const removed = (): void => {
          removedCalls++;
        };
        assert.equal(stream.on('message', removed), stream);
        assert.equal(stream.off('message', removed), stream);
        const rec = new Recorder(stream);
        await rec.waitFor('message');
        assert.equal(removedCalls, 0);
      },
    );
  });

  it('works without an error listener (does not throw)', async () => {
    await withServer(
      (_req, res) => {
        res.writeHead(404).end();
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url));
        await new Promise<void>((resolve) => stream.on('close', resolve));
        assert.equal(stream.readyState, 'closed');
      },
    );
  });
});

describe('createEventStream: reconnection', () => {
  it('reconnects after the server closes the stream and sends Last-Event-ID', async () => {
    await withServer(
      [
        (_req, res) => {
          sseHead(res);
          res.write('id: a1\ndata: one\n\n');
          res.end('id: a2\ndata: two\n\n');
        },
        (_req, res) => {
          sseHead(res);
          res.write('data: three\n\n');
        },
      ],
      async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 20 }));
        const states: string[] = [];
        stream.on('error', () => states.push(stream.readyState));
        const rec = new Recorder(stream);

        await rec.waitFor('message', 3);
        assert.deepEqual(rec.types, ['open', 'message', 'message', 'error', 'open', 'message']);
        const err = rec.errors[0]!;
        assert.ok(err instanceof EventStreamError);
        assert.equal(err.code, 'disconnected');
        assert.equal(err.willReconnect, true);
        assert.deepEqual(states, ['connecting']);

        assert.equal(server.requests[0]!['last-event-id'], undefined);
        assert.equal(server.requests[1]!['last-event-id'], 'a2');
        // The id carries over to events of the new connection.
        assert.deepEqual(rec.messages[2], { event: 'message', data: 'three', id: 'a2' });
      },
    );
  });

  it('reconnects after the connection is reset mid-stream', async () => {
    await withServer(
      [
        (_req, res) => {
          sseHead(res);
          res.write('id: r1\ndata: before reset\n\n');
          setTimeout(() => res.socket?.destroy(), 20);
        },
        (_req, res) => {
          sseHead(res);
          res.write('data: after reset\n\n');
        },
      ],
      async (server, track) => {
        const rec = new Recorder(track(createEventStream(server.url, { retryMs: 20 })));
        await rec.waitFor('message', 2);
        assert.equal(rec.errors.length, 1);
        assert.ok(['network', 'disconnected'].includes(rec.errors[0]!.code));
        assert.equal(server.requests[1]!['last-event-id'], 'r1');
      },
    );
  });

  it('uses retryMs as the reconnection delay', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.end('data: x\n\n');
      },
      async (server, track) => {
        track(createEventStream(server.url, { retryMs: 150 }));
        await server.waitForRequests(3);
        for (let i = 1; i < 3; i++) {
          const gap = server.requestTimes[i]! - server.requestTimes[i - 1]!;
          assert.ok(gap >= 140, `gap ${gap}ms should be >= retryMs`);
        }
      },
    );
  });

  it('follows the retry interval sent by the server (and keeps it for later reconnects)', async () => {
    await withServer(
      [
        (_req, res) => {
          sseHead(res);
          res.end('retry: 50\n\n');
        },
        (_req, res) => {
          sseHead(res);
          res.end('data: no retry field here\n\n');
        },
      ],
      async (server, track) => {
        const start = performance.now();
        // Without the server's retry this would wait 60 s.
        track(createEventStream(server.url, { retryMs: 60_000 }));
        await server.waitForRequests(3, 3000);
        assert.ok(performance.now() - start < 3000);
        const gap = server.requestTimes[2]! - server.requestTimes[1]!;
        assert.ok(gap >= 45, `gap ${gap}ms should honour retry: 50`);
      },
    );
  });

  it('a later retry field overrides an earlier one', async () => {
    await withServer(
      [
        (_req, res) => {
          sseHead(res);
          res.end('retry: 60000\n\nretry: 30\n\n');
        },
        (_req, res) => {
          sseHead(res);
        },
      ],
      async (server, track) => {
        track(createEventStream(server.url, { retryMs: 60_000 }));
        await server.waitForRequests(2, 3000);
      },
    );
  });

  it('does not send Last-Event-ID after the server resets the id', async () => {
    await withServer(
      [
        (_req, res) => {
          sseHead(res);
          res.end('id: 5\ndata: a\n\nid\ndata: b\n\n');
        },
        (_req, res) => {
          sseHead(res);
        },
      ],
      async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 10 }));
        await server.waitForRequests(2);
        assert.equal(server.requests[1]!['last-event-id'], undefined);
        assert.equal(stream.lastEventId, '');
      },
    );
  });

  it('uses a Last-Event-ID given in options.headers as the initial id', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.end('data: x\n\n');
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 10, headers: { 'last-event-id': 'start-7' } }));
        assert.equal(stream.lastEventId, 'start-7');
        const rec = new Recorder(stream);
        await server.waitForRequests(2);
        assert.equal(server.requests[0]!['last-event-id'], 'start-7');
        assert.equal(server.requests[1]!['last-event-id'], 'start-7');
        assert.equal(rec.messages[0]!.id, 'start-7');
      },
    );
  });

  it('retries on network errors (connection refused)', async () => {
    const tmp = await startServer(() => {});
    const url = tmp.url;
    await tmp.close(); // nothing listens on this port any more

    const stream = createEventStream(url, { retryMs: 20 });
    try {
      const rec = new Recorder(stream);
      await rec.waitFor('error', 3);
      for (const err of rec.errors) {
        assert.equal(err.code, 'network');
        assert.equal(err.willReconnect, true);
        assert.ok(err.cause !== undefined);
      }
      assert.equal(stream.readyState, 'connecting');
      assert.equal(rec.count('open'), 0);
    } finally {
      stream.close();
    }
  });

  for (const status of [500, 502, 503, 504, 429, 408]) {
    it(`retries on HTTP ${status}`, async () => {
      await withServer(
        [
          (_req, res) => {
            res.writeHead(status).end('temporarily unavailable');
          },
          (_req, res) => {
            sseHead(res);
            res.write('data: recovered\n\n');
          },
        ],
        async (server, track) => {
          const rec = new Recorder(track(createEventStream(server.url, { retryMs: 10 })));
          await rec.waitFor('message');
          assert.deepEqual(rec.types, ['error', 'open', 'message']);
          assert.equal(rec.errors[0]!.code, 'http_status');
          assert.equal(rec.errors[0]!.status, status);
          assert.equal(rec.errors[0]!.willReconnect, true);
        },
      );
    });
  }
});

describe('createEventStream: fatal responses', () => {
  const cases: Array<{ name: string; handler: Parameters<typeof startServer>[0]; code: string; status: number }> = [
    { name: 'HTTP 404', handler: (_q, r) => r.writeHead(404).end(), code: 'http_status', status: 404 },
    { name: 'HTTP 401', handler: (_q, r) => r.writeHead(401).end(), code: 'http_status', status: 401 },
    { name: 'HTTP 204', handler: (_q, r) => r.writeHead(204).end(), code: 'http_status', status: 204 },
    {
      name: 'wrong Content-Type',
      handler: (_q, r) => r.writeHead(200, { 'content-type': 'application/json' }).end('{}'),
      code: 'content_type',
      status: 200,
    },
    {
      name: 'missing Content-Type',
      handler: (_q, r) => {
        r.removeHeader('content-type');
        r.writeHead(200).end('data: x\n\n');
      },
      code: 'content_type',
      status: 200,
    },
  ];

  for (const c of cases) {
    it(`closes without reconnecting on ${c.name}`, async () => {
      await withServer(c.handler, async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 10 }));
        let stateInError = '';
        stream.on('error', () => (stateInError = stream.readyState));
        const rec = new Recorder(stream);
        await rec.waitFor('close');
        assert.deepEqual(rec.types, ['error', 'close']);
        assert.equal(stateInError, 'closed');
        const err = rec.errors[0]!;
        assert.equal(err.code, c.code);
        assert.equal(err.status, c.status);
        assert.equal(err.willReconnect, false);
        assert.equal(stream.readyState, 'closed');
        await sleep(80);
        assert.equal(server.requests.length, 1);
      });
    });
  }

  it('accepts Content-Type with parameters and different case', async () => {
    await withServer(
      (_req, res) => {
        res.writeHead(200, { 'content-type': 'Text/Event-Stream ; charset=UTF-8' });
        res.write('data: ok\n\n');
      },
      async (server, track) => {
        const rec = new Recorder(track(createEventStream(server.url)));
        await rec.waitFor('message');
      },
    );
  });
});

describe('createEventStream: close() and signal', () => {
  it('close() while open stops the stream and never reconnects', async () => {
    let serverSawClose = false;
    await withServer(
      (req, res) => {
        sseHead(res);
        res.write('data: hi\n\n');
        req.on('close', () => (serverSawClose = true));
        const timer = setInterval(() => res.write('data: tick\n\n'), 10);
        res.on('close', () => clearInterval(timer));
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 10 }));
        const rec = new Recorder(stream);
        await rec.waitFor('message');
        stream.close();
        stream.close(); // idempotent
        assert.equal(stream.readyState, 'closed');
        const messagesAtClose = rec.count('message');
        await sleep(100);
        assert.equal(rec.count('close'), 1);
        assert.equal(rec.count('error'), 0);
        assert.equal(rec.count('message'), messagesAtClose);
        assert.equal(server.requests.length, 1);
        assert.equal(serverSawClose, true);
      },
    );
  });

  it('close() from inside a message listener stops further dispatch', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.write('data: 1\n\ndata: 2\n\ndata: 3\n\n');
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url));
        stream.on('message', () => stream.close());
        const rec = new Recorder(stream);
        await rec.waitFor('close');
        await sleep(30);
        assert.equal(rec.count('message'), 1);
      },
    );
  });

  it('close() right after creation prevents any request', async () => {
    await withServer(
      (_req, res) => sseHead(res),
      async (server) => {
        const stream = createEventStream(server.url);
        const rec = new Recorder(stream);
        stream.close();
        assert.equal(stream.readyState, 'closed');
        await sleep(50);
        assert.equal(server.requests.length, 0);
        assert.deepEqual(rec.types, ['close']);
      },
    );
  });

  it('close() during the reconnect delay cancels the reconnect', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.end('data: bye\n\n');
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 50 }));
        const rec = new Recorder(stream);
        await rec.waitFor('error');
        assert.equal(stream.readyState, 'connecting');
        stream.close();
        await sleep(150);
        assert.equal(server.requests.length, 1);
        assert.deepEqual(rec.types, ['open', 'message', 'error', 'close']);
      },
    );
  });

  it('close() inside an error listener prevents the reconnect', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.end();
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 10 }));
        stream.on('error', () => stream.close());
        const rec = new Recorder(stream);
        await rec.waitFor('close');
        await sleep(80);
        assert.equal(server.requests.length, 1);
      },
    );
  });

  it('close() while a connection attempt is pending aborts it', async () => {
    await withServer(
      () => {
        /* never respond */
      },
      async (server, track) => {
        const stream = track(createEventStream(server.url, { retryMs: 10 }));
        const rec = new Recorder(stream);
        await server.waitForRequests(1);
        stream.close();
        await sleep(80);
        assert.deepEqual(rec.types, ['close']);
        assert.equal(server.requests.length, 1);
      },
    );
  });

  it('aborting the signal closes the stream and stops reconnecting', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.write('data: hi\n\n');
      },
      async (server, track) => {
        const ac = new AbortController();
        const stream = track(createEventStream(server.url, { signal: ac.signal, retryMs: 10 }));
        const rec = new Recorder(stream);
        await rec.waitFor('message');
        ac.abort();
        assert.equal(stream.readyState, 'closed');
        await sleep(80);
        assert.deepEqual(rec.types, ['open', 'message', 'close']);
        assert.equal(server.requests.length, 1);
      },
    );
  });

  it('aborting the signal during the reconnect delay stops reconnecting', async () => {
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.end();
      },
      async (server, track) => {
        const ac = new AbortController();
        const stream = track(createEventStream(server.url, { signal: ac.signal, retryMs: 50 }));
        const rec = new Recorder(stream);
        await rec.waitFor('error');
        ac.abort();
        await sleep(150);
        assert.equal(server.requests.length, 1);
        assert.equal(rec.count('close'), 1);
      },
    );
  });

  it('an already aborted signal closes the stream without connecting', async () => {
    await withServer(
      (_req, res) => sseHead(res),
      async (server) => {
        const stream = createEventStream(server.url, { signal: AbortSignal.abort() });
        const rec = new Recorder(stream); // registered after creation, still sees close
        await rec.waitFor('close');
        assert.equal(stream.readyState, 'closed');
        assert.deepEqual(rec.types, ['close']);
        assert.equal(server.requests.length, 0);
      },
    );
  });
});

describe('createEventStream: argument validation', () => {
  it('rejects invalid URLs and protocols', () => {
    assert.throws(() => createEventStream('not a url'), TypeError);
    assert.throws(() => createEventStream('/relative/path'), TypeError);
    assert.throws(() => createEventStream('ftp://example.com/'), TypeError);
  });

  it('rejects invalid retryMs', () => {
    for (const retryMs of [-1, Number.NaN, Number.POSITIVE_INFINITY, '100' as unknown as number]) {
      assert.throws(() => createEventStream('http://127.0.0.1:1/', { retryMs }), TypeError);
    }
  });

  it('rejects a non-AbortSignal signal', () => {
    assert.throws(
      () => createEventStream('http://127.0.0.1:1/', { signal: {} as AbortSignal }),
      TypeError,
    );
  });

  it('exports the default retry delay', () => {
    assert.equal(DEFAULT_RETRY_MS, 3000);
  });
});

describe('createEventStream: listener exceptions', () => {
  it('a throwing listener does not break the stream; the error is reported as uncaught', async () => {
    // Run in a child process so the uncaught exception does not fail the test runner.
    await withServer(
      (_req, res) => {
        sseHead(res);
        res.write('data: 1\n\ndata: 2\n\n');
      },
      async (server) => {
        const indexUrl = new URL('../src/index.js', import.meta.url).href;
        const script = `
          import { createEventStream } from ${JSON.stringify(indexUrl)};
          const uncaught = [];
          process.on('uncaughtException', (e) => uncaught.push(e.message));
          const s = createEventStream(${JSON.stringify(server.url)});
          const got = [];
          s.on('message', () => { throw new Error('boom'); });
          s.on('message', (ev) => {
            got.push(ev.data);
            if (got.length === 2) {
              s.close();
              setTimeout(() => { console.log(JSON.stringify({ got, uncaught })); }, 20);
            }
          });
        `;
        const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
          cwd: fileURLToPath(new URL('.', import.meta.url)),
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d: Buffer) => (stdout += d));
        child.stderr.on('data', (d: Buffer) => (stderr += d));
        const code = await withTimeout(
          new Promise<number | null>((resolve) => child.on('close', resolve)),
          10_000,
          'child process',
        );
        assert.equal(code, 0, stderr);
        assert.deepEqual(JSON.parse(stdout), { got: ['1', '2'], uncaught: ['boom', 'boom'] });
      },
    );
  });
});
