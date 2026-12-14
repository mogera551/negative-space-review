## Summary

When a property's value grows past `maxFrameBytes` (1 MiB by default), the producer still sends the `update`, the consumer's transport drops the frame with a warning, and the proxy stays Active with the previous value. Nothing ends that state: no deadline, no close, no re-sync. `proxy.<name>` and every `bind()` subscriber keep the old value until the property changes again to something that fits. Calls keep working, and the producer side logs nothing.

Checked with `@wc-bindable/remote` 1.0.0-rc.3 from npm (the same code as `main`, 6cad16a), over a real WebSocket: `ws` 8 on the server, Node 22's `WebSocket` on the client.

## What the specification says

- [§ Transport adapter contract, invariant 8](https://github.com/wc-bindable-protocol/wc-bindable-protocol/blob/6cad16ae45cc8bc94cc6885c611a9daeef682a8e/SPEC-extensions.md#L1325-L1331) explains why one lost `update` matters: the consumer cannot notice the gap, the cache stays at a value the producer no longer has, and only a re-sync repairs it. A lost `return` / `throw` is bounded by the call's deadline and a lost `sync` response by `syncTimeoutMs`.
- The same invariant then says that a message the consumer side drops by rule, an oversized frame included, is not lost in that sense. So the drop is allowed, but the stale state it leaves has no exit. A `sync` response can name a property it left out to stay within the limit (`getterFailures`); an `update` has nothing like that.
- [§ Wire framing and encoding, rule 3](https://github.com/wc-bindable-protocol/wc-bindable-protocol/blob/6cad16ae45cc8bc94cc6885c611a9daeef682a8e/SPEC-extensions.md#L656): a sender SHOULD keep every envelope within the default limit. `RemoteShellProxy` and `WebSocketServerTransport` send the 1.2 MB frame without a check or a log.

## Reproduction

`node oversized.mjs` (needs `@wc-bindable/remote@1.0.0-rc.3` and `ws@8`; `common.mjs` is below):

```js
import { Core, connect, sleep } from './common.mjs'
const core = new Core()
const { proxy, close } = await connect(core)
console.log('before:', proxy.value)
core.setValue('x'.repeat(1_200_000))           // one update frame of about 1.2 MB
await sleep(300)
console.log('core.value length:', core.value.length, '| proxy.value:', JSON.stringify(proxy.value))
console.log('invoke after the drop:', await proxy.invoke('echo', 'still Active'))
await sleep(1000)
console.log('1 s later, proxy.value:', JSON.stringify(proxy.value))
core.setValue('small')
await sleep(100)
console.log('after the next change:', proxy.value)
close()
```

Output:

```
before: v0
[client warn] WebSocketClientTransport: dropping inbound frame of 1200043 bytes; exceeds maxFrameBytes=1048576 (configurable via constructor options). ...
core.value length: 1200000 | proxy.value: "v0"
invoke after the drop: still Active
1 s later, proxy.value: "v0"
after the next change: small
```

No `[server ...]` line is printed.

<details><summary>common.mjs</summary>

```js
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
```

</details>

## Impact

An application whose state can grow (a list, a document, a log) shows an old value once that state crosses 1 MiB, with no error anywhere it would look. The only trace is one warning on the consumer side, which in a browser is the end user's console. Because calls keep succeeding, nothing looks broken.

The same stale state follows an `update` that the consumer refuses for another reason on receipt, such as `maxDepth`. The oversized frame is the case a well-behaved producer can reach in normal use.

## Possible directions

This is a specification decision, so only options:

1. Treat a refused `update` as a gap: the consumer reports it as a close (TerminalFailure), so the application reconnects, and the `sync` response on the new transport can leave the property out through `getterFailures`.
2. Check on the producer side: the shell measures the serialized `update` against the default limit and, when it is over, logs and ends the channel instead of sending a frame the peer will drop.
3. At least document it: say in invariant 8 and in the README's limits table that a dropped `update` leaves the value stale until the next change, and log on the sending side.

Found while testing the specification's branches against the reference implementation (a ledger of the else-side of each condition).

---
_Generated by [Claude Code](https://claude.ai/code)_
