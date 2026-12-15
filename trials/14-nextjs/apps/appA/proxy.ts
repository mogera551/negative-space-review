import { NextResponse, after } from 'next/server'
import type { NextRequest, NextFetchEvent } from 'next/server'
import { revalidateTag, revalidatePath } from 'next/cache'
import { readFileSync } from 'node:fs'
import { taggedDefault, tagged } from './lib/cached'
import { serverFnForProxy } from './lib/plainfn'
import { log, sleep } from './lib/store'

let globalCount = 0

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const p = request.nextUrl.pathname
  log('proxy ' + request.method + ' ' + p + ' raw=' + request.url)
  const mark = (r: Response) => { r.headers.set('x-px-ran', '1'); return r }
  if (!p.startsWith('/px/')) return mark(NextResponse.next())
  const what = p.slice(4)
  switch (what) {
    case 'throw': throw new Error('proxy-sync-throw')
    case 'reject': await sleep(10); throw new Error('proxy-async-reject')
    case 'string': return 'hello' as any
    case 'object': return { a: 1 } as any
    case 'response': return new Response('from-proxy', { status: 201 })
    case 'rewrite-ext': return NextResponse.rewrite(new URL('http://127.0.0.1:3301/upstream'))
    case 'redirect-rel': return NextResponse.redirect('/about' as any)
    case 'hdr': {
      const h = new Headers(request.headers); h.set('x-from-proxy', 'req-hdr')
      request.cookies.delete('a')
      h.set('cookie', request.cookies.toString())
      const res = NextResponse.next({ request: { headers: h }, headers: { 'x-resp-only': 'resp-hdr' } })
      res.cookies.set('b', 'set-by-proxy')
      return res
    }
    case 'hdr2': return NextResponse.next({ headers: { 'x-resp-only': 'resp-hdr' } })
    case 'hdr-nodelete': {
      request.cookies.delete('a')
      const res = NextResponse.next()
      res.cookies.set('b', 'set-by-proxy')
      return res
    }
    case 'wait-never': event.waitUntil(new Promise(() => {})); return NextResponse.json({ ok: 1 })
    case 'wait-reject': event.waitUntil(Promise.reject(new Error('waituntil-reject'))); return NextResponse.json({ ok: 1 })
    case 'wait-late': setTimeout(() => { try { event.waitUntil(sleep(10).then(() => log('wait-late inner done'))); log('wait-late call ok') } catch (e: any) { log('wait-late err ' + e.message) } }, 50); return NextResponse.json({ ok: 1 })
    case 'wait-log': event.waitUntil(sleep(500).then(() => log('wait-log done'))); return NextResponse.json({ ok: 1 })
    case 'hang': await new Promise(() => {}); return NextResponse.next()
    case 'after': after(() => log('proxy after ran')); return NextResponse.json({ ok: 1 })
    case 'revalidate': try { revalidateTag('px-t', 'max'); return NextResponse.json({ ok: 'revalidateTag ok' }) } catch (e: any) { return NextResponse.json({ err: e.message }) }
    case 'revalidatePath': try { revalidatePath('/rp/a'); return NextResponse.json({ ok: 'revalidatePath ok' }) } catch (e: any) { return NextResponse.json({ err: e.message }) }
    case 'cachefn': { const a = await taggedDefault('px-shared'); return NextResponse.json(a) }
    case 'cachetag': try { const a = await tagged('px-tag'); return NextResponse.json(a) } catch (e: any) { return NextResponse.json({ err: e.message }) }
    case 'serverfn': return NextResponse.json(await serverFnForProxy())
    case 'global': return NextResponse.json({ globalCount: ++globalCount, pid: process.pid })
    case 'fs': return NextResponse.json({ len: readFileSync('package.json', 'utf8').length })
    case 'headers-seen': return NextResponse.json(Object.fromEntries(request.headers))
    case 'undefined': return undefined
    case 'rw-to-bf': return NextResponse.rewrite(new URL('/bf-src', request.url))
  }
  return NextResponse.next()
}

export const config = {
  matcher: [
    '/px/:path*', '/about', '/m/:path', '/public/:path', '/act', '/cfg-redirect', '/cachepx',
    { source: '/pf/:path*', has: [{ type: 'header', key: 'next-router-prefetch' }] },
  ],
}
