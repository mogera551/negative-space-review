import net from 'node:net'
// 生の要求を送り、応答のバイト列(最大 ms 待つ)を返す
export function raw(port, data, { ms = 800, half = false } = {}) {
  return new Promise((resolve) => {
    let s = net.connect(port, '127.0.0.1')
    let out = ''
    let done = (why) => { s.destroy(); resolve({ why, out }) }
    s.on('data', (d) => (out += d.toString('latin1')))
    s.on('end', () => done('end'))
    s.on('error', (e) => done('error ' + e.code))
    s.on('connect', () => { s.write(data); if (half) s.end() })
    setTimeout(() => done('timeout'), ms)
  })
}
export const first = (r) => r.why + ' | ' + (r.out.split('\r\n')[0] || '(no bytes)') + ' | ' + JSON.stringify(r.out.split('\r\n\r\n').slice(1).join('').slice(0, 80))
