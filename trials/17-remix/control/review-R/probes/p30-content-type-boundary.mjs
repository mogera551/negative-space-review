// p30: Content-Type の boundary の取り出し方(重複、空、長さ、大文字小文字)
import { getMultipartBoundary, isMultipartRequest, parseMultipartRequest } from 'remix/multipart-parser'
const cts = [
  'multipart/form-data; boundary=A; boundary=B',
  'multipart/form-data; BOUNDARY=A',
  'multipart/form-data; boundary=""',
  'multipart/form-data; boundary="a b"',
  'multipart/form-data; boundary=' + 'x'.repeat(71),
  'multipart/form-data; charset=utf-8, multipart/form-data; boundary=Z',
  'multipart/form-data;boundary=A,text/plain',
]
for (let ct of cts) {
  let req = new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: '--A\r\nContent-Disposition: form-data; name="a"\r\n\r\n1\r\n--A--\r\n' })
  let r
  try { let n = []; for await (let p of parseMultipartRequest(req)) n.push(p.name); r = 'parts=' + n } catch (e) { r = e.constructor.name + ': ' + e.message }
  console.log(`${JSON.stringify(ct).slice(0, 70)} -> boundary=${JSON.stringify(getMultipartBoundary(ct))} | ${r}`)
}
