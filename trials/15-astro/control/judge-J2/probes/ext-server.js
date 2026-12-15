// K-19: separate origin that logs every request it receives
require('http').createServer((req, res) => { console.log(new Date().toISOString(), req.method, req.url, 'sec-purpose=' + (req.headers['sec-purpose'] || '')); res.setHeader('content-type', 'text/html'); res.end('<h1>ext</h1>'); }).listen(47126, '127.0.0.1');
