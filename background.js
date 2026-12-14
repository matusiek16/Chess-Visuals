// Chess Essentials: opens the Analyzer from the chess.com game-over window.
// A content script cannot open extension pages itself without exposing them to the site.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.cfx !== 'openAnalysis') return;
  const id = /^\d+$/.test(String(msg.game || '')) ? '#game=' + msg.game : '';
  const opts = { url: chrome.runtime.getURL('analysis.html' + id) };
  if (sender.tab) { opts.index = sender.tab.index + 1; opts.windowId = sender.tab.windowId; }
  chrome.tabs.create(opts).then(() => reply({ ok: true }), () => reply({ ok: false }));
  return true;
});

// ---------- settings backup ----------
// Settings live in chrome.storage, which Chrome deletes when the extension is removed.
// So after every change a copy is written to Downloads/Chess Essentials/ (always the same file, overwritten),
// and a fresh install offers to load it back.
const BACKUP_FILE = 'Chess Essentials/chess-essentials-ustawienia.json';
let backupTimer = 0;

async function writeBackup() {
  const sync = await chrome.storage.sync.get(null);
  if (sync.autoBackup === false) return;
  const { cfxFreshInstall, cursorImage, pageBgUpload } = await chrome.storage.local.get(['cfxFreshInstall', 'cursorImage', 'pageBgUpload']);
  if (cfxFreshInstall) return; // don't overwrite the old backup before the user had a chance to load it
  const data = { chessFx: 1, app: 'Chess Essentials', version: chrome.runtime.getManifest().version,
    savedAt: new Date().toISOString(), settings: sync };
  if (cursorImage) data.cursorImage = cursorImage;
  if (pageBgUpload) data.pageBgUpload = pageBgUpload;
  const url = 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(JSON.stringify(data, null, 2))));
  // no download bubble for a background copy
  try { chrome.downloads.setUiOptions({ enabled: false }); } catch (_) { /* older Chrome */ }
  try {
    const id = await chrome.downloads.download({ url, filename: BACKUP_FILE, conflictAction: 'overwrite', saveAs: false });
    const done = (d) => {
      if (d.id !== id || !d.state || d.state.current === 'in_progress') return;
      chrome.downloads.onChanged.removeListener(done);
      chrome.downloads.erase({ id }).catch(() => {}); // keep the file, drop it from the downloads list
      try { chrome.downloads.setUiOptions({ enabled: true }); } catch (_) {}
    };
    chrome.downloads.onChanged.addListener(done);
    setTimeout(() => { try { chrome.downloads.setUiOptions({ enabled: true }); } catch (_) {} }, 5000);
  } catch (e) {
    try { chrome.downloads.setUiOptions({ enabled: true }); } catch (_) {}
  }
}
function scheduleBackup() {
  clearTimeout(backupTimer);
  backupTimer = setTimeout(writeBackup, 4000);
}
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'sync' || (area === 'local' && (ch.cursorImage || ch.pageBgUpload))) scheduleBackup();
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.cfx !== 'backupNow') return;
  writeBackup().then(() => reply({ ok: true }), () => reply({ ok: false }));
  return true;
});

// fresh install: open the settings and offer to load the backup
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;
  const sync = await chrome.storage.sync.get(null);
  // with Chrome sync on, settings may already be back; still offer the file
  await chrome.storage.local.set({ cfxFreshInstall: true, cfxRestoredBySync: Object.keys(sync).length > 0 });
  chrome.tabs.create({ url: chrome.runtime.getURL('options.html#general') });
});

// ---------- updates from the Chess Essentials Loader ----------
// The loader (Windows exe) replaces the files in the extension folder. A browser keeps running the old
// code until the extension is reloaded, so every minute we compare the files on disk with what is loaded:
// manifest version, and loader-stamp.txt (the release or commit the loader installed).
const readDisk = async () => {
  const m = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' }).then((r) => r.json());
  const stamp = await fetch(chrome.runtime.getURL('loader-stamp.txt'), { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : '')).catch(() => '');
  return { version: m.version, stamp: stamp.trim() };
};
async function rememberLoaded() {
  try { const d = await readDisk(); await chrome.storage.local.set({ cfxLoadedStamp: d.stamp }); } catch (_) {}
}
async function checkDisk() {
  try {
    const d = await readDisk();
    const { cfxLoadedStamp = null, cfxLastSelfReload = 0 } = await chrome.storage.local.get(['cfxLoadedStamp', 'cfxLastSelfReload']);
    if (cfxLoadedStamp === null) { await chrome.storage.local.set({ cfxLoadedStamp: d.stamp }); return; }
    const changed = d.version !== chrome.runtime.getManifest().version || d.stamp !== cfxLoadedStamp;
    if (changed && Date.now() - cfxLastSelfReload > 2 * 60 * 1000) {
      await chrome.storage.local.set({ cfxLastSelfReload: Date.now(), cfxLoadedStamp: d.stamp });
      chrome.runtime.reload();
    }
  } catch (_) { /* files are being replaced right now: try again next time */ }
}
chrome.runtime.onInstalled.addListener(rememberLoaded);
// 2.9.0: a mini menu saved earlier gets the new Learn pages next to "Puzzles" (once)
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'update') return;
  const { popupItems } = await chrome.storage.sync.get('popupItems');
  const { cfxLearnMenu } = await chrome.storage.local.get('cfxLearnMenu');
  if (cfxLearnMenu || !Array.isArray(popupItems)) return;
  const at = popupItems.indexOf('puzzles');
  if (at >= 0 && !popupItems.some((x) => ['course', 'coach', 'insights'].includes(x))) {
    const next = [...popupItems.slice(0, at), 'course', 'coach', 'puzzles', 'insights', ...popupItems.slice(at + 1)];
    await chrome.storage.sync.set({ popupItems: next });
  }
  await chrome.storage.local.set({ cfxLearnMenu: true });
});
chrome.runtime.onStartup.addListener(rememberLoaded);
chrome.alarms.create('cfx-disk-check', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'cfx-disk-check') checkDisk(); });
