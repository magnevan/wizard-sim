// Draws plan.jpg, the layout reference for this batch: the opening paper map's overview with the
// walks, camera frames, seams and words taken off, so only the land, the places and their numbers are left.
// usage: node plan.cjs   (needs Playwright; reads ../../../opening-paper-map/index.html)
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2235, height: 1395 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.resolve(__dirname, '../../../opening-paper-map/index.html'));
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    const s = document.querySelector('svg.sheet');
    s.setAttribute('viewBox', '-310 -300 745 465');
    s.querySelectorAll('.walk, .zone, .frame, .eye, .seam, .dt, .wl, .wlt, text.ov, .grid, .gridl').forEach(e => e.remove());
    document.body.innerHTML = ''; document.body.style.margin = '0'; document.body.appendChild(s);
    s.style.cssText = 'display:block;width:2235px;height:1395px';
  });
  await p.screenshot({ path: path.join(__dirname, 'plan.jpg'), type: 'jpeg', quality: 88 });
  await b.close();
})();
