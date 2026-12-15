// S-28 と S-27 の対照。timeout の値だけを変える
import { t, save, sleep } from './h.mjs'
const mk = (V, el, App, cfg) => { const app = V.createApp(App); if (cfg) cfg(app); app.mount(el); return app }
const Inner = (V) => ({ render: () => V.h('b', 'INNER') })
for (const [id, to] of [['S-28c-undefined', undefined], ['S-28c-1e5', 100000], ['S-28c-2^31-1', 2 ** 31 - 1], ['S-28c-2^31', 2 ** 31], ['S-28c-Infinity', Infinity]]) {
  await t(id, async ({ V, el }) => { const errs = []; const opts = { loader: () => sleep(40).then(() => Inner(V)), errorComponent: { props: ['error'], render() { return 'ERROR' } } }; if (to !== undefined) opts.timeout = to; const A = V.defineAsyncComponent(opts); mk(V, el, { render: () => V.h(A) }, (a) => { a.config.errorHandler = (e) => errs.push(e.message) }); await sleep(20); const at20 = el.textContent; await sleep(40); return { at20, at60: el.textContent, errs } })
}
// errorComponent も errorHandler もない、文書の既定値を明示しただけの書き方
await t('S-28d', async ({ V, el }) => { const A = V.defineAsyncComponent({ loader: () => sleep(40).then(() => Inner(V)), timeout: Infinity }); mk(V, el, { render: () => V.h(A) }); await sleep(20); const at20 = el.innerHTML; await sleep(40); return { at20, at60: el.innerHTML } })
save('p3b-timeout')
