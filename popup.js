const { SCHEMA, DEFAULTS, PRESETS, MARK } = window.CFX;
const items = Object.fromEntries(SCHEMA.flatMap((s) => s.items).map((it) => [it.key, it]));
const inputs = [...document.querySelectorAll('[data-k]')];
const $ = (id) => document.getElementById(id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let S = { ...DEFAULTS };
document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = MARK; });

for (const el of inputs) {
  const it = items[el.dataset.k];
  if (el.tagName === 'SELECT') el.innerHTML = it.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  el.addEventListener('change', () => {
    const v = el.type === 'checkbox' ? el.checked : el.value;
    S[el.dataset.k] = v;
    chrome.storage.sync.set({ [el.dataset.k]: v });
    sync();
  });
}

// preset picker: shows "Własny" when the settings match no preset
const presetSel = $('preset');
presetSel.innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('') + '<option value="" disabled>Własny</option>';
presetSel.addEventListener('change', () => {
  const all = { ...DEFAULTS, ...PRESETS[presetSel.value].values };
  chrome.storage.sync.set(all);
  S = all;
  fill();
});

function sync() {
  $('onLabel').textContent = S.enabled ? 'Włączone' : 'Wyłączone';
  const hit = Object.entries(PRESETS).find(([, p]) => Object.entries({ ...DEFAULTS, ...p.values }).every(([k, v]) => same(S[k], v)));
  presetSel.value = hit ? hit[0] : '';
}
function fill() {
  for (const el of inputs) {
    const v = S[el.dataset.k];
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  }
  sync();
}
chrome.storage.sync.get(DEFAULTS, (v) => { S = { ...DEFAULTS, ...v }; fill(); });

// row labels open the matching page of the settings
document.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('options.html#' + a.dataset.open) });
}));

// Preview: plays the selected effect on a piece in the active tab (visual only, does not touch the game)
$('test').addEventListener('click', async () => {
  const label = $('test').querySelector('span');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: 'cfx-preview' }).then((r) => {
    if (!r || !r.ok) label.textContent = 'Brak planszy w tej karcie';
  }).catch(() => { label.textContent = 'Otwórz partię na chess.com'; });
});

// Post-game analysis: if this tab shows a chess.com game, pass its id
// (the analysis page only accepts it once the public API lists it as a finished game).
let gameHash = '';
chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
  const m = /chess\.com\/(?:analysis\/)?(?:game|live\/game)\/(?:live\/|daily\/)?(\d+)/.exec((tab && tab.url) || '');
  if (m) { gameHash = '#game=' + m[1]; $('analysisLabel').textContent = 'Analyzer · ta partia'; }
}).catch(() => {});
$('puzzles').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('puzzles.html') }));
$('analysis').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('analysis.html' + gameHash) }));

window.LucideLite.render();
