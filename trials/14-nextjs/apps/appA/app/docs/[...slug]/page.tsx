'use cache'
import { bump } from '@/lib/store'
export async function generateStaticParams() { return [{ slug: ['a', 'b'] }] }
export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) { const { slug } = await params; return <p id="v">DOCS {slug.join('/')} N={bump('docs:' + slug.join('/'))} T={Date.now()}</p> }
