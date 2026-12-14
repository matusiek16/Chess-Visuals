// Settings → Mini menu: choose which rows the toolbar popup shows and in what order, with a live preview
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/pm/';
(async () => {
  fs.rmSync(OUT + 'profile', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile', { headless: false, deviceScaleFactor: 1,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1400, height: 900 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  await new Promise((r) => setTimeout(r, 1000));
  const errs = [];
  const ok = (name, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', name, extra);
  const rows = (page) => page.$$eval('[data-item]', (r) => r.map((x) => x.dataset.item));

  const pop = await ctx.newPage(); pop.on('pageerror', (e) => errs.push('popup: ' + e.message));
  await pop.goto(`chrome-extension://${id}/popup.html`); await pop.waitForTimeout(500);
  const def = await rows(pop);
  ok('default popup: the old one plus the new Learn pages', def.join() === 'arrows,animations,effect,moves,board,background,glass,hints,coords,sound,course,coach,puzzles,insights,analyzer,mate,perf,chat,preset,lang,all', def.join());
  ok('default popup: capture button and filled selects', !!(await pop.$('#test')) && (await pop.$$eval('select[data-k="captureFx"] option', (o) => o.length)) > 3 && (await pop.$$eval('#preset option', (o) => o.length)) > 3);

  const opt = await ctx.newPage(); opt.on('pageerror', (e) => errs.push('options: ' + e.message));
  await opt.goto(`chrome-extension://${id}/options.html#popup`); await opt.waitForTimeout(900);
  ok('settings page has the editor and the preview', (await opt.$$('[data-list] [data-id]')).length === 29 && !!(await opt.$('iframe[data-prev]')));
  ok('board preview column hidden here', await opt.$eval('#previewCol', (e) => e.classList.contains('hidden')));
  // switch off Arrows, switch on FPS counter, move Sound to the top of Visuals
  await opt.click('[data-id="arrows"] [data-on]'); await opt.waitForTimeout(150);
  await opt.click('[data-id="fps"] [data-on]'); await opt.waitForTimeout(150);
  for (let i = 0; i < 8; i++) { await opt.click('[data-id="sound"] [data-up]'); await opt.waitForTimeout(60); }
  await opt.waitForTimeout(700);
  const stored = await opt.evaluate(() => new Promise((r) => chrome.storage.sync.get('popupItems', (v) => r(v.popupItems))));
  ok('saved', !stored.includes('arrows') && stored.includes('fps') && stored.indexOf('sound') === 0, stored.join());
  const frame = opt.frame({ url: /popup\.html/ });
  const inFrame = await frame.$$eval('[data-item]', (r) => r.map((x) => x.dataset.item));
  ok('live preview follows', inFrame[0] === 'sound' && !inFrame.includes('arrows') && inFrame.includes('fps'), inFrame.join());
  await opt.evaluate(() => document.querySelector('[data-list]').scrollIntoView()); await opt.waitForTimeout(300); await opt.screenshot({ path: OUT + 'editor.png' });

  await pop.reload(); await pop.waitForTimeout(500);
  const now = await rows(pop);
  ok('popup shows the new choice', now[0] === 'sound' && !now.includes('arrows') && now.includes('fps'), now.join());
  // a toggle in the popup still works
  await pop.click('[data-item="fps"] input'); await pop.waitForTimeout(200);
  ok('popup toggle saves', await pop.evaluate(() => new Promise((r) => chrome.storage.sync.get('perfFps', (v) => r(v.perfFps)))));
  const [tab] = await Promise.all([ctx.waitForEvent('page'), pop.click('[data-item="puzzles"] a')]);
  ok('popup link opens the page', /puzzles\.html/.test(tab.url())); await tab.close();
  // without the capture button and with no rows
  await opt.evaluate(() => chrome.storage.sync.set({ popupItems: [] })); await pop.reload(); await pop.waitForTimeout(400);
  ok('empty menu says so', (await rows(pop)).length === 0 && !(await pop.$('#test')) && /pust|empty/i.test(await pop.textContent('#menu')));
  console.log('errors', errs);
  await ctx.close();
})();
