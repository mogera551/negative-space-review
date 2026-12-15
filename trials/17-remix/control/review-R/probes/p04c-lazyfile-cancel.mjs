// p04c: p04b の原因の切り分け。HTTP を通さずに、ストリームを作って cancel() したときにファイル記述子が閉じるか
// A: openLazyFile(...).stream() を作り、すぐ cancel
// B: openLazyFile(...).stream() を作り、1 回 read してから cancel
// C(対照): Readable.toWeb(fs.createReadStream()) を 1 回 read してから cancel
import * as fs from 'node:fs'
import { Readable } from 'node:stream'
import { openLazyFile } from 'remix/fs'
const FILE = '/tmp/p04-big.bin'
if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, Buffer.alloc(1_000_000, 1))
const fds = () => fs.readdirSync('/proc/self/fd').length
const settle = async () => { await new Promise((r) => setTimeout(r, 200)); globalThis.gc?.(); await new Promise((r) => setTimeout(r, 200)) }
for (let [label, mk, readFirst] of [
  ['A lazy: すぐ cancel', () => openLazyFile(FILE).stream(), false],
  ['B lazy: 1 回 read して cancel', () => openLazyFile(FILE).stream(), true],
  ['C 対照 fs.createReadStream: 1 回 read して cancel', () => Readable.toWeb(fs.createReadStream(FILE)), true],
  ['D lazy: 何もしない(作っただけ)', () => openLazyFile(FILE).stream(), null],
]) {
  let before = fds()
  for (let i = 0; i < 100; i++) {
    let s = mk()
    await new Promise((r) => setTimeout(r, 1))
    if (readFirst === null) continue
    let reader = s.getReader()
    if (readFirst) await reader.read()
    await reader.cancel()
  }
  await settle()
  console.log(`${label}: fds before=${before} after=${fds()}`)
}
