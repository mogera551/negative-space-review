// W-20: 終わらない Suspense の応答が、130 秒のうちに閉じるか
import http from 'node:http'
const t0 = Date.now()
const r = await new Promise((res) => { const req = http.get('http://127.0.0.1:3201/ld/never', (rr) => { rr.on('data', () => {}); rr.on('end', () => res({ ended: Date.now() - t0 })); rr.on('error', (e) => res({ error: String(e), at: Date.now() - t0 })) }); setTimeout(() => { req.destroy(); res({ cut: 130000 }) }, 130000) })
console.log(JSON.stringify({ 'W-20 long': r }))
