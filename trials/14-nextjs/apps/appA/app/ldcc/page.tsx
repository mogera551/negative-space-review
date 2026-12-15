import { notFound } from 'next/navigation'
import { Dyn } from '@/lib/dyn'
export default function Page() { return <Dyn>{async () => { notFound() }}</Dyn> }
