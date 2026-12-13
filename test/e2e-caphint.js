const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
(async () => {
  const ctx = await chromium.launchPersistentContext(OUT + 'profile4', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1400, height: 1000 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const errs = [];
  const opt = await ctx.newPage(); opt.on('pageerror', e => errs.push(e.message));
  await opt.goto(`chrome-extension://${id}/options.html`); await opt.waitForTimeout(600);
  // put more capturable targets on the demo board
  await opt.evaluate(() => { const b = document.getElementById('demo');
    for (const sq of ['66', '47', '27']) { const d = document.createElement('div'); d.className = 'capture-hint square-' + sq; b.insertBefore(d, b.firstChild.nextSibling); } });
  for (const style of ['square', 'glow', 'corners', 'fill', 'double']) {
    await opt.selectOption('#cfx-captureHintStyle', style);
    if (style === 'glow') await opt.selectOption('#cfx-captureHintIcon', '⚔');
    await opt.waitForTimeout(400);
    await opt.locator('#demo').screenshot({ path: OUT + `cap-${style}.png` });
  }
  // chess.com mock: same CSS gets injected by the content script
  await ctx.route('https://www.chess.com/**', r => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(__dirname + '/chesscom-mock.html', 'utf8').replace('</body>',
    `<script>{const bb=document.getElementById('b');for(const s of ['47','27']){const d=document.createElement('div');d.className='capture-hint square-'+s;d.style.cssText='position:absolute;width:12.5%;height:12.5%;border:5px solid rgba(0,0,0,.14);border-radius:50%;box-sizing:border-box';bb.prepend(d);}}</script></body>`) }));
  const pg = await ctx.newPage(); await pg.goto('https://www.chess.com/game/live/1'); await pg.waitForTimeout(800);
  const cs = await pg.evaluate(() => { const e = document.querySelector('.capture-hint'); const a = getComputedStyle(e, '::before'); return { border: getComputedStyle(e).borderTopWidth, radius: getComputedStyle(e).borderRadius, shadow: a.boxShadow.slice(0, 60) }; });
  console.log('chess.com mock capture-hint:', JSON.stringify(cs));
  await pg.screenshot({ path: OUT + 'cap-chesscom.png', clip: { x: 0, y: 0, width: 560, height: 560 } });
  console.log('errors', errs); await ctx.close();
})();
