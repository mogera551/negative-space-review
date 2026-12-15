// C-23 の続き。hydrate を 2 回呼んだ後、クリックで何回ハンドラーが走るか(対照: 1 回)
import { t, save, sleep } from './h.mjs'
for (const times of [1, 2]) {
  await t('C-23b-x' + times, async ({ V, el }) => { let clicks = 0, mounted = 0; el.innerHTML = '<button>0</button>'; const Inner = { setup() { const n = V.ref(0); V.onMounted(() => mounted++); return () => V.h('button', { onClick: () => { clicks++; n.value++ } }, String(n.value)) } }; const A = V.defineAsyncComponent({ loader: () => Promise.resolve(Inner), hydrate: (hydrate) => { for (let i = 0; i < times; i++) hydrate() } }); V.createSSRApp({ render: () => V.h(A) }).mount(el); await sleep(10); el.querySelector('button').dispatchEvent(new el.ownerDocument.defaultView.MouseEvent('click', { bubbles: true })); await sleep(10); return { mounted, clicks, html: el.innerHTML } })
}
save('p6b-double-hydrate')
