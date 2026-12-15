// Server islands probes: prop types and fallback with HTML comments
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:4321';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(BASE + '/si/props'); await p.waitForSelector('#types', { timeout: 5000 });
  console.log('PROPS:', await p.textContent('#types'));
  await p.goto(BASE + '/si/comment'); await p.waitForSelector('#island', { timeout: 5000 }); await p.waitForTimeout(500);
  console.log('WRAP1:', await p.innerHTML('#wrap'));
  console.log('WRAP2:', await p.innerHTML('#wrap2'));
  await b.close();
})();
// comment2: fallback containing an HTML comment (via set:html)
(async () => {
  await new Promise(r => setTimeout(r, 3000));
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(BASE + '/si/comment2'); await p.waitForSelector('#island', { timeout: 5000 }); await p.waitForTimeout(300);
  console.log('WRAP3:', (await p.innerHTML('#wrap3')).replace(/<script>async function[\s\S]*?<\/script>/, '<script>[replacer]</script>'));
  await b.close();
})();
