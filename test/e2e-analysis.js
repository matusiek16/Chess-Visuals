const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
const OPERA = `[Event "Opera Game"]\n[White "Morphy"]\n[Black "Duke & Count"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
(async () => {
  const ctx = await chromium.launchPersistentContext(OUT + 'profile2', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1300, height: 950 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(`chrome-extension://${id}/analysis.html`); await pg.waitForTimeout(500);
  // ongoing game must be rejected
  await pg.fill('#pgn', '[Result "*"]\n1. e4 e5 2. Nf3 *'); await pg.click('#analysePgn'); await pg.waitForTimeout(200);
  console.log('ongoing ->', await pg.textContent('#startMsg'));
  await pg.fill('#pgn', OPERA); await pg.click('#analysePgn');
  const t0 = Date.now();
  await pg.waitForSelector('#progress', { state: 'hidden', timeout: 120000 }); await pg.waitForTimeout(300);
  console.log('analysis took', Date.now() - t0, 'ms');
  await pg.screenshot({ path: OUT + 'an-start.png' });
  // step to the queen sac 16.Qb8+ (ply 31)
  await pg.click('.mv[data-ply="30"]'); await pg.waitForTimeout(200);
  await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(250);
  await pg.screenshot({ path: OUT + 'an-qb8.png' });
  console.log('current card:', (await pg.textContent('#current')).replace(/\s+/g, ' ').slice(0, 160));
  // go to black's mistake 9...b5 (ply 18) and retry
  await pg.click('.mv[data-ply="18"]'); await pg.waitForTimeout(200);
  await pg.screenshot({ path: OUT + 'an-mistake.png' });
  await pg.click('[data-act=retry]'); await pg.waitForTimeout(200);
  const best = await pg.evaluate(() => window.__review.review.moves[17].best.pv[0]);
  await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(100);
  const box = await pg.locator('#board').boundingBox();
  const at = (sq) => { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return { x: box.x + (f + 0.5) * box.width / 8, y: box.y + (7 - r + 0.5) * box.height / 8 }; };
  let p = at(best.slice(0, 2)); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(100);
  console.log('hints shown:', await pg.locator('#board .hint, #board .capture-hint').count());
  p = at(best.slice(2, 4)); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(300);
  console.log('retry result:', await pg.textContent('#current [role=alert]'));
  await pg.screenshot({ path: OUT + 'an-retry.png' });
  // chess.com public API list (finished games only)
  await pg.click('[data-act=back]'); await pg.click('#newBtn');
  await pg.fill('#user', 'hikaru'); await pg.click('#loadGames');
  await pg.waitForSelector('[data-g], #startMsg:not(.hidden)', { timeout: 30000 }).catch(() => {});
  console.log('games listed:', await pg.locator('[data-g]').count());
  await pg.screenshot({ path: OUT + 'an-list.png' });
  console.log('errors', errs);
  await ctx.close();
})();
