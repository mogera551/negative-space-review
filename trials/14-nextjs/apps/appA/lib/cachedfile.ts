'use cache'
import { bump } from './store'
export async function fileCached(x: string) { return { x, n: bump('fileCached:' + x), pid: process.pid } }
