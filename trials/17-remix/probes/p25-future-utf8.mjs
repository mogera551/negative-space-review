// I-5 の対照: future の parseFormData でも、部分のヘッダーの UTF-8 でないバイトが TypeError のまま出るか
import { parseFormData, FormDataParseError } from 'remix/form-data-parser/future'
import { B, req, tryit } from './lib.mjs'
let bad = Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="a\xff"\r\n\r\nv\r\n--${B}--\r\n`, 'latin1')
let good = Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="a"\r\n\r\nv\r\n--${B}--\r\n`, 'latin1')
await tryit('future non-utf8 header', async () => [...await parseFormData(req(bad))])
try { await parseFormData(req(bad)) } catch (e) { console.log('   instanceof FormDataParseError:', e instanceof FormDataParseError) }
await tryit('future control utf8 header', async () => [...await parseFormData(req(good))])
