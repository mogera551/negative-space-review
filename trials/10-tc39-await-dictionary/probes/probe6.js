var out = typeof print === 'function' ? print : console.log;
var N = typeof NKEYS !== 'undefined' ? NKEYS : 100000;
var o = {}; for (var i = 0; i < N; i++) o['k' + i] = i;
var t0 = Date.now();
Promise.allKeyed(o).then(function (r) { var n = 0; for (var k in r) n++; out('N=' + N + ' keys=' + n + ' ms=' + (Date.now() - t0)); }, function (e) { out('N=' + N + ' rejected ' + e); });
