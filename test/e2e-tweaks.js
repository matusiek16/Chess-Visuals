// Tweaks on a chess.com mock: square names, chat/toast/game-over hiding, home stream, double-click resign, fullscreen button
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
const EXTRA = `
<div class="board-layout-sidebar" style="position:absolute;left:560px;top:40px;width:300px;color:#fff">
  <div class="chat-room-component" id="chat">chat here</div>
  <div class="toaster-component toaster-alert" id="toast">Friend online</div>
  <div class="board-modal-container-container" id="gom"><div class="game-over-modal-content">You won</div></div>
  <button class="resign-button-component" aria-label="Resign" id="resign">flag</button>
  <div id="confirm" hidden><button id="yes">Yes</button><button>No</button></div>
  <div class="my-custom-thing" id="custom">custom</div>
</div>
<iframe src="https://player.twitch.tv/?channel=x" id="tw" width="100" height="60"></iframe>
<script>
  let resigned = false;
  // like chess.com: first click opens the confirmation, a click on the button again closes it
  document.getElementById('resign').addEventListener('click', () => { const c = document.getElementById('confirm'); c.hidden = !c.hidden; });
  document.getElementById('yes').addEventListener('click', () => { window.__resigned = true; });
</script>`;
(async () => {
  fs.rmSync(OUT + 'profile7', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile7', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1000, height: 640 } });
  const mock = fs.readFileSync(__dirname + '/chesscom-mock.html', 'utf8').replace('</body>', EXTRA + '</body>');
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ contentType: 'text/html', body: mock }));
  const errs = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('https://www.chess.com/game/live/1'); await page.waitForTimeout(800);
  const vis = (id) => page.evaluate((i) => { const e = document.getElementById(i); return !!e && getComputedStyle(e).display !== 'none'; }, id);
  console.log('defaults: chat', await vis('chat'), 'toast', await vis('toast'), 'fs button', await page.locator('#cfx-fs').count());

  // turn everything on through storage, like the options page does
  const sw = ctx.serviceWorkers()[0];
  await page.evaluate(() => 0);
  const opt = await ctx.newPage();
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  await opt.goto(`chrome-extension://${id}/options.html#quiet`); await opt.waitForTimeout(600);
  await opt.evaluate(() => chrome.storage.sync.set({ sqCoords: true, hideChat: true, hideToasts: true, hideGameOver: true, dblResign: true,
    lockScroll: true, noStream: true, hideSelectors: '.my-custom-thing\nnot a { valid', fsKey: 'f' }));
  await opt.waitForTimeout(300);
  await page.bringToFront(); await page.waitForTimeout(500);
  console.log('after: chat', await vis('chat'), 'toast', await vis('toast'), 'game over', await vis('gom'), 'custom', await vis('custom'));
  console.log('square names', await page.locator('wc-chess-board .cfx-sq span').count(), 'e4 text at', await page.evaluate(() => { const s = document.querySelector('.cfx-sq [data-sq="54"]'); return s.textContent + ' ' + s.style.left + ' ' + s.style.top; }));
  console.log('scroll locked', await page.evaluate(() => getComputedStyle(document.documentElement).overflow));
  console.log('stream iframe on game page kept', await page.locator('#tw').count());
  // double-click resign
  await page.dblclick('#resign'); await page.waitForTimeout(300);
  console.log('resigned by double click', await page.evaluate(() => !!window.__resigned));
  // single click still only opens the confirmation
  await page.evaluate(() => { window.__resigned = false; document.getElementById('confirm').hidden = true; });
  await page.click('#resign'); await page.waitForTimeout(500);
  console.log('single click: confirm open', await page.evaluate(() => !document.getElementById('confirm').hidden), 'resigned', await page.evaluate(() => window.__resigned));
  await page.screenshot({ path: OUT + 'tw-board.png' });
  // home page: stream removed
  await page.goto('https://www.chess.com/home'); await page.waitForTimeout(900);
  console.log('home: twitch iframe', await page.locator('#tw').count());
  // flip: e4 moves
  await page.goto('https://www.chess.com/game/live/2'); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('wc-chess-board').classList.add('flipped')); await page.waitForTimeout(200);
  console.log('flipped e4 at', await page.evaluate(() => { const s = document.querySelector('.cfx-sq [data-sq="54"]'); return s.style.left + ' ' + s.style.top; }));
  // options demo board shows the names too
  await opt.bringToFront(); await opt.goto(`chrome-extension://${id}/options.html#coords`); await opt.waitForTimeout(1200);
  console.log('options demo square names', await opt.locator('#demo .cfx-sq span').count());
  await opt.screenshot({ path: OUT + 'tw-options.png' });
  console.log('errors', errs);
  await ctx.close();
})();
