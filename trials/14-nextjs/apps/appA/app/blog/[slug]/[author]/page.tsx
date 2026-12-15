'use cache'
import { bump } from '@/lib/store'
export async function generateStaticParams() { return [{ slug: 'x', author: 'y' }] }
export default async function Page({ params }: { params: Promise<{ slug: string, author: string }> }) { const { slug, author } = await params; return <p id="v">AUTH {slug}/{author} N={bump('auth:' + slug + '/' + author)} T={Date.now()}</p> }
