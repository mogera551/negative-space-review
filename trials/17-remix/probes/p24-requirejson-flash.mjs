// F-18: 03 章の requireJson の例を写して動かす。F-49/W-25: フラッシュは次の要求(静的ファイルや 404 を含む)で消費されるか
import { createRouter } from 'remix/router'
import { createCookie } from 'remix/cookie'
import { createCookieSessionStorage } from 'remix/session-storage/cookie'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
function requireJson() { return (context, next) => { let mediaType = context.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase(); if (mediaType !== 'application/json') return new Response('Expected JSON', { status: 415 }); return next() } }
let r = createRouter({ middleware: [requireJson()] }); r.post('/', () => new Response('ok'))
for (let ct of [null, '', 'application/json', 'application/json ; charset=utf-8', 'APPLICATION/JSON', ' application/json', 'application/json-patch+json']) { let h = ct == null ? {} : { 'Content-Type': ct }; let res = await r.fetch(new Request('http://x/', { method: 'POST', headers: h, body: '{}' })); console.log('F-18', JSON.stringify(ct), res.status) }
// flash
let cookie = createCookie('__session', { secrets: ['s'] })
let fr = createRouter({ middleware: [session(cookie, createCookieSessionStorage())] })
fr.post('/save', (c) => { c.get(Session).flash('message', 'Album saved'); return new Response(null, { status: 303, headers: { Location: '/album' } }) })
fr.get('/album', (c) => new Response('flash=' + c.get(Session).get('message')))
let jar = ''
const go = async (method, path) => { let res = await fr.fetch(new Request('http://x' + path, { method, headers: jar ? { Cookie: jar } : {} })); let sc = res.headers.get('Set-Cookie'); if (sc) jar = sc.split(';')[0]; return `${res.status} ${await res.text()} setCookie=${sc ? 'yes' : 'no'}` }
console.log('F-49 POST /save', await go('POST', '/save'))
console.log('W-25 GET /favicon.ico (404)', await go('GET', '/favicon.ico'))
console.log('W-25 GET /album', await go('GET', '/album'))
jar = ''
await go('POST', '/save'); console.log('control: GET /album directly', await go('GET', '/album'), '| again', await go('GET', '/album'))
