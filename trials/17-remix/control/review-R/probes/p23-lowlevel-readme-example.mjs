// p23: node-fetch-server README の「Low-level API」の例をほぼそのまま動かし、
// 応答本文のストリームが途中で失敗したときに何が起きるかを見る
// (例の catch は res.writeHead(500) を呼ぶが、その時点でヘッダーは送信済み)
import * as http from 'node:http'
import { createRequest, sendResponse } from 'remix/node-fetch-server'

process.on('exit', (code) => console.log('process exit code', code))
async function handler(request) {
  let n = 0
  return new Response(new ReadableStream({
    pull(c) { if (n++ === 0) c.enqueue(new TextEncoder().encode('first chunk\n')); else c.error(new Error('stream failed mid-way')) },
  }))
}
let server = http.createServer(async (req, res) => {
  let request = createRequest(req, res, { host: process.env.HOST })
  try {
    let startTime = Date.now()
    let response = await handler(request)
    response = new Response(response.body, response)
    let duration = Date.now() - startTime
    response.headers.set('X-Response-Time', `${duration}ms`)
    await sendResponse(res, response)
  } catch (error) {
    console.error('Server error:', error.message)
    res.writeHead(500, { 'Content-Type': 'text/plain' })
    res.end('Internal Server Error')
  }
})
server.listen(0, '127.0.0.1', async () => {
  let port = server.address().port
  try { let r = await fetch(`http://127.0.0.1:${port}/`); console.log('client status', r.status, JSON.stringify(await r.text())) } catch (e) { console.log('client error:', e.message, e.cause?.code ?? '') }
  setTimeout(() => { console.log('server still alive after 500ms'); server.close(); process.exit(0) }, 500)
})
