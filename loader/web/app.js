// Chess Visuals Loader window. Talks to the loader's local API (server.go).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const I = (n, cls) => window.LucideLite.svg(n, cls);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = (/[#&]t=([0-9a-f]+)/.exec(location.hash) || [])[1] || '';
  let S = null;
  const openHowto = new Set();

  async function api(path, body) {
    const r = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'X-Token': token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!r.ok) throw new Error('Loader nie odpowiada (' + r.status + ')');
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
    home: ['Przegląd', 'Wersja, folder i przeglądarki'],
    browsers: ['Przeglądarki', 'Dodaj Chess Visuals do przeglądarek, których używasz'],
    updates: ['Aktualizacje', 'Loader pobiera nowe wersje sam, rozszerzenie się przeładowuje'],
    source: ['Źródło', 'Skąd loader pobiera rozszerzenie']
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
        if (d.changed) toast(before ? `Zaktualizowano do ${S.installed}` : `Pobrano Chess Visuals ${S.installed}`, 'download');
        else toast('Masz najnowszą wersję');
      });
    } else if (a === 'check') {
      await busy(btn, async () => { await api('check', {}); toast(S.updateReady ? `Dostępna nowa wersja: ${S.latest}` : 'Masz najnowszą wersję'); });
    } else if (a === 'reinstall') {
      await busy(btn, async () => { await api('reinstall', {}); toast(`Pobrano ponownie: ${S.installed}`, 'download'); });
    } else if (a === 'folder') await busy(null, () => api('folder', {}));
    else if (a === 'copy') await busy(null, async () => { await api('copy', {}); toast('Skopiowano ścieżkę'); });
    else if (a === 'github') await busy(null, () => api('github', {}));
    else if (a === 'add') {
      const id = btn.dataset.id;
      await busy(btn, async () => { await api('add', { id }); openHowto.add(id); render(); toast('Ścieżka folderu jest w schowku', 'clipboard-check'); });
    } else if (a === 'added') {
      const id = btn.dataset.id; openHowto.delete(id);
      await busy(btn, async () => { await api('added', { id, on: true }); toast('Gotowe. Aktualizacje będą trafiać do tej przeglądarki same'); });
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
        msg.textContent = `Znalazłem github.com/${S.repo}. Najnowsza wersja: ${S.latest}.`;
      } catch (err) {
        msg.className = 'text-sm mt-3 text-error';
        msg.textContent = err.message;
      }
    });
  });

  const setAuto = (on) => busy(null, async () => { await api('auto', { on }); toast(on ? 'Automatyczne aktualizacje włączone' : 'Automatyczne aktualizacje wyłączone', 'refresh-cw'); });
  $('#auto').addEventListener('change', (e) => setAuto(e.target.checked));
  $('#autoQuick').addEventListener('change', (e) => setAuto(e.target.checked));

  // ---------- render ----------
  function ago(sec) {
    if (!sec) return 'jeszcze nie sprawdzano';
    const d = Math.max(0, Date.now() / 1000 - sec);
    if (d < 60) return 'przed chwilą';
    if (d < 3600) return `${Math.floor(d / 60)} min temu`;
    if (d < 86400) return `${Math.floor(d / 3600)} godz. temu`;
    return new Date(sec * 1000).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  const refLabel = (ref) => (ref && ref.length === 40 ? ref.slice(0, 7) : ref || '');

  function render() {
    if (!S) return;
    $('#loaderVer').textContent = 'Loader ' + S.loaderVersion;
    $('#folder').textContent = S.folder;
    $('#auto').checked = $('#autoQuick').checked = !!S.autoUpdate;
    $('#lastCheck').textContent = ago(S.lastCheck);
    $('#log').textContent = (S.log && S.log.length) ? S.log.slice().reverse().join('\n') : 'Pusto. Tu pojawią się aktualizacje zrobione w tle.';

    const added = S.browsers.filter((b) => b.added);
    $('#navBrowsersMeta').textContent = added.length || '';
    $('#browsersSummary').textContent = added.length ? added.map((b) => b.name).join(', ')
      : S.browsers.length ? 'Jeszcze nie dodano do żadnej' : 'Nie znalazłem obsługiwanej przeglądarki';

    // hero
    const pill = (cls, txt) => `<span class="pill ${cls}"><span class="dot"></span>${esc(txt)}</span>`;
    const btn = $('#heroBtn');
    if (!S.repo) {
      $('#heroVer').textContent = 'Chess Visuals';
      $('#heroPill').innerHTML = pill('pill-off', 'Nie skonfigurowano');
      $('#heroSub').textContent = 'Najpierw wybierz repozytorium, z którego loader ma pobierać rozszerzenie.';
      btn.dataset.act = ''; btn.dataset.go = 'source'; btn.innerHTML = `${I('git-branch')}<span>Wybierz źródło</span>`;
    } else if (!S.installed) {
      $('#heroVer').textContent = 'Chess Visuals';
      $('#heroPill').innerHTML = pill('pill-off', 'Nie zainstalowano');
      $('#heroSub').textContent = `Gotowe do pobrania z github.com/${S.repo}.`;
      delete btn.dataset.go; btn.dataset.act = 'update'; btn.innerHTML = `${I('download')}<span>Pobierz</span>`;
    } else {
      $('#heroVer').textContent = 'Chess Visuals ' + S.installed;
      $('#heroPill').innerHTML = S.updateReady ? pill('pill-new', 'Dostępna ' + S.latest) : pill('pill-ok', S.latest ? 'Aktualna' : 'Zainstalowana');
      $('#heroSub').textContent = `github.com/${S.repo} · ${refLabel(S.installedRef)} · sprawdzono ${ago(S.lastCheck)}`;
      delete btn.dataset.go; btn.dataset.act = 'update';
      btn.innerHTML = S.updateReady ? `${I('download')}<span>Aktualizuj do ${esc(S.latest)}</span>` : `${I('refresh-cw')}<span>Sprawdź aktualizacje</span>`;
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
      li.querySelector('[data-sub]').textContent = k === 'repo' ? (S.repo ? 'github.com/' + S.repo : 'Publiczne repozytorium z rozszerzeniem')
        : k === 'download' ? (S.installed ? 'Wersja ' + S.installed : 'Do folderu, z którego czyta przeglądarka')
          : (added.length ? added.map((b) => b.name).join(', ') : 'Jednorazowo: „Załaduj rozpakowane”');
    }

    // browsers
    const list = $('#browserList');
    if (!S.browsers.length) {
      list.innerHTML = `<div class="px-5 py-8 text-center text-sm text-fg-3">${I('app-window', 'size-6 mx-auto mb-2 text-fg-3')}
        Nie znalazłem Chrome, Edge, Brave, Opery ani Vivaldi.<br>Rozszerzenie i tak jest w folderze <span class="path">${esc(S.folder)}</span></div>`;
    } else {
      list.innerHTML = S.browsers.map((b, i) => {
        const open = openHowto.has(b.id);
        const right = b.added
          ? `${pill('pill-ok', 'Dodano')}<button class="btn-ghost-sm" data-act="howto" data-id="${b.id}">${open ? 'Ukryj' : 'Instrukcja'}</button>`
          : `<button class="btn-main" data-act="add" data-id="${b.id}">${I('plus')}Dodaj</button>`;
        const how = open ? `<div class="px-5 pb-4 -mt-1">
            <div class="rounded-xl bg-ink-1 border border-line p-4 text-sm text-fg-2">
              <ol class="howto">
                <li><span class="step-num">1</span><span>W oknie, które się otworzyło, włącz <b>Tryb dewelopera</b> (przełącznik na stronie rozszerzeń).</span></li>
                <li><span class="step-num">2</span><span>Kliknij <b>Załaduj rozpakowane</b> (Load unpacked).</span></li>
                <li><span class="step-num">3</span><span>Wklej ścieżkę <span class="keycap">Ctrl</span> <span class="keycap">V</span> (jest w schowku) i wybierz folder:<br><span class="path">${esc(S.folder)}</span></span></li>
              </ol>
              <div class="flex flex-wrap gap-2 mt-4">
                ${b.added ? '' : `<button class="btn-main" data-act="added" data-id="${b.id}">${I('check')}Gotowe, dodane</button>`}
                <button class="btn-quiet" data-act="add" data-id="${b.id}">${I('external-link')}Otwórz stronę rozszerzeń</button>
                <button class="btn-quiet" data-act="copy">${I('copy')}Kopiuj ścieżkę</button>
                ${b.added ? `<button class="btn-ghost-sm ml-auto" data-act="remove" data-id="${b.id}">Oznacz jako niedodane</button>` : ''}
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
