// X-04: 早い応答で残った接続が globalAgent の maxSockets を埋めると、後のファイルが止まるか
// 使い方: node e-agent.mjs <early|late>   (late は対照: 本文を読み切ってから 403)
import http from 'node:http';
import { createUploadQueueWith, server, log, record, within, bytes } from './lib.mjs';
const mode = process.argv[2] ?? 'early';
http.globalAgent.maxSockets = 2;
let n = 0;
const handler = (req, res) => { n++; if (n <= 2) { res.statusCode = 403; res.end('no'); } else { req.resume(); req.on('end', () => res.end('ok')); } };
const s = mode === 'early' ? await server(handler, { raw: true }) : await server((req, res) => handler(req, res));
const q = createUploadQueueWith({ endpoint: s.endpoint, concurrency: 1, retries: 0 }, { timeoutMs: 500 });
const ev = record(q);
q.add({ name: 'a', data: bytes(4 * 1024 * 1024) });
q.add({ name: 'b', data: bytes(4 * 1024 * 1024) });
q.add({ name: 'c', data: bytes(10) });
const r = await within(q.onIdle(), 4000);
log('X-04', mode, 'maxSockets=2 timeoutMs=500: onIdle after 4s =', r, JSON.stringify(ev.filter((e) => e[0] !== 'progress').map((e) => e[0] + (e[3] ? '/' + e[3] : ''))), 'server requests', n);
process.exit(0);
