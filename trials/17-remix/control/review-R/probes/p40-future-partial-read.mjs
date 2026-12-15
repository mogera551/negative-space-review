// p40: future の parseFormData で、uploadHandler が upload を途中まで読んで、取り消さずに戻ったとき、解析が終わるか
// README(future): 「読まなかった中身は、次に進むときに捨てる」。JSDoc: 「始めた読み取りが終わるのを待つ」
// 対照: 読まずに戻る / 途中まで読んで cancel してから戻る
import { parseFormData } from 'remix/form-data-parser/future'
const B = 'B'
const body = `--${B}\r\nContent-Disposition: form-data; name="f"; filename="a"\r\n\r\n${'x'.repeat(200000)}\r\n--${B}\r\nContent-Disposition: form-data; name="t"\r\n\r\nafter\r\n--${B}--\r\n`
// 本文を小さな塊で流す(1 回の read で全部が来ないように)
const mkReq = () => {
  let bytes = new TextEncoder().encode(body), i = 0
  return new Request('http://x/', { method: 'POST', headers: { 'content-type': `multipart/form-data; boundary=${B}` }, duplex: 'half',
    body: new ReadableStream({ pull(c) { if (i >= bytes.length) return c.close(); c.enqueue(bytes.slice(i, i + 16384)); i += 16384 } }) })
}
const handlers = {
  '対照: 読まずに戻る': async () => 'skipped',
  '対照: 1 塊読んで cancel して戻る': async (u) => { let r = u.stream().getReader(); await r.read(); await r.cancel(); return 'partial+cancel' },
  '1 塊読んで、そのまま戻る': async (u) => { let r = u.stream().getReader(); await r.read(); return 'partial' },
}
for (let [label, h] of Object.entries(handlers)) {
  let res = await Promise.race([parseFormData(mkReq(), h).then((fd) => 'resolved ' + JSON.stringify([...fd]), (e) => 'rejected ' + e.message), new Promise((r) => setTimeout(() => r('3 秒たっても決着しない'), 3000))])
  console.log(`${label}: ${res}`)
}
process.exit(0)
