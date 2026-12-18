// リスナーの例外: 致命的エラー時に error リスナーが投げても close は出るか / ハンドラーなしならプロセスはどうなるか
import { startServer, createEventStream, sleep } from './lib.mjs';

const withHandler = process.argv[2] === 'handler';
const uncaught = [];
if (withHandler) process.on('uncaughtException', (e) => uncaught.push(e.message));
process.on('exit', (code) => console.log('exit code', code, 'uncaught', JSON.stringify(uncaught)));

const server = await startServer((_q, res) => res.writeHead(404).end());
const s = createEventStream(server.url);
const log = [];
s.on('error', () => { log.push('error-L1 throws'); throw new Error('from error listener'); });
s.on('error', () => log.push('error-L2'));
s.on('close', () => log.push('close'));
await sleep(150);
console.log('log:', JSON.stringify(log), 'readyState:', s.readyState);
await server.close();
