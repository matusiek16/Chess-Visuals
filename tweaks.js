/* Chess Essentials — page tweaks: square names, fullscreen, scroll lock, quieter page, double-click resign.
 * Client-side only: hides or adds elements in the page you are viewing. Never reads or suggests moves.
 * chess.com class names change over time, so every rule lists several known variants.
 */
(() => {
  'use strict';
  if (window.__chessTweaks) return;
  const { DEFAULTS } = globalThis.CFX;
  const OWN_PAGE = location.protocol === 'chrome-extension:';
  let S = { ...DEFAULTS };
  const BOARDS = 'wc-chess-board, chess-board';

  const style = document.createElement('style');
  style.id = 'cfx-tweaks';
  (document.head || document.documentElement).appendChild(style);

  const SEL = {
    toasts: ['.toaster-component', '.toaster-alert', '[class*="toaster-"]', '[class*="toast-component"]', '.alerts-container'],
    prompts: ['.notifications-request-component', '[class*="notifications-request"]', '[class*="notification-permission"]',
      'div.upgrade-content', '[class*="upgrade-content"]', '[class*="upsell"]', 'a.diamond', '.short-sidebar-ad-top',
      '.short-sidebar-ad-bottom', '[class*="sidebar-ad"]', 'div.adblock-message', '[id^="google_ads"]', '[class*="placeholder-ad"]'],
    gameOver: ['.game-over-modal-content', '[class*="game-over-modal"]', '.board-modal-container-container:has([class*="game-over"])',
      '[class*="board-modal-container"]:has([class*="game-over"])'],
    chat: ['.chat-room-component', '[class*="chat-room-"]', '.resizable-chat-area-component', '[class*="resizable-chat"]',
      '[class*="chat-input-component"]', '.cbChatMessage', '[id^="cbChatPanel"]'],
    stream: ['[class*="tv-player"]', '[class*="streamer-player"]', '[class*="featured-stream"]', '[class*="home-stream"]',
      'iframe[src*="twitch.tv"]', 'iframe[src*="youtube"]']
  };
  const hide = (list) => `${list.join(',\n')} { display: none !important; }`;
  const isHome = () => /^\/(home|today)?\/?$/.test(location.pathname);
  const userSelectors = () => String(S.hideSelectors || '').split('\n').map((l) => l.trim())
    .filter((l) => l && !/[{}<>]/.test(l) && (() => { try { document.querySelector(l); return true; } catch (_) { return false; } })());

  function css() {
    const out = [];
    // square names: always available (also on the extension's own boards)
    if (S.sqCoords) {
      const size = +S.sqCoordsSize || 1, op = +S.sqCoordsOpacity || 0.55;
      const pos = S.sqCoordsPos === 'center' ? 'align-items:center;justify-content:center;'
        : S.sqCoordsPos === 'top' ? 'align-items:flex-start;justify-content:flex-start;padding:4% 0 0 6%;'
          : 'align-items:flex-end;justify-content:flex-start;padding:0 0 4% 6%;';
      out.push(`.cfx-sq { position:absolute; inset:0; pointer-events:none; container-type:size; }
.cfx-sq > span { position:absolute; width:12.5%; height:12.5%; display:flex; box-sizing:border-box; ${pos}
  font: 600 calc(2.2cqw * ${size}) / 1 ui-monospace, "SFMono-Regular", Menlo, monospace; letter-spacing:0; }
.cfx-sq > span.l { color: rgb(0 0 0 / ${op * 0.85}); }
.cfx-sq > span.d { color: rgb(255 255 255 / ${op}); }
.cfx-sq > span.occ { visibility: ${S.sqCoordsEmpty ? 'hidden' : 'visible'}; }`);
    }
    out.push(`.cfx-marks { position:absolute; inset:0; pointer-events:none; }
.cfx-marks > i { position:absolute; width:12.5%; height:12.5%; box-sizing:border-box; }`);
    if (OWN_PAGE) return out.join('\n');

    if (S.reviewButton) out.push(`.cfx-rv { margin-top: 8px !important; cursor: pointer; }
.cfx-rv-icon { display:inline-flex; align-items:center; justify-content:center; flex:none;
  width: var(--cfx-rv-size, 1.15em); height: var(--cfx-rv-size, 1.15em); margin-inline-end: .15em; }
.cfx-rv-ico { width: 100%; height: 100%; }
.cfx-rv-pair { display:grid !important; grid-template-columns:1fr 1fr; gap:8px; width:100%; box-sizing:border-box; }
.cfx-rv-pair > * { width:auto !important; min-width:0 !important; max-width:none !important; margin:0 !important;
  font-size:18px !important; padding-inline:10px !important; }
.cfx-rv-pair .cfx-rv-txt { display:inline-flex; flex-direction:column; align-items:flex-start; line-height:1.05; text-align:left; }
.cfx-rv-pair .cfx-rv-tag { margin:3px 0 0; padding:0; background:none; font-size:.62em; opacity:.85; }
.cfx-rv-tag { display:inline-block; box-sizing:border-box; text-align:center; vertical-align:middle; margin-inline-start:.5em; padding:.18em .5em .2em;
  border-radius:999px; background: rgb(0 0 0 / .2); font-size:.55em; font-weight:700; line-height:1.15;
  letter-spacing:0; white-space:nowrap; opacity:.92; }`);

    if (S.stableLayout) out.push('html { scrollbar-gutter: stable; overflow-anchor: none; }');
    if (S.lockScroll) out.push('html.cfx-lock, html.cfx-lock body { overflow: hidden !important; overscroll-behavior: none !important; }');
    if (S.hideToasts) out.push(hide(SEL.toasts));
    if (S.hidePrompts) out.push(hide(SEL.prompts));
    if (S.hideGameOver) out.push(hide(SEL.gameOver));
    if (S.hideChat) out.push(hide(SEL.chat));
    if (S.noStream && isHome()) out.push(hide(SEL.stream));
    const own = userSelectors();
    if (own.length) out.push(hide(own));
    // fullscreen: the game area fills the screen on the board's own background
    out.push(`.cfx-fs-target:fullscreen { background: #302e2b; overflow: auto; display: flex; flex-direction: column; justify-content: center; }
#cfx-fs { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; width: 36px; height: 36px; border-radius: 8px; display: grid; place-items: center;
  background: #262421; color: #d6d3ce; border: 1px solid rgb(255 255 255 / .1); cursor: pointer; opacity: .7; transition: opacity .15s, background-color .15s; }
#cfx-fs:hover { opacity: 1; background: #3a3733; }
#cfx-fs svg { width: 18px; height: 18px; }`);
    return out.join('\n');
  }

  // ---------- square names ----------
  const sqWatch = new WeakMap();
  function drawSquares(board) {
    let layer = board.querySelector(':scope > .cfx-sq');
    if (!S.enabled || !S.sqCoords) { if (layer) layer.remove(); return; }
    const flipped = board.classList.contains('flipped');
    const occ = new Set([...board.querySelectorAll('.piece')].map((p) => (/square-(\d\d)/.exec(p.className) || [])[1]));
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'cfx-sq';
      for (let f = 1; f <= 8; f++) for (let r = 1; r <= 8; r++) {
        const s = document.createElement('span');
        s.dataset.sq = `${f}${r}`;
        s.className = (f + r) % 2 ? 'l' : 'd';
        s.textContent = 'abcdefgh'[f - 1] + r;
        layer.appendChild(s);
      }
      board.insertBefore(layer, board.firstChild);
    }
    for (const s of layer.children) {
      const f = +s.dataset.sq[0], r = +s.dataset.sq[1];
      s.style.left = ((flipped ? 8 - f : f - 1) * 12.5) + '%';
      s.style.top = ((flipped ? r - 1 : 8 - r) * 12.5) + '%';
      s.classList.toggle('occ', occ.has(s.dataset.sq));
    }
  }
  function watchBoards() {
    for (const b of document.querySelectorAll(BOARDS)) {
      if (!sqWatch.has(b)) {
        let raf = 0;
        const mo = new MutationObserver((muts) => {
          const OURS = '.cfx-sq, .cfx-layer, .cfx-marks';
          const ours = (n) => n.nodeType === 1 && (n.matches(OURS) || !!n.closest(OURS));
          if (muts.every((m) => (m.target.closest && m.target.closest(OURS)) || (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every(ours)))) return;
          if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawSquares(b); if (marks.board === b) { if (marks.mode === 'attacks') clearMarks(); else renderMarks(); } });
        });
        mo.observe(b, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
        sqWatch.set(b, mo);
      }
      drawSquares(b);
    }
    if (!OWN_PAGE) {
      const hasBoard = !!document.querySelector(BOARDS);
      document.documentElement.classList.toggle('cfx-lock', !!(S.enabled && S.lockScroll && hasBoard));
      fsButton(hasBoard);
      if (S.enabled && S.noStream && isHome()) stopStreams();
    }
  }

  // ---------- fullscreen ----------
  const FS_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
  function gameArea() {
    const board = document.querySelector(BOARDS);
    if (!board || !S.fsHideUi) return document.documentElement;
    return board.closest('#board-layout-main, .board-layout-main, [class*="board-layout-main"]')
      || board.closest('#board-layout-chessboard, .board-layout-chessboard')?.parentElement
      || board.parentElement || document.documentElement;
  }
  function toggleFullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    const el = gameArea();
    if (el !== document.documentElement) el.classList.add('cfx-fs-target');
    el.requestFullscreen().catch(() => {});
    // chess.com sizes the board from the window; let it measure the new size
    setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
  }
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) document.querySelectorAll('.cfx-fs-target').forEach((e) => e.classList.remove('cfx-fs-target'));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
  });
  function fsButton(hasBoard) {
    let btn = document.getElementById('cfx-fs');
    const want = S.enabled && S.fsButton && hasBoard;
    if (!want) { if (btn) btn.remove(); return; }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'cfx-fs';
      btn.type = 'button';
      btn.title = globalThis.CFXI18N ? CFXI18N.t('Pełny ekran (Chess Essentials)') : 'Pełny ekran (Chess Essentials)';
      btn.innerHTML = FS_ICON;
      btn.addEventListener('click', (e) => { e.stopPropagation(); toggleFullscreen(); });
      document.body.appendChild(btn);
    }
  }
  const editable = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  document.addEventListener('keydown', (e) => {
    if (OWN_PAGE || !S.enabled || S.fsKey === 'none' || editable(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key.toLowerCase() !== 'f' || e.shiftKey !== (S.fsKey === 'shiftf')) return;
    if (!document.querySelector(BOARDS)) return;
    e.preventDefault();
    toggleFullscreen();
  }, true);


  // ---------- board shortcuts: attacked squares, safe squares, undefended pieces ----------
  // Only where analysing is allowed: the extension's own boards and chess.com's analysis board.
  // Never in live or daily games: chess.com treats any such help during a game as cheating.
  const assistOk = () => OWN_PAGE || /^\/analysis(\/|$)/.test(location.pathname);
  const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const KG = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]], BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  function readPos(board) {
    const pos = new Map();
    for (const el of board.querySelectorAll(':scope > .piece')) {
      const t = (/\b([wb][pnbrqk])\b/.exec(el.className) || [])[1], sq = (/square-(\d\d)/.exec(el.className) || [])[1];
      if (t && sq && !el.classList.contains('dragging')) pos.set(sq, t);
    }
    return pos;
  }
  const key = (f, r) => `${f}${r}`;
  const onBoard = (f, r) => f >= 1 && f <= 8 && r >= 1 && r <= 8;
  function attacksFrom(pos, sq) {
    const t = pos.get(sq); if (!t) return [];
    const f = +sq[0], r = +sq[1], out = [];
    const step = (list) => { for (const [df, dr] of list) if (onBoard(f + df, r + dr)) out.push(key(f + df, r + dr)); };
    const slide = (dirs) => {
      for (const [df, dr] of dirs) for (let i = 1; i < 8; i++) {
        const nf = f + df * i, nr = r + dr * i;
        if (!onBoard(nf, nr)) break;
        out.push(key(nf, nr));
        if (pos.has(key(nf, nr))) break;
      }
    };
    const k = t[1];
    if (k === 'p') step(t[0] === 'w' ? [[-1, 1], [1, 1]] : [[-1, -1], [1, -1]]);
    else if (k === 'n') step(KN);
    else if (k === 'k') step(KG);
    else if (k === 'b') slide(BISHOP);
    else if (k === 'r') slide(ROOK);
    else if (k === 'q') slide([...ROOK, ...BISHOP]);
    return out;
  }
  function attackMap(pos, color) {
    const m = new Map();
    for (const [sq, t] of pos) if (t[0] === color) for (const a of attacksFrom(pos, sq)) m.set(a, (m.get(a) || 0) + 1);
    return m;
  }
  const marks = { mode: null, sq: null, board: null };
  let pointer = { x: -1, y: -1 };
  document.addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
  function boardUnderPointer() {
    for (const b of document.querySelectorAll(BOARDS)) {
      const r = b.getBoundingClientRect();
      if (pointer.x >= r.left && pointer.x < r.right && pointer.y >= r.top && pointer.y < r.bottom) return b;
    }
    return null;
  }
  function squareUnderPointer(b) {
    const r = b.getBoundingClientRect(), fl = b.classList.contains('flipped');
    const col = Math.floor(((pointer.x - r.left) / r.width) * 8), row = Math.floor(((pointer.y - r.top) / r.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return key(fl ? 8 - col : col + 1, fl ? row + 1 : 8 - row);
  }
  function clearMarks() {
    document.querySelectorAll('.cfx-marks').forEach((e) => e.remove());
    marks.mode = null; marks.sq = null; marks.board = null;
  }
  function paint(board, cells) {
    let layer = board.querySelector(':scope > .cfx-marks');
    if (!layer) { layer = document.createElement('div'); layer.className = 'cfx-marks'; board.insertBefore(layer, board.firstChild); }
    const fl = board.classList.contains('flipped'), op = +S.markOpacity || 0.55;
    layer.innerHTML = cells.map(([sq, color, ring]) => {
      const f = +sq[0], r = +sq[1];
      const left = (fl ? 8 - f : f - 1) * 12.5, top = (fl ? r - 1 : 8 - r) * 12.5;
      const look = ring ? `box-shadow: inset 0 0 0 4px ${color}; background: ${color}33;` : `background: ${color}; opacity: ${op};`;
      return `<i style="left:${left}%;top:${top}%;${look}"></i>`;
    }).join('');
  }
  function renderMarks() {
    const b = marks.board;
    if (!b || !b.isConnected || !marks.mode) return;
    const pos = readPos(b);
    const bottom = b.classList.contains('flipped') ? 'b' : 'w';
    if (marks.mode === 'attacks') {
      const list = attacksFrom(pos, marks.sq);
      if (!list.length) { clearMarks(); return; }
      paint(b, list.map((sq) => [sq, S.markAttackColor || '#eb6150']));
    } else if (marks.mode === 'safe') {
      let enemy = bottom === 'w' ? 'b' : 'w';
      if (S.keySide === 'turn' && marks.turn) enemy = marks.turn === 'w' ? 'b' : 'w';
      const hit = attackMap(pos, enemy), cells = [];
      for (let f = 1; f <= 8; f++) for (let r = 1; r <= 8; r++) {
        const sq = key(f, r);
        cells.push([sq, hit.has(sq) ? (S.markAttackColor || '#eb6150') : (S.markSafeColor || '#4cc38a')]);
      }
      paint(b, cells);
    } else if (marks.mode === 'hanging') {
      const atk = { w: attackMap(pos, 'w'), b: attackMap(pos, 'b') }, cells = [];
      for (const [sq, t] of pos) {
        if (t[1] === 'k') continue;
        const own = t[0], enemy = own === 'w' ? 'b' : 'w';
        if (atk[enemy].has(sq) && !atk[own].has(sq)) cells.push([sq, S.markHangColor || '#ffaa00', true]);
      }
      paint(b, cells);
    }
  }
  function modeForKey(k) {
    if (k === S.keyAttacks) return 'attacks';
    if (k === S.keySafe) return 'safe';
    if (k === S.keyHanging) return 'hanging';
    return null;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && marks.mode) { clearMarks(); return; }
    if (!S.enabled || !S.keysOn || e.ctrlKey || e.altKey || e.metaKey || e.repeat || editable(e.target)) return;
    const mode = modeForKey(e.key.toLowerCase());
    if (!mode) return;
    const b = boardUnderPointer();
    if (!b || !assistOk()) return;
    const sq = squareUnderPointer(b);
    if (S.keyMode === 'toggle' && marks.mode === mode && marks.board === b && (mode !== 'attacks' || marks.sq === sq)) { clearMarks(); return; }
    clearMarks();
    Object.assign(marks, { mode, sq, board: b, turn: b.dataset.turn || null });
    renderMarks();
  }, true);
  document.addEventListener('keyup', (e) => {
    if (S.keyMode === 'hold' && marks.mode && modeForKey(e.key.toLowerCase()) === marks.mode) clearMarks();
  }, true);

  // ---------- home page stream: remove players before they download video ----------
  function stopStreams() {
    for (const f of document.querySelectorAll('iframe[src*="twitch.tv"], iframe[src*="youtube"], iframe[src*="player."]')) f.remove();
    for (const v of document.querySelectorAll('video')) {
      if (v.dataset.cfxStopped) continue;
      v.dataset.cfxStopped = '1';
      v.pause(); v.removeAttribute('autoplay'); v.preload = 'none';
      v.removeAttribute('src'); v.querySelectorAll('source').forEach((s) => s.remove()); v.load();
    }
  }

  // ---------- double-click resign ----------
  const RESIGN = /resign|rezygn|poddaj/i;
  const CONFIRM = /^(yes|tak|resign|zrezygnuj|poddaj się|confirm|potwierdź|ok)$/i;
  const describe = (el) => [el.getAttribute('aria-label'), el.title, el.dataset && el.dataset.cy, el.className && String(el.className), el.textContent]
    .filter(Boolean).join(' ').slice(0, 300);
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  let last = { t: 0, el: null };
  function clickConfirm(origin) {
    const t0 = performance.now();
    (function tryIt() {
      const btn = [...document.querySelectorAll('button, [role="button"]')]
        .find((b) => b !== origin && !origin.contains(b) && visible(b) && CONFIRM.test(b.textContent.trim()) && !b.closest('[class*="chat"]'));
      if (btn) btn.click();
      else if (performance.now() - t0 < 1000) setTimeout(tryIt, 40);
    })();
  }
  document.addEventListener('click', (e) => {
    if (OWN_PAGE || !S.enabled || !S.dblResign) return;
    const btn = e.target.closest && e.target.closest('button, [role="button"], a');
    if (!btn || btn.closest('[class*="chat"]') || !RESIGN.test(describe(btn))) return;
    const now = performance.now();
    if (last.el === btn && now - last.t < 400) {
      // second click: keep chess.com from closing its confirmation, then confirm it
      e.stopImmediatePropagation(); e.preventDefault();
      last = { t: 0, el: null };
      clickConfirm(btn);
    } else last = { t: now, el: btn };
  }, true);

  // ---------- second "Game Review" button in the game-over window ----------
  // The game is over at this point, so this only opens the extension's own post-game Analyzer.
  const GAMEOVER = '[class*="game-over"]';
  const REVIEW = /^(przegląd partii|przegląd gry|game review|review game|review)$/i;
  // a disc with a chart cut out of it, in the style of chess.com's own disc icons (the button colour shows through)
  const RV_ICON = '<svg class="cfx-rv-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><mask id="cfx-rv-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">'
    + '<rect width="24" height="24" fill="#fff"/><g fill="none" stroke="#000" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">'
    + '<path d="M7 6.5v9.8a1.2 1.2 0 0 0 1.2 1.2h9.3"/><path d="m16.8 9.6-3.4 3.4-2.4-2.4-1.9 1.9"/></g></mask></defs>'
    + '<circle cx="12" cy="12" r="12" fill="currentColor" mask="url(#cfx-rv-cut)"/></svg>';
  const gameIdIn = (s) => (/\/(?:game\/(?:live|daily)\/|live\/game\/|daily\/game\/|game\/)(\d+)/.exec(s || '') || [])[1];
  function finishedGameId(modal) {
    let id = gameIdIn(location.pathname);
    if (!id && modal) for (const a of modal.querySelectorAll('a[href]')) if ((id = gameIdIn(a.getAttribute('href')))) break;
    return id || '';
  }
  function addTag(btn, text) {
    if (btn.querySelector(':scope .cfx-rv-tag')) return;
    const t = document.createElement('span');
    t.className = 'cfx-rv-tag'; t.textContent = text;
    // label text + tag share one wrapper, so the pair layout can stack them
    const walker = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT);
    let node, last = null;
    while ((node = walker.nextNode())) if (node.nodeValue.trim()) last = node;
    if (!last || !last.parentNode) { btn.appendChild(t); return; }
    const w = document.createElement('span');
    w.className = 'cfx-rv-txt';
    last.parentNode.insertBefore(w, last);
    w.append(last, t);
  }
  function removeReviewButtons() {
    document.querySelectorAll('.cfx-rv').forEach((el) => el.remove());
    document.querySelectorAll('.cfx-rv-tag').forEach((el) => el.remove());
    document.querySelectorAll('.cfx-rv-txt').forEach((w) => { w.replaceWith(...w.childNodes); });
    document.querySelectorAll('.cfx-rv-pair').forEach((p) => { p.replaceWith(...p.childNodes); });
    document.querySelectorAll('[data-cfx-rv]').forEach((el) => { delete el.dataset.cfxRv; });
  }
  function openAnalyzer(btn, scope) {
    let game = gameIdIn(btn.getAttribute('href')) || finishedGameId(scope);
    try {
      chrome.runtime.sendMessage({ cfx: 'openAnalysis', game }, () => void chrome.runtime.lastError);
    } catch (e) {
      // extension was reloaded: this old content script can no longer talk to it
      const msg = 'Chess Essentials zostało zaktualizowane. Odśwież stronę (F5) i kliknij jeszcze raz.';
      alert(globalThis.CFXI18N ? CFXI18N.t(msg) : msg);
    }
  }
  const isReview = (btn) => {
    const label = btn.textContent.replace(/\s+/g, ' ').trim();
    return !!label && (REVIEW.test(label) || /game-review|review-button/i.test(`${btn.dataset.cy || ''} ${btn.className}`));
  };
  // after-game pages: the "Game Review" button in the side panel (game is finished there)
  const afterGamePage = () => /^\/(game|live|daily)\//.test(location.pathname);
  function addTwin(btn, pairMode) {
    btn.dataset.cfxRv = '1';
    const twin = btn.cloneNode(true); // a clone has none of chess.com's click handlers
    twin.classList.add('cfx-rv');
    for (const a of ['href', 'id', 'data-cy', 'data-cfx-rv', 'target']) twin.removeAttribute(a);
    twin.querySelectorAll('[id], [data-cy]').forEach((el) => { el.removeAttribute('id'); el.removeAttribute('data-cy'); });
    if (twin.tagName === 'A') { twin.setAttribute('role', 'button'); twin.tabIndex = 0; }
    if (twin.tagName === 'BUTTON') twin.type = 'button';
    // swap chess.com's icon for ours, at the same size
    const icon = [...twin.querySelectorAll('svg, span, i')].find((el) => !el.textContent.trim() && el !== twin);
    const srcIcon = icon && [...btn.querySelectorAll('svg, span, i')].find((el) => !el.textContent.trim());
    const sr = srcIcon ? srcIcon.getBoundingClientRect() : null, size = sr ? Math.round(Math.max(sr.width, sr.height)) : 0;
    const ours = document.createElement('span');
    ours.className = 'cfx-rv-icon'; ours.innerHTML = RV_ICON;
    if (size) {
      ours.style.setProperty('--cfx-rv-size', size + 'px');
      const ic = getComputedStyle(srcIcon); // same spacing as chess.com's icon, so the labels line up
      ours.style.marginInlineStart = ic.marginInlineStart; ours.style.marginInlineEnd = ic.marginInlineEnd;
    }
    if (icon) icon.replaceWith(ours); else twin.prepend(ours);
    addTag(btn, 'chess.com');
    addTag(twin, 'Chess Essentials');
    const scope = btn.closest(GAMEOVER) || document;
    twin.__cfxGo = () => openAnalyzer(btn, scope);
    twin.__cfxSrc = btn;
    if (pairMode) {
      const pair = document.createElement('div');
      pair.className = 'cfx-rv-pair';
      btn.before(pair); pair.append(btn, twin);
    } else { btn.after(twin); evenUp(btn, twin, 0); }
  }
  // In the game-over window: same gap above our button as below it, and both tags equally wide,
  // so the icons and labels of the two buttons sit exactly one above the other.
  function evenUp(btn, twin, tries) {
    if (!twin.isConnected) return;
    const a = btn.getBoundingClientRect(), b = twin.getBoundingClientRect();
    if (!a.height || !b.height || !btn.offsetHeight) { if (tries < 10) setTimeout(() => evenUp(btn, twin, tries + 1), 250); return; }
    const k = a.height / btn.offsetHeight || 1; // the window may still be zooming in
    const tags = [btn, twin].map((x) => x.querySelector('.cfx-rv-tag')).filter(Boolean);
    if (tags.length === 2) {
      const w = Math.ceil(Math.max(...tags.map((t) => t.getBoundingClientRect().width)) / k);
      for (const t of tags) t.style.minWidth = w + 'px';
    }
    let next = null;
    for (let el = twin, up = 0; el && up < 4 && !next; el = el.parentElement, up++) {
      for (let n = el.nextElementSibling; n; n = n.nextElementSibling) if (n.getBoundingClientRect().height) { next = n; break; }
      if (el.parentElement && el.parentElement.matches(GAMEOVER)) break;
    }
    if (!next) return;
    const above = (b.top - a.bottom) / k, below = (next.getBoundingClientRect().top - b.bottom) / k;
    if (below < 0 || below > 40 || Math.abs(above - below) < 1) return;
    const cur = parseFloat(getComputedStyle(twin).marginTop) || 0;
    twin.style.setProperty('margin-top', Math.max(0, cur + below - above).toFixed(1) + 'px', 'important');
  }
  function reviewButtons() {
    if (OWN_PAGE) return;
    if (!S.enabled || !S.reviewButton) { if (document.querySelector('.cfx-rv, .cfx-rv-tag, .cfx-rv-pair')) removeReviewButtons(); return; }
    // chess.com re-renders the game-over window and may swap its button for a new one: our old copy then
    // has no source any more and must go, or a second copy appears next to the new button.
    for (const t of document.querySelectorAll('.cfx-rv')) {
      const src = t.__cfxSrc;
      if (src && src.isConnected && src.dataset.cfxRv) continue;
      const pair = t.parentElement && t.parentElement.classList.contains('cfx-rv-pair') ? t.parentElement : null;
      t.remove();
      if (pair) pair.replaceWith(...pair.childNodes);
    }
    const fresh = (btn) => !btn.dataset.cfxRv && !btn.closest('.cfx-rv') && isReview(btn);
    // 1) the game-over window: buttons stacked
    for (const modal of document.querySelectorAll(GAMEOVER))
      for (const btn of modal.querySelectorAll('button, a')) if (fresh(btn)) addTwin(btn, false);
    // 2) the side panel after the game: the big button split in two halves
    if (afterGamePage())
      for (const btn of document.querySelectorAll('a[href*="review"], button'))
        if (!btn.closest(GAMEOVER) && fresh(btn)) addTwin(btn, true);
  }
  // Our button is a copy of chess.com's, with the same classes. chess.com also listens for clicks higher up
  // (on the document), so a click on our copy would open their review too. Stop every pointer, mouse, touch
  // and key event on our button at the window, before any page listener sees it, and open only the Analyzer.
  const twinOf = (e) => (e.target && e.target.closest ? e.target.closest('.cfx-rv') : null);
  const guard = (e) => {
    const t = twinOf(e);
    if (!t) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.stopImmediatePropagation();
    if (e.cancelable && e.type !== 'pointerdown' && e.type !== 'mousedown' && e.type !== 'touchstart') e.preventDefault();
    if ((e.type === 'click' || e.type === 'keydown') && t.__cfxGo) t.__cfxGo();
  };
  if (!OWN_PAGE) for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'auxclick', 'dblclick', 'keydown'])
    window.addEventListener(type, guard, { capture: true, passive: false });

  let rvTimer = 0;
  if (!OWN_PAGE) {
    new MutationObserver(() => { if (!rvTimer) rvTimer = setTimeout(() => { rvTimer = 0; reviewButtons(); }, 120); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }

  // ---------- wiring ----------
  function build() {
    style.textContent = S.enabled ? css() : '';
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
    watchBoards();
    reviewButtons();
  }
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  if (hasChrome) {
    chrome.storage.sync.get(DEFAULTS, (v) => { S = { ...DEFAULTS, ...v }; build(); });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'sync') return;
      for (const k in ch) S[k] = ch[k].newValue === undefined ? DEFAULTS[k] : ch[k].newValue;
      build();
    });
  }
  build();
  setInterval(watchBoards, 1500);
  // chess.com is a single-page app: re-check the home-page rules after navigation
  let path = location.pathname;
  setInterval(() => { if (location.pathname !== path) { path = location.pathname; build(); } }, 700);
  window.__chessTweaks = { settings: () => S, setLocal: (o) => { Object.assign(S, o); build(); }, toggleFullscreen };
})();
