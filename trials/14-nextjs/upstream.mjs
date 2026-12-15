import http from 'node:http'
http.createServer((req, res) => { res.setHeader('x-upstream', '1'); res.end('UPSTREAM ' + req.method + ' ' + req.url) }).listen(3301, '127.0.0.1')
