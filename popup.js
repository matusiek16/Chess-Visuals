const { SCHEMA, DEFAULTS, PRESETS, MARK, POPUP_ITEMS } = window.CFX;
const items = Object.fromEntries(SCHEMA.flatMap((s) => s.items).map((it) => [it.key, it]));
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- rows, in the order chosen in Settings → Mini menu ----------
function buildMenu(ids) {
  const byId = Object.fromEntries(POPUP_ITEMS.map((x) => [x.id, x]));
  const chosen = (Array.isArray(ids) ? ids : DEFAULTS.popupItems).map((id) => byId[id]).filter(Boolean);
  let html = '';
  for (const group of ['Visuals', 'Learn', 'Essentials']) {
    const rows = chosen.filter((x) => x.group === group && x.kind !== 'action');
    if (!rows.length) continue;
    html += `<div class="nav-label">${group}</div><div class="flex flex-col gap-0.5">`;
    for (const x of rows) {
      const label = `<i data-lucide="${x.icon}"></i><span class="truncate">${esc(x.label)}</span>`;
      const head = x.kind === 'link' ? `<a data-page="${x.page}" id="${x.id === 'analyzer' ? 'analysis' : x.id}">${label}</a>` : `<a data-open="${x.open}">${label}</a>`;
      const ctl = x.kind === 'toggle' ? `<input type="checkbox" class="toggle toggle-primary toggle-xs" data-k="${x.key}">`
        : x.kind === 'select' ? `<select class="select select-xs" data-k="${x.key}"></select>`
        : x.kind === 'preset' ? '<select class="select select-xs" id="preset"></select>' : '<i data-lucide="chevron-right"></i>';
      html += `<div class="p-row" data-item="${x.id}">${head}${ctl}</div>`;
    }
    html += '</div>';
  }
  if (!html) html = '<div class="px-3 py-6 text-center text-xs text-fg-3">Mini menu jest puste. Dodaj pozycje w Ustawienia → Mini menu.</div>';
  $('menu').innerHTML = html;
  $('foot').innerHTML = chosen.some((x) => x.id === 'test')
    ? '<button id="test" class="btn-quiet w-full justify-center" title="Na chess.com rozszerzenie zmienia tylko wygląd strony"><i data-lucide="play"></i><span>Pokaż bicie na planszy</span></button>' : '';
  $('foot').classList.toggle('hidden', !$('foot').innerHTML);
}
const initial = new Promise((res) => chrome.storage.sync.get({ popupItems: DEFAULTS.popupItems }, (v) => res(v.popupItems)));
await initial.then(buildMenu);
const inputs = [...document.querySelectorAll('[data-k]')];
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
const presetSel = $('preset') || document.createElement('select');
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
if ($('test')) $('test').addEventListener('click', async () => {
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
  const a = document.querySelector('[data-item="analyzer"] span');
  if (m) { gameHash = '#game=' + m[1]; if (a) a.textContent = 'Analyzer · ta partia'; }
}).catch(() => {});
document.querySelectorAll('[data-page]').forEach((a) => a.addEventListener('click', () => {
  const page = a.dataset.page;
  if (page === 'options.html') chrome.runtime.openOptionsPage();
  else chrome.tabs.create({ url: chrome.runtime.getURL(page + (page === 'analysis.html' ? gameHash : '')) });
}));

window.LucideLite.render();
