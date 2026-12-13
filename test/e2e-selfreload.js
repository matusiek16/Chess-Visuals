// The extension decides to reload when the loader puts new files in its folder (loader-stamp.txt / version).
// chrome.runtime.reload() itself is stubbed: an extension loaded with --load-extension (tests) is disabled by a reload,
// one added with "Load unpacked" comes back with the new files.
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const SRC = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
const EXT = OUT + 'ext-copy';
(async () => {
  fs.rmSync(EXT, { recursive: true, force: true });
  fs.cpSync(SRC, EXT, { recursive: true, filter: (p) => !/\/(test|loader|tools|\.git)(\/|$)|chess-fx\.zip$/.test(p) });
  fs.writeFileSync(EXT + '/loader-stamp.txt', 'v1');
  fs.rmSync(OUT + 'profile-sr', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile-sr', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await new Promise((r) => setTimeout(r, 1500));
  await sw.evaluate(() => { globalThis.__reloads = 0; chrome.runtime.reload = () => { __reloads++; }; });
  const reloads = () => sw.evaluate(() => __reloads);
  console.log('loaded stamp:', await sw.evaluate(() => chrome.storage.local.get('cfxLoadedStamp').then((v) => v.cfxLoadedStamp)));
  await sw.evaluate(() => checkDisk()); console.log('same files -> reloads:', await reloads());
  fs.writeFileSync(EXT + '/loader-stamp.txt', 'v2');
  await sw.evaluate(() => checkDisk()); console.log('new stamp -> reloads:', await reloads());
  await sw.evaluate(() => checkDisk()); console.log('checked again right away (no loop) -> reloads:', await reloads());
  await sw.evaluate(() => chrome.storage.local.set({ cfxLastSelfReload: 0 }));
  const m = JSON.parse(fs.readFileSync(EXT + '/manifest.json')); m.version = '9.9.9'; fs.writeFileSync(EXT + '/manifest.json', JSON.stringify(m, null, 2));
  await sw.evaluate(() => checkDisk()); console.log('new version -> reloads:', await reloads());
  fs.writeFileSync(EXT + '/manifest.json', '{ broken');
  await sw.evaluate(() => chrome.storage.local.set({ cfxLastSelfReload: 0 }));
  await sw.evaluate(() => checkDisk()); console.log('files half-written -> reloads (unchanged):', await reloads());
  console.log('alarm set:', !!(await sw.evaluate(() => chrome.alarms.get('cfx-disk-check'))));
  await ctx.close();
})();
