'use server'
import { updateTag, revalidateTag, revalidatePath, refresh } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { bump, log, sleep } from '@/lib/store'
import { updateInside } from '@/lib/cached'

export async function actUpdateTag(tag: string) { updateTag(tag); return 'done' }
export async function actRevalidateMax(tag: string) { revalidateTag(tag, 'max'); return 'done' }
export async function actRevalidateExpire0(tag: string) { revalidateTag(tag, { expire: 0 }); return 'done' }
export async function actRevalidateMaxAndRefresh(tag: string) { revalidateTag(tag, 'max'); refresh(); return 'done' }
export async function actRefresh() { refresh(); return 'done' }
export async function actRefreshTwice() { refresh(); refresh(); return 'done' }
export async function actRevalidatePath(p: string) { revalidatePath(p); return 'done' }
export async function actNothing() { return 'nothing' }
export async function actUpdateThenThrow(tag: string) { updateTag(tag); throw new Error('after-update-throw') }
export async function actAfterUpdateTag(tag: string) {
  after(() => { try { updateTag(tag); log('actAfterUpdateTag ok') } catch (e: any) { log('actAfterUpdateTag err ' + e.message) } })
  return 'done'
}
export async function actThrow() { throw new Error('Unauthorized') }
export async function actReturnClass() { class Q { a = 1 } return new Q() as any }
export async function actReturnMap() { return new Map([['a', 1]]) }
export async function actReturnFn() { return (() => 1) as any }
export async function actSetCookieThenUpdate(tag: string) { (await cookies()).set('vc', 'v' + Date.now()); updateTag(tag); return 'done' }
export async function actHeaders() { return (await headers()).get('x-from-proxy') ?? 'none' }
export async function actSlow(label: string, ms: number) { log('actSlow start ' + label); await sleep(ms); bump('actSlow:' + label); log('actSlow end ' + label); return label }
export async function actNever() { await new Promise(() => {}) }
export async function actRedirectInTry() { try { redirect('/') } catch (e: any) { return 'caught:' + (e?.digest ?? e?.message) } }
export async function actUpdateInsideCached(tag: string) { return updateInside(tag) }
export async function actAfter() { after(() => log('actAfter after')); log('actAfter body'); return 'done' }
export async function actWriteAndCount(label: string) { return bump('write:' + label) }
export const actArrow = async () => 'arrow-ok'
