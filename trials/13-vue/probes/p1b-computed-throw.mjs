// F-06 の続き。getter が例外を投げた後の読み出し(対照つき)
import { t, save, sleep } from './h.mjs'
const T = (V) => V.nextTick()
const rd = (c) => { try { return c.value } catch (e) { return 'throw ' + e.message } }
// 良い値の後で例外: 続けて 3 回読む
await t('F-06b', ({ V }) => { const r = V.ref(1); let calls = 0; const c = V.computed(() => { calls++; if (r.value === 2) throw new Error('boom'); return r.value * 10 }); const out = [rd(c)]; r.value = 2; out.push(rd(c), rd(c), rd(c)); return { out, calls } })
// 対照: 例外の後に、無関係の ref を書き換えてから読む
await t('F-06c', ({ V }) => { const r = V.ref(1); const other = V.ref(0); let calls = 0; const c = V.computed(() => { calls++; if (r.value === 2) throw new Error('boom'); return r.value * 10 }); rd(c); r.value = 2; const out = [rd(c)]; other.value++; out.push(rd(c)); return { out, calls } })
// 対照: 購読者(effect)がいる場合
await t('F-06d', async ({ V }) => { const r = V.ref(1); let calls = 0; const c = V.computed(() => { calls++; if (r.value === 2) throw new Error('boom'); return r.value * 10 }); const seen = []; V.watchEffect(() => { seen.push(rd(c)) }); r.value = 2; await T(V); seen.push('direct:' + rd(c)); return { seen, calls } })
// 部品の中: 描画で読む computed が例外、その後に無関係の状態で再描画
await t('F-06e', async ({ V, el }) => { const r = V.ref(1); const other = V.ref(0); const errs = []; const app = V.createApp({ setup() { const c = V.computed(() => { if (r.value === 2) throw new Error('boom'); return r.value * 10 }); return () => V.h('p', 'c=' + c.value + ' other=' + other.value) } }); app.config.errorHandler = (e, i, info) => errs.push(e.message + '/' + info); app.mount(el); const t0 = el.textContent; r.value = 2; await T(V); const t1 = el.textContent; other.value++; await T(V); const t2 = el.textContent; return { t0, t1, t2, errs } })
// 対照: 例外を投げない値の変更(条件を 1 つだけ変える)
await t('F-06f', ({ V }) => { const r = V.ref(1); let calls = 0; const c = V.computed(() => { calls++; if (r.value === 99) throw new Error('boom'); return r.value * 10 }); const out = [rd(c)]; r.value = 2; out.push(rd(c), rd(c), rd(c)); return { out, calls } })
save('p1b-computed-throw')
