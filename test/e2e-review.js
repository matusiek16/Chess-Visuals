// Game-over window on a chess.com mock: a second "Przegląd partii (Chess Essentials)" button that opens the Analyzer
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
const MODAL = `
<style>
  body{background:#302e2b;font-family:system-ui,sans-serif}
  .board-modal-container-container{position:absolute;left:560px;top:30px;width:400px;background:#262522;border-radius:10px;padding:16px;color:#fff;box-sizing:border-box}
  .game-over-header-component{text-align:center;font-size:28px;font-weight:800;margin:6px 0 14px}
  .cc-button-component{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;border:0;border-radius:10px;font:800 24px system-ui;color:#fff;cursor:pointer;box-sizing:border-box}
  .cc-button-primary{background:#81b64c;box-shadow:0 5px 0 #45753c;height:54px}
  .cc-button-secondary{background:#3d3a37;height:48px;font-size:17px}
  .icon{display:inline-block;width:26px;height:26px;border-radius:50%;background:#fff}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .game-over-buttons-component{display:flex;flex-direction:column}
  .game-over-review-button-component{margin-bottom:9px}
</style>
<div class="board-modal-container-container"><div class="game-over-modal-content">
  <div class="game-over-header-component">Wygrałeś!</div>
  <div class="game-over-buttons-component">
    <button class="cc-button-component cc-button-primary game-over-review-button-component" data-cy="game-over-modal-game-review-button" id="orig"><span class="icon"></span><span class="cc-button-text">Przegląd partii</span></button>
    <div class="row"><button class="cc-button-component cc-button-secondary">Nowa - 10 min</button><button class="cc-button-component cc-button-secondary">Rewanż</button></div>
  </div>
</div></div>
<script>document.getElementById('orig').addEventListener('click',()=>{window.__orig=(window.__orig||0)+1;});</script>`;
(async () => {
  fs.rmSync(OUT + 'profile9', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile9', { headless: false, deviceScaleFactor: 2,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1000, height: 640 } });
  const base = fs.readFileSync(__dirname + '/chesscom-mock.html', 'utf8');
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ contentType: 'text/html', body: base }));
  const errs = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('https://www.chess.com/game/live/123456789'); await page.waitForTimeout(700);
  console.log('before game over:', await page.locator('.cfx-rv').count());
  // the window appears later, like at the end of a real game
  await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), MODAL.replace(/<script>.*<\/script>/s, ''));
  await page.evaluate(() => document.getElementById('orig').addEventListener('click', () => { window.__orig = (window.__orig || 0) + 1; }));
  // like chess.com: handlers on the document that react to any element with the review button's class
  await page.evaluate(() => {
    const hit = (e) => { if (e.target.closest('.game-over-review-button-component, [href*="review"]')) window.__delegated = (window.__delegated || 0) + 1; };
    for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click']) { document.addEventListener(t, hit, true); document.addEventListener(t, hit); }
  });
  await page.waitForTimeout(400);
  console.log('buttons:', await page.locator('.cfx-rv').count(), '| labels:', await page.$$eval('.game-over-buttons-component > button', (b) => b.map((x) => x.textContent.trim())));
  await page.waitForTimeout(300);
  console.log('gaps / icon x / label x:', JSON.stringify(await page.evaluate(() => {
    const o = document.getElementById('orig'), t = document.querySelector('.cfx-rv'), row = document.querySelector('.row');
    const r = (e) => e.getBoundingClientRect();
    return { above: Math.round(r(t).top - r(o).bottom), below: Math.round(r(row).top - r(t).bottom),
      icon: [Math.round(r(o.querySelector('.icon')).left), Math.round(r(t.querySelector('.cfx-rv-icon')).left)],
      label: [Math.round(r(o.querySelector('.cfx-rv-txt')).left), Math.round(r(t.querySelector('.cfx-rv-txt')).left)] };
  })));
  await page.locator('.board-modal-container-container').screenshot({ path: OUT + 'review-buttons.png' });
  // original still works and stays chess.com's
  await page.click('#orig'); console.log('chess.com button handler ran:', await page.evaluate(() => window.__orig));
  // ours opens the Analyzer for this game, without firing chess.com's handler
  const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('.cfx-rv')]);
  await tab.waitForLoadState(); console.log('opened:', tab.url().replace(/^chrome-extension:\/\/\w+/, 'ext:'), '| orig clicks still', await page.evaluate(() => window.__orig));
  await page.evaluate(() => { window.__delegated = 0; });
  const [tabK] = await Promise.all([ctx.waitForEvent('page'), page.click('.cfx-rv')]); await tabK.close();
  console.log('chess.com document handlers fired by our button (want 0):', await page.evaluate(() => window.__delegated));
  await page.focus('.cfx-rv'); const [tabE] = await Promise.all([ctx.waitForEvent('page'), page.keyboard.press('Enter')]); await tabE.close();
  console.log('Enter opens the Analyzer: ok');
  // re-render of the window does not duplicate
  await page.waitForTimeout(300); console.log('no duplicates:', await page.locator('.cfx-rv').count());
  // like React: chess.com throws its button away and puts a fresh one in front of the next element it knows
  await page.evaluate(() => {
    const o = document.getElementById('orig'), row = document.querySelector('.game-over-buttons-component > .row');
    const n = document.createElement('button');
    n.className = o.className; n.id = 'orig'; n.innerHTML = '<span class="icon"></span><span class="cc-button-text">Przegląd partii</span>';
    o.remove(); row.before(n);
  });
  await page.waitForTimeout(500);
  const afterSwap = await page.$$eval('.game-over-buttons-component > button', (b) => b.map((x) => x.classList.contains('cfx-rv') ? 'ours' : 'chess.com'));
  console.log('after chess.com swaps its button:', afterSwap.join(','));
  if (afterSwap.join(',') !== 'chess.com,ours') errs.push('duplicate review button after re-render: ' + afterSwap.join(','));
  // side panel after the game: the big review link is split in two halves
  await page.evaluate(() => document.querySelector('.board-modal-container-container').remove());
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', `<div class="sidebar-component" style="position:absolute;left:560px;top:300px;width:452px;background:#262522;padding:14px;box-sizing:border-box">
    <div style="display:flex;flex-direction:column;gap:12px">
      <a class="cc-button-component cc-button-primary cc-button-xx-large" style="text-decoration:none" href="/analysis/game/live/189506848326?tab=review" id="side"><span class="icon"></span><span class="cc-button-text">Przegląd partii</span></a>
      <div class="row" style="margin:0"><button class="cc-button-component cc-button-secondary">Nowa - 10 min</button><button class="cc-button-component cc-button-secondary">Rewanż</button></div>
    </div></div>`));
  await page.waitForTimeout(400);
  console.log('side pair:', await page.locator('.cfx-rv-pair > *').count(), 'widths', await page.$$eval('.cfx-rv-pair > *', (b) => b.map((x) => Math.round(x.getBoundingClientRect().width))));
  await page.locator('.sidebar-component').screenshot({ path: OUT + 'review-side.png' });
  const [tab2] = await Promise.all([ctx.waitForEvent('page'), page.click('.cfx-rv-pair .cfx-rv')]);
  await tab2.waitForLoadState(); console.log('side opened:', tab2.url().replace(/^chrome-extension:\/\/\w+/, 'ext:'), '| page stayed', page.url());
  // setting off removes it
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await sw.evaluate(() => chrome.storage.sync.set({ reviewButton: false })); await page.waitForTimeout(300);
  console.log('off:', await page.locator('.cfx-rv, .cfx-rv-tag, .cfx-rv-pair, .cfx-rv-txt').count(), 'original back:', await page.locator('#side').textContent());
  console.log('errors:', errs);
  await ctx.close();
})();
