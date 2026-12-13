// "Nuke mate": starts only on a mate that has just been played, respects the "who" and "where" options
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/mt/';
(async () => {
  fs.rmSync(OUT + 'profile', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile', { headless: false, deviceScaleFactor: 1,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1200, height: 720 } });
  const mock = fs.readFileSync(__dirname + '/chesscom-site-mock.html', 'utf8');
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ contentType: 'text/html', body: mock }));
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  await new Promise((r) => setTimeout(r, 1200));
  for (const p of ctx.pages()) await p.close().catch(() => {});
  const opt = await ctx.newPage(); await opt.goto(`chrome-extension://${id}/popup.html`);
  const set = (o) => opt.evaluate((v) => chrome.storage.sync.set(v), o);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const ok = (name, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', name, extra);
  const shown = () => page.evaluate(() => !!document.getElementById('cfx-mate'));
  // a chess.com-style move list: <wc-simple-move-list> with .node.white-move / .black-move
  const list = (moves) => page.evaluate((ms) => {
    document.querySelector('wc-simple-move-list')?.remove();
    const l = document.createElement('wc-simple-move-list'); document.body.append(l);
    ms.forEach((m, i) => { const d = document.createElement('div'); d.className = `node main-line-ply ${i % 2 ? 'black' : 'white'}-move`; d.textContent = m; l.append(d); });
  }, moves);
  const push = (m, side) => page.evaluate(([m, side]) => {
    const d = document.createElement('div'); d.className = `node main-line-ply ${side}-move`;
    d.innerHTML = m.startsWith('Q') ? `<span data-figurine="Q"></span>${m.slice(1)}` : m;
    document.querySelector('wc-simple-move-list').append(d);
  }, [m, side]);
  const go = async (url, moves) => { await page.goto(url); await list(moves); await page.waitForTimeout(700); };

  await go('https://www.chess.com/game/live/1', ['e4', 'e5', 'Bc4', 'Nc6']);
  await push('Qh5', 'white'); await page.waitForTimeout(800);
  ok('off by default', !(await shown()));

  await set({ mateFx: true, mateSound: false }); await page.waitForTimeout(300);
  await go('https://www.chess.com/game/live/1', ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']);
  await push('Qxf7#', 'white'); await page.waitForTimeout(900);
  ok('my mate starts the show', await shown());
  await page.mouse.click(600, 360); await page.waitForTimeout(600);
  ok('click skips it', !(await shown()));
  await page.waitForTimeout(1200);
  ok('does not repeat for the same move', !(await shown()));

  await go('https://www.chess.com/game/live/2', ['f3', 'e5', 'g4']);
  await push('Qh4#', 'black'); await page.waitForTimeout(900);
  ok('mate against me: nothing (when = mine)', !(await shown()));

  await go('https://www.chess.com/game/live/3', ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
  await page.waitForTimeout(1200);
  ok('opening a finished game: nothing', !(await shown()));

  await set({ mateWho: 'any' });
  await go('https://www.chess.com/game/live/4', ['f3', 'e5', 'g4']);
  await push('Qh4#', 'black'); await page.waitForTimeout(900);
  ok('any mate (when = any)', await shown());
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  ok('a key skips it', !(await shown()));

  await go('https://www.chess.com/puzzles/rated', ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']);
  await push('Qxf7#', 'white'); await page.waitForTimeout(900);
  ok('puzzles: nothing (where = games)', !(await shown()));
  await set({ mateScope: 'all' }); await page.waitForTimeout(300);
  await go('https://www.chess.com/puzzles/rated', ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']);
  await push('Qxf7#', 'white'); await page.waitForTimeout(900);
  ok('puzzles with where = all', await shown());

  await go('https://www.chess.com/game/live/5', ['e4', 'e5']);
  await push('Nf3+', 'white'); await page.waitForTimeout(900);
  ok('a check is not a mate', !(await shown()));

  console.log('errors', errs);
  await ctx.close();
})();
