// p42: README「parseMultipartRequest automatically validates the request is multipart/form-data」を確かめる
import { parseMultipartRequest } from 'remix/multipart-parser'
import { parseFormData } from 'remix/form-data-parser'
for (let ct of ['multipart/form-data; boundary=B', 'multipart/mixed; boundary=B', 'multipart/x-anything; boundary=B']) {
  const mk = () => new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: '--B\r\nContent-Disposition: form-data; name="a"\r\n\r\n1\r\n--B--\r\n' })
  let names = []; try { for await (let p of parseMultipartRequest(mk())) names.push(p.name) } catch (e) { names = e.message }
  let fd; try { fd = JSON.stringify([...(await parseFormData(mk()))]) } catch (e) { fd = e.message }
  console.log(`${ct}: parseMultipartRequest=${JSON.stringify(names)} parseFormData=${fd}`)
}
