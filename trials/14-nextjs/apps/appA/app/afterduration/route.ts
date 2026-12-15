import { after } from 'next/server'
import { log, sleep } from '@/lib/store'
export const maxDuration = 1
export async function GET() { after(async () => { log('afterduration start'); await sleep(3000); log('afterduration end') }); return new Response('ok') }
