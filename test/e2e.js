const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/claude-0/s/015165839738/scratchpad/profile', {
    headless: false, args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1400, height: 1000 } });
  let [sw] = ctx.serviceWorkers();
  const errs = [];
  await ctx.route('https://www.chess.com/**', r => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(__dirname + '/chesscom-mock.html', 'utf8') }));
  // find extension id via options page: use chrome://extensions not possible; get from background-less ext: read Preferences later. Use page to open chrome-extension via known key? Instead list targets.
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push('page:' + e.message));
  page.on('console', m => m.type() === 'error' && errs.push('page:' + m.text()));
  await page.goto('https://www.chess.com/game/live/123'); await page.waitForTimeout(800);
  const injected = await page.evaluate(() => !!document.getElementById('cfx-skin') && !!document.querySelector('.cfx-layer'));
  console.log('content scripts injected:', injected);
  // find extension id from a fonts URL? use CDP to list targets
  const cdp = await ctx.newCDPSession(page);
  const { targetInfos } = await cdp.send('Target.getTargets');
  let extId = (targetInfos.find(t => t.url.startsWith('chrome-extension://')) || {}).url;
  if (!extId) {
    const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
    extId = [...h].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
  } else extId = new URL(extId).host;
  console.log('ext id', extId);
  const opt = await ctx.newPage();
  opt.on('pageerror', e => errs.push('opt:' + e.message));
  opt.on('console', m => m.type() === 'error' && errs.push('opt:' + m.text()));
  await opt.goto(`chrome-extension://${extId}/options.html#presets`); await opt.waitForTimeout(800);
  for (const [preset, file] of [['cyber', 'p-cyber'], ['comic', 'p-comic'], ['royal', 'p-royal'], ['retro', 'p-retro']]) {
    await opt.click(`[data-preset=${preset}]`); await opt.waitForTimeout(500);
    await opt.waitForTimeout(200);
    await opt.screenshot({ path: OUT + file + '.png' });
  }
  console.log('fonts loaded on options:', await opt.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight).join(', ')));
  // settings propagate to chess.com tab via chrome.storage
  await page.bringToFront(); await page.waitForTimeout(300);
  await page.evaluate(() => { hl('52','rgb(255, 255, 51)','0.5'); hl('54','rgb(255, 255, 51)','0.5'); hl('36','rgb(235, 97, 80)','0.8'); hint('43'); hint('33');
    arrow('g1f3','rgb(159, 207, 63)'); arrow('d1h5','rgb(255, 170, 0)'); });
  await page.waitForTimeout(200); await page.evaluate(() => move('52', '54')); await page.waitForTimeout(60);
  await page.evaluate(() => capture('41', '47')); await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + 'chesscom-retro.png' });
  console.log('chess.com tab skin rules:', await page.evaluate(() => document.getElementById('cfx-skin').textContent.length),
    'hl classes:', await page.evaluate(() => [...document.querySelectorAll('.highlight')].map(e => e.className).join(' | ')),
    'font loaded in page:', await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family).join(',') }));
  console.log('errors', errs);
  await ctx.close();
})();
