// J-40: README の Low-level API の例そのまま。本文のストリームが途中で失敗する
import * as http from 'node:http'
import { createRequest, sendResponse } from 'remix/node-fetch-server'
const mode = process.argv[2]
async function handler(request) {
  if (mode === 'ok') return new Response('fine')
  return new Response(new ReadableStream({ async pull(c) { c.enqueue(new TextEncoder().encode('chunk')); await new Promise(r => setTimeout(r, 20)); c.error(new Error('stream failed midway')) } }))
}
let server = http.createServer(async (req, res) => {
  // Convert Node.js request to Fetch API Request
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
server.listen(0, '127.0.0.1', () => {
  const q = http.get({ port: server.address().port, host: '127.0.0.1', path: '/' }, r => { r.on('data', () => { }); r.on('error', e => console.log('client:', e.code)); r.on('end', () => { console.log('client end'); }) })
  q.on('error', e => console.log('client error', e.code))
  setTimeout(() => { console.log('1s 後も生きている'); process.exit(0) }, 1000)
})
