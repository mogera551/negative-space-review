// p34: filename* の値が壊れている(不正な % エンコード、未知の文字コード)とき、どの誤りになるか
import { parseFormData, FormDataParseError } from 'remix/form-data-parser'
import { parseMultipart } from 'remix/multipart-parser'
const B = 'B'
const cases = {
  '不正な %(途中で切れた)': "filename*=UTF-8''%E0%A4%A",
  '%FF(UTF-8 として不正)': "filename*=UTF-8''%FF.txt",
  '未知の文字コード': "filename*=X-UNKNOWN''abc.txt",
  'ISO-8859-1': "filename*=ISO-8859-1''%E9t%E9.txt",
  '対照: 正しい': "filename*=UTF-8''%C3%A9t%C3%A9.txt",
}
for (let [label, fn] of Object.entries(cases)) {
  let body = `--${B}\r\nContent-Disposition: form-data; name="f"; ${fn}\r\n\r\nv\r\n--${B}--\r\n`
  let a
  try { for (let p of parseMultipart(new TextEncoder().encode(body), { boundary: B })) a = `filename=${JSON.stringify(p.filename)} isFile=${p.isFile}` } catch (e) { a = `${e.constructor.name}: ${e.message}` }
  let b
  try { let fd = await parseFormData(new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, body })); b = JSON.stringify([...fd].map(([k, v]) => [k, typeof v === 'string' ? v : 'File:' + v.name])) } catch (e) { b = `${e.constructor.name} (FormDataParseError? ${e instanceof FormDataParseError}): ${e.message}` }
  console.log(`${label}\n  part: ${a}\n  parseFormData: ${b}`)
}
