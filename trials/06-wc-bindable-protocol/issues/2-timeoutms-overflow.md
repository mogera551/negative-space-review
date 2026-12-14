## Summary

`invokeWithOptions` / `setWithAckOptions` pass `timeoutMs` straight to `setTimeout`. A delay above 2 147 483 647 ms (about 24.8 days) does not fit the 32-bit timer, which then fires after 1 ms. A call with a long deadline therefore rejects almost at once with `WC_BINDABLE_TIMEOUT`. `syncTimeoutMs` is already capped at that value; the per-call `timeoutMs` is not.

Checked with `@wc-bindable/remote` 1.0.0-rc.3 from npm (the same code as `main`, 6cad16a) on Node 22, over a real WebSocket. Browsers were not tested.

## Where

- [`normalizeSyncTimeoutMs`](https://github.com/wc-bindable-protocol/wc-bindable-protocol/blob/6cad16ae45cc8bc94cc6885c611a9daeef682a8e/packages/remote/src/RemoteCoreProxy.ts#L191-L199) returns `Math.min(value, MAX_TIMER_DELAY_MS)`.
- [`normalizeTimeoutMs`](https://github.com/wc-bindable-protocol/wc-bindable-protocol/blob/6cad16ae45cc8bc94cc6885c611a9daeef682a8e/packages/remote/src/RemoteCoreProxy.ts#L295-L313) accepts any finite non-negative number and returns it unchanged, and [the call arms `setTimeout(onTimeout, timeoutMs)`](https://github.com/wc-bindable-protocol/wc-bindable-protocol/blob/6cad16ae45cc8bc94cc6885c611a9daeef682a8e/packages/remote/src/RemoteCoreProxy.ts#L815-L817).

[§ AckOptions](https://github.com/wc-bindable-protocol/wc-bindable-protocol/blob/6cad16ae45cc8bc94cc6885c611a9daeef682a8e/SPEC-extensions.md#L123-L129) makes a finite non-negative `timeoutMs` valid and counts it from the call; it sets no upper bound. So `2 ** 31` is a valid deadline that the reference implementation does not keep.

## Relation to #99

Item 4 of #99 raises this for the specification (require that a `timeoutMs` larger than the host timer supports is still honored) and says the reference implementation's behavior should be checked first. This is that check: the reference implementation has the behavior #99 describes. I am filing it separately because the implementation fix does not have to wait for the specification change.

## Reproduction

`node timeout.mjs` (needs `@wc-bindable/remote@1.0.0-rc.3` and `ws@8`):

```js
import { Core, connect } from './common.mjs'
const { proxy, close } = await connect(new Core())
for (const timeoutMs of [2 ** 31 - 1, 2 ** 31, 3e9]) {
  const t0 = Date.now()
  const r = await proxy.invokeWithOptions('slow', [200], { timeoutMs }).then((v) => `resolved ${v}`, (e) => `rejected ${e.code}`)
  console.log(`timeoutMs=${timeoutMs}: ${r} after ${Date.now() - t0} ms`)
}
close()
```

Output (`slow(200)` resolves after 200 ms):

```
timeoutMs=2147483647: resolved done after 202 ms
(node) TimeoutOverflowWarning: 2147483648 does not fit into a 32-bit signed integer. Timeout duration was set to 1.
timeoutMs=2147483648: rejected WC_BINDABLE_TIMEOUT after 2 ms
(node) TimeoutOverflowWarning: 3000000000 does not fit into a 32-bit signed integer. Timeout duration was set to 1.
timeoutMs=3000000000: rejected WC_BINDABLE_TIMEOUT after 1 ms
```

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

Few callers want a 25-day deadline, but a caller who means "practically never" without disabling the deadline (`timeoutMs: Number.MAX_SAFE_INTEGER`, or a value computed from a date far ahead) gets the opposite: the call fails at once, with a code that says the producer was too slow.

## Suggested fix

Either re-arm the timer in steps of at most `MAX_TIMER_DELAY_MS` until the deadline, which keeps the value exactly and matches the proposal in #99, or cap it with `Math.min` as `normalizeSyncTimeoutMs` does, which is simpler and turns the deadline into about 24.8 days. A test with `2 ** 31` and `Number.MAX_SAFE_INTEGER` under fake timers would pin either one.

Found while testing the specification's branches against the reference implementation.

---
_Generated by [Claude Code](https://claude.ai/code)_
