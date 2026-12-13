// Chess Essentials Loader window. Talks to the loader's local API (server.go).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const I = (n, cls) => window.LucideLite.svg(n, cls);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = (/[#&]t=([0-9a-f]+)/.exec(location.hash) || [])[1] || '';
  // language: the loader passes l=en on a non-Polish system
  const EN = /[#&]l=en\b/.test(location.hash);
  const T = (pl, en) => (EN ? en : pl);
  let S = null;
  const openHowto = new Set();

  async function api(path, body) {
    const r = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'X-Token': token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!r.ok) throw new Error(T('Loader nie odpowiada (', 'Loader is not responding (') + r.status + ')');
    const d = await r.json();
    if (d.state) { S = d.state; render(); }
    if (d.error) throw new Error(d.error.charAt(0).toUpperCase() + d.error.slice(1));
    return d;
  }

  function toast(msg, icon = 'check', bad = false) {
    const t = document.createElement('div');
    t.className = 'flex items-center gap-2 min-h-10 py-2 px-4 rounded-[10px] bg-ink-3 border border-line text-[13px] fade-up max-w-[440px]';
    t.innerHTML = `${I(icon, bad ? 'text-error shrink-0' : 'text-primary shrink-0')}<span>${esc(msg)}</span>`;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .2s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 200); }, bad ? 5000 : 2400);
  }

  // run an action with a spinner on the button that started it
  async function busy(btn, fn) {
    const prev = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; const ic = btn.querySelector('svg'); if (ic) ic.outerHTML = I('loader-circle', 'spin'); else btn.insertAdjacentHTML('afterbegin', I('loader-circle', 'spin')); }
    try { return await fn(); } catch (e) { toast(e.message, 'triangle-alert', true); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = prev; } }
  }

  // ---------- navigation ----------
  const PAGES = {
    home: [T('Przegląd', 'Overview'), T('Wersja, folder i przeglądarki', 'Version, folder and browsers')],
    browsers: [T('Przeglądarki', 'Browsers'), T('Dodaj Chess Essentials do przeglądarek, których używasz', 'Add Chess Essentials to the browsers you use')],
    updates: [T('Aktualizacje', 'Updates'), T('Loader pobiera nowe wersje sam, rozszerzenie się przeładowuje', 'The loader fetches new versions by itself and the extension reloads')],
    source: [T('Źródło', 'Source'), T('Skąd loader pobiera rozszerzenie', 'Where the loader gets the extension from')]
  };
  let page = 'home';
  function show(p) {
    page = PAGES[p] ? p : 'home';
    document.querySelectorAll('[data-page]').forEach((a) => { if (a.dataset.page === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.querySelectorAll('[data-page-el]').forEach((s) => s.classList.toggle('on', s.dataset.pageEl === page));
    $('#title').textContent = PAGES[page][0];
    $('#lede').textContent = PAGES[page][1];
    if (page === 'source' && S) $('#repo').value = S.repo || '';
  }
  document.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-page]'); if (nav) { show(nav.dataset.page); return; }
    const go = e.target.closest('[data-go]'); if (go) { show(go.dataset.go); return; }
    const act = e.target.closest('[data-act]'); if (act) action(act.dataset.act, act);
  });

  // ---------- actions ----------
  async function action(a, btn) {
    if (a === 'update') {
      if (!S.repo) { show('source'); return; }
      await busy(btn, async () => {
        const before = S.installed;
        const d = await api('update', {});
        if (d.changed) toast(before ? T(`Zaktualizowano do ${S.installed}`, `Updated to ${S.installed}`) : T(`Pobrano Chess Essentials ${S.installed}`, `Downloaded Chess Essentials ${S.installed}`), 'download');
        else toast(T('Masz najnowszą wersję', 'You have the latest version'));
      });
    } else if (a === 'check') {
      await busy(btn, async () => { await api('check', {}); toast(S.updateReady ? T(`Dostępna nowa wersja: ${S.latest}`, `New version available: ${S.latest}`) : T('Masz najnowszą wersję', 'You have the latest version')); });
    } else if (a === 'reinstall') {
      await busy(btn, async () => { await api('reinstall', {}); toast(T(`Pobrano ponownie: ${S.installed}`, `Downloaded again: ${S.installed}`), 'download'); });
    } else if (a === 'folder') await busy(null, () => api('folder', {}));
    else if (a === 'copy') await busy(null, async () => { await api('copy', {}); toast(T('Skopiowano ścieżkę', 'Path copied')); });
    else if (a === 'github') await busy(null, () => api('github', {}));
    else if (a === 'add') {
      const id = btn.dataset.id;
      await busy(btn, async () => { await api('add', { id }); openHowto.add(id); render(); toast(T('Ścieżka folderu jest w schowku', 'The folder path is on the clipboard'), 'clipboard-check'); });
    } else if (a === 'added') {
      const id = btn.dataset.id; openHowto.delete(id);
      await busy(btn, async () => { await api('added', { id, on: true }); toast(T('Gotowe. Aktualizacje będą trafiać do tej przeglądarki same', 'Done. Updates will reach this browser by themselves')); });
    } else if (a === 'howto') { const id = btn.dataset.id; openHowto.has(id) ? openHowto.delete(id) : openHowto.add(id); render(); }
    else if (a === 'remove') { const id = btn.dataset.id; await busy(btn, () => api('added', { id, on: false })); }
  }

  $('#repoForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#repoMsg');
    await busy(e.submitter || $('#repoForm button'), async () => {
      msg.classList.add('hidden');
      try {
        await api('repo', { repo: $('#repo').value });
        msg.className = 'text-sm mt-3 text-[#9fd16b]';
        msg.textContent = T(`Znalazłem github.com/${S.repo}. Najnowsza wersja: ${S.latest}.`, `Found github.com/${S.repo}. Latest version: ${S.latest}.`);
      } catch (err) {
        msg.className = 'text-sm mt-3 text-error';
        msg.textContent = err.message;
      }
    });
  });

  const setAuto = (on) => busy(null, async () => { await api('auto', { on }); toast(on ? T('Automatyczne aktualizacje włączone', 'Automatic updates on') : T('Automatyczne aktualizacje wyłączone', 'Automatic updates off'), 'refresh-cw'); });
  $('#auto').addEventListener('change', (e) => setAuto(e.target.checked));
  $('#autoQuick').addEventListener('change', (e) => setAuto(e.target.checked));

  // ---------- static text of index.html in English ----------
  const PAGE_EN = {
    'Przegląd': 'Overview', 'Przeglądarki': 'Browsers', 'Aktualizacje': 'Updates', 'Źródło': 'Source',
    'Auto-aktualizacje': 'Auto-update',
    'Pierwsze kroki': 'First steps', 'Trzy rzeczy i gotowe. Potem loader pilnuje aktualizacji sam.': 'Three things and you are done. After that the loader keeps it up to date by itself.',
    'Wybierz źródło na GitHubie': 'Choose a source on GitHub', 'Ustaw': 'Set', 'Pobierz rozszerzenie': 'Download the extension', 'Pobierz': 'Download',
    'Dodaj do przeglądarki': 'Add to a browser', 'Wybierz': 'Choose', 'Sprawdź aktualizacje': 'Check for updates', 'Otwórz folder': 'Open folder',
    'Folder rozszerzenia': 'Extension folder', 'Kopiuj ścieżkę': 'Copy path', 'Zarządzaj': 'Manage',
    'Przeglądarka dostaje rozszerzenie raz, przez „Załaduj rozpakowane”. Chrome od wersji 137 nie pozwala, żeby robił to za Ciebie program. Aktualizacje trafiają potem do tego samego folderu, a rozszerzenie samo się przeładowuje.':
      'Each browser gets the extension once, through "Load unpacked". Since version 137, Chrome no longer lets a program do this for you. After that, updates go to the same folder and the extension reloads itself.',
    'Automatyczne aktualizacje': 'Automatic updates', 'Przy starcie Windows i co 6 godzin, w tle, bez okna': 'At Windows startup and every 6 hours, in the background, without a window',
    'Ostatnie sprawdzenie': 'Last check', 'Sprawdź teraz': 'Check now', 'Zainstaluj od nowa': 'Reinstall',
    'Pobiera aktualną wersję jeszcze raz, gdy coś się popsuło': 'Downloads the current version again if something broke', 'Pobierz ponownie': 'Download again',
    'Dziennik': 'Log', 'Repozytorium GitHub': 'GitHub repository',
    'Publiczne repozytorium z rozszerzeniem. Wpisz właściciel/nazwa albo wklej link.': 'A public repository with the extension. Enter owner/name or paste a link.',
    'nazwa/chess-visuals': 'name/chess-visuals', 'Zapisz i sprawdź': 'Save and check', 'Skąd brana jest wersja': 'Where the version comes from',
    'Najnowsza wersja z gałęzi main.': 'The newest version from the main branch.', 'Otwórz na GitHubie': 'Open on GitHub'
  };
  function translatePage() {
    document.documentElement.lang = 'en';
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) {
      const k = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (k && PAGE_EN[k]) n.nodeValue = n.nodeValue.replace(/\S[\s\S]*\S|\S/, PAGE_EN[k]);
    }
    document.querySelectorAll('[title],[placeholder]').forEach((el) => {
      for (const a of ['title', 'placeholder']) { const v = el.getAttribute(a); if (v && PAGE_EN[v]) el.setAttribute(a, PAGE_EN[v]); }
    });
  }

  // ---------- render ----------
  function ago(sec) {
    if (!sec) return T('jeszcze nie sprawdzano', 'not checked yet');
    const d = Math.max(0, Date.now() / 1000 - sec);
    if (d < 60) return T('przed chwilą', 'just now');
    if (d < 3600) return T(`${Math.floor(d / 60)} min temu`, `${Math.floor(d / 60)} min ago`);
    if (d < 86400) return T(`${Math.floor(d / 3600)} godz. temu`, `${Math.floor(d / 3600)} h ago`);
    return new Date(sec * 1000).toLocaleString(EN ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  const refLabel = (ref) => (ref && ref.length === 40 ? ref.slice(0, 7) : ref || '');

  function render() {
    if (!S) return;
    $('#loaderVer').textContent = 'Loader ' + S.loaderVersion;
    $('#folder').textContent = S.folder;
    $('#auto').checked = $('#autoQuick').checked = !!S.autoUpdate;
    $('#lastCheck').textContent = ago(S.lastCheck);
    $('#log').textContent = (S.log && S.log.length) ? S.log.slice().reverse().join('\n') : T('Pusto. Tu pojawią się aktualizacje zrobione w tle.', 'Empty. Updates made in the background will show up here.');

    const added = S.browsers.filter((b) => b.added);
    $('#navBrowsersMeta').textContent = added.length || '';
    $('#browsersSummary').textContent = added.length ? added.map((b) => b.name).join(', ')
      : S.browsers.length ? T('Jeszcze nie dodano do żadnej', 'Not added to any yet') : T('Nie znalazłem obsługiwanej przeglądarki', 'No supported browser found');

    // hero
    const pill = (cls, txt) => `<span class="pill ${cls}"><span class="dot"></span>${esc(txt)}</span>`;
    const btn = $('#heroBtn');
    if (!S.repo) {
      $('#heroVer').textContent = 'Chess Essentials';
      $('#heroPill').innerHTML = pill('pill-off', T('Nie skonfigurowano', 'Not set up'));
      $('#heroSub').textContent = T('Najpierw wybierz repozytorium, z którego loader ma pobierać rozszerzenie.', 'First choose the repository the loader should download the extension from.');
      btn.dataset.act = ''; btn.dataset.go = 'source'; btn.innerHTML = `${I('git-branch')}<span>${T('Wybierz źródło', 'Choose source')}</span>`;
    } else if (!S.installed) {
      $('#heroVer').textContent = 'Chess Essentials';
      $('#heroPill').innerHTML = pill('pill-off', T('Nie zainstalowano', 'Not installed'));
      $('#heroSub').textContent = T(`Gotowe do pobrania z github.com/${S.repo}.`, `Ready to download from github.com/${S.repo}.`);
      delete btn.dataset.go; btn.dataset.act = 'update'; btn.innerHTML = `${I('download')}<span>${T('Pobierz', 'Download')}</span>`;
    } else {
      $('#heroVer').textContent = 'Chess Essentials ' + S.installed;
      $('#heroPill').innerHTML = S.updateReady ? pill('pill-new', T('Dostępna ', 'Available: ') + S.latest) : pill('pill-ok', S.latest ? T('Aktualna', 'Up to date') : T('Zainstalowana', 'Installed'));
      $('#heroSub').textContent = `github.com/${S.repo} · ${refLabel(S.installedRef)} · ${T('sprawdzono', 'checked')} ${ago(S.lastCheck)}`;
      delete btn.dataset.go; btn.dataset.act = 'update';
      btn.innerHTML = S.updateReady ? `${I('download')}<span>${T('Aktualizuj do', 'Update to')} ${esc(S.latest)}</span>` : `${I('refresh-cw')}<span>${T('Sprawdź aktualizacje', 'Check for updates')}</span>`;
    }
    $('#navHomeMeta').innerHTML = S.updateReady ? '<span class="text-[#f0c419]">●</span>' : '';

    // first steps
    const steps = { repo: !!S.repo, download: !!S.installed, browser: added.length > 0 };
    $('#setup').classList.toggle('hidden', steps.repo && steps.download && steps.browser);
    let current = null;
    for (const k of ['repo', 'download', 'browser']) {
      const li = $(`[data-step="${k}"]`);
      const done = steps[k];
      if (!done && !current) current = k;
      li.classList.toggle('done', done); li.classList.toggle('now', current === k && !done);
      li.querySelector('.step-num').innerHTML = done ? I('check', 'size-3.5') : ({ repo: 1, download: 2, browser: 3 })[k];
      li.querySelector('button').classList.toggle('hidden', done || current !== k);
      li.querySelector('[data-sub]').textContent = k === 'repo' ? (S.repo ? 'github.com/' + S.repo : T('Publiczne repozytorium z rozszerzeniem', 'A public repository with the extension'))
        : k === 'download' ? (S.installed ? T('Wersja ', 'Version ') + S.installed : T('Do folderu, z którego czyta przeglądarka', 'To the folder the browser reads from'))
          : (added.length ? added.map((b) => b.name).join(', ') : T('Jednorazowo: „Załaduj rozpakowane”', 'One time: "Load unpacked"'));
    }

    // browsers
    const list = $('#browserList');
    if (!S.browsers.length) {
      list.innerHTML = `<div class="px-5 py-8 text-center text-sm text-fg-3">${I('app-window', 'size-6 mx-auto mb-2 text-fg-3')}
        ${T('Nie znalazłem Chrome, Edge, Brave, Opery ani Vivaldi.<br>Rozszerzenie i tak jest w folderze', 'No Chrome, Edge, Brave, Opera or Vivaldi found.<br>The extension is still in the folder')} <span class="path">${esc(S.folder)}</span></div>`;
    } else {
      list.innerHTML = S.browsers.map((b, i) => {
        const open = openHowto.has(b.id);
        const right = b.added
          ? `${pill('pill-ok', T('Dodano', 'Added'))}<button class="btn-ghost-sm" data-act="howto" data-id="${b.id}">${open ? T('Ukryj', 'Hide') : T('Instrukcja', 'How to')}</button>`
          : `<button class="btn-main" data-act="add" data-id="${b.id}">${I('plus')}${T('Dodaj', 'Add')}</button>`;
        const how = open ? `<div class="px-5 pb-4 -mt-1">
            <div class="rounded-xl bg-ink-1 border border-line p-4 text-sm text-fg-2">
              <ol class="howto">
                <li><span class="step-num">1</span><span>${T('W oknie, które się otworzyło, włącz <b>Tryb dewelopera</b> (przełącznik na stronie rozszerzeń).', 'In the window that opened, turn on <b>Developer mode</b> (the switch on the extensions page).')}</span></li>
                <li><span class="step-num">2</span><span>${T('Kliknij <b>Załaduj rozpakowane</b> (Load unpacked).', 'Click <b>Load unpacked</b>.')}</span></li>
                <li><span class="step-num">3</span><span>${T('Wklej ścieżkę', 'Paste the path')} <span class="keycap">Ctrl</span> <span class="keycap">V</span> ${T('(jest w schowku) i wybierz folder:', '(it\'s on the clipboard) and select the folder:')}<br><span class="path">${esc(S.folder)}</span></span></li>
              </ol>
              <div class="flex flex-wrap gap-2 mt-4">
                ${b.added ? '' : `<button class="btn-main" data-act="added" data-id="${b.id}">${I('check')}${T('Gotowe, dodane', 'Done, added')}</button>`}
                <button class="btn-quiet" data-act="add" data-id="${b.id}">${I('external-link')}${T('Otwórz stronę rozszerzeń', 'Open extensions page')}</button>
                <button class="btn-quiet" data-act="copy">${I('copy')}${T('Kopiuj ścieżkę', 'Copy path')}</button>
                ${b.added ? `<button class="btn-ghost-sm ml-auto" data-act="remove" data-id="${b.id}">${T('Oznacz jako niedodane', 'Mark as not added')}</button>` : ''}
              </div>
            </div></div>` : '';
        return `<div class="${i ? 'soft-row' : ''}"><div class="set-row flex items-center gap-4">
            <span class="grid place-items-center size-9 rounded-lg bg-ink-3 border border-line shrink-0">${I('app-window', 'text-fg-2')}</span>
            <div class="min-w-0 flex-1"><div class="set-label">${esc(b.name)}</div><div class="text-xs text-fg-3 truncate" title="${esc(b.exe)}">${esc(b.exe)}</div></div>
            <div class="flex items-center gap-2 shrink-0">${right}</div></div>${how}</div>`;
      }).join('');
    }
  }

  // ---------- start ----------
  if (EN) translatePage();
  window.LucideLite.render();
  show('home');
  api('state').then(() => {
    if (!S.repo) show('source');
    else if (S.installed) api('check', {}).catch(() => {}); // quietly look for a newer version
  }).catch((e) => toast(e.message, 'triangle-alert', true));
  // keeps the loader alive while this window is open (browser app-window mode)
  setInterval(() => fetch('/api/beat', { method: 'POST', headers: { 'X-Token': token } }).catch(() => {}), 4000);
  fetch('/api/beat', { method: 'POST', headers: { 'X-Token': token } }).catch(() => {});
})();
