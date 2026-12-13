// Options preview: real game with drag & drop, capture effects, right-click arrows/marks, computer reply,
// board shortcuts (attacks / safe squares / undefended pieces), custom cursor image
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
(async () => {
  fs.rmSync(OUT + 'profile9', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile9', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1440, height: 900 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(`chrome-extension://${id}/options.html#keys`); await pg.waitForTimeout(1500);
  const box = await pg.locator('#demo').boundingBox();
  const at = (sq) => ({ x: box.x + (sq.charCodeAt(0) - 96.5) * box.width / 8, y: box.y + (8.5 - +sq[1]) * box.height / 8 });
  const dragMove = async (a, b) => { const p = at(a), q = at(b); await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2, { steps: 4 }); await pg.mouse.move(q.x, q.y, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(120); };
  const clickMove = async (a, b) => { const p = at(a), q = at(b); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(60); await pg.mouse.click(q.x, q.y); await pg.waitForTimeout(120); };
  const fx = () => pg.evaluate(() => document.querySelector('#demo .cfx-layer').children.length);
  // 1. e4 d5 2. exd5 (drag capture)
  await dragMove('e2', 'e4'); await clickMove('d7', 'd5');
  console.log('illegal move rejected:', await (async () => { await dragMove('e4', 'e6'); return pg.evaluate(() => !!document.querySelector('#demo .piece.square-54.wp')); })());
  await dragMove('e4', 'd5'); await pg.waitForTimeout(60);
  console.log('drag capture -> effect nodes:', await fx(), '| status:', await pg.textContent('#status'));
  await pg.screenshot({ path: OUT + 'play-capture.png' });
  // right-click arrow and mark
  const p1 = at('g1'), p2 = at('f3');
  await pg.mouse.move(p1.x, p1.y); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(p2.x, p2.y, { steps: 3 }); await pg.mouse.up({ button: 'right' });
  const p3 = at('h7'); await pg.mouse.click(p3.x, p3.y, { button: 'right' }); await pg.waitForTimeout(200);
  console.log('arrows:', await pg.locator('#demo svg.arrows polygon').count(), 'marks:', await pg.evaluate(() => [...document.querySelectorAll('#demo > .highlight')].filter((e) => /235, 97, 80/.test(e.style.backgroundColor)).length));
  // shortcuts: hover the d5 pawn's attacker... use the queen d8: attacks
  const q = at('d8'); await pg.mouse.move(q.x, q.y); await pg.keyboard.press('a'); await pg.waitForTimeout(100);
  console.log('A on Qd8 -> attacked squares:', await pg.locator('#demo .cfx-marks i').count());
  await pg.screenshot({ path: OUT + 'play-attacks.png' });
  await pg.keyboard.press('s'); await pg.waitForTimeout(100);
  console.log('S -> squares painted:', await pg.locator('#demo .cfx-marks i').count());
  await pg.screenshot({ path: OUT + 'play-safe.png' });
  await pg.keyboard.press('d'); await pg.waitForTimeout(100);
  console.log('D -> undefended pieces:', await pg.locator('#demo .cfx-marks i').count(), await pg.evaluate(() => [...document.querySelectorAll('#demo .cfx-marks i')].map((i) => i.style.left + '/' + i.style.top).join(' ')));
  await pg.screenshot({ path: OUT + 'play-hanging.png' });
  await pg.keyboard.press('Escape'); console.log('Esc clears:', await pg.locator('#demo .cfx-marks i').count());
  // computer reply
  await pg.selectOption('#cpu', '2'); await pg.waitForTimeout(200);
  await clickMove('g1', 'f3'); await pg.waitForTimeout(3000);
  console.log('after Nf3 with computer:', await pg.textContent('#status'));
  // cursor image
  await pg.goto(`chrome-extension://${id}/options.html#cursor`); await pg.waitForTimeout(1200);
  await pg.setInputFiles('[data-sec="cursor"] input[type=file]', OUT + 'cur.png'); await pg.waitForTimeout(800);
  console.log('cursor css:', await pg.evaluate(() => (document.getElementById('cfx-skin').textContent.match(/cursor:url\("data:image\/png[^)]{0,30}/) || ['none'])[0]),
    '| stored bytes:', await pg.evaluate(() => new Promise((r) => chrome.storage.local.get('cursorImage', (v) => r((v.cursorImage || '').length)))));
  await pg.screenshot({ path: OUT + 'play-cursor.png' });
  console.log('errors', errs);
  await ctx.close();
})();
