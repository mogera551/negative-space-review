// Shared setup: a Core behind RemoteShellProxy over a real WebSocket (ws), and a consumer proxy over Node's WebSocket.
import { WebSocketServer } from 'ws'
import { createRemoteCoreProxy, RemoteShellProxy, WebSocketClientTransport, WebSocketServerTransport } from '@wc-bindable/remote'

export const DECL = {
  protocol: 'wc-bindable', version: 1,
  properties: [{ name: 'value', event: 'value-changed' }],
  commands: [{ name: 'slow' }, { name: 'echo' }],
}
export class Core extends EventTarget {
  static wcBindable = DECL
  _value = 'v0'
  get value() { return this._value }
  setValue(v) { this._value = v; this.dispatchEvent(new CustomEvent('value-changed', { detail: v })) }
  slow(ms) { return new Promise((r) => setTimeout(() => r('done'), ms)) }
  echo(x) { return x }
}
export const logger = (tag) => ({ debug() {}, info() {}, warn: (...a) => console.log(`[${tag} warn]`, String(a[0]).slice(0, 160)), error: (...a) => console.log(`[${tag} error]`, String(a[0]).slice(0, 160)) })
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function connect(core, proxyOptions = {}) {
  const wss = new WebSocketServer({ port: 0 })
  await new Promise((r) => wss.on('listening', r))
  wss.on('connection', (ws) => new RemoteShellProxy(core, new WebSocketServerTransport(ws, { logger: logger('server') }), { logger: logger('server') }))
  const ws = new WebSocket(`ws://127.0.0.1:${wss.address().port}`)
  const proxy = createRemoteCoreProxy(DECL, new WebSocketClientTransport(ws, { logger: logger('client') }), { logger: logger('client'), ...proxyOptions })
  await proxy.invoke('echo', 'ready')
  return { proxy, close: () => { proxy.dispose(); ws.close(); wss.close() } }
}
