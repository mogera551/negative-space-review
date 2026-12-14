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
