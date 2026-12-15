import { after } from 'next/server'
import { cookies, headers } from 'next/headers'
import { Dyn } from '@/lib/dyn'
import { log } from '@/lib/store'
export default function Page() {
  return <Dyn>{async () => {
    after(async () => { try { await cookies(); log('aftercookies cookies ok') } catch (e: any) { log('aftercookies cookies err ' + e.message.slice(0, 120)) } })
    after(async () => { await headers(); log('aftercookies headers uncaught ok') })
    return <p>ac</p>
  }}</Dyn>
}
