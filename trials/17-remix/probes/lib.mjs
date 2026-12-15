export const B = 'XBOUND'
export function mp(parts, { boundary = B, epilogue = '', close = true } = {}) {
  let s = ''
  for (let p of parts) s += `--${boundary}\r\n${p.headers.join('\r\n')}\r\n\r\n${p.body}\r\n`
  if (close) s += `--${boundary}--\r\n${epilogue}`
  return s
}
export function req(body, ct = `multipart/form-data; boundary=${B}`, extra = {}) {
  let headers = ct == null ? {} : { 'Content-Type': ct }
  return new Request('http://x/', { method: 'POST', body, headers, duplex: 'half', ...extra })
}
export async function tryit(label, fn) {
  try { let r = await fn(); console.log(label, '=> OK', r) }
  catch (e) { console.log(label, '=> THROW', e?.constructor?.name, e?.name, String(e?.message).slice(0,120), e?.cause ? 'cause=' + e.cause?.constructor?.name + ':' + e.cause?.message : '') }
}
export const fd2obj = (fd) => [...fd].map(([k, v]) => [k, typeof v === 'string' ? v : `File(${v.name},${v.type},${v.size})`])
