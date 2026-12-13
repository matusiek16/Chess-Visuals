// Landing effect also for a piece dropped without a move (illegal square, or back on its own square),
// once (not twice) for a legal drag move, and not for a plain click on a piece
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
(async () => {
  fs.rmSync(OUT + 'profile-land', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile-land', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 700, height: 600 } });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(__dirname + '/chesscom-mock.html', 'utf8') }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const set = (o) => sw.evaluate((v) => chrome.storage.sync.set(v), o);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const ok = (name, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', name, extra);
  await set({ landing: 'ripple', moveTrail: 'none', captureEnabled: false });
  await page.goto('https://www.chess.com/game/live/1'); await page.waitForTimeout(700);
  await page.evaluate(() => {
    const b = document.querySelector('wc-chess-board');
    b.querySelectorAll('.piece').forEach((p) => p.remove());
    for (const [t, sq] of [['wk', '51'], ['bk', '58'], ['wn', '33']]) { const d = document.createElement('div'); d.className = `piece ${t} square-${sq}`; b.appendChild(d); }
  });
  await page.waitForTimeout(150);
  // counts what landing put on our layer during the action
  const run = async (fn, arg) => {
    await page.evaluate(() => { window.__n = 0; const l = document.querySelector('.cfx-layer'); l.replaceChildren();
      window.__mo && window.__mo.disconnect(); window.__mo = new MutationObserver((ms) => ms.forEach((m) => (window.__n += m.addedNodes.length))); window.__mo.observe(l, { childList: true }); });
    await page.evaluate(fn, arg); await page.waitForTimeout(350);
    return page.evaluate(() => window.__n);
  };
  const DRAG = async ([moveTo, ghost]) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const n = document.querySelector('.piece.wn');
    let g = n;
    if (ghost) { g = document.createElement('div'); g.className = n.className + ' dragging'; n.parentNode.appendChild(g); } else n.classList.add('dragging');
    const sz = n.parentNode.clientWidth / 8;
    for (let i = 1; i <= 4; i++) { g.style.transform = `translate(${i * sz * 0.3}px, ${-i * sz * 0.2}px)`; await wait(20); }
    if (ghost) g.remove(); else { g.classList.remove('dragging'); g.style.transform = ''; }
    if (moveTo) n.classList.replace(n.className.match(/square-\d\d/)[0], 'square-' + moveTo);
  };
  ok('drop in the air lands', (await run(DRAG, [null, false])) > 0);
  ok('drop in the air lands (drag copy)', (await run(DRAG, [null, true])) > 0);
  // a legal move dragged must add exactly what the same move made by click adds
  const dragMove = await run(DRAG, ['54', false]);
  const clickMove = await run(() => { const n = document.querySelector('.piece.wn'); n.classList.replace('square-54', 'square-33'); });
  ok('legal drag move lands once, not twice', dragMove === clickMove && dragMove > 0, `${dragMove} vs ${clickMove}`);
  ok('a click on a piece: nothing', (await run(async () => {
    // like the settings preview: the piece jumps under the pointer on press and back on release
    const n = document.querySelector('.piece.wn'), sz = n.parentNode.clientWidth / 8;
    n.classList.add('dragging'); n.style.transform = `translate(${sz * 0.4}px, ${sz * 0.3}px)`;
    await new Promise((r) => setTimeout(r, 60)); n.style.transform = ''; n.classList.remove('dragging');
  })) === 0);
  await set({ landingDrop: false }); await page.waitForTimeout(200);
  ok('option off: air drop does nothing', (await run(DRAG, [null, false])) === 0);
  ok('option off: a move still lands', (await run(DRAG, ['54', false])) > 0);
  await set({ landing: 'none', landingDrop: true }); await page.waitForTimeout(200);
  ok('landing "none": nothing', (await run(DRAG, [null, false])) === 0);
  console.log('errors', errs);
  await ctx.close();
})();
