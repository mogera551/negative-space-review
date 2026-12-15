// 残りの行
import { t, save, sleep } from './h.mjs'
const T = (V) => V.nextTick()
const mk = (V, el, App, cfg) => { const app = V.createApp(App); if (cfg) cfg(app); app.mount(el); return app }
await t('F-53', async ({ V, el }) => { let c = 0; const show = V.ref(true); const C = { setup() { V.onScopeDispose(() => c++); return () => 'c' } }; mk(V, el, { render: () => show.value ? V.h(C) : null }); show.value = false; await T(V); return { disposeCalls: c } })
await t('F-110', async ({ V, el }) => { const ev = []; let res; const p = new Promise((r) => { res = r }); const C = { async setup() { await p; return () => 'A' } }; mk(V, el, { render: () => V.h(V.Suspense, { onResolve: () => ev.push('resolve') }, { default: () => V.h(C), fallback: () => 'F' }) }); await sleep(5); res(); await sleep(5); return { ev } })
await t('W-01', async ({ V }) => { const log = []; const id = V.ref(1); V.watch(id, (v) => { const ac = new AbortController(); ac.signal.addEventListener('abort', () => log.push('aborted ' + v)); sleep(30).then(() => log.push(ac.signal.aborted ? 'stale ' + v + ' skipped' : 'done ' + v)); V.onWatcherCleanup(() => ac.abort()) }, { immediate: true }); await sleep(5); id.value = 2; await T(V); await sleep(50); return { log } })
await t('P-04', async ({ V }) => { const log = []; const id = V.ref(1); V.watch(id, (v) => { V.onWatcherCleanup(() => log.push('cleanup ' + v)); return sleep(1).then(() => log.push('done ' + v)) }, { immediate: true }); await sleep(20); id.value = 2; await T(V); return { log } })
await t('S-48', async ({ V, el }) => { let got; const Child = { setup() { throw 'a string' } }; mk(V, el, { setup() { V.onErrorCaptured((e) => { got = typeof e + ':' + e; return false }); return () => V.h(Child) } }); return { got } })
save('p8-rest')
