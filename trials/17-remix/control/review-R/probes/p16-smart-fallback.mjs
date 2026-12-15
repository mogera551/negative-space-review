// p16: form-data-parser README の「Smart fallback ... uses native request.formData() for other form requests」
// と「Usage: Other media types throw FormDataParseError before the request body is read」を突き合わせる
import { parseFormData, FormDataParseError } from 'remix/form-data-parser'

for (let ct of ['text/plain', 'application/json', 'MULTIPART/FORM-DATA; boundary=B', 'Application/X-WWW-Form-Urlencoded', undefined]) {
  let consumed = false
  let body = new ReadableStream({ pull(c) { consumed = true; c.enqueue(new TextEncoder().encode('--B\r\nContent-Disposition: form-data; name="a"\r\n\r\n1\r\n--B--\r\n')); c.close() } }, { highWaterMark: 0 })
  let headers = ct ? { 'content-type': ct } : {}
  let req = new Request('http://x.test/', { method: 'POST', headers, body, duplex: 'half' })
  try {
    let fd = await parseFormData(req)
    console.log(`${ct}: OK ${JSON.stringify([...fd])} bodyRead=${consumed}`)
  } catch (e) {
    console.log(`${ct}: ${e.constructor.name} (${e instanceof FormDataParseError}) ${e.message} bodyRead=${consumed}`)
  }
}
// 参考: native request.formData() が text/plain をどう扱うか
try { console.log('native text/plain:', [...(await new Request('http://x/', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'a=1' }).formData())]) } catch (e) { console.log('native text/plain:', e.constructor.name, e.message) }
