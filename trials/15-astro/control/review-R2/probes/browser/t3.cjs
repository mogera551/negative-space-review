// Server island fallback with a comment in the middle. (p1 server on :4321)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:4321/island-fallback2'); await p.waitForTimeout(1000);
  console.log('wrap:', await p.innerHTML('#wrap'));
  await b.close();
})();
