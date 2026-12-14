import { Core, connect } from './common.mjs'
const { proxy, close } = await connect(new Core())
for (const timeoutMs of [2 ** 31 - 1, 2 ** 31, 3e9]) {
  const t0 = Date.now()
  const r = await proxy.invokeWithOptions('slow', [200], { timeoutMs }).then((v) => `resolved ${v}`, (e) => `rejected ${e.code}`)
  console.log(`timeoutMs=${timeoutMs}: ${r} after ${Date.now() - t0} ms`)
}
close()
