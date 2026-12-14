import { Core, connect, sleep } from './common.mjs'
const deep = (n) => { let v = 1; for (let i = 0; i < n; i++) v = [v]; return v }
for (const maxDepth of [32, 1]) {
  const core = new Core()
  const { proxy, close } = await connect(core, { maxDepth })
  console.log(`maxDepth=${maxDepth}: constructed`)
  core.setValue(deep(40))                        // depth 40: within the 64 levels every receiver must accept
  await sleep(200)
  console.log(`  depth-40 update applied: ${Array.isArray(proxy.value)} (proxy.value = ${JSON.stringify(proxy.value)})`)
  close()
}
