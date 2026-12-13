// Walks every extension page in English mode and prints text that has no translation yet.
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
const OPERA = `[Event "Opera Game"]\n[White "Morphy"]\n[Black "Duke & Count"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
(async () => {
  fs.rmSync(OUT + 'profile-i18n', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile-i18n', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1300, height: 950 } });
  await ctx.route('https://api.chess.com/**', (r) => r.fulfill({ status: 403, body: '' }));
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const base = `chrome-extension://${id}/`;
  const all = new Set(); const errs = [];
  const grab = async (pg) => (await pg.evaluate(() => [...CFXI18N.missing])).forEach((s) => all.add(s));
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => { all.add('[dialog] ' + d.message()); d.dismiss(); });
  await pg.goto(base + 'options.html'); await pg.waitForTimeout(400);
  await pg.evaluate(() => chrome.storage.sync.set({ lang: 'en', reviewButton: true }));
  await pg.waitForTimeout(800);
  const pages = await pg.$$eval('[data-page]', (a) => a.map((x) => x.dataset.page));
  for (const p of pages) { await pg.click(`[data-page="${p}"]`); await pg.waitForTimeout(150);
    // reveal showIf rows: flip every select to each option briefly is too much; just open the selects' text
  }
  // turn on the options that reveal hidden rows
  await pg.evaluate(() => chrome.storage.sync.set({ captureFx: 'random', particleColors: 'custom', cursor: 'image', boardTheme: 'custom', pieceSet: 'url', arrowColorMode: 'custom', fonts: 'custom', uiFont: 'custom', coordFont: 'custom', fxFont: 'custom', pageBg: 'gradient' }));
  await pg.reload(); await pg.waitForTimeout(800);
  for (const p of pages) { await pg.click(`[data-page="${p}"]`); await pg.waitForTimeout(120); }
  await pg.fill('#search', 'zzzz'); await pg.waitForTimeout(150); await pg.fill('#search', 'arrow'); await pg.waitForTimeout(150);
  await pg.fill('#search', ''); 
  // preview board
  await pg.selectOption('#cpu', '2').catch(() => {}); await pg.waitForTimeout(200);
  await pg.click('[data-do="reset"]').catch(() => {}); await pg.waitForTimeout(200);
  await grab(pg);
  await pg.screenshot({ path: OUT + 'en-options.png' });
  // popup
  await pg.goto(base + 'popup.html'); await pg.setViewportSize({ width: 340, height: 700 }); await pg.waitForTimeout(600); await grab(pg);
  await pg.screenshot({ path: OUT + 'en-popup.png' });
  await pg.setViewportSize({ width: 1300, height: 950 });
  // analysis
  await pg.goto(base + 'analysis.html#game=123'); await pg.waitForTimeout(600); await grab(pg);
  await pg.fill('#pgn', '[Result "*"]\n1. e4 e5 2. Nf3 *'); await pg.click('#analysePgn'); await pg.waitForTimeout(200); await grab(pg);
  await pg.fill('#pgn', 'garbage 1. Zz9'); await pg.click('#analysePgn'); await pg.waitForTimeout(200); await grab(pg);
  await pg.fill('#user', 'someone'); await pg.click('#loadGames'); await pg.waitForTimeout(1200); await grab(pg);
  await pg.fill('#pgn', OPERA); await pg.click('#analysePgn');
  await pg.waitForTimeout(700); await grab(pg);
  await pg.waitForSelector('#progress', { state: 'hidden', timeout: 120000 }); await pg.waitForTimeout(300);
  for (let i = 0; i <= 33; i++) { await pg.click(`.mv[data-ply="${i}"]`).catch(() => {}); await pg.waitForTimeout(40); await grab(pg); }
  await pg.click('.mv[data-ply="0"]').catch(() => {}); await pg.click('[data-act=best]').catch(() => {}); await pg.waitForTimeout(100); await grab(pg);
  await pg.click('.mv[data-ply="18"]'); await pg.waitForTimeout(100); await pg.click('[data-act=best]').catch(() => {}); await grab(pg);
  await pg.click('[data-act=retry]'); await pg.waitForTimeout(150); await grab(pg);
  await pg.evaluate(() => window.scrollTo(0, 0));
  const box = await pg.locator('#board').boundingBox();
  const at = (sq) => { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return { x: box.x + (f + 0.5) * box.width / 8, y: box.y + (7 - r + 0.5) * box.height / 8 }; };
  for (let k = 0; k < 3; k++) { let p = at('a7'); await pg.mouse.click(p.x, p.y); p = at('a6'); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(150); await grab(pg); }
  await pg.click('[data-act=answer]').catch(() => {}); await pg.waitForTimeout(100); await grab(pg);
  const best = await pg.evaluate(() => window.__review.review.moves[17].best.pv[0]);
  let p = at(best.slice(0, 2)); await pg.mouse.click(p.x, p.y); p = at(best.slice(2, 4)); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(200); await grab(pg);
  await pg.screenshot({ path: OUT + 'en-analysis.png' });
  const list = [...all].filter((s) => !/^[\d.\s…+#=O\-a-hxNBRQK]+$/.test(s) && !/^[a-h]?[1-8]?$/.test(s));
  fs.writeFileSync(OUT + 'missing.txt', list.join('\n'));
  console.log(list.length, 'missing; errors', errs);
  await ctx.close();
})();
