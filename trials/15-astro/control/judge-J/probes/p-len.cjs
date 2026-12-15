const BASE = 'http://127.0.0.1:4321';
(async () => {
  let found = null;
  for (let n = 1300; n < 1700; n += 4) {
    const h = await (await fetch(BASE + '/si/len?n=' + n)).text();
    const m = h.match(/<link rel="preload" as="fetch" href="([^"]+)"/);
    if (m) { const rel = m[1].replace(/&amp;/g, '&'); const full = BASE + rel; if (full.length > 2048) { found = { n, method: 'GET', relLen: rel.length, fullLen: full.length }; } }
    else { console.log(JSON.stringify({ firstPOSTat: n, lastGET: found })); break; }
  }
})();
