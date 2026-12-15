// J-23/J-44: text/plain と application/json は本文を読まずに FormDataParseError(native へ任せない)
import { parseFormData } from 'remix/form-data-parser'
for (const ct of ['text/plain', 'application/json']) {
  const r = new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: 'a=b' })
  try { await parseFormData(r); console.log(ct, 'parsed') } catch (e) { console.log('J23/44', ct, '=> throw', e.constructor.name, e.message, '| bodyUsed', r.bodyUsed) }
  try { const fd = await new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: 'a=b' }).formData(); console.log('   native formData():', [...fd]) } catch (e) { console.log('   native formData() =>', e.constructor.name, e.message) }
}
