// p21: 同じ multipart のメッセージを、ランダムな位置で塊に分けて渡したとき、
// 一括で渡したときと同じパート(ヘッダー、中身)が出るかを比べる(安定版と future 版)
// 中身には境界の一部("\r\n--", "\r\n--BOUN" など)をわざと混ぜる
import { parseMultipartStream } from 'remix/multipart-parser'
import { parseMultipartStream as parseFuture } from 'remix/multipart-parser/future'

const B = 'BOUNDARYxyz'
const enc = new TextEncoder()
let seed = Number(process.argv[2] ?? 1)
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
const pieces = ['\r', '\n', '\r\n', '-', '--', '\r\n-', '\r\n--', `\r\n--${B.slice(0, 4)}`, `\r\n--${B.slice(0, B.length - 1)}`, 'a', 'bc', ' ', '\t', B]
function randContent() {
  let s = ''
  let n = Math.floor(rnd() * 12)
  for (let i = 0; i < n; i++) s += pieces[Math.floor(rnd() * pieces.length)]
  // 完全な区切りを作らないようにする
  return s.includes(`\r\n--${B}`) ? s.replaceAll(`\r\n--${B}`, 'X') : s
}
function message() {
  let parts = []
  let n = 1 + Math.floor(rnd() * 4)
  let out = rnd() < 0.3 ? 'preamble\r\n' : ''
  out += `--${B}`
  for (let i = 0; i < n; i++) {
    let content = randContent()
    if (content.endsWith('\r') ) content += 'z' // 末尾の CR は区切りの CRLF とつながるので避ける
    parts.push({ name: `p${i}`, content })
    out += `${rnd() < 0.2 ? ' \t' : ''}\r\nContent-Disposition: form-data; name="p${i}"\r\n\r\n${content}\r\n--${B}`
  }
  out += '--\r\n'
  return { bytes: enc.encode(out), parts }
}
function chunked(bytes) {
  let chunks = [], i = 0
  while (i < bytes.length) { let n = 1 + Math.floor(rnd() * 8); chunks.push(bytes.slice(i, i + n)); i += n }
  return new ReadableStream({ pull(c) { if (chunks.length) c.enqueue(chunks.shift()); else c.close() } })
}
const whole = (bytes) => new ReadableStream({ start(c) { c.enqueue(bytes); c.close() } })
async function collect(fn, stream, future) {
  let out = []
  try {
    for await (let p of fn(stream, { boundary: B })) out.push({ name: p.name, content: future ? await p.text() : p.text })
  } catch (e) { out.push({ error: e.message }) }
  return JSON.stringify(out)
}
let failures = 0
const N = Number(process.argv[3] ?? 3000)
for (let t = 0; t < N; t++) {
  let { bytes, parts } = message()
  let expected = JSON.stringify(parts)
  for (let [label, fn, fut] of [['stable', parseMultipartStream, false], ['future', parseFuture, true]]) {
    let a = await collect(fn, whole(bytes), fut)
    let b = await collect(fn, chunked(bytes), fut)
    if (a !== expected || b !== expected) {
      if (failures++ < 5) console.log(`MISMATCH ${label} msg=${JSON.stringify(new TextDecoder().decode(bytes))}\n expected=${expected}\n whole   =${a}\n chunked =${b}`)
    }
  }
}
console.log(`trials=${N} mismatches=${failures}`)
