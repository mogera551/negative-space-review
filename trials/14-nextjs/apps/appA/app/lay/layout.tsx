'use cache'
import { bump } from '@/lib/store'
export default async function L({ children }: { children: React.ReactNode }) { return <div><span id="lay">LAY={bump('lay-layout')}</span>{children}</div> }
