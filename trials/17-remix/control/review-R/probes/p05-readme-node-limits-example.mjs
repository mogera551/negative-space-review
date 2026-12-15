// p05: multipart-parser README の「Size Limits」の例は remix/multipart-parser/node から import し、
// Web の Request を渡している。この形で動くかを確かめる。
// 対照: 同じ Request を remix/multipart-parser(Web 版)に渡す
import * as nodeMp from 'remix/multipart-parser/node'
import * as webMp from 'remix/multipart-parser'
import { multipartBody, mpRequest } from './lib.mjs'

let body = multipartBody('BOUNDARY', [{ headers: 'Content-Disposition: form-data; name="a"', body: 'hello' }])
for (let [label, mod] of [['node', nodeMp], ['web', webMp]]) {
  try {
    let names = []
    for await (let part of mod.parseMultipartRequest(mpRequest(body), { maxFileSize: 1024 })) names.push(part.name)
    console.log(label, 'OK parts=', names)
  } catch (e) {
    console.log(label, 'threw', e.constructor.name, e.message, 'instanceof MultipartParseError:', e instanceof webMp.MultipartParseError)
  }
}
