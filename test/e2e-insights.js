// Learn → What to practise: with chess.com's public API mocked, the page fetches the last finished games, reviews them
// with Stockfish, shows tiles, a plan with links to lessons and puzzles, charts, opening tables, and turns the user's
// worst moves into puzzles. Results come back from the cache after a reload, without any network.
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/insights/';

// sample games: two engines of very different strength would be ideal; a weighted random mover is enough here
async function makeGames() {
  const { Chess } = await import(EXT + '/lib/chess.js');
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const games = [];
  for (let k = 0; k < 4; k++) {
    const c = new Chess(), me = k % 2 ? 'b' : 'w';
    let clk = { w: 180, b: 180 };
    const moves = [];
    while (!c.isGameOver() && c.history().length < 60) {
      const ms = c.moves({ verbose: true });
      ms.sort((a, b) => (VAL[b.captured] || 0) - (VAL[a.captured] || 0) + (rnd() - 0.5) * 6);
      const mv = c.move(ms[0]);
      clk[mv.color] = Math.max(1, clk[mv.color] - 2 - rnd() * 12);
      moves.push([mv.san, clk[mv.color]]);
    }
    const res = c.isCheckmate() ? (c.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2';
    const fmt = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
    const body = moves.map(([san, t], i) => `${i % 2 ? `${Math.floor(i / 2) + 1}...` : `${i / 2 + 1}.`} ${san} {[%clk ${fmt(t)}]}`).join(' ');
    const white = me === 'w' ? 'tester' : 'rival' + k, black = me === 'b' ? 'tester' : 'rival' + k;
    const pgn = `[Event "Live Chess"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${res}"]\n[TimeControl "180"]\n\n${body} ${res}`;
    const wr = res === '1-0' ? 'win' : res === '0-1' ? 'checkmated' : 'agreed', br = res === '0-1' ? 'win' : res === '1-0' ? 'checkmated' : 'agreed';
    games.push({ url: `https://www.chess.com/game/live/10000${k}`, pgn, time_class: 'blitz', rules: 'chess', end_time: 1765000000 + k * 1000,
      white: { username: white, rating: 1000, result: wr }, black: { username: black, rating: 1010, result: br } });
  }
  return games;
}

(async () => {
  fs.rmSync(OUT + 'profile', { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const games = await makeGames();
  const ctx = await chromium.launchPersistentContext(OUT + 'profile', { headless: false, deviceScaleFactor: 1,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1360, height: 900 } });
  let apiCalls = 0;
  await ctx.route('https://api.chess.com/**', (r) => {
    apiCalls++;
    const u = r.request().url();
    if (u.endsWith('/games/archives')) return r.fulfill({ json: { archives: ['https://api.chess.com/pub/player/tester/games/2026/12'] } });
    return r.fulfill({ json: { games } });
  });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  await new Promise((r) => setTimeout(r, 800));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  let fails = 0;
  const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(cond ? 'ok  ' : 'FAIL', name, extra); };
  await p.goto(`chrome-extension://${id}/insights.html`); await p.waitForFunction(() => window.__insights);
  await p.fill('#user', 'Tester'); await p.selectOption('#count', '10'); await p.selectOption('#depth', '8');
  await p.click('#go');
  await p.waitForFunction(() => window.__insights.records.length === 4 && document.querySelector('#prog').classList.contains('hidden'), null, { timeout: 240000 });
  const recs = await p.evaluate(() => window.__insights.records);
  ok('all four games reviewed', recs.length === 4);
  ok('colour of the user found in each game', recs.map((r) => r.color).join('') === 'bwbw' || recs.map((r) => r.color).sort().join('') === 'bbww', recs.map((r) => r.color).join(''));
  ok('mistakes counted and sorted into motifs', recs.every((r) => Object.values(r.motifs).reduce((a, b) => a + b, 0) === r.phase.open + r.phase.mid + r.phase.end));
  ok('mistakes in time trouble found from the PGN clock', recs.some((r) => r.time > 0), recs.map((r) => r.time).join(','));
  const tiles = await p.$$eval('#tiles .tile', (t) => t.length);
  ok('five summary tiles', tiles === 5);
  const plan = await p.$$eval('#recs .rec', (r) => r.map((x) => ({ t: x.querySelector('.font-bold').textContent, links: [...x.querySelectorAll('a')].map((a) => a.getAttribute('href')) })));
  ok('a plan with links', plan.length >= 1 && plan.some((x) => x.links.length), JSON.stringify(plan.map((x) => x.t)));
  ok('plan links go to real lessons and puzzle themes', await p.evaluate(async (links) => {
    const { LESSONS } = await import('./course-data.js');
    return links.every((l) => (l.startsWith('course.html#lesson=') ? LESSONS.some((x) => x.id === l.split('=')[1]) : true));
  }, plan.flatMap((x) => x.links)));
  ok('accuracy bars, one per game', (await p.$$eval('#acc span', (s) => s.length)) === 4);
  ok('opening tables filled', (await p.$$eval('#openW tr, #openB tr', (r) => r.length)) >= 4);

  // the trainer: a wrong move is refused, the best one is accepted
  const t = await p.evaluate(() => { const tr = window.__insights.tr; return { n: tr.list.length, e: tr.cur }; });
  ok('own mistakes turned into puzzles', t.n > 0, t.n + ' positions');
  if (t.n) {
    const wrong = await p.evaluate((e) => {
      const tr = window.__insights.tr, ms = tr.chess.moves({ verbose: true }).filter((m) => m.from + m.to + (m.promotion || '') !== e.best && m.from + m.to + (m.promotion || '') !== e.alt);
      window.__insights.trMove(ms[0].from, ms[0].to, ms[0].promotion); return tr.done;
    }, t.e);
    ok('a wrong move is not accepted', wrong === false);
    await p.waitForTimeout(800);
    const right = await p.evaluate((e) => { window.__insights.trMove(e.best.slice(0, 2), e.best.slice(2, 4), e.best[4]); return window.__insights.tr.done; }, t.e);
    ok('the best move solves it', right === true);
  }
  await p.screenshot({ path: OUT + 'insights.png', fullPage: true });

  // reload: results straight from the cache, no new API calls
  const calls = apiCalls;
  await p.reload(); await p.waitForFunction(() => window.__insights);
  await p.waitForTimeout(500);
  ok('results restored from cache without the network', (await p.evaluate(() => window.__insights.records.length)) === 4 && apiCalls === calls);
  ok('no page errors', !errs.length, JSON.stringify(errs));
  console.log(fails ? `FAILED ${fails}` : 'all ok', 'errors', errs);
  await ctx.close();
})();
