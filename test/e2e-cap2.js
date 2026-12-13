const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
(async () => {
  const ctx = await chromium.launchPersistentContext(OUT + 'profile5', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1400, height: 1000 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const opt = await ctx.newPage(); await opt.goto(`chrome-extension://${id}/options.html`); await opt.waitForTimeout(600);
  await opt.evaluate(() => { const b = document.getElementById('demo');
    for (const sq of ['66', '47']) { const d = document.createElement('div'); d.className = 'capture-hint square-' + sq; b.insertBefore(d, b.firstChild.nextSibling); } });
  for (const [style, icon] of [['double', 'none'], ['glow', '⚔'], ['square', '🎯']]) {
    await opt.selectOption('#cfx-captureHintStyle', style); await opt.selectOption('#cfx-captureHintIcon', icon); await opt.waitForTimeout(500);
    await opt.locator('#demo').screenshot({ path: OUT + `cap2-${style}.png` });
  }
  console.log('after content:', await opt.evaluate(() => getComputedStyle(document.querySelector('#demo .capture-hint'), '::after').content));
  await ctx.close();
})();
