// W-26 の続き。pending の間に、待っている依存が v-if で消えたとき(対照つき)
import { t, save, sleep } from './h.mjs'
const mk = (V, el, App, cfg) => { const app = V.createApp(App); if (cfg) cfg(app); app.mount(el); return app }
const deferred = () => { let res, rej; const p = new Promise((a, b) => { res = a; rej = b }); return { p, res, rej } }
function scen(kind) {
  return async ({ V, el }) => {
    const ev = []; const showC = V.ref(true); const d = deferred()
    const C = kind === 'asyncComp'
      ? V.defineAsyncComponent(() => d.p.then(() => ({ render: () => 'C' })))
      : { async setup() { await d.p; return () => 'C' } }
    mk(V, el, { render: () => V.h(V.Suspense, { onResolve: () => ev.push('resolve') }, { default: () => V.h('div', ['ROOT', showC.value ? V.h(C) : null]), fallback: () => 'FALLBACK' }) })
    await sleep(5)
    if (kind !== 'control') showC.value = false
    await sleep(20); const afterRemove = el.textContent
    d.res(); await sleep(10); const afterSettle = el.textContent
    return { afterRemove, afterSettle, ev }
  }
}
await t('W-26b-asyncSetup', scen('asyncSetup'))
await t('W-26b-asyncComp', scen('asyncComp'))
await t('W-26b-control', scen('control'))
save('p4b-suspense-removed-dep')
