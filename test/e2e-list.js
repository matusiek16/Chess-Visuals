const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
const PGN = `[White "tester"]\n[Black "rival"]\n[WhiteElo "1500"]\n[BlackElo "1480"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;
(async () => {
  const ctx = await chromium.launchPersistentContext(OUT + 'profile3', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1300, height: 950 } });
  await ctx.route('https://api.chess.com/**', (r) => {
    const u = r.request().url();
    if (u.endsWith('/archives')) return r.fulfill({ json: { archives: ['https://api.chess.com/pub/player/tester/games/2026/11', 'https://api.chess.com/pub/player/tester/games/2026/12'] } });
    const g = (n, opp, res) => ({ url: 'https://www.chess.com/game/live/' + n, pgn: PGN, rules: 'chess', time_class: 'blitz', end_time: 1765500000 + n,
      white: { username: 'tester', rating: 1500, result: res }, black: { username: opp, rating: 1480, result: res === 'win' ? 'checkmated' : 'win' } });
    return r.fulfill({ json: { games: u.endsWith('/12') ? [g(111, 'rival', 'win'), g(112, 'kasparov_fan', 'resigned')] : [g(100, 'old', 'agreed')] } });
  });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  // opened from popup on a chess.com game tab with id that is NOT finished/listed -> refused
  await pg.goto(`chrome-extension://${id}/analysis.html#game=999`); await pg.waitForTimeout(300);
  await pg.fill('#user', 'tester'); await pg.click('#loadGames'); await pg.waitForTimeout(800);
  console.log('unknown/ongoing id ->', await pg.textContent('#startMsg'));
  await pg.screenshot({ path: OUT + 'an-list.png' });
  await pg.goto('about:blank'); await pg.goto(`chrome-extension://${id}/analysis.html#game=111`); await pg.waitForTimeout(300);
  await pg.waitForSelector('#progress', { state: 'hidden', timeout: 60000 }); await pg.waitForTimeout(4000);
  console.log('user field:', await pg.inputValue('#user'), '| msg:', await pg.textContent('#startMsg'), '| games:', await pg.locator('[data-g]').count());
  console.log('finished id 111 -> review visible:', await pg.isVisible('#review'), '| last move:', (await pg.textContent('#moveList')).trim().slice(-20));
  console.log('errors', errs); await ctx.close();
})();
