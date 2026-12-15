// F-81 の対照用: 呼ばれるたびに数を増やして返す相手
import http from 'node:http'
let n = 0
http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ n: ++n })) }).listen(3302, '127.0.0.1')
