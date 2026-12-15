// 照合で足した行 R-01、R-02。max と include で、表示中のインスタンスが外されるとき onDeactivated は呼ばれるか(対照つき)
import { t, save, sleep } from './h.mjs'
const T = (V) => V.nextTick()
const mk = (V, el, App) => { const app = V.createApp(App); app.mount(el); return app }
function comps(V, log) { const o = {}; for (const n of ['one', 'two', 'three']) o[n] = { name: n, setup() { V.onActivated(() => log.push(n + ' activated')); V.onDeactivated(() => log.push(n + ' deactivated')); V.onUnmounted(() => log.push(n + ' unmounted')); return () => n } }; return o }
const KA = (V, props, child) => V.h(V.KeepAlive, props, [child])
await t('R-01', async ({ V, el }) => { const log = []; const C = comps(V, log); const w = V.ref('one'); mk(V, el, { render: () => KA(V, { max: 1 }, V.h(C[w.value])) }); w.value = 'two'; await T(V); return { log } })
await t('R-01-control-max2', async ({ V, el }) => { const log = []; const C = comps(V, log); const w = V.ref('one'); mk(V, el, { render: () => KA(V, { max: 2 }, V.h(C[w.value])) }); w.value = 'two'; await T(V); w.value = 'three'; await T(V); return { log } })
await t('R-02', async ({ V, el }) => { const log = []; const C = comps(V, log); const w = V.ref('one'); const inc = V.ref('one,two'); mk(V, el, { render: () => KA(V, { include: inc.value }, V.h(C[w.value])) }); inc.value = 'two'; await T(V); w.value = 'two'; await T(V); return { log } })
await t('R-02-control-unmount', async ({ V, el }) => { const log = []; const C = comps(V, log); const show = V.ref(true); mk(V, el, { render: () => show.value ? KA(V, null, V.h(C.one)) : 'off' }); show.value = false; await T(V); return { log } })
save('p5b-keepalive-evict')
