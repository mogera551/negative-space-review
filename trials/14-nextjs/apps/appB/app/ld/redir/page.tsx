import { redirect } from 'next/navigation'
export const dynamic = 'force-dynamic'
export default async function P() { await new Promise((r) => setTimeout(r, 300)); redirect('/') }
