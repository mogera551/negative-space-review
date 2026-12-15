// V-18: 処理関数が返した文字列(保存先)と、同じ名前のふつうのテキスト項目は区別できるか
// 対照: 同じ名前でファイルを送ったとき
import { parseFormData } from 'remix/form-data-parser'
import { mp, req, fd2obj } from './lib.mjs'
const handler = async (u) => (u.fieldName === 'user-avatar' ? `/uploads/${crypto.randomUUID()}` : undefined)
console.log('file part  :', fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="user-avatar"; filename="a.png"'], body: 'PNG' }])), handler)))
console.log('text part  :', fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="user-avatar"'], body: '/uploads/someone-elses-file' }])), handler)))
console.log('urlencoded :', fd2obj(await parseFormData(req('user-avatar=%2Fuploads%2Fsomeone-elses-file', 'application/x-www-form-urlencoded'), handler)))
