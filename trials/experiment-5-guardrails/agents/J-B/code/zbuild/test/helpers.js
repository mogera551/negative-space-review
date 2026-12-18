import http from 'node:http';
/** 既定では本文を読み切って 200 を返すサーバーを立てる。 */
export async function startServer(handler, path = '/upload') {
    const requests = [];
    let inFlight = 0;
    let maxInFlight = 0;
    let started = 0;
    const server = http.createServer((raw, res) => {
        started += 1;
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        let counted = true;
        const done = () => {
            if (counted) {
                counted = false;
                inFlight -= 1;
            }
        };
        // 応答を返し終えたとき、または接続が切れたときに出る。
        res.on('close', done);
        const chunks = [];
        raw.on('data', (c) => chunks.push(c));
        raw.on('error', () => { });
        raw.on('end', () => {
            const rec = {
                method: raw.method ?? '',
                url: raw.url ?? '',
                headers: raw.headers,
                body: Buffer.concat(chunks),
            };
            requests.push(rec);
            if (handler) {
                Promise.resolve(handler(rec, res, raw)).catch((err) => {
                    res.statusCode = 599;
                    res.end(String(err));
                });
            }
            else {
                res.statusCode = 200;
                res.end('ok');
            }
        });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    return {
        endpoint: `http://127.0.0.1:${port}${path}`,
        requests,
        inFlight: () => inFlight,
        maxInFlight: () => maxInFlight,
        started: () => started,
        close: () => new Promise((resolve) => {
            server.closeAllConnections();
            server.close(() => resolve());
        }),
    };
}
/** open() されるまで wait() が止まる門。 */
export function gate() {
    let open;
    const promise = new Promise((resolve) => {
        open = resolve;
    });
    return { wait: () => promise, open };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** 条件が満たされるまで待つ(上限 timeoutMs)。 */
export async function waitFor(cond, timeoutMs = 3000) {
    const start = Date.now();
    while (!cond()) {
        if (Date.now() - start > timeoutMs)
            throw new Error('waitFor: timed out');
        await sleep(5);
    }
}
export function bytes(n, seed = 1) {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++)
        out[i] = (i * 31 + seed) & 0xff;
    return out;
}
