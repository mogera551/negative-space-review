import { revalidateTag, updateTag, refresh } from 'next/cache'
import { Dyn } from '@/lib/dyn'
export default function Page() { return <Dyn>{async () => { try { false ? revalidateTag('render-t', 'max') : false ? updateTag('render-t') : refresh(); return <p id="v">OK</p> } catch (e: any) { return <p id="v">ERR {e.message.slice(0, 200)}</p> } }}</Dyn> }
