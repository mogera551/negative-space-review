// J-11/J-15: 後のパートで誤りが出ると、保存済みのファイルが残る
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { parseFormData } from 'remix/form-data-parser'
import { parseFormData as parseFut } from 'remix/form-data-parser/future'
const B = 'XB'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'j11-'))
const first = `--${B}\r\nContent-Disposition: form-data; name="a"; filename="a.bin"\r\n\r\n${'a'.repeat(100)}\r\n`
const cases = {
  '2 つ目が maxFileSize 超過': first + `--${B}\r\nContent-Disposition: form-data; name="b"; filename="b.bin"\r\n\r\n${'b'.repeat(5000)}\r\n--${B}--\r\n`,
  '本文が途中で切れる': first + `--${B}\r\nContent-Disposition: form-data; name="b"; filename="b.bin"\r\n\r\nbbb`,
  '閉じ区切りが壊れている': first + `--${B}-X\r\n`,
}
for (const [impl, parse] of [['stable', parseFormData], ['future', parseFut]]) {
  for (const [label, body] of Object.entries(cases)) {
    let calls = []
    const handler = async (u) => { calls.push(u.fieldName); const p = path.join(dir, crypto.randomUUID()); fs.writeFileSync(p, new Uint8Array(await u.arrayBuffer())); return p }
    const before = fs.readdirSync(dir).length
    let result
    try { await parse(new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body }), { maxFileSize: 1000 }, handler); result = 'resolved' } catch (e) { result = `throw ${e.constructor.name}; error に保存先の情報: ${JSON.stringify(Object.keys(e))}` }
    console.log(`J11/15 ${impl} ${label}: ${result} | uploadHandler 呼び出し ${JSON.stringify(calls)} | 残ったファイル ${fs.readdirSync(dir).length - before}`)
  }
}
fs.rmSync(dir, { recursive: true })
