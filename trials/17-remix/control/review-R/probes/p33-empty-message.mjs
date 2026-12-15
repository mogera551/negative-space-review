// p33: README「Empty multipart messages yield no parts.」を、各 API で確かめる
import { parseMultipart, parseMultipartStream, MultipartParser } from 'remix/multipart-parser'
import { parseMultipartStream as parseFuture } from 'remix/multipart-parser/future'
const B = 'B'
const run = async (label, f) => { try { let n = await f(); console.log(`${label}: OK parts=${n}`) } catch (e) { console.log(`${label}: ${e.constructor.name}: ${e.message}`) } }
const empty = () => new ReadableStream({ start(c) { c.close() } })
await run('parseMultipart(空の Uint8Array)', () => [...parseMultipart(new Uint8Array(), { boundary: B })].length)
await run('parseMultipart([](塊なし))', () => [...parseMultipart([], { boundary: B })].length)
await run('parseMultipartStream(空のストリーム)', async () => { let n = 0; for await (let _ of parseMultipartStream(empty(), { boundary: B })) n++; return n })
await run('future parseMultipartStream(空のストリーム)', async () => { let n = 0; for await (let _ of parseFuture(empty(), { boundary: B })) n++; return n })
await run('MultipartParser: write なしで finish()', () => { new MultipartParser(B).finish(); return 0 })
await run('parseMultipart("--B--\\r\\n")(パートのない閉じ区切りだけ)', () => [...parseMultipart(new TextEncoder().encode('--B--\r\n'), { boundary: B })].length)
