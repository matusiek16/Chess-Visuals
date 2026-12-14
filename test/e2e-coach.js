// Learn → Play the coach: Stockfish answers, the coach rates moves, a bad move offers a takeback, hints, resign,
// the finished game opens in the Analyzer, an unfinished game survives a reload, levels behave, and the Learn pages
// are linked from the settings page and the popup.
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/coach/';
(async () => {
  fs.rmSync(OUT + 'profile', { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile', { headless: false, deviceScaleFactor: 1,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1360, height: 900 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  await new Promise((r) => setTimeout(r, 800));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  p.on('dialog', (d) => d.accept());
  let fails = 0;
  const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(cond ? 'ok  ' : 'FAIL', name, extra); };
  const S = () => p.evaluate(() => { const s = window.__coach.st; return { h: s.chess.history(), you: s.you, busy: s.busy, over: s.over, cls: s.cls, on: s.on }; });
  const idle = (n) => p.waitForFunction((n) => { const s = window.__coach.st; return s.chess.history().length >= n && !s.busy; }, n, { timeout: 30000 });

  await p.goto(`chrome-extension://${id}/coach.html`); await p.waitForFunction(() => window.__coach);
  // level choice: full strength always plays the engine's top move; the lowest level sometimes does not
  const pick = await p.evaluate(() => {
    const { pickMove, LEVELS } = window.__coach;
    const lines = [{ score: { cp: 50 }, pv: ['e2e4'] }, { score: { cp: 20 }, pv: ['d2d4'] }, { score: { cp: -300 }, pv: ['g2g4'] }];
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const count = (lvl) => { const c = {}; for (let i = 0; i < 400; i++) { const u = pickMove(lines, lvl, fen); c[u] = (c[u] || 0) + 1; } return c; };
    return { top: count(LEVELS[10]), low: count(LEVELS[0]) };
  });
  ok('full strength always plays the best move', pick.top.e2e4 === 400, JSON.stringify(pick.top));
  ok('the weakest level plays other moves too', (pick.low.e2e4 || 0) < 400 && Object.keys(pick.low).length > 3, JSON.stringify(pick.low));

  await p.click('#colorPick [data-c="w"]');
  await p.click('#startBtn');
  await p.evaluate(() => window.__coach.userMove('e2', 'e4'));
  await idle(2);
  await p.waitForFunction(() => window.__coach.st.cls[0], null, { timeout: 20000 });
  let s = await S();
  ok('Stockfish answers', s.h.length === 2, s.h.join(' '));
  ok('the coach rated 1.e4 as a good move', ['best', 'excellent', 'good', 'book'].includes(s.cls[0]), s.cls[0]);
  // a clear blunder: give the queen away
  await p.evaluate(() => window.__coach.userMove('d1', 'h5'));
  await idle(4);
  // a queen move to a square where Black can simply take it
  const blunder = await p.evaluate(async () => {
    const { Chess } = await import('./lib/chess.js');
    const c = window.__coach.st.chess;
    return c.moves({ verbose: true }).find((m) => {
      if (m.piece !== 'q' || m.captured) return false;
      const x = new Chess(c.fen()); x.move(m);
      return x.moves({ verbose: true }).some((r) => r.to === m.to);
    });
  });
  if (blunder) {
    const before = (await S()).h.length;
    await p.evaluate((m) => window.__coach.userMove(m.from, m.to), blunder);
    await p.waitForFunction((n) => window.__coach.st.cls[n], before, { timeout: 30000 });
    s = await S();
    ok('a queen blunder is called out', ['blunder', 'mistake'].includes(s.cls[before]), s.cls[before] + ' ' + await p.textContent('#bubble'));
    const acts = await p.textContent('#coachActions');
    ok('the coach offers a takeback and the better move', /Cofnij|Take back/.test(acts) && /lepszy|better/.test(acts), acts);
    await idle(before + 2);
    await p.click('#coachActions [data-a="0"]');
    s = await S();
    ok('takeback goes back to before the blunder, your turn', s.h.length === before && s.h.length % 2 === 0, s.h.join(' '));
  } else ok('found a blunder to test', false);

  // hint marks a piece, then shows the move
  await p.click('#hintBtn');
  await p.waitForFunction(() => document.querySelector('#board .mark.tip'), null, { timeout: 20000 });
  ok('hint marks the piece to move', true);
  await p.click('#hint2'); await p.waitForTimeout(200);
  ok('then shows the whole move as an arrow', !!(await p.$('#board svg.arrows polygon')));

  // the unfinished game survives a reload
  const hist = (await S()).h;
  await p.reload(); await p.waitForFunction(() => window.__coach && window.__coach.st.on);
  ok('unfinished game restored after reload', JSON.stringify((await S()).h) === JSON.stringify(hist), (await S()).h.join(' '));

  // a real drag on the board also moves
  const mv = await p.evaluate(() => { const c = window.__coach.st.chess; const m = c.moves({ verbose: true }).find((x) => x.piece === 'n') || c.moves({ verbose: true })[0]; return { from: m.from, to: m.to }; });
  const b = await p.evaluate(() => { const r = document.getElementById('board').getBoundingClientRect(); return { x: r.left, y: r.top, s: r.width / 8 }; });
  const pt = (sq) => { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return [b.x + (f + 0.5) * b.s, b.y + (7 - r + 0.5) * b.s]; };
  const n0 = hist.length;
  await p.mouse.move(...pt(mv.from)); await p.mouse.down(); await p.mouse.move(...pt(mv.to), { steps: 6 }); await p.mouse.up();
  await idle(n0 + 2);
  ok('drag-and-drop move played, opponent answered', (await S()).h.length === n0 + 2);

  // resign, then the Analyzer opens with this game
  await p.click('#resignBtn');
  s = await S();
  ok('resign ends the game as a loss', s.over === 'loss' && await p.isVisible('#endBox'));
  const stats = await p.evaluate(() => new Promise((r) => chrome.storage.local.get('coachStats', (v) => r(v.coachStats))));
  ok('result counted per level', stats && stats['4'] && stats['4'].l === 1, JSON.stringify(stats));
  await p.click('#analyseBtn');
  await p.waitForURL(/analysis\.html/);
  await p.waitForFunction(() => window.__review && window.__review.review, null, { timeout: 120000 });
  ok('the Analyzer reviews the coach game', await p.evaluate((n) => window.__review.game.plies.length === n, n0 + 2));

  // links: settings page Learn group and popup
  await p.goto(`chrome-extension://${id}/options.html`); await p.waitForTimeout(500);
  const nav = await p.$$eval('[data-page]', (a) => a.map((x) => x.dataset.page));
  ok('settings list the new Learn pages', ['course', 'coach', 'insights'].every((x) => nav.includes(x)), nav.join(','));
  await p.click('[data-page="coach"]'); await p.waitForTimeout(200);
  ok('coach settings page links to the coach', !!(await p.$('a.btn-main[href="coach.html"]')));
  await p.goto(`chrome-extension://${id}/popup.html`); await p.waitForTimeout(500);
  const links = await p.$$eval('[data-page]', (a) => a.map((x) => x.dataset.page));
  ok('popup links the course, the coach and "what to practise"', ['course.html', 'coach.html', 'insights.html'].every((x) => links.includes(x)), links.join(','));
  // every Learn page has the shared tab bar
  for (const pg of ['course', 'coach', 'insights', 'puzzles', 'analysis']) {
    await p.goto(`chrome-extension://${id}/${pg}.html`); await p.waitForTimeout(300);
    ok(`${pg}: Learn tabs, this one marked`, (await p.$$eval('.learn-tab', (t) => t.length)) === 5 && !!(await p.$(`.learn-tab.on[href="${pg}.html"]`)));
  }
  ok('no page errors', !errs.length, JSON.stringify(errs));
  console.log(fails ? `FAILED ${fails}` : 'all ok', 'errors', errs);
  await ctx.close();
})();
