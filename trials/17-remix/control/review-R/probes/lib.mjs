export function multipartBody(boundary, parts, { close = true } = {}) {
  let out = ''
  for (let p of parts) {
    out += `--${boundary}\r\n${p.headers}\r\n\r\n${p.body}\r\n`
  }
  if (close) out += `--${boundary}--\r\n`
  return out
}
export function mpRequest(body, boundary = 'BOUNDARY', extraInit = {}) {
  return new Request('http://x.test/', {
    method: 'POST',
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    body,
    ...extraInit,
  })
}
