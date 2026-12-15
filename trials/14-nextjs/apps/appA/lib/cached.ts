import { cacheLife, cacheTag, revalidateTag, updateTag } from 'next/cache'
import { cookies, headers, draftMode } from 'next/headers'
import { after, connection } from 'next/server'
import { notFound, redirect } from 'next/navigation'
import { bump, log, sleep, store } from './store'

export async function tagged(tag: string, label = '') {
  'use cache'
  cacheLife('max')
  cacheTag(tag)
  if (store.flags['throw:' + tag]) throw new Error('flag throw ' + tag)
  if (store.flags['hang:' + tag]) await new Promise(() => {})
  if (store.flags['slow:' + tag]) await sleep(store.flags['slow:' + tag])
  return { n: bump('tagged:' + tag + label), t: Date.now() }
}

export async function taggedMany(tags: string[], label: string) {
  'use cache'
  cacheLife('max')
  cacheTag(...tags)
  return { n: bump('taggedMany:' + label) }
}

export async function taggedTwoCalls(a: string[], b: string[], label: string) {
  'use cache'
  cacheLife('max')
  cacheTag(...a)
  cacheTag(...b)
  return { n: bump('taggedTwo:' + label) }
}

export async function taggedDefault(label: string) {
  'use cache'
  return { n: bump('default:' + label) }
}

export async function lateTag(tag: string) {
  'use cache'
  cacheLife('max')
  await sleep(10)
  cacheTag(tag)
  return { n: bump('late:' + tag) }
}

export async function throwsAlways(k: string) {
  'use cache'
  const n = bump('throws:' + k)
  throw new Error('boom ' + n)
}

class MyErr extends Error {
  code = 'E42'
}
export async function throwsCustom() {
  'use cache'
  throw new MyErr('custom-msg')
}
export { MyErr }

export async function argInfo(x: any, label: string) {
  'use cache'
  return {
    type: typeof x,
    ctor: x && typeof x === 'object' ? (x.constructor?.name ?? null) : null,
    isDate: x instanceof Date,
    isMap: x instanceof Map,
    isURL: typeof URL !== 'undefined' && x instanceof URL,
    json: (() => { try { return JSON.stringify(x) } catch (e: any) { return 'ERR ' + e.message } })(),
    n: bump('argInfo:' + label),
  }
}

export async function keyed(x: any, label: string) {
  'use cache'
  return { n: bump('keyed:' + label) }
}

class Point { a = 1; m() { return 1 } }
export async function returnsClass() {
  'use cache'
  return new Point()
}
export async function returnsMap() {
  'use cache'
  return new Map([['a', 1]])
}
export async function returnsNestedPromise() {
  'use cache'
  return { p: Promise.resolve(5) }
}

export async function slow(k: string, ms: number) {
  'use cache'
  const n = bump('slow:' + k)
  await sleep(ms)
  return n
}
export async function slowThrow(k: string, ms: number) {
  'use cache'
  const n = bump('slowThrow:' + k)
  await sleep(ms)
  throw new Error('slowThrow ' + n)
}
export async function never(k: string) {
  'use cache'
  bump('never:' + k)
  await new Promise(() => {})
  return 1
}

export async function readsCookies() {
  'use cache'
  return (await cookies()).get('x')?.value ?? null
}
function helperHeaders() { return headers() }
export async function readsHeadersViaHelper() {
  'use cache'
  return (await helperHeaders()).get('user-agent')
}
export async function callsConnection() {
  'use cache'
  await connection()
  return 1
}
export async function enablesDraft() {
  'use cache'
  ;(await draftMode()).enable()
  return 1
}
export async function draftAware(label: string) {
  'use cache'
  const { isEnabled } = await draftMode()
  const inner = await innerPlain(label)
  return { isEnabled, n: bump('draft:' + label), inner }
}
async function innerPlain(label: string) {
  'use cache'
  return bump('draftInner:' + label)
}

export async function lifeTwice() {
  'use cache'
  cacheLife('hours')
  cacheLife('seconds')
  return { n: bump('lifeTwice') }
}
export async function lifeCustom(label: string, life: any) {
  'use cache'
  cacheLife(life)
  return { n: bump('life:' + label), t: Date.now() }
}
export async function noTagArgs() {
  'use cache'
  ;(cacheTag as any)()
  return { n: bump('noTagArgs') }
}
export async function tagAfterReturn(tag: string) {
  'use cache'
  setTimeout(() => {
    try { cacheTag(tag); log('tagAfterReturn ok') } catch (e: any) { log('tagAfterReturn err ' + e.message) }
  }, 10)
  return { n: bump('tagAfterReturn') }
}
export async function revalidateInside(tag: string) {
  'use cache'
  try { revalidateTag(tag, 'max'); return 'ok' } catch (e: any) { return 'err:' + e.message }
}
export async function updateInside(tag: string) {
  'use cache'
  try { updateTag(tag); return 'ok' } catch (e: any) { return 'err:' + e.message }
}
export async function afterInside(label: string) {
  'use cache'
  after(() => log('afterInside ran ' + label))
  return { n: bump('afterInside:' + label) }
}
export async function notFoundInside() {
  'use cache'
  notFound()
}
export async function redirectInside() {
  'use cache'
  redirect('/')
}

export async function inner(tag: string) {
  'use cache'
  cacheLife('max')
  cacheTag(tag)
  return bump('inner:' + tag)
}
export async function outer(tag: string) {
  'use cache'
  cacheLife('max')
  const i = await inner(tag)
  return { o: bump('outer:' + tag), i }
}
export async function innerSeconds(k: string) {
  'use cache'
  cacheLife('seconds')
  return bump('innerSec:' + k)
}
export async function outerHours(k: string) {
  'use cache'
  cacheLife('hours')
  const i = await innerSeconds(k)
  return { o: bump('outerHours:' + k), i }
}
export async function outerFetch(tag: string, port: string) {
  'use cache'
  cacheLife('max')
  const r = await fetch(`http://127.0.0.1:${port}/api/p/counter?k=${tag}`, { next: { tags: [tag] }, cache: 'force-cache' })
  const j = await r.json()
  return { o: bump('outerFetch:' + tag), up: j.n }
}

export async function callsAction(action: () => Promise<any>) {
  'use cache'
  try { const r = await action(); return 'called:' + JSON.stringify(r) } catch (e: any) { return 'err:' + e.message }
}
// F-14 の対照: クラスのインスタンスの中身を読むと何が起きるか、別のインスタンスで鍵が分かれるか
export async function className(u: any) {
  'use cache'
  let name: any; try { name = u.name } catch (e: any) { name = 'ERR ' + e.message }
  return { name: String(name), n: bump('className') }
}
export async function plainName(u: any) {
  'use cache'
  return { name: String(u.name), n: bump('plainName') }
}
