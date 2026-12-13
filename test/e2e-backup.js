// Fresh install opens the settings with "load backup"; changes write Downloads/Chess Essentials/chess-visuals-ustawienia.json
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
(async () => {
  fs.rmSync(OUT + 'profile-bk', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile-bk', { headless: false, deviceScaleFactor: 2, locale: 'pl-PL',
    args: ['--headless=new', '--lang=pl', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1300, height: 800 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  console.log('id from key matches:', sw.url().includes(id));
  // the install tab
  let pg = ctx.pages().find((p) => p.url().includes('options.html'));
  for (let i = 0; !pg && i < 20; i++) { await new Promise((r) => setTimeout(r, 200)); pg = ctx.pages().find((p) => p.url().includes('options.html')); }
  console.log('options opened on install:', !!pg);
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.waitForTimeout(800);
  console.log('restore card visible:', await pg.isVisible('#restore'));
  await pg.screenshot({ path: OUT + 'restore-card.png' });
  // a change while the card is open must not overwrite an old backup
  await sw.evaluate(() => chrome.storage.sync.set({ glow: 2 }));
  await pg.waitForTimeout(5000);
  console.log('downloads while fresh:', (await sw.evaluate(() => chrome.downloads.search({}))).length);
  // load a backup file
  const backup = OUT + 'backup-in.json';
  fs.writeFileSync(backup, JSON.stringify({ chessFx: 1, settings: { arrowStyle: 'neon', arrowWidth: 1.7, captureFx: 'explosion' }, cursorImage: 'data:image/png;base64,iVBORw0KGgo=' }));
  await pg.setInputFiles('#importFile', backup); await pg.waitForTimeout(500);
  const st = await sw.evaluate(async () => ({ s: await chrome.storage.sync.get(['arrowStyle', 'arrowWidth', 'captureFx']), l: await chrome.storage.local.get(null) }));
  console.log('restored:', JSON.stringify(st.s), '| cursor image:', !!st.l.cursorImage, '| fresh flag:', !!st.l.cfxFreshInstall, '| card hidden:', !(await pg.isVisible('#restore')));
  // backup is written after a change
  await sw.evaluate(() => { globalThis.__dl = []; chrome.downloads.onCreated.addListener((d) => __dl.push(['created', d.filename || d.url.slice(0, 30)]));
    chrome.downloads.onChanged.addListener((d) => __dl.push(['changed', JSON.stringify(d.state || d.filename || d.error || '')])); });
  await sw.evaluate(() => chrome.storage.sync.set({ arrowWidth: 1.2 }));
  await pg.waitForTimeout(5500);
  const dl = await sw.evaluate(() => new Promise((r) => chrome.downloads.search({}, r)));
  console.log('download events:', JSON.stringify(await sw.evaluate(() => __dl)));
  console.log('downloads listed (erased after saving = 0 expected):', dl.length);
  const files = require('child_process').execSync(`find ${OUT}profile-bk /tmp -name 'chess-visuals-ustawienia*.json' -newer ${backup} 2>/dev/null || true`).toString().trim();
  console.log('backup file:', files || '(Playwright keeps downloads in its own temp dir)');
  console.log('errors', errs);
  await ctx.close();
})();
