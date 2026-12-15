'use cache'
import { bump } from '@/lib/store'
export async function generateStaticParams() { return [{ slug: 'x' }] }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; return <p id="v">BLOG slug={slug} N={bump('blog:' + slug)} T={Date.now()}</p> }
