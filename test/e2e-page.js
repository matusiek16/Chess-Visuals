// Page style on a chess.com-like mock: background, liquid glass, accent colour, performance mode, FPS meter
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/pg/';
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
  const setLocal = (o) => opt.evaluate((v) => chrome.storage.local.set(v), o);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); opt.on('pageerror', (e) => errs.push('popup: ' + e.message));
  await page.goto('https://www.chess.com/game/live/1'); await page.waitForTimeout(800);
  const cls = (sel) => page.evaluate((s) => [...document.querySelector(s).classList].filter((c) => c.startsWith('cfx')).join(' '), sel);
  const cs = (sel, prop) => page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s))[p], [sel, prop]);
  const ok = (name, cond, extra = '') => console.log(cond ? 'ok  ' : 'FAIL', name, extra);

  ok('defaults: no background layer', !(await page.$('#cfx-bg')));
  ok('defaults: no tags', !/glass|clear|tint|accent/.test((await cls('#panel')) + (await cls('#play'))));

  await set({ pageBg: 'preset', pageBgPreset: 'aurora', glass: true, accentOn: true, accentColor: '#4ea8ff' });
  await page.waitForTimeout(1500);
  ok('background layer', !!(await page.$('#cfx-bg')), (await cs('#cfx-bg', 'backgroundImage')).slice(0, 40));
  ok('body transparent', (await cs('body', 'backgroundColor')) === 'rgba(0, 0, 0, 0)');
  ok('nav is glass', (await cls('#sb')).includes('cfx-glass'), await cls('#sb'));
  ok('panel is glass + round', (await cls('#panel')).includes('cfx-glass') && (await cls('#panel')).includes('cfx-round'), await cls('#panel'));
  ok('panel backdrop blur', /blur/.test(await cs('#panel', 'backdropFilter')), await cs('#panel', 'backdropFilter'));
  ok('same colour inside glass is clear', (await cls('#moves')).includes('cfx-clear'), await cls('#moves'));
  ok('other colour inside glass is tint', (await cls('#sec')).includes('cfx-tint'), await cls('#sec'));
  ok('green button gets the accent', (await cs('#play', 'backgroundColor')) === 'rgb(78, 168, 255)', await cs('#play', 'backgroundColor'));
  ok('accent shadow recoloured', !/69, 117, 60/.test(await cs('#play', 'boxShadow')), await cs('#play', 'boxShadow'));
  ok('window over the board stays solid', !/glass|clear|tint/.test((await cls('#gameover')) + (await cls('#goHead')) + (await cls('#goStats'))) && (await cs('#gameover', 'backgroundColor')) === 'rgb(38, 37, 34)', (await cls('#gameover')) + '|' + (await cls('#goStats')));
  ok('button in that window still gets the accent', (await cs('#goBtn', 'backgroundColor')) === 'rgb(78, 168, 255)', await cs('#goBtn', 'backgroundColor'));
  ok('clocks keep their own look', !/glass|clear|tint/.test((await cls('#clockTop')) + (await cls('#clockBot'))) && (await cs('#clockTop', 'backgroundColor')) === 'rgb(152, 151, 149)', await cls('#clockTop'));
  await page.evaluate(() => document.getElementById('clockBot').classList.add('clock-player-turn')); await page.waitForTimeout(900);
  ok('clock turns white on your turn', (await cs('#clockBot', 'backgroundColor')) === 'rgb(255, 255, 255)', await cs('#clockBot', 'backgroundColor'));
  await page.evaluate(() => document.getElementById('sec').classList.add('danger')); await page.waitForTimeout(1200);
  ok('a colour change by chess.com is picked up', /192, 57, 43/.test(await page.evaluate(() => document.getElementById('sec').style.getPropertyValue('--cfx-rgb'))),
    await page.evaluate(() => document.getElementById('sec').style.getPropertyValue('--cfx-rgb')) + ' ' + await cls('#sec'));
  await page.evaluate(() => document.getElementById('sec').classList.remove('danger')); await page.waitForTimeout(1200);
  ok('buttons: same corners by default', (await cs('#play', 'borderRadius')) === '8px' && (await cs('#sec', 'borderRadius')) === '8px', await cs('#play', 'borderRadius'));
  await set({ btnRadius: 16 }); await page.waitForTimeout(300);
  ok('buttons: radius setting', (await cs('#sec', 'borderRadius')) === '16px', await cs('#sec', 'borderRadius'));
  await set({ btnRound: false }); await page.waitForTimeout(300);
  ok('buttons: off gives chess.com corners back', (await cs('#sec', 'borderRadius')) !== '16px' && (await cs('#sec', 'borderRadius')) !== '8px', await cs('#sec', 'borderRadius'));
  await set({ btnRound: true, btnRadius: 8 });
  ok('light speech bubble stays solid white', !/glass|clear|tint/.test((await cls('#coach')) + (await cls('#coachInner'))) && (await cs('#coach', 'backgroundColor')) === 'rgb(255, 255, 255)', (await cls('#coach')) + '|' + (await cls('#coachInner')));
  ok('board untouched', !/glass|clear|tint|accent/.test(await cls('#board')) && (await cls('.board-layout-chessboard')).includes('cfx-clear'), await cls('.board-layout-chessboard'));
  await page.screenshot({ path: OUT + 'glass.png' });

  // a panel added later (like a modal) gets tagged too
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'late'; d.style.cssText = 'position:fixed;right:20px;bottom:20px;width:220px;height:90px;background:#262522'; document.body.appendChild(d); });
  await page.waitForTimeout(1200);
  ok('late panel tagged', (await cls('#late')).includes('cfx-glass'), await cls('#late'));

  // own uploaded background
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await setLocal({ pageBgUpload: png }); await set({ pageBg: 'upload', pageBgBlur: 10, pageBgAnim: true }); await page.waitForTimeout(600);
  ok('uploaded background', /data:image\/png/.test(await cs('#cfx-bg', 'backgroundImage')));
  ok('blur + drift', /blur\(10px\)/.test(await cs('#cfx-bg', 'filter')) && (await cs('#cfx-bg', 'animationName')) === 'cfx-drift');

  // performance mode
  await set({ perfMode: true, perfFps: true }); await page.waitForTimeout(1500);
  ok('perf: glass off', !(await cls('#panel')).includes('cfx-glass'), await cls('#panel'));
  ok('perf: background still there but still', !!(await page.$('#cfx-bg')) && (await cs('#cfx-bg', 'animationName')) === 'none' && (await cs('#cfx-bg', 'filter')) === 'none');
  ok('perf: ad hidden', (await cs('#ad', 'display')) === 'none');
  ok('perf: flair hidden', (await cs('#flair', 'display')) === 'none');
  ok('perf: reactions hidden', (await cs('#react', 'display')) === 'none');
  ok('perf: page transitions off', parseFloat(await cs('#sec', 'transitionDuration')) < 0.001 || (await cs('#sec', 'transitionDuration')) === '1e-05s', await cs('.nav-link', 'transitionDuration'));
  ok('perf: board piece transition kept', (await cs('#piece', 'transitionDuration')) === '0.2s', await cs('#piece', 'transitionDuration'));
  ok('perf: no shadows', (await cs('#play', 'boxShadow')) === 'none');
  ok('perf: clock contained', /layout/.test(await cs('#clockTop', 'contain')), await cs('#clockTop', 'contain'));
  await page.waitForTimeout(800);
  ok('fps meter', /fps/.test(await page.evaluate(() => (document.getElementById('cfx-fps') || {}).textContent || '')), await page.evaluate(() => (document.getElementById('cfx-fps') || {}).textContent));
  await page.screenshot({ path: OUT + 'perf.png' });

  // everything off again
  await set({ perfMode: false, perfFps: false, pageBg: 'off', glass: false, accentOn: false }); await page.waitForTimeout(800);
  ok('off: clean page', !(await page.$('#cfx-bg')) && !(await page.$('#cfx-fps')) && !/glass|clear|tint|accent/.test((await cls('#panel')) + (await cls('#play'))) && (await cs('body', 'backgroundColor')) === 'rgb(48, 46, 43)');
  console.log('errors', errs);
  await ctx.close();
})();
