// Puzzle trainer (Learn → Puzzles): loads the bundled puzzles, solving raises the rating, a wrong move lowers it,
// the solution plays out, themes filter, a mate other than the stored one is accepted, settings page and popup link it
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/pzt/';
(async () => {
  fs.rmSync(OUT + 'profile', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile', { headless: false, deviceScaleFactor: 1,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1280, height: 820 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  await new Promise((r) => setTimeout(r, 1000));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const ok = (name, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', name, extra);
  const S = () => p.evaluate(() => { const s = window.__puzzles.st, t = window.__puzzles.stats; return { id: s.p.id, moves: s.moves, step: s.step, state: s.state, failed: s.failed, rating: t.rating, solved: t.solved, failedN: t.failed, orient: s.orient }; });
  const waitPlay = () => p.waitForFunction(() => window.__puzzles && window.__puzzles.st.state === 'play' && !window.__puzzles.st.busy, null, { timeout: 8000 });
  await p.goto(`chrome-extension://${id}/puzzles.html`); await waitPlay();
  ok('puzzles loaded', await p.evaluate(() => window.__puzzles.db.list.length > 20000), await p.evaluate(() => window.__puzzles.db.list.length));
  let s = await S();
  ok('opponent moved first, solver plays the other side', s.step === 1);
  ok('board faces the solver', (await p.evaluate(() => document.getElementById('board').classList.contains('flipped'))) === (s.orient === 'b'));
  const r0 = s.rating;
  for (let i = s.step; i < s.moves.length; i += 2) { await p.evaluate((u) => window.__puzzles.tryMove(u.slice(0, 2), u.slice(2, 4)), s.moves[i]); await p.waitForTimeout(600); }
  s = await S();
  ok('solved', s.state === 'done' && s.solved === 1 && s.rating > r0, `${r0} -> ${s.rating}`);

  // wrong move with a real mouse drag
  await p.click('#nextBtn'); await waitPlay();
  const w = await p.evaluate(() => { const s = window.__puzzles.st; const exp = s.moves[s.step];
    const bad = s.chess.moves({ verbose: true }).find((m) => m.from + m.to !== exp.slice(0, 4) && !m.san.includes('#')); return { from: bad.from, to: bad.to, orient: s.orient }; });
  const b = await p.evaluate(() => { const r = document.getElementById('board').getBoundingClientRect(); return { x: r.left, y: r.top, s: r.width / 8 }; });
  const pt = (sq) => { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1, fl = w.orient === 'b'; return [b.x + ((fl ? 7 - f : f) + 0.5) * b.s, b.y + ((fl ? r : 7 - r) + 0.5) * b.s]; };
  const r1 = (await S()).rating;
  await p.mouse.move(...pt(w.from)); await p.mouse.down(); await p.mouse.move(...pt(w.to), { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(900);
  s = await S();
  ok('wrong move: failed, rating down, piece back', s.failed && s.rating < r1 && s.state === 'play'
    && !!(await p.evaluate((sq) => document.querySelector(`#board .piece.square-${sq.charCodeAt(0) - 96}${sq[1]}`), w.from)), `${r1} -> ${s.rating}`);
  await p.click('#solBtn'); await p.waitForFunction(() => window.__puzzles.st.state === 'done', null, { timeout: 15000 });
  ok('solution plays to the end', (await S()).step === s.moves.length);

  // theme filter
  await p.selectOption('#theme', 'mateIn1'); await waitPlay();
  s = await S();
  ok('theme filter (mate in 1)', await p.evaluate(() => window.__puzzles.st.p.th.has('mateIn1')));
  // any mate is accepted: find a mating move and play it
  const mate = await p.evaluate(() => { const s = window.__puzzles.st; return s.chess.moves({ verbose: true }).find((m) => m.san.includes('#')); });
  await p.evaluate((m) => window.__puzzles.tryMove(m.from, m.to), mate); await p.waitForTimeout(400);
  ok('a mating move solves it', (await S()).state === 'done');
  // rating is kept after a reload
  const kept = (await S()).rating;
  await p.reload(); await waitPlay();
  ok('rating kept after reload', (await S()).rating === kept && (await p.$eval('#theme', (e) => e.value)) === 'mateIn1');

  // settings: Learn group with Puzzles and Analyzer, Checkmate page with the effect picker
  await p.goto(`chrome-extension://${id}/options.html#puzzles`); await p.waitForTimeout(700);
  ok('settings: puzzles page links the trainer', !!(await p.$('a[href="puzzles.html"]')));
  const nav = await p.evaluate(() => window.CFX.NAV.map((g) => [g.label, g.pages.map((x) => x.id)]));
  const learn = nav.find((g) => g[0] === 'Learn');
  ok('settings: Learn group holds the course, coach, puzzles, what to practise and the Analyzer', learn && learn[1].join() === 'course,coach,puzzles,insights,analyzer' && !nav.find((g) => g[0] === 'Essentials')[1].includes('analyzer'), JSON.stringify(nav));
  ok('settings: Checkmate page with an effect choice', (await p.evaluate(() => { const sec = window.CFX.SCHEMA.find((x) => x.id === 'mate'); return sec.title === 'Mat' && sec.items.some((i) => i.key === 'mateEffect'); })));
  const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup.html`); await pop.waitForTimeout(400);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), pop.click('#puzzles')]);
  ok('popup opens the trainer', /puzzles\.html$/.test(tab.url()), tab.url());
  console.log('errors', errs);
  await ctx.close();
})();
