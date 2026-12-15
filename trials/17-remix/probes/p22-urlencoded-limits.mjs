// p02 の最後の 2 行(p02 は W-22 で止まったため実行されなかった)と、boundary 引数の大文字
import { parseFormData } from 'remix/form-data-parser'
import { B, mp, req, tryit, fd2obj } from './lib.mjs'
const U = 'application/x-www-form-urlencoded'
await tryit('urlencoded maxTotalSize NaN, 5MB', async () => (await parseFormData(req('a=' + 'x'.repeat(5_000_000), U), { maxTotalSize: NaN })).get('a').length)
await tryit('urlencoded control maxTotalSize 1MB, 5MB', async () => (await parseFormData(req('a=' + 'x'.repeat(5_000_000), U), { maxTotalSize: 1_000_000 })).get('a').length)
await tryit('urlencoded maxParts NaN, 5000 fields', async () => [...(await parseFormData(req(Array.from({ length: 5000 }, (_, i) => `f${i}=1`).join('&'), U), { maxParts: NaN }))].length)
await tryit('urlencoded default maxParts, 5000 fields', async () => [...(await parseFormData(req(Array.from({ length: 5000 }, (_, i) => `f${i}=1`).join('&'), U)))].length)
await tryit('BOUNDARY= uppercase param', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="a"'], body: '1' }]), `multipart/form-data; BOUNDARY=${B}`))))
await tryit('two boundary params', async () => fd2obj(await parseFormData(req(mp([{ headers: ['Content-Disposition: form-data; name="a"'], body: '1' }]), `multipart/form-data; boundary=OTHER; boundary=${B}`))))
