'use cache'
import { bump } from '@/lib/store'
export async function generateStaticParams() { return [{ slug: 'g' }] }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; return <p id="v">GRP {slug} N={bump('grp:' + slug)} T={Date.now()}</p> }
