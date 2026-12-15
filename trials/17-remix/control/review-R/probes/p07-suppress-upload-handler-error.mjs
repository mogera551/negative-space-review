// p07: suppressErrors: true のとき、uploadHandler が投げた誤り(保存先の失敗など)まで抑えられるか
// README(form-data-middleware): 抑えるのは「malformed-body parse errors」と書いている
// README(form-data-parser): uploadHandler の誤りは包まない(FormDataParseError ではない)と書いている
import { formData } from 'remix/middleware/form-data'
import { formData as formDataFuture } from 'remix/middleware/form-data/future'
import { createRouter } from 'remix/router'
import { multipartBody, mpRequest } from './lib.mjs'

const body = multipartBody('BOUNDARY', [
  { headers: 'Content-Disposition: form-data; name="title"', body: 'hello' },
  { headers: 'Content-Disposition: form-data; name="avatar"; filename="a.png"\r\nContent-Type: image/png', body: 'PNGDATA' },
])
for (let [label, mw] of [['stable', formData], ['future', formDataFuture]]) {
  for (let suppressErrors of [false, true]) {
    let router = createRouter({
      middleware: [mw({ suppressErrors, async uploadHandler() { throw new Error('disk full (storage failure)') } })],
    })
    router.post('/', (ctx) => Response.json({ handlerRan: true, entries: [...ctx.formData.keys()] }))
    try {
      let res = await router.fetch(mpRequest(body))
      console.log(`${label} suppressErrors=${suppressErrors}: ${res.status} ${await res.text()}`)
    } catch (e) {
      console.log(`${label} suppressErrors=${suppressErrors}: router.fetch rejected: ${e.message}`)
    }
  }
}
