'use cache'
import { bump } from '@/lib/store'
export async function generateStaticParams() { return [{ id: '1' }] }
export default async function L({ children, params }: { children: React.ReactNode, params: Promise<{ id: string }> }) { const { id } = await params; return <div><span id="lay">NLAY id={id} n={bump('nlay:' + id)}</span>{children}</div> }
