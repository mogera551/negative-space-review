// Chromium で動かし直す行(S-28、S-27、F-98、S-32、S-37)。配布物の本番版と開発版
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright')
import fs from 'node:fs'
const CORE = process.env.VUE_CORE || '/home/user/negative-space-review/work/vue/core'
const out = []
const browser = await chromium.launch()
for (const mode of ['dev', 'prod']) {
  const page = await browser.newPage()
  await page.setContent('<!doctype html><div id="app"></div>')
  await page.addScriptTag({ content: fs.readFileSync(`${CORE}/packages/vue/dist/vue.global${mode === 'prod' ? '.prod' : ''}.js`, 'utf8') })
  const r = await page.evaluate(async () => {
    const V = window.Vue; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const res = {}
    window.addEventListener('error', (e) => { e.preventDefault() })
    for (const [k, to] of [['S-28c-1e5', 100000], ['S-27(2^31)', 2 ** 31], ['S-28(Infinity)', Infinity]]) {
      const el = document.createElement('div'); document.body.append(el); const errs = []
      const A = V.defineAsyncComponent({ loader: () => sleep(60).then(() => ({ render: () => 'INNER' })), errorComponent: { render: () => 'ERROR' }, timeout: to })
      const app = V.createApp({ render: () => V.h(A) }); app.config.errorHandler = (e) => errs.push(e.message); app.mount(el)
      await sleep(25); const at25 = el.textContent; await sleep(60); res[k] = { at25, at85: el.textContent, errs }
    }
    // F-98: hydrateOnIdle の時間。Chromium には requestIdleCallback がある
    res['F-98 hasRIC'] = typeof requestIdleCallback
    // S-37: 書式の誤ったメディアクエリ
    const mq = matchMedia('((broken'); res['S-37 matchMedia'] = { media: mq.media, matches: mq.matches }
    {
      const el = document.createElement('div'); el.innerHTML = '<button>0</button>'; document.body.append(el); let mounted = 0
      const Inner = { setup() { V.onMounted(() => mounted++); return () => V.h('button', '0') } }
      const A = V.defineAsyncComponent({ loader: () => Promise.resolve(Inner), hydrate: V.hydrateOnMediaQuery('((broken') })
      V.createSSRApp({ render: () => V.h(A) }).mount(el); await sleep(50); res['S-37 hydrated'] = mounted
    }
    {
      let t0 = performance.now(); let at = null
      const id = requestIdleCallback(() => { at = performance.now() - t0 }, { timeout: 2 ** 31 }); await sleep(100); res['S-32 rIC(2^31) fired within 100ms'] = at !== null
    }
    return res
  })
  out.push({ mode, r })
  console.log(mode, JSON.stringify(r))
  await page.close()
}
await browser.close()
fs.writeFileSync(new URL('./results/p7-chromium.json', import.meta.url), JSON.stringify(out, null, 1))
