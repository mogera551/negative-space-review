import { after } from 'next/server'
import { log } from '@/lib/store'
export default function Page() { after(() => log('afterstatic after pid=' + process.pid + ' argv=' + process.argv.slice(1, 3).join(' '))); return <p>static</p> }
