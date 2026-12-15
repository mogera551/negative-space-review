// static files を既定の書き方で配り、途中で切断した回数と開いた記述子の数を比べる
import { createRouter } from 'remix/router'
import { staticFiles } from 'remix/middleware/static'
import { createRequestListener } from 'remix/node-fetch-server'
import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs'
const useStatic = process.argv[2] !== 'control'
const router = createRouter({ middleware: useStatic ? [staticFiles(new URL('./pub', import.meta.url).pathname)] : [] })
router.get('/big.bin', () => new Response(fs.readFileSync('./pub/big.bin')))
const server = http.createServer(createRequestListener(router.fetch))
await new Promise(r => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const fdCount = () => fs.readdirSync('/proc/self/fd').filter(f => { try { return fs.readlinkSync('/proc/self/fd/' + f).endsWith('big.bin') } catch { return false } }).length
function hit() { return new Promise(res => { const s = net.connect(port, '127.0.0.1', () => s.write('GET /big.bin HTTP/1.1\r\nHost: x\r\n\r\n')); let n = 0; s.on('data', d => { n += d.length; if (n > 100000) { s.destroy(); res() } }); s.on('error', res) }) }
console.log('mode', useStatic ? 'staticFiles' : 'control', 'before', fdCount())
for (let i = 0; i < 20; i++) await hit()
await new Promise(r => setTimeout(r, 1500))
console.log('after 20 disconnects, open fds on big.bin:', fdCount())
process.exit(0)
