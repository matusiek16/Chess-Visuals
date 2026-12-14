/* Chess Essentials — options page: sidebar of pages built from CFX.NAV, controls from CFX.SCHEMA, live demo board */
(() => {
  const { SCHEMA, DEFAULTS, PRESETS, NAV, MARK } = window.CFX;
  const I = (n, c = '') => window.LucideLite.svg(n, c);
  const $ = (s, r = document) => r.querySelector(s);
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  let S = { ...DEFAULTS };
  const controls = new Map(); // key -> { row, set, it }
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PAGES = NAV.flatMap((g) => g.pages.map((p) => ({ ...p, group: g.label })));
  const SECTION = Object.fromEntries(SCHEMA.map((s) => [s.id, s]));
  const pageOfSection = Object.fromEntries(PAGES.flatMap((p) => p.sections.map((id) => [id, p])));
  document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = MARK; });

  // ---------- storage (debounced: sync has write quotas) ----------
  let pending = {}, timer = null;
  function save(obj) {
    Object.assign(S, obj);
    Object.assign(pending, obj);
    updateVisibility();
    updateCounts();
    if ('enabled' in obj) $('#enabledQuick').checked = !!S.enabled;
    if (Object.keys(obj).some((k) => k.startsWith('view'))) applyBoard();
    clearTimeout(timer);
    timer = setTimeout(flush, 150);
  }
  function flush() {
    const p = pending; pending = {};
    if (hasChrome) chrome.storage.sync.set(p);
    else { window.__chessFx && window.__chessFx.setLocal(p); window.__chessSkin && window.__chessSkin.setLocal(p); window.__chessTweaks && window.__chessTweaks.setLocal(p); }
  }
  function load(cb) {
    if (hasChrome) chrome.storage.sync.get(DEFAULTS, (v) => { S = { ...DEFAULTS, ...v }; cb(); });
    else cb();
  }
  function replaceAll(values) {
    S = { ...DEFAULTS, ...values };
    for (const [k, c] of controls) if (!c.it.local) c.set(S[k]);
    pending = { ...S };
    flush();
    updateVisibility();
    updateCounts();
    $('#enabledQuick').checked = !!S.enabled;
    applyBoard();
    if (current === 'presets') show('presets');
  }

  function toast(msg, icon = 'check') {
    const t = document.createElement('div');
    t.className = 'flex items-center gap-2 h-10 px-4 rounded-[10px] bg-ink-3 border border-line text-[13px] fade-up';
    t.innerHTML = `${I(icon, 'text-primary')}<span>${esc(msg)}</span>`;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .2s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 200); }, 1800);
  }

  // ---------- controls ----------
  function fmt(it, v) {
    if (it.pct) return Math.round(v * 100) + '%';
    return (+v).toFixed(it.step < 0.1 ? 2 : it.step < 1 ? 1 : 0).replace(/\.0+$/, '') + (it.unit || '');
  }
  const hintIcon = (it) => (it.hint ? `<span class="tooltip tooltip-right before:max-w-64 before:text-left" data-tip="${esc(it.hint)}">${I('info', 'text-fg-3')}</span>` : '');
  const sameVal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function control(it) {
    const row = document.createElement('div');
    row.className = 'set-row';
    row.dataset.search = (it.label + ' ' + (it.hint || '')).toLowerCase();
    const id = 'cfx-' + it.key;
    const label = `<label for="${id}" class="set-label flex items-center gap-2 cursor-pointer min-w-0">${esc(it.label)}${hintIcon(it)}</label>`;
    const line = (ctrl) => `<div class="flex items-center justify-between gap-6 min-h-8">${label}<div class="w-60 shrink-0 flex items-center justify-end gap-3">${ctrl}</div></div>`;
    let set;
    const opts = (o) => o.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');

    if (it.type === 'bool') {
      row.innerHTML = line(`<input type="checkbox" id="${id}" class="toggle toggle-primary toggle-sm">`);
      const inp = $('input', row);
      inp.addEventListener('change', () => save({ [it.key]: inp.checked }));
      set = (v) => { inp.checked = !!v; };
    } else if (it.type === 'select' || it.type === 'font') {
      row.innerHTML = line(`<select id="${id}" class="select select-sm w-full">${opts(it.options)}</select>`)
        + (it.type === 'font' ? '<div class="font-sample mt-2 text-[15px] text-fg-2 truncate">Zażółć gęślą jaźń · 1. e4 e5 2. Sf3 Sc6</div>' : '');
      const sel = $('select', row), sample = $('.font-sample', row);
      const showF = () => { if (sample) sample.style.fontFamily = window.CFX.fontStack(sel.value, S[it.key + 'Custom']) || 'inherit'; };
      sel.addEventListener('change', () => { save({ [it.key]: sel.value }); showF(); });
      set = (v) => { sel.value = v; showF(); };
    } else if (it.type === 'range') {
      row.innerHTML = line(`<input type="range" id="${id}" class="range range-primary range-xs flex-1" min="${it.min}" max="${it.max}" step="${it.step}" title="Dwuklik przywraca wartość domyślną"><span class="value w-12 text-right" data-out></span>`);
      const inp = $('input', row), out = $('[data-out]', row);
      inp.addEventListener('input', () => { out.textContent = fmt(it, inp.value); save({ [it.key]: +inp.value }); });
      inp.addEventListener('dblclick', () => { set(it.def); save({ [it.key]: it.def }); });
      set = (v) => { inp.value = v; out.textContent = fmt(it, v); };
    } else if (it.type === 'color') {
      row.innerHTML = line(`<label class="flex items-center gap-2 h-8 pl-1 pr-3 rounded-lg bg-ink-3 border border-line cursor-pointer">
          <input type="color" id="${id}" class="size-6 rounded-md cursor-pointer bg-transparent [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-0">
          <span class="value w-16" data-hex></span></label>`);
      const inp = $('input', row), hex = $('[data-hex]', row);
      inp.addEventListener('input', () => { hex.textContent = inp.value; save({ [it.key]: inp.value }); });
      set = (v) => { inp.value = v; hex.textContent = v; };
    } else if (it.type === 'text') {
      row.innerHTML = `${label}<input type="text" id="${id}" class="input input-sm w-full mt-2" spellcheck="false">`;
      const inp = $('input', row);
      inp.addEventListener('input', () => save({ [it.key]: inp.value }));
      set = (v) => { inp.value = v; };
    } else if (it.type === 'textarea') {
      row.innerHTML = `${label}<textarea id="${id}" rows="5" spellcheck="false" class="textarea w-full mt-2 font-mono text-xs" placeholder="${esc(it.placeholder || '.board { filter: saturate(1.4); }')}"></textarea>`;
      const ta = $('textarea', row);
      ta.addEventListener('input', () => save({ [it.key]: ta.value }));
      set = (v) => { ta.value = v; };
    } else if (it.type === 'image') {
      // stored in chrome.storage.local and shrunk: a cursor to 128 px (Chrome's cursor limit), a background to 1920 px JPEG
      row.innerHTML = line(`<span class="size-8 rounded-md bg-ink-3 border border-line grid place-items-center overflow-hidden" data-thumb></span>
          <button type="button" class="btn-quiet" data-pick>${I('image-up')}Wgraj</button>
          <button type="button" class="btn-ghost-sm" data-clear title="Usuń obrazek">${I('x')}</button>
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" hidden>`);
      const file = $('input', row), thumb = $('[data-thumb]', row);
      set = (v) => { thumb.innerHTML = v ? `<img src="${v}" class="max-w-full max-h-full object-contain" alt="">` : I('image', 'text-fg-3'); };
      const store = (v) => { set(v); if (hasChrome) chrome.storage.local.set({ [it.key]: v }); else window.__chessSkin && window.__chessSkin.setLocal({}); };
      $('[data-pick]', row).addEventListener('click', () => file.click());
      $('[data-clear]', row).addEventListener('click', () => { store(''); toast('Usunięto obrazek', 'x'); });
      file.addEventListener('change', async () => {
        const f = file.files[0]; file.value = '';
        if (!f) return;
        try {
          const url = await shrinkImage(f, it.max || 128, it.jpeg);
          store(url);
          if (it.key === 'pageBgUpload') {
            if (S.pageBg !== 'upload') { controls.get('pageBg').set('upload'); save({ pageBg: 'upload' }); }
            toast('Ustawiono tło strony', 'image');
          } else {
            if (S.cursor !== 'image') { controls.get('cursor').set('image'); save({ cursor: 'image' }); }
            toast('Ustawiono kursor z obrazka', 'mouse-pointer-2');
          }
        } catch (_) { toast('Nie udało się wczytać tego obrazka', 'triangle-alert'); }
      });
      if (hasChrome) chrome.storage.local.get({ [it.key]: '' }, (v) => set(v[it.key]));
      else set('');
      controls.set(it.key, { row, set: () => {}, it });
      return row;
    } else if (it.type === 'menu') {
      // mini menu editor: a switch per row, arrows for the order inside each group, and the real popup next to it
      const ALL = window.CFX.POPUP_ITEMS, groupOf = (id) => (ALL.find((x) => x.id === id) || {}).group;
      let cur = [], reloadT = 0;
      row.innerHTML = `<div class="set-label flex items-center gap-2">${esc(it.label)}${hintIcon(it)}</div>
        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] items-start mt-3">
          <div data-list class="flex flex-col gap-4 min-w-0"></div>
          <div class="lg:sticky lg:top-8"><div class="text-xs text-fg-3 mb-2">Podgląd</div>
            <iframe data-prev src="popup.html" title="Mini menu" class="block w-[340px] h-[640px] rounded-xl border border-line bg-ink-0"></iframe></div>
        </div>`;
      const list = $('[data-list]', row), frame = $('[data-prev]', row);
      const draw = () => {
        let h = '';
        for (const g of ['Visuals', 'Learn', 'Essentials']) {
          const vis = cur.map((id) => ALL.find((x) => x.id === id)).filter((x) => x && x.group === g);
          const hid = ALL.filter((x) => x.group === g && !cur.includes(x.id));
          h += `<div><div class="text-xs font-semibold text-fg-3 mb-1.5">${g}</div><div class="flex flex-col gap-1">` + [...vis, ...hid].map((x) => {
            const on = cur.includes(x.id), i = vis.indexOf(x);
            return `<div class="flex items-center gap-2.5 h-10 pl-3 pr-1 rounded-lg border border-line ${on ? 'bg-ink-3' : 'opacity-50'}" data-id="${x.id}">
              <input type="checkbox" class="toggle toggle-primary toggle-xs" data-on ${on ? 'checked' : ''} aria-label="${esc(x.label)}">
              <span class="text-fg-3 [&_svg]:size-4">${I(x.icon)}</span><span class="flex-1 text-sm truncate" title="${esc(x.label)}">${esc(x.label)}</span>
              <button class="grid place-items-center size-7 rounded-md text-fg-3 hover:bg-ink-2 hover:text-fg disabled:opacity-20 disabled:pointer-events-none [&_svg]:size-4" data-up title="W górę" ${on && i > 0 ? '' : 'disabled'}>${I('chevron-up')}</button>
              <button class="grid place-items-center size-7 rounded-md text-fg-3 hover:bg-ink-2 hover:text-fg disabled:opacity-20 disabled:pointer-events-none [&_svg]:size-4" data-down title="W dół" ${on && i < vis.length - 1 ? '' : 'disabled'}>${I('chevron-down')}</button></div>`;
          }).join('') + '</div></div>';
        }
        list.innerHTML = h;
      };
      const commit = (next) => {
        cur = next; draw(); save({ [it.key]: cur });
        clearTimeout(reloadT); reloadT = setTimeout(() => { try { frame.contentWindow.location.reload(); } catch (_) {} }, 200);
      };
      list.addEventListener('click', (e) => {
        const r = e.target.closest('[data-id]');
        if (!r) return;
        const id = r.dataset.id;
        if (e.target.closest('[data-on]')) { commit(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]); return; }
        const up = e.target.closest('[data-up]'), down = e.target.closest('[data-down]');
        if (!up && !down) return;
        const same = cur.filter((x) => groupOf(x) === groupOf(id)), i = same.indexOf(id), j = up ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= same.length) return;
        const next = [...cur], a = next.indexOf(id), b = next.indexOf(same[j]);
        [next[a], next[b]] = [next[b], next[a]];
        commit(next);
      });
      set = (v) => {
        const next = (Array.isArray(v) ? v : []).filter((id) => ALL.some((x) => x.id === id));
        if (JSON.stringify(next) === JSON.stringify(cur)) return;
        cur = next; draw();
        try { frame.contentWindow.location.reload(); } catch (_) {}
      };
    } else if (it.type === 'multi') {
      row.innerHTML = `<div class="set-label mb-3">${esc(it.label)}</div><div class="flex flex-wrap gap-2">${it.options.map(([v, l]) =>
        `<label class="cursor-pointer"><input type="checkbox" class="peer sr-only" value="${esc(v)}"><span class="inline-flex items-center h-7 px-3 rounded-md text-xs border border-line bg-ink-3 text-fg-2 transition-colors peer-checked:border-primary/60 peer-checked:text-fg peer-checked:bg-primary/10 peer-focus-visible:outline-2 peer-focus-visible:outline-primary">${esc(l)}</span></label>`).join('')}</div>`;
      const boxes = [...row.querySelectorAll('input')];
      boxes.forEach((b) => b.addEventListener('change', () => save({ [it.key]: boxes.filter((x) => x.checked).map((x) => x.value) })));
      set = (v) => { const a = Array.isArray(v) ? v : []; boxes.forEach((b) => { b.checked = a.includes(b.value); }); };
    }
    controls.set(it.key, { row, set, it });
    return row;
  }

  function shrinkImage(fileObj, max, jpeg) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(jpeg ? c.toDataURL('image/jpeg', 0.85) : c.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(fileObj);
    });
  }

  // ---------- section cards (built once, moved between pages) ----------
  const cards = new Map();
  function buildCards() {
    for (const sec of SCHEMA) {
      const card = document.createElement('section');
      card.className = 'set-card';
      card.dataset.sec = sec.id;
      card.innerHTML = `<header class="flex items-center gap-3 px-5 h-14 border-b border-line">
          <div class="min-w-0"><h2 class="text-[15px] font-medium leading-5">${esc(sec.title)}</h2><p class="text-xs text-fg-3 truncate">${esc(sec.desc || '')}</p></div>
          <button class="btn-ghost-sm ml-auto" title="Przywróć wartości domyślne tej sekcji">${I('rotate-ccw', 'size-3.5')}Domyślne</button>
        </header><div data-rows></div>`;
      $('header button', card).addEventListener('click', () => {
        const vals = {};
        for (const it of sec.items) { if (it.local) continue; vals[it.key] = DEFAULTS[it.key]; controls.get(it.key).set(DEFAULTS[it.key]); }
        save(vals);
        toast(`Przywrócono: ${sec.title}`, 'rotate-ccw');
      });
      const rows = $('[data-rows]', card);
      for (const it of sec.items) rows.appendChild(control(it));
      cards.set(sec.id, card);
    }
    for (const [k, c] of controls) if (!c.it.local) c.set(S[k]);
    updateVisibility();
  }
  function updateVisibility() {
    for (const [, c] of controls) c.row.classList.toggle('row-off', c.it.showIf ? !c.it.showIf(S) : false);
  }

  // ---------- sidebar ----------
  function renderNav() {
    $('#nav').innerHTML = NAV.map((g) => `<div class="nav-label">${esc(g.label)}</div><div class="flex flex-col gap-0.5">${g.pages.map((p) =>
      `<a href="#${p.id}" class="nav-item" data-page="${p.id}">${I(p.icon)}<span class="truncate">${esc(p.label)}</span><span class="meta" data-count></span></a>`).join('')}</div>`).join('');
  }
  // the meta on each item: how many settings on that page differ from the defaults
  function updateCounts() {
    for (const p of PAGES) {
      const el = $(`[data-page="${p.id}"] [data-count]`);
      if (!el) continue;
      const n = p.sections.flatMap((id) => SECTION[id].items).filter((it) => !it.local && !sameVal(S[it.key], DEFAULTS[it.key])).length;
      el.textContent = n ? n : '';
      el.title = n ? `${n} zmienionych` : '';
    }
  }

  // ---------- pages ----------
  let current = null;
  const pageEl = $('#page');
  function park() { for (const c of cards.values()) c.remove(); pageEl.innerHTML = ''; }
  function head(crumb, title, lede, actions = '') {
    $('#crumb').textContent = crumb; $('#title').textContent = title; $('#lede').textContent = lede;
    $('#pageActions').innerHTML = actions;
  }

  function show(id) {
    const p = PAGES.find((x) => x.id === id) || PAGES[0];
    current = p.id;
    $('#search').value = '';
    $('#noResults').classList.add('hidden');
    document.querySelectorAll('[data-page]').forEach((a) => (a.dataset.page === p.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    park();
    let actions = '';
    if (p.id === 'puzzles') actions = `<a href="puzzles.html" class="btn-main">${I('puzzle')}Rozwiązuj zadania</a>`;
    if (p.id === 'analyzer') actions = `<a href="analysis.html" class="btn-main">${I('chart-line')}Otwórz analizę</a>`;
    if (p.id === 'course') actions = `<a href="course.html" class="btn-main">${I('graduation-cap')}Otwórz kurs</a>`;
    if (p.id === 'coach') actions = `<a href="coach.html" class="btn-main">${I('bot')}Zagraj z trenerem</a>`;
    if (p.id === 'insights') actions = `<a href="insights.html" class="btn-main">${I('target')}Sprawdź, co ćwiczyć</a>`;
    if (p.id === 'mate') actions = `<button class="btn-main" data-do="mate">${I('bomb')}Odpal podgląd</button>`;
    if (p.id === 'general') actions = `<button class="btn-quiet" data-do="export">${I('download')}Eksport</button><button class="btn-quiet" data-do="import">${I('upload')}Import</button>`;
    head(p.group, p.title, p.lede, actions);
    $('#previewCol').classList.toggle('hidden', ['analyzer', 'popup', 'puzzles', 'course', 'coach', 'insights'].includes(p.id));
    if (p.id === 'presets') pageEl.appendChild(presetList());
    if (p.id === 'analyzer') pageEl.appendChild(analyzerCard());
    if (LEARN_INFO[p.id]) pageEl.appendChild(infoCard(LEARN_INFO[p.id]));
    for (const sid of p.sections) { const c = cards.get(sid); c.classList.remove('hidden'); c.querySelectorAll('.set-row').forEach((r) => r.classList.remove('hidden')); pageEl.appendChild(c); }
    if (p.id === 'general') pageEl.appendChild(dangerCard());
    window.scrollTo(0, 0);
  }

  function presetList() {
    const wrap = document.createElement('section');
    wrap.className = 'set-card';
    wrap.innerHTML = Object.entries(PRESETS).map(([k, p]) => {
      const n = Object.keys(p.values).length;
      const active = Object.entries({ ...DEFAULTS, ...p.values }).every(([key, v]) => sameVal(S[key], v));
      return `<div class="set-row flex items-center gap-4">
        <span class="dots"><i style="background:${p.colors[0]}"></i><i style="background:${p.colors[1]}"></i></span>
        <div class="min-w-0"><div class="set-label">${esc(p.label)}</div><div class="text-xs text-fg-3">${n ? `${n} ustawień inaczej niż domyślnie` : 'Ustawienia domyślne'}</div></div>
        ${active ? `<span class="ml-auto inline-flex items-center gap-1.5 text-xs text-primary">${I('check', 'size-3.5')}W użyciu</span>`
          : `<button class="btn-quiet ml-auto" data-preset="${k}">Użyj</button>`}
      </div>`;
    }).join('');
    return wrap;
  }
  const LEARN_INFO = {
    course: ['Lekcje od ruchów figur, przez maty, taktykę i debiuty, po końcówki. Ćwiczysz na planszy: zbierasz gwiazdki, grasz warianty, rozwiązujesz zadania i rozgrywasz końcówki przeciw Stockfishowi.',
      'Kurs działa offline. Postęp zapisuje się na tym komputerze.'],
    coach: ['Partie ze Stockfishem na 11 poziomach, od około 250 do ponad 2500. Trener ocenia każdy Twój ruch, ostrzega przed zagrożeniami, daje podpowiedzi i pozwala cofać ruchy. Bez limitu.',
      'To osobna plansza w rozszerzeniu. Nie ma nic wspólnego z partiami na chess.com.'],
    insights: ['Wpisz swój login, a rozszerzenie pobierze Twoje ostatnie zakończone partie z publicznego API chess.com i przeanalizuje je Stockfishem w przeglądarce. Dostaniesz listę tego, co poprawić, z linkami do lekcji i zadań, oraz zadania z własnych błędów.',
      'Tylko zakończone partie. Nic nie jest wysyłane poza zapytanie o listę partii.']
  };
  function infoCard([a, b]) {
    const c = document.createElement('section');
    c.className = 'set-card px-5 py-4 text-sm text-fg-2 leading-6';
    c.innerHTML = `<p>${a}</p><p class="mt-2 text-fg-3">${b}</p>`;
    return c;
  }
  function analyzerCard() {
    const c = document.createElement('section');
    c.className = 'set-card px-5 py-4 text-sm text-fg-2 leading-6';
    c.innerHTML = `<p>Stockfish 19 liczy w Twojej przeglądarce, po zakończeniu partii. Wynik zawiera ocenę każdego ruchu, celność obu graczy i najlepsze linie. Możesz też poćwiczyć swoje błędy w trybie „Spróbuj ponownie”.</p>
      <p class="mt-2 text-fg-3">Partie w toku są odrzucane. Podczas gry rozszerzenie zmienia tylko wygląd.</p>`;
    return c;
  }
  function dangerCard() {
    const c = document.createElement('section');
    c.className = 'set-card set-row flex items-center gap-4';
    c.innerHTML = `<div><div class="set-label">Przywróć wszystko</div><div class="text-xs text-fg-3">Wszystkie ustawienia wrócą do wartości domyślnych</div></div>
      <button class="btn-quiet ml-auto hover:!text-error" data-do="reset">${I('rotate-ccw')}Przywróć</button>`;
    return c;
  }

  // ---------- search (Ctrl K) ----------
  function search(q) {
    q = q.trim().toLowerCase();
    if (!q) { show(current || PAGES[0].id); return; }
    document.querySelectorAll('[data-page]').forEach((a) => a.removeAttribute('aria-current'));
    park();
    head('Szukaj', `„${q}”`, '');
    $('#previewCol').classList.remove('hidden');
    let total = 0;
    for (const sec of SCHEMA) {
      const card = cards.get(sec.id);
      const pg = pageOfSection[sec.id];
      const inTitle = (sec.title + ' ' + (sec.desc || '') + ' ' + pg.label + ' ' + (card.querySelector('header') || card).textContent).toLowerCase().includes(q);
      let any = 0;
      for (const row of card.querySelectorAll('.set-row')) {
        const hit = inTitle || row.dataset.search.includes(q) || row.textContent.toLowerCase().includes(q);
        row.classList.toggle('hidden', !hit);
        any += hit;
      }
      if (any) pageEl.appendChild(card);
      total += any;
    }
    $('#lede').textContent = total ? `${total} ${total === 1 ? 'ustawienie' : total < 5 ? 'ustawienia' : 'ustawień'}` : '';
    $('#noResults').classList.toggle('hidden', total > 0);
  }
  $('#search').addEventListener('input', (e) => search(e.target.value));
  $('#search').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = ''; search(''); e.target.blur(); } });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search').focus(); $('#search').select(); }
  });
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));

  // ---------- page actions: presets, backup ----------
  pageEl.addEventListener('click', onAction);
  $('#restore').addEventListener('click', onAction);
  // fresh install: offer to load the automatic backup
  const endFresh = () => {
    $('#restore').classList.add('hidden');
    chrome.storage.local.remove(['cfxFreshInstall', 'cfxRestoredBySync'], () => chrome.runtime.sendMessage({ cfx: 'backupNow' }, () => void chrome.runtime.lastError));
  };
  chrome.storage.local.get(['cfxFreshInstall', 'cfxRestoredBySync'], (v) => {
    if (!v.cfxFreshInstall) return;
    $('#restore').classList.remove('hidden');
    $('#restoreSync').classList.toggle('hidden', !v.cfxRestoredBySync);
    LucideLite.render();
  });
  $('#pageActions').addEventListener('click', onAction);
  async function onAction(e) {
    const pb = e.target.closest('[data-preset]');
    if (pb) { const p = PRESETS[pb.dataset.preset]; replaceAll(p.values); toast(`Preset: ${p.label}`); return; }
    const b = e.target.closest('[data-do]');
    if (!b) return;
    if (b.dataset.do === 'reset') {
      if (!confirm(window.CFXI18N ? CFXI18N.t('Przywrócić wszystkie ustawienia domyślne?') : 'Przywrócić wszystkie ustawienia domyślne?')) return;
      replaceAll({});
      toast('Przywrócono ustawienia domyślne', 'rotate-ccw');
    } else if (b.dataset.do === 'export') {
      const { cursorImage, pageBgUpload } = await chrome.storage.local.get(['cursorImage', 'pageBgUpload']);
      const blob = new Blob([JSON.stringify({ chessFx: 1, settings: S, ...(cursorImage ? { cursorImage } : {}), ...(pageBgUpload ? { pageBgUpload } : {}) }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'chess-essentials-settings.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Zapisano plik ustawień', 'download');
    } else if (b.dataset.do === 'import') $('#importFile').click();
    else if (b.dataset.do === 'fresh') endFresh();
    else if (b.dataset.do === 'mate' && window.__cfxMate) window.__cfxMate.play(S);
  }
  $('#importFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const src = data.settings || data;
      const clean = {};
      for (const k in DEFAULTS) if (k in src && typeof src[k] === typeof DEFAULTS[k]) clean[k] = src[k];
      replaceAll(clean);
      if (typeof data.cursorImage === 'string' && data.cursorImage.startsWith('data:image/')) await chrome.storage.local.set({ cursorImage: data.cursorImage });
      if (typeof data.pageBgUpload === 'string' && data.pageBgUpload.startsWith('data:image/')) await chrome.storage.local.set({ pageBgUpload: data.pageBgUpload });
      endFresh();
      toast(`Zaimportowano ${Object.keys(clean).length} ustawień`, 'upload');
    } catch (_) { toast('To nie jest poprawny plik ustawień', 'triangle-alert'); }
    e.target.value = '';
  });
  $('#enabledQuick').addEventListener('change', (e) => { save({ enabled: e.target.checked }); controls.get('enabled').set(e.target.checked); });

  // ---------- preview board: a real game (chess.js), DOM updated the way chess.com does it ----------
  const board = $('#demo');
  async function applyBoard() {
    const r = await window.CFXBoard.apply(board, S);
    $('#boardSrc').textContent = r.online ? `chess.com · ${r.pieces} / ${r.board}` : 'offline · cburnett';
  }
  const sqId = (sq) => `${sq.charCodeAt(0) - 96}${sq[1]}`;
  const flipped = () => board.classList.contains('flipped');
  const elAt = (sq) => board.querySelector(`:scope > .piece.square-${sqId(sq)}`);
  const clearType = (cls) => board.querySelectorAll(':scope > .' + cls).forEach((e) => e.remove());
  function addSq(cls, sq, css) {
    const d = document.createElement('div');
    d.className = `${cls} square-${sqId(sq)}`;
    if (css) d.setAttribute('style', css);
    // highlights sit under the pieces, hints above them (like chess.com)
    board.insertBefore(d, cls === 'highlight' ? board.firstChild : board.querySelector('svg.coordinates'));
    return d;
  }
  function drawCoords() {
    const svg = board.querySelector('svg.coordinates');
    const fl = flipped();
    let h = '';
    for (let i = 0; i < 8; i++) {
      const rank = fl ? i + 1 : 8 - i, file = fl ? 8 - i : i + 1;
      h += `<text x="0.75" y="${3.5 + i * 12.5}" font-size="2.8" class="coordinate-${i % 2 ? 'dark' : 'light'}">${rank}</text>`;
      h += `<text x="${10 + i * 12.5}" y="99" font-size="2.8" class="coordinate-${i % 2 ? 'light' : 'dark'}">${'abcdefgh'[file - 1]}</text>`;
    }
    svg.innerHTML = h;
  }
  function squareAt(x, y) {
    const r = board.getBoundingClientRect();
    const col = Math.floor(((x - r.left) / r.width) * 8), row = Math.floor(((y - r.top) / r.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const f = flipped() ? 7 - col : col, rk = flipped() ? row : 7 - row;
    return 'abcdefgh'[f] + (rk + 1);
  }
  function center(sq) {
    const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1;
    const col = flipped() ? 7 - f : f, row = flipped() ? r : 7 - r;
    return [(col + 0.5) * 12.5, (row + 0.5) * 12.5];
  }

  let Chess = null, game = null, sel = null, drag = null, lastMove = null, cpuBusy = false, engine = null;
  function rebuild() {
    board.querySelectorAll(':scope > .piece').forEach((e) => e.remove());
    const frag = document.createDocumentFragment();
    for (const row of game.board()) for (const p of row) {
      if (!p) continue;
      const d = document.createElement('div');
      d.className = `piece ${p.color}${p.type} square-${sqId(p.square)}`;
      frag.appendChild(d);
    }
    board.insertBefore(frag, board.querySelector('svg.coordinates'));
    showLast();
  }
  function showLast() {
    clearType('highlight');
    if (lastMove) { addSq('highlight', lastMove.from, 'background-color: rgb(255, 255, 51); opacity: 0.5;'); addSq('highlight', lastMove.to, 'background-color: rgb(255, 255, 51); opacity: 0.5;'); }
  }
  function domMove(mv) {
    const mover = elAt(mv.from);
    if (!mover) return rebuild();
    if (mv.captured) {
      const capSq = mv.flags.includes('e') ? mv.to[0] + mv.from[1] : mv.to;
      const v = elAt(capSq); if (v) v.remove();
    }
    mover.className = mover.className.replace(/square-\d\d/, `square-${sqId(mv.to)}`);
    if (mv.flags.includes('k') || mv.flags.includes('q')) {
      const rank = mv.from[1], short = mv.flags.includes('k');
      const rook = elAt((short ? 'h' : 'a') + rank);
      if (rook) rook.className = rook.className.replace(/square-\d\d/, `square-${sqId((short ? 'f' : 'd') + rank)}`);
    }
    if (mv.promotion) mover.className = mover.className.replace(/\b([wb])p\b/, `$1${mv.promotion}`);
  }
  function status() {
    board.dataset.turn = game.turn();
    let t;
    if (game.isCheckmate()) t = `Mat. Wygrywają ${game.turn() === 'w' ? 'czarne' : 'białe'}`;
    else if (game.isDraw()) t = 'Remis';
    else t = `Ruch ${game.turn() === 'w' ? 'białych' : 'czarnych'}${game.inCheck() ? ' · szach' : ''}${cpuBusy ? ' · komputer myśli' : ''}`;
    $('#status').textContent = t;
  }
  function unselect() { sel = null; clearType('hint'); clearType('capture-hint'); }
  function select(sq) {
    unselect();
    sel = sq;
    for (const m of game.moves({ square: sq, verbose: true })) addSq(m.captured ? 'capture-hint' : 'hint', m.to);
  }
  function play(from, to) {
    const legal = game.moves({ square: from, verbose: true }).find((m) => m.to === to);
    if (!legal) return false;
    const mv = game.move({ from, to, promotion: 'q' });
    unselect();
    clearMarks();
    domMove(mv);
    lastMove = mv;
    showLast();
    status();
    cpuMove();
    return true;
  }
  const humanTurn = () => $('#cpu').value === 'off' || game.turn() === (flipped() ? 'b' : 'w');
  async function cpuMove() {
    const level = $('#cpu').value;
    if (level === 'off' || game.isGameOver() || humanTurn() || cpuBusy) return;
    cpuBusy = true; status();
    try {
      if (!engine) {
        const { Engine } = await import('./engine.js');
        engine = Engine.worker(hasChrome ? chrome.runtime.getURL('engine/stockfish-19-lite-single.js') : 'engine/stockfish-19-lite-single.js');
        await engine.init();
      }
      const fen = game.fen();
      const [r] = await Promise.all([engine.analyse(fen, +level), new Promise((res) => setTimeout(res, 350))]);
      const uci = r.lines[0] && r.lines[0].pv[0];
      cpuBusy = false;
      if (uci && game.fen() === fen) play(uci.slice(0, 2), uci.slice(2, 4));
    } catch (_) { cpuBusy = false; $('#cpu').value = 'off'; toast('Nie udało się uruchomić komputera', 'triangle-alert'); }
    status();
  }

  // right button: arrows and red marks, exactly like chess.com draws them
  function clearMarks() {
    board.querySelectorAll(':scope > .highlight').forEach((e) => { if (/235, 97, 80/.test(e.style.backgroundColor)) e.remove(); });
    board.querySelector('svg.arrows').innerHTML = '';
  }
  function arrowPoly(from, to) {
    const [x1, y1] = center(from), [x2, y2] = center(to);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, px = -uy, py = ux;
    const w = 1.4, hw = 3.3, hl = 4.5, sx = x1 + ux * 3.5, sy = y1 + uy * 3.5, bx = x2 - ux * hl, by = y2 - uy * hl;
    return [[sx + px * w, sy + py * w], [bx + px * w, by + py * w], [bx + px * hw, by + py * hw], [x2, y2],
      [bx - px * hw, by - py * hw], [bx - px * w, by - py * w], [sx - px * w, sy - py * w]].map((p) => p.map((n) => n.toFixed(2)).join(',')).join(' ');
  }
  function toggleArrow(from, to) {
    const svg = board.querySelector('svg.arrows');
    const id = 'arrow-' + from + to;
    const old = svg.querySelector('#' + id);
    if (old) { old.remove(); return; }
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    p.id = id; p.setAttribute('class', 'arrow'); p.style.fill = 'rgb(255, 170, 0)'; p.style.opacity = '0.8';
    p.setAttribute('points', arrowPoly(from, to));
    svg.appendChild(p);
  }
  function toggleMark(sq) {
    const old = [...board.querySelectorAll(`:scope > .highlight.square-${sqId(sq)}`)].find((e) => /235, 97, 80/.test(e.style.backgroundColor));
    if (old) old.remove(); else addSq('highlight', sq, 'background-color: rgb(235, 97, 80); opacity: 0.8;');
  }

  let rightFrom = null;
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  board.addEventListener('pointerdown', (e) => {
    if (!game) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;
    if (e.button === 2) { rightFrom = sq; return; }
    if (e.button !== 0) return;
    clearMarks();
    if (sel && sel !== sq && play(sel, sq)) return;
    const p = game.get(sq);
    if (!p || p.color !== game.turn() || !humanTurn() || game.isGameOver()) { unselect(); return; }
    select(sq);
    const el = elAt(sq);
    if (!el) return;
    const r = board.getBoundingClientRect(), size = r.width / 8;
    const [cx, cy] = center(sq);
    drag = { sq, el, ox: r.left + (cx / 100) * r.width, oy: r.top + (cy / 100) * r.height, moved: false };
    board.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    el.style.transform = `translate(${e.clientX - drag.ox}px, ${e.clientY - drag.oy}px)`;
  });
  board.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.moved = drag.moved || Math.hypot(e.clientX - drag.ox, e.clientY - drag.oy) > 4;
    drag.el.style.transform = `translate(${e.clientX - drag.ox}px, ${e.clientY - drag.oy}px)`;
  });
  board.addEventListener('pointerup', (e) => {
    const sq = squareAt(e.clientX, e.clientY);
    if (e.button === 2) {
      if (rightFrom && sq) { if (sq === rightFrom) toggleMark(sq); else toggleArrow(rightFrom, sq); }
      rightFrom = null;
      return;
    }
    if (!drag) return;
    const d = drag; drag = null;
    d.el.style.transform = '';
    // drop: chess.com removes the dragging class in the same update as the move
    if (sq && sq !== d.sq && play(d.sq, sq)) { d.el.classList.remove('dragging'); return; }
    d.el.classList.remove('dragging');
  });

  $('#tools').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !game) return;
    const act = b.dataset.act;
    if (act === 'new') { game.reset(); lastMove = null; unselect(); clearMarks(); rebuild(); }
    else if (act === 'undo') {
      game.undo();
      if ($('#cpu').value !== 'off' && !humanTurn()) game.undo();
      const h = game.history({ verbose: true }); lastMove = h[h.length - 1] || null;
      unselect(); clearMarks(); rebuild();
    } else if (act === 'flip') { board.classList.toggle('flipped'); drawCoords(); clearMarks(); cpuMove(); }
    status();
  });
  $('#cpu').addEventListener('change', () => { status(); cpuMove(); });

  (async () => {
    ({ Chess } = await import('./lib/chess.js'));
    game = new Chess();
    rebuild();
    status();
  })();

  if (hasChrome && chrome.runtime.getManifest) $('#ver').textContent = chrome.runtime.getManifest().version;
  drawCoords();
  renderNav();
  load(() => {
    buildCards();
    updateCounts();
    $('#enabledQuick').checked = !!S.enabled;
    show(location.hash.slice(1) || 'arrows');
    applyBoard();
    window.LucideLite.render();
  });
  window.LucideLite.render();
})();
