// C-18 の続き。onScopeDispose の例外でアンマウントが途中で止まるか(対照つき)
import { t, save, sleep } from './h.mjs'
const T = (V) => V.nextTick()
const mk = (V, el, App, cfg) => { const app = V.createApp(App); if (cfg) cfg(app); app.mount(el); return app }
function scenario(kind) {
  return async ({ V, el }) => {
    const log = []; const show = V.ref(true); const g = V.ref(0)
    const B = { setup() { V.watch(g, () => log.push('B watch fired')); V.onUnmounted(() => log.push('B unmounted')); return () => V.h('i', 'b') } }
    const A = { setup() {
      if (kind === 'scopeDispose') V.onScopeDispose(() => { throw new Error('dispose') })
      if (kind === 'unmounted') V.onUnmounted(() => { throw new Error('unmounted') })
      if (kind === 'beforeUnmount') V.onBeforeUnmount(() => { throw new Error('bum') })
      if (kind === 'watchCleanup') { V.watchEffect((onCleanup) => { onCleanup(() => { throw new Error('cleanup') }) }) }
      V.onScopeDispose(() => log.push('A second dispose'))
      V.onUnmounted(() => log.push('A unmounted'))
      return () => V.h('div', ['a', V.h(B)]) } }
    mk(V, el, { render: () => show.value ? V.h(A) : V.h('p', 'gone') }, (app) => { app.config.errorHandler = (e, i, info) => log.push('handler: ' + e.message) })
    show.value = false; await T(V).catch((e) => log.push('tick reject ' + e.message))
    const afterHide = el.innerHTML
    g.value++; await T(V).catch(() => {})
    show.value = true; await T(V).catch((e) => log.push('tick reject ' + e.message))
    const afterShow = el.innerHTML
    return { log, afterHide, afterShow }
  }
}
await t('C-18c-scopeDispose', scenario('scopeDispose'))
await t('C-18c-unmounted', scenario('unmounted'))
await t('C-18c-beforeUnmount', scenario('beforeUnmount'))
await t('C-18c-watchCleanup', scenario('watchCleanup'))
await t('C-18c-none', scenario('none'))
save('p2b-scope-dispose')
