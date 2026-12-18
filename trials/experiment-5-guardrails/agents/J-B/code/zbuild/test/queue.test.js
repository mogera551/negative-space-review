import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createUploadQueue, UploadCancelledError, UploadHttpError, UploadTimeoutError, } from '../src/index.js';
import { createUploadQueueWith, buildUrl, defaultRetryDelay } from '../src/queue.js';
import { httpPut, CHUNK_SIZE } from '../src/transport.js';
import { startServer, gate, sleep, waitFor, bytes } from './helpers.js';
function record(queue) {
    const events = [];
    queue.on('progress', (e) => events.push({ type: 'progress', ...e }));
    queue.on('done', (e) => events.push({ type: 'done', ...e }));
    queue.on('failed', (e) => events.push({ type: 'failed', ...e }));
    return events;
}
function terminal(events, id) {
    return events.filter((e) => e.id === id && e.type !== 'progress');
}
let servers = [];
async function server(...args) {
    const s = await startServer(...args);
    servers.push(s);
    return s;
}
afterEach(async () => {
    await Promise.all(servers.map((s) => s.close()));
    servers = [];
});
/** テストで再送待ちを短くする。 */
const fast = { retryDelay: () => 0 };
describe('基本の送信', () => {
    it('PUT {endpoint}/{name} で data を本文に載せて送り、done を出す', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        const data = bytes(1000);
        const id = queue.add({ name: 'hello.txt', data });
        assert.equal(typeof id, 'string');
        await queue.onIdle();
        assert.equal(s.requests.length, 1);
        const req = s.requests[0];
        assert.equal(req.method, 'PUT');
        assert.equal(req.url, '/upload/hello.txt');
        assert.equal(req.headers['content-length'], '1000');
        assert.equal(req.headers['content-type'], 'application/octet-stream');
        assert.deepEqual(new Uint8Array(req.body), data);
        assert.deepEqual(terminal(events, id), [{ type: 'done', id }]);
    });
    it('複数ファイルに別々の id を振り、すべて送る', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        const ids = ['a', 'b', 'c', 'd', 'e'].map((name, i) => queue.add({ name, data: bytes(10, i) }));
        assert.equal(new Set(ids).size, 5);
        await queue.onIdle();
        assert.deepEqual(s.requests.map((r) => r.url).sort(), ['a', 'b', 'c', 'd', 'e'].map((n) => `/upload/${n}`));
        for (const id of ids)
            assert.deepEqual(terminal(events, id), [{ type: 'done', id }]);
    });
    it('同じ名前でも別のファイルとして送る', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const a = queue.add({ name: 'same', data: bytes(1) });
        const b = queue.add({ name: 'same', data: bytes(2) });
        assert.notEqual(a, b);
        await queue.onIdle();
        assert.equal(s.requests.length, 2);
    });
    it('空のデータも送れる(Content-Length: 0)', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        const id = queue.add({ name: 'empty', data: new Uint8Array(0) });
        await queue.onIdle();
        assert.equal(s.requests[0].headers['content-length'], '0');
        assert.equal(s.requests[0].body.length, 0);
        assert.deepEqual(events, [
            { type: 'progress', id, sent: 0, total: 0 },
            { type: 'done', id },
        ]);
    });
    it('Buffer(Uint8Array の派生)や一部を切り出した Uint8Array も正しく送る', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const whole = bytes(100);
        queue.add({ name: 'buf', data: Buffer.from('hello') });
        queue.add({ name: 'view', data: whole.subarray(10, 20) });
        await queue.onIdle();
        const byUrl = new Map(s.requests.map((r) => [r.url, r.body]));
        assert.equal(byUrl.get('/upload/buf').toString(), 'hello');
        assert.deepEqual(new Uint8Array(byUrl.get('/upload/view')), whole.subarray(10, 20));
    });
    it('名前は encodeURIComponent で 1 区切りとして符号化する', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint + '/' });
        queue.add({ name: 'dir/a b?#.txt', data: bytes(1) });
        queue.add({ name: '日本語.txt', data: bytes(1) });
        await queue.onIdle();
        assert.deepEqual(s.requests.map((r) => r.url).sort(), [
            '/upload/%E6%97%A5%E6%9C%AC%E8%AA%9E.txt',
            '/upload/dir%2Fa%20b%3F%23.txt',
        ]);
    });
});
describe('buildUrl', () => {
    it('末尾の / をまとめ、クエリは残し、# 以降は捨てる', () => {
        assert.equal(buildUrl(new URL('http://h/up'), 'x').href, 'http://h/up/x');
        assert.equal(buildUrl(new URL('http://h/up///'), 'x').href, 'http://h/up/x');
        assert.equal(buildUrl(new URL('http://h'), 'x').href, 'http://h/x');
        assert.equal(buildUrl(new URL('https://h/up?token=1#frag'), 'x').href, 'https://h/up/x?token=1');
    });
});
describe('同時送信数', () => {
    async function measure(concurrency, files) {
        const g = gate();
        const s = await server(async (_req, res) => {
            await g.wait();
            res.end();
        });
        const queue = createUploadQueue(concurrency === undefined ? { endpoint: s.endpoint } : { endpoint: s.endpoint, concurrency });
        for (let i = 0; i < files; i++)
            queue.add({ name: `f${i}`, data: bytes(100, i) });
        const expected = Math.min(concurrency ?? 2, files);
        await waitFor(() => s.started() === expected);
        await sleep(100);
        assert.equal(s.started(), expected, '上限を超えて送り始めていない');
        g.open();
        await queue.onIdle();
        assert.equal(s.requests.length, files);
        return s.maxInFlight();
    }
    it('既定は 2 本まで', async () => {
        assert.equal(await measure(undefined, 6), 2);
    });
    it('concurrency: 1 なら 1 本ずつ、追加した順に送る', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
        for (let i = 0; i < 5; i++)
            queue.add({ name: `f${i}`, data: bytes(10) });
        await queue.onIdle();
        assert.equal(s.maxInFlight(), 1);
        assert.deepEqual(s.requests.map((r) => r.url), [0, 1, 2, 3, 4].map((i) => `/upload/f${i}`));
    });
    it('concurrency: 3 なら 3 本まで', async () => {
        assert.equal(await measure(3, 7), 3);
    });
    it('1 本終わるごとに次を始める', async () => {
        const gates = [gate(), gate(), gate()];
        let n = 0;
        const s = await server(async (_req, res) => {
            await gates[n++].wait();
            res.end();
        });
        const queue = createUploadQueue({ endpoint: s.endpoint, concurrency: 2 });
        for (let i = 0; i < 3; i++)
            queue.add({ name: `f${i}`, data: bytes(10) });
        await waitFor(() => s.started() === 2);
        gates[0].open();
        await waitFor(() => s.started() === 3);
        gates[1].open();
        gates[2].open();
        await queue.onIdle();
    });
});
describe('進み具合(progress)', () => {
    it('sent: 0 から始まり、増え続けて total で終わる。done はその後', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        const total = CHUNK_SIZE * 16 + 123;
        const id = queue.add({ name: 'big', data: bytes(total) });
        await queue.onIdle();
        const mine = events.filter((e) => e.id === id);
        const progress = mine.filter((e) => e.type === 'progress');
        assert.ok(progress.length >= 2);
        assert.equal(progress[0].sent, 0);
        assert.equal(progress.at(-1).sent, total);
        for (const p of progress)
            assert.equal(p.total, total);
        for (let i = 1; i < progress.length; i++) {
            assert.ok(progress[i].sent >= progress[i - 1].sent, 'sent は減らない');
        }
        assert.equal(mine.at(-1).type, 'done');
        assert.equal(s.requests[0].body.length, total);
    });
    it('add() が id を返す前にはイベントを出さない', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        queue.add({ name: 'x', data: bytes(10) });
        assert.equal(events.length, 0);
        await queue.onIdle();
        assert.ok(events.length > 0);
    });
    it('送り直すと sent: 0 からやり直す', async () => {
        let calls = 0;
        const s = await server((_req, res) => {
            res.statusCode = calls++ === 0 ? 500 : 200;
            res.end();
        });
        const queue = createUploadQueueWith({ endpoint: s.endpoint }, fast);
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(10) });
        await queue.onIdle();
        const sents = events.filter((e) => e.type === 'progress').map((e) => e.sent);
        assert.deepEqual(sents, [0, 10, 0, 10]);
        assert.deepEqual(terminal(events, id), [{ type: 'done', id }]);
    });
});
describe('送り直し(retries)', () => {
    it('5xx は送り直し、成功すれば done', async () => {
        let calls = 0;
        const s = await server((_req, res) => {
            res.statusCode = calls++ < 2 ? 503 : 201;
            res.end();
        });
        const queue = createUploadQueueWith({ endpoint: s.endpoint }, fast);
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(10) });
        await queue.onIdle();
        assert.equal(s.requests.length, 3);
        assert.deepEqual(terminal(events, id), [{ type: 'done', id }]);
        for (const r of s.requests)
            assert.equal(r.body.length, 10);
    });
    it('既定では 3 回まで送り直し(計 4 回)、だめなら最後のエラーで failed', async () => {
        const s = await server((_req, res) => {
            res.statusCode = 500;
            res.end();
        });
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(10) });
        const t0 = Date.now();
        await queue.onIdle();
        const elapsed = Date.now() - t0;
        assert.equal(s.requests.length, 4);
        const t = terminal(events, id);
        assert.equal(t.length, 1);
        assert.equal(t[0].type, 'failed');
        const error = t[0].error;
        assert.ok(error instanceof UploadHttpError);
        assert.equal(error.status, 500);
        // 既定の待ち時間 100 + 200 + 400 ms
        assert.ok(elapsed >= 650, `elapsed=${elapsed}`);
    });
    it('retries の回数どおりに送り直す(0 と 5)', async () => {
        for (const retries of [0, 5]) {
            const s = await server((_req, res) => {
                res.statusCode = 502;
                res.end();
            });
            const queue = createUploadQueueWith({ endpoint: s.endpoint, retries }, fast);
            const events = record(queue);
            queue.add({ name: 'x', data: bytes(1) });
            await queue.onIdle();
            assert.equal(s.requests.length, retries + 1);
            assert.equal(events.filter((e) => e.type === 'failed').length, 1);
        }
    });
    it('408 と 429 は送り直す', async () => {
        for (const status of [408, 429]) {
            let calls = 0;
            const s = await server((_req, res) => {
                res.statusCode = calls++ === 0 ? status : 200;
                res.end();
            });
            const queue = createUploadQueueWith({ endpoint: s.endpoint }, fast);
            const events = record(queue);
            queue.add({ name: 'x', data: bytes(1) });
            await queue.onIdle();
            assert.equal(s.requests.length, 2, `status ${status}`);
            assert.equal(events.filter((e) => e.type === 'done').length, 1);
        }
    });
    it('それ以外の 4xx は送り直さずに failed', async () => {
        const s = await server((_req, res) => {
            res.statusCode = 403;
            res.end('forbidden');
        });
        const queue = createUploadQueueWith({ endpoint: s.endpoint }, fast);
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(1) });
        await queue.onIdle();
        assert.equal(s.requests.length, 1);
        const [f] = terminal(events, id);
        assert.equal(f.type, 'failed');
        assert.equal(f.error.status, 403);
    });
    it('接続が切れたら送り直す', async () => {
        let calls = 0;
        const s = await server((_req, res, raw) => {
            if (calls++ === 0) {
                raw.socket.destroy();
            }
            else {
                res.end();
            }
        });
        const queue = createUploadQueueWith({ endpoint: s.endpoint }, fast);
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(10) });
        await queue.onIdle();
        assert.equal(s.requests.length, 2);
        assert.deepEqual(terminal(events, id), [{ type: 'done', id }]);
    });
    it('つながらない送信先は送り直したうえで failed', async () => {
        const s = await startServer();
        const endpoint = s.endpoint;
        await s.close();
        let attempts = 0;
        const counting = (...args) => {
            attempts++;
            return httpPut(...args);
        };
        const queue = createUploadQueueWith({ endpoint, retries: 2 }, { ...fast, transport: counting });
        const events = record(queue);
        queue.add({ name: 'x', data: bytes(1) });
        await queue.onIdle();
        assert.equal(attempts, 3);
        const failed = events.find((e) => e.type === 'failed');
        assert.equal(failed.error.code, 'ECONNREFUSED');
    });
    it('応答が来ないまま無通信が続いたらタイムアウトとして送り直す', async () => {
        const s = await server(() => {
            /* 応答しない */
        });
        const queue = createUploadQueueWith({ endpoint: s.endpoint, retries: 1 }, { ...fast, timeoutMs: 100 });
        const events = record(queue);
        queue.add({ name: 'x', data: bytes(1) });
        await queue.onIdle();
        assert.equal(s.requests.length, 2);
        const failed = events.find((e) => e.type === 'failed');
        assert.ok(failed.error instanceof UploadTimeoutError);
    });
    it('再送までの待ち時間は 100ms から倍々、上限 5 秒', () => {
        assert.deepEqual([1, 2, 3, 4, 10].map(defaultRetryDelay), [100, 200, 400, 800, 5000]);
    });
});
describe('pause / resume', () => {
    it('pause 中は新しい送信を始めず、resume で再開する', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        queue.pause();
        for (let i = 0; i < 3; i++)
            queue.add({ name: `f${i}`, data: bytes(10) });
        await sleep(100);
        assert.equal(s.started(), 0);
        queue.resume();
        await queue.onIdle();
        assert.equal(s.requests.length, 3);
    });
    it('送信中のものは pause しても最後まで送るが、次は始めない', async () => {
        const g = gate();
        const s = await server(async (_req, res) => {
            await g.wait();
            res.end();
        });
        const queue = createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
        const events = record(queue);
        const first = queue.add({ name: 'f0', data: bytes(10) });
        queue.add({ name: 'f1', data: bytes(10) });
        queue.add({ name: 'f2', data: bytes(10) });
        await waitFor(() => s.started() === 1);
        queue.pause();
        g.open();
        await waitFor(() => events.some((e) => e.type === 'done' && e.id === first));
        await sleep(100);
        assert.equal(s.started(), 1);
        queue.resume();
        await queue.onIdle();
        assert.equal(s.requests.length, 3);
    });
    it('再送も pause 中は始めない', async () => {
        let calls = 0;
        const s = await server((_req, res) => {
            res.statusCode = calls++ === 0 ? 500 : 200;
            res.end();
        });
        const queue = createUploadQueueWith({ endpoint: s.endpoint }, { retryDelay: () => 30 });
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(10) });
        await waitFor(() => s.requests.length === 1);
        queue.pause();
        await sleep(150);
        assert.equal(s.started(), 1);
        queue.resume();
        await queue.onIdle();
        assert.equal(s.requests.length, 2);
        assert.deepEqual(terminal(events, id), [{ type: 'done', id }]);
    });
    it('pause / resume を何度呼んでも問題ない', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        queue.resume();
        queue.pause();
        queue.pause();
        queue.add({ name: 'x', data: bytes(1) });
        queue.resume();
        queue.resume();
        await queue.onIdle();
        assert.equal(s.requests.length, 1);
    });
});
describe('cancel', () => {
    it('待っているファイルを取り消すと送らず、AbortError で failed', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        queue.pause();
        const keep = queue.add({ name: 'keep', data: bytes(1) });
        const drop = queue.add({ name: 'drop', data: bytes(1) });
        assert.equal(queue.cancel(drop), true);
        queue.resume();
        await queue.onIdle();
        assert.deepEqual(s.requests.map((r) => r.url), ['/upload/keep']);
        assert.deepEqual(terminal(events, keep), [{ type: 'done', id: keep }]);
        const t = terminal(events, drop);
        assert.equal(t.length, 1);
        const error = t[0].error;
        assert.ok(error instanceof UploadCancelledError);
        assert.equal(error.name, 'AbortError');
        assert.equal(events.filter((e) => e.id === drop && e.type === 'progress').length, 0);
    });
    it('送信中のファイルを取り消すと接続を切り、done は出さない', async () => {
        const s = await server(() => {
            /* 応答しない */
        });
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(10) });
        await waitFor(() => s.requests.length === 1);
        assert.equal(s.inFlight(), 1);
        assert.equal(queue.cancel(id), true);
        await queue.onIdle();
        await waitFor(() => s.inFlight() === 0);
        await sleep(50);
        const t = terminal(events, id);
        assert.equal(t.length, 1);
        assert.equal(t[0].type, 'failed');
        assert.ok(t[0].error instanceof UploadCancelledError);
        assert.equal(s.requests.length, 1, '送り直さない');
    });
    it('本文の送信途中でも取り消せる(相手が読まず止まっている場合)', async () => {
        const raw = http.createServer((req) => {
            req.pause(); // 本文を読まない
        });
        await new Promise((r) => raw.listen(0, '127.0.0.1', r));
        try {
            const { port } = raw.address();
            const queue = createUploadQueue({ endpoint: `http://127.0.0.1:${port}/u` });
            const events = record(queue);
            const total = 32 * 1024 * 1024;
            const id = queue.add({ name: 'big', data: new Uint8Array(total) });
            await waitFor(() => events.some((e) => e.type === 'progress' && e.sent > 0));
            await sleep(100);
            const progress = events.filter((e) => e.type === 'progress');
            assert.ok(progress.at(-1).sent < total, '相手が読まないので途中で止まっている');
            assert.equal(queue.cancel(id), true);
            await queue.onIdle();
            const t = terminal(events, id);
            assert.equal(t.length, 1);
            assert.ok(t[0].error instanceof UploadCancelledError);
        }
        finally {
            raw.closeAllConnections();
            await new Promise((r) => raw.close(() => r()));
        }
    });
    it('送信中を取り消すと、空いた枠で次のファイルを始める', async () => {
        let calls = 0;
        const s = await server((_req, res) => {
            if (calls++ > 0)
                res.end();
        });
        const queue = createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
        const events = record(queue);
        const a = queue.add({ name: 'a', data: bytes(1) });
        const b = queue.add({ name: 'b', data: bytes(1) });
        await waitFor(() => s.requests.length === 1);
        queue.cancel(a);
        await queue.onIdle();
        assert.deepEqual(terminal(events, b), [{ type: 'done', id: b }]);
    });
    it('再送待ちのファイルを取り消すと、もう送らない', async () => {
        const s = await server((_req, res) => {
            res.statusCode = 500;
            res.end();
        });
        const queue = createUploadQueueWith({ endpoint: s.endpoint }, { retryDelay: () => 200 });
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(1) });
        await waitFor(() => s.requests.length === 1);
        await sleep(30);
        assert.equal(queue.cancel(id), true);
        await queue.onIdle();
        await sleep(300);
        assert.equal(s.requests.length, 1);
        const t = terminal(events, id);
        assert.equal(t.length, 1);
        assert.ok(t[0].error instanceof UploadCancelledError);
    });
    it('知らない id や終わった id では何もせず false', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        const events = record(queue);
        const id = queue.add({ name: 'x', data: bytes(1) });
        await queue.onIdle();
        const before = events.length;
        assert.equal(queue.cancel(id), false);
        assert.equal(queue.cancel(id), false);
        assert.equal(queue.cancel('no-such-id'), false);
        assert.equal(events.length, before);
    });
    it('progress リスナーの中で取り消しても壊れない', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint, concurrency: 1 });
        const events = record(queue);
        const a = queue.add({ name: 'a', data: bytes(10) });
        const b = queue.add({ name: 'b', data: bytes(10) });
        queue.on('progress', (e) => {
            if (e.id === a)
                queue.cancel(a);
        });
        await queue.onIdle();
        assert.deepEqual(s.requests.map((r) => r.url), ['/upload/b']);
        assert.equal(terminal(events, a).length, 1);
        assert.deepEqual(terminal(events, b), [{ type: 'done', id: b }]);
    });
});
describe('onIdle', () => {
    it('何もなければすぐ解決する', async () => {
        const queue = createUploadQueue({ endpoint: 'http://127.0.0.1:9/' });
        await queue.onIdle();
    });
    it('pause 中で待ちが残っていれば解決しない', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        queue.pause();
        queue.add({ name: 'x', data: bytes(1) });
        let resolved = false;
        const p = queue.onIdle().then(() => {
            resolved = true;
        });
        await sleep(100);
        assert.equal(resolved, false);
        queue.resume();
        await p;
        assert.equal(resolved, true);
    });
    it('送信中のものが終わるまで解決しない', async () => {
        const g = gate();
        const s = await server(async (_req, res) => {
            await g.wait();
            res.end();
        });
        const queue = createUploadQueue({ endpoint: s.endpoint });
        queue.add({ name: 'x', data: bytes(1) });
        let resolved = false;
        const p = queue.onIdle().then(() => {
            resolved = true;
        });
        await waitFor(() => s.requests.length === 1);
        await sleep(50);
        assert.equal(resolved, false);
        g.open();
        await p;
    });
    it('失敗や取り消しで終わっても解決する', async () => {
        const s = await server((_req, res) => {
            res.statusCode = 400;
            res.end();
        });
        const queue = createUploadQueue({ endpoint: s.endpoint });
        queue.add({ name: 'x', data: bytes(1) });
        const c = queue.add({ name: 'y', data: bytes(1) });
        queue.cancel(c);
        await queue.onIdle();
    });
    it('done リスナーで追加したファイルも待つ', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        let added = false;
        queue.on('done', () => {
            if (!added) {
                added = true;
                queue.add({ name: 'second', data: bytes(1) });
            }
        });
        queue.add({ name: 'first', data: bytes(1) });
        await queue.onIdle();
        assert.equal(s.requests.length, 2);
    });
    it('解決したあとも続けて使える', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        queue.add({ name: 'a', data: bytes(1) });
        await queue.onIdle();
        queue.add({ name: 'b', data: bytes(1) });
        await queue.onIdle();
        assert.equal(s.requests.length, 2);
    });
    it('複数の onIdle() がそろって解決する', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        queue.add({ name: 'a', data: bytes(1) });
        await Promise.all([queue.onIdle(), queue.onIdle(), queue.onIdle()]);
    });
});
describe('イベントの登録', () => {
    it('on は queue を返し、off で外せる', async () => {
        const s = await server();
        const queue = createUploadQueue({ endpoint: s.endpoint });
        let count = 0;
        const listener = () => {
            count++;
        };
        assert.equal(queue.on('done', listener), queue);
        queue.add({ name: 'a', data: bytes(1) });
        await queue.onIdle();
        assert.equal(queue.off('done', listener), queue);
        queue.add({ name: 'b', data: bytes(1) });
        await queue.onIdle();
        assert.equal(count, 1);
    });
    it('知らないイベント名は TypeError', () => {
        const queue = createUploadQueue({ endpoint: 'http://localhost/' });
        assert.throws(() => queue.on('finish', () => { }), TypeError);
    });
});
describe('引数の検査', () => {
    it('options の誤りは作成時に例外', () => {
        const bad = [
            undefined,
            {},
            { endpoint: 123 },
            { endpoint: 'not a url' },
            { endpoint: 'ftp://example.com/' },
            { endpoint: 'http://h/', concurrency: 0 },
            { endpoint: 'http://h/', concurrency: 1.5 },
            { endpoint: 'http://h/', concurrency: Number.NaN },
            { endpoint: 'http://h/', retries: -1 },
            { endpoint: 'http://h/', retries: 0.5 },
        ];
        for (const options of bad) {
            assert.throws(() => createUploadQueue(options), (e) => e instanceof TypeError || e instanceof RangeError, JSON.stringify(options));
        }
    });
    it('add の誤りは例外で、待ち行列には入らない', async () => {
        const queue = createUploadQueue({ endpoint: 'http://127.0.0.1:9/' });
        const bad = [
            undefined,
            { name: '', data: new Uint8Array(1) },
            { name: 1, data: new Uint8Array(1) },
            { name: '.', data: new Uint8Array(1) },
            { name: '..', data: new Uint8Array(1) },
            { name: 'x', data: 'string' },
            { name: 'x', data: new ArrayBuffer(1) },
            { name: 'x', data: [1, 2] },
        ];
        for (const file of bad) {
            assert.throws(() => queue.add(file), TypeError, JSON.stringify(file));
        }
        await queue.onIdle();
    });
});
