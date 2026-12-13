/* Chess Essentials — page style for the whole chess.com site: custom background, liquid glass panels,
 * accent colour, performance mode and an FPS meter.
 * Client-side only: CSS and classes in the page you are viewing. Never reads or suggests moves.
 *
 * chess.com class names change often, so glass and accent do not depend on them: a scanner looks at
 * each element's computed background once and tags it (glass panel, clear, tint, accent).
 */
(() => {
  'use strict';
  if (window.__chessPage || location.protocol === 'chrome-extension:') return;
  const { DEFAULTS, effective } = globalThis.CFX;
  let R = { ...DEFAULTS }, S = R, upload = '';
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;

  const BOARD = 'wc-chess-board, chess-board';
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const cssColor = (c, d = '#000') => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : d);
  const cssUrl = (u) => String(u || '').replace(/["'\\()\n\r<>]/g, (c) => encodeURIComponent(c));
  const rgbOf = (hex) => {
    const h = cssColor(hex).slice(1);
    const n = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
  };

  // ---------- backgrounds (generated, nothing is downloaded) ----------
  const blob = (x, y, w, h, c) => `radial-gradient(${w}% ${h}% at ${x}% ${y}%, ${c}, transparent 70%)`;
  const PRESET_BG = {
    aurora: ['#07111f', [blob(18, 22, 60, 55, '#19d3a2cc'), blob(78, 18, 55, 60, '#3d6bffbb'), blob(55, 95, 75, 60, '#9b4dffaa'), blob(95, 75, 40, 40, '#00c2ffaa')]],
    nebula: ['#0a0614', [blob(25, 30, 55, 50, '#ff3fa4aa'), blob(75, 25, 50, 55, '#6a3dffbb'), blob(60, 85, 70, 55, '#1b8cffaa'), blob(10, 90, 40, 40, '#ff8a3d66')]],
    sunset: ['#1a0c18', [blob(20, 85, 70, 55, '#ff7a3dcc'), blob(80, 80, 60, 50, '#ff3d7fbb'), blob(50, 10, 80, 50, '#5b2a86aa')]],
    ocean: ['#03121c', [blob(20, 20, 60, 50, '#00a7c4aa'), blob(85, 40, 55, 60, '#1e4fd6aa'), blob(45, 100, 80, 55, '#00ffc355')]],
    forest: ['#06120a', [blob(15, 80, 60, 55, '#2f8f4eaa'), blob(80, 20, 55, 50, '#7cc05566'), blob(55, 50, 50, 50, '#0f4f3a99')]],
    candy: ['#24102c', [blob(20, 25, 55, 50, '#ff8fd1bb'), blob(80, 30, 50, 55, '#7fe3ffaa'), blob(50, 95, 70, 50, '#c48fffaa')]],
    ember: ['#120605', [blob(30, 90, 70, 55, '#ff4d1acc'), blob(80, 70, 50, 50, '#ffae1a88'), blob(50, 0, 80, 45, '#7a1a1aaa')]],
    graphite: ['#141518', [blob(25, 15, 70, 60, '#3a3f4a'), blob(85, 90, 60, 55, '#2a2d33')]],
    grass: ['#161f10', [blob(20, 20, 60, 55, '#81b64c88'), blob(85, 85, 60, 55, '#4d7a2b88'), blob(70, 15, 40, 40, '#ebecd033')]]
  };
  function backgroundCss() {
    const k = S.pageBg;
    if (k === 'preset') { const p = PRESET_BG[S.pageBgPreset] || PRESET_BG.aurora; return { base: p[0], image: p[1].join(',') }; }
    if (k === 'gradient') return { base: cssColor(S.pageBgColor), image: `linear-gradient(135deg, ${cssColor(S.pageBgColor)}, ${cssColor(S.pageBgColor2)})` };
    if (k === 'color') return { base: cssColor(S.pageBgColor), image: 'none' };
    if (k === 'upload' && /^data:image\//.test(upload)) return { base: '#111', image: `url("${upload}")` };
    if (k === 'image' && /^https?:\/\//.test(S.pageBgImage || '')) return { base: '#111', image: `url("${cssUrl(S.pageBgImage)}")` };
    return null;
  }

  // ---------- performance mode ----------
  const NOT_BOARD = ':not(wc-chess-board, wc-chess-board *, chess-board, chess-board *)'; // our effects live inside the board
  const PERF_HIDE = ['[id^="google_ads"]', 'iframe[src*="doubleclick"]', 'iframe[src*="googlesyndication"]', '[class*="ad-slot"]',
    '[id*="board-layout-ad"]', '[class*="board-layout-ad"]', '[class*="sidebar-ad"]', '[class*="placeholder-ad"]', '[data-ad-slot]',
    '[class*="flair"]', 'lottie-player', 'dotlottie-player', '[class*="game-reactions"]', '[class*="emoji-reaction"]', '[class*="reaction-animation"]'];
  const PERF_CONTAIN = ['[class*="clock-component"]', '[class*="player-component"]', '[class*="board-layout-player"]',
    'wc-simple-move-list', 'vertical-move-list', '[class*="move-list"]', 'wc-chess-board', 'chess-board'];

  const BUTTONS = ['.cc-button-component', '[class*="ui_v5-button-component"]', '.cfx-rv'];

  // ---------- CSS ----------
  const style = document.createElement('style');
  style.id = 'cfx-page';
  let layer = null; // the background layer, behind the whole page

  function css() {
    const out = [];
    const add = (s) => out.push(s);
    const bg = backgroundCss();
    if (bg) {
      add(`html { background:${bg.base} !important; } html body { background:transparent !important; }`);
      add(`#cfx-bg { position:fixed; inset:${S.pageBgAnim || num(S.pageBgBlur, 0) > 0 ? '-6vmax' : '0'}; z-index:-1; pointer-events:none;
        background-color:${bg.base}; background-image:${bg.image}; background-position:center; background-size:cover; background-repeat:no-repeat;
        ${num(S.pageBgBlur, 0) > 0 ? `filter:blur(${num(S.pageBgBlur, 0)}px);` : ''} transform:translateZ(0);
        ${S.pageBgAnim ? 'animation:cfx-drift 42s ease-in-out infinite alternate; will-change:transform;' : ''} }`);
      if (S.pageBg !== 'color' && num(S.pageBgDim, 0) > 0) add(`#cfx-bg::after { content:""; position:absolute; inset:0; background:rgba(0,0,0,${num(S.pageBgDim, 0)}); }`);
      if (S.pageBgAnim) add(`@keyframes cfx-drift { 0% { transform:translate3d(-2.5%,-1.5%,0) scale(1.04); } 50% { transform:translate3d(2%,1.5%,0) scale(1.1); } 100% { transform:translate3d(-1%,2.5%,0) scale(1.06); } }`);
    }
    add(`.cfx-clear { background-color:transparent !important; }`);
    if (S.glass) {
      const t = num(S.glassTint, 0.45), b = num(S.glassBlur, 18), sat = num(S.glassSaturate, 1.6), r = num(S.glassRadius, 14);
      const shadows = [S.glassEdge ? 'inset 0 0 0 1px rgba(255,255,255,.10)' : '', S.glassEdge ? 'inset 0 1px 0 rgba(255,255,255,.22)' : '', '0 10px 30px rgba(0,0,0,.22)'].filter(Boolean).join(', ');
      add(`.cfx-glass { background-color:rgba(var(--cfx-rgb), ${t}) !important;
        -webkit-backdrop-filter:blur(${b}px) saturate(${sat}); backdrop-filter:blur(${b}px) saturate(${sat});
        box-shadow:${shadows} !important; }
      .cfx-glass.cfx-round { border-radius:${r}px !important; }
      .cfx-tint { background-color:rgba(var(--cfx-rgb), ${Math.min(0.9, t + 0.12).toFixed(2)}) !important; }`);
      if (S.glassShine) add(`.cfx-glass { background-image:linear-gradient(180deg, rgba(255,255,255,.09), rgba(255,255,255,0) 38%) !important; }`);
    }
    if (S.accentOn) {
      const [r, g, b] = rgbOf(S.accentColor);
      add(`:root { --cfx-accent:${cssColor(S.accentColor)}; --cfx-accent-dark:rgb(${Math.round(r * 0.7)} ${Math.round(g * 0.7)} ${Math.round(b * 0.7)}); }
      .cfx-accent { background-color:var(--cfx-accent) !important; }
      ${R.perfMode && R.perfShadows !== false ? '' : '.cfx-accent.cfx-acc-sh { box-shadow:var(--cfx-acc-sh) !important; }'}
      .cfx-accent:hover { filter:brightness(1.08); }
      .cfx-accent-text { color:var(--cfx-accent) !important; }`);
    }
    if (S.btnRound) {
      // one corner radius for every chess.com button (and ours); the board and round icon buttons are left alone
      const r = Math.max(0, num(S.btnRadius, 8));
      add(`${BUTTONS.map((b) => b + NOT_BOARD).join(', ')} { border-radius:${r}px !important; }`);
    }
    if (R.perfMode) {
      if (R.perfAnimations !== false) add(`html body *${NOT_BOARD}, html body *${NOT_BOARD}::before, html body *${NOT_BOARD}::after {
        animation-duration:.01ms !important; animation-delay:0s !important; animation-iteration-count:1 !important;
        transition-duration:.01ms !important; transition-delay:0s !important; }
        html { scroll-behavior:auto !important; }`);
      if (R.perfShadows !== false) add(`html body *${NOT_BOARD} { box-shadow:none !important; text-shadow:none !important;
        -webkit-backdrop-filter:none !important; backdrop-filter:none !important; }`);
      if (R.perfHide !== false) add(`${PERF_HIDE.join(',\n')} { display:none !important; }`);
      if (R.perfContain !== false) add(`${PERF_CONTAIN.join(', ')} { contain:layout style; }`);
    }
    if (R.perfFps) add(`#cfx-fps { position:fixed; left:10px; bottom:10px; z-index:2147483646; pointer-events:none;
      font:600 11px/1 ui-monospace, Menlo, monospace; color:#e6e6e6; background:rgba(20,20,20,.78); border:1px solid rgba(255,255,255,.12);
      border-radius:6px; padding:5px 7px; letter-spacing:.02em; }
      #cfx-fps b { color:#9fd16b; font-weight:700; } #cfx-fps b.warn { color:#f0c419; } #cfx-fps b.bad { color:#eb6150; }`);
    return out.join('\n');
  }

  // ---------- scanner: glass panels, clear containers, accent buttons ----------
  const seen = new WeakMap(); // element -> { cls: [...], vars: {...} }
  const parseRgb = (c) => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c || ''); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  function isGreen([r, g, b], minSat = 0.35) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, d = mx - mn;
    if (!d || mx !== g) return false;
    const s = d / 255 / (1 - Math.abs(2 * l - 1) || 1), h = (60 * ((b - r) / d + 2) + 360) % 360;
    return h > 75 && h < 125 && s > minSat && l > 0.2 && l < 0.62;
  }
  const scanOn = () => S.enabled && (S.glass || S.accentOn || (S.pageBg !== 'off' && S.pageClear && backgroundCss()));

  const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  // the colour around an element: the nearest glass panel we made, or the nearest opaque background above it
  function surround(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = seen.get(p);
      if (s && s.glassRgb && s.gen === gen) return s.glassRgb;
      if (s && s.cls && s.cls.includes('cfx-clear')) continue; // made transparent by us
      const c = parseRgb(getComputedStyle(p).backgroundColor);
      if (c && c[3] >= 0.85) return c;
    }
    return [255, 255, 255];
  }
  let boardRects = [];
  const overBoard = (r) => boardRects.some((b) => {
    const w = Math.min(r.right, b.right) - Math.max(r.left, b.left), h = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
    return w > 0 && h > 0 && (w * h) / (r.width * r.height) > 0.25;
  });
  function classify(el, vw, vh, boardAnc) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const c = parseRgb(cs.backgroundColor);
    if (!c || c[3] < 0.85) return null;
    const res = { cls: [], vars: {} };
    if (S.accentOn && isGreen(c)) {
      res.cls.push('cfx-accent');
      const sh = cs.boxShadow;
      if (sh && sh !== 'none' && /rgb/.test(sh)) {
        res.cls.push('cfx-acc-sh');
        res.vars['--cfx-acc-sh'] = sh.replace(/rgba?\([^)]*\)/g, (m) => { const x = parseRgb(m); return x && isGreen(x, 0.2) ? 'var(--cfx-accent-dark)' : m; });
      }
      return res;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 48 || rect.height < 24) return null;
    const huge = rect.width > vw * 0.8 && rect.height > vh * 0.6;
    const clearBig = S.pageBg !== 'off' && S.pageClear && backgroundCss();
    if (huge || boardAnc.has(el)) {
      if (clearBig || (S.glass && boardAnc.has(el))) res.cls.push('cfx-clear');
      return res.cls.length ? res : null;
    }
    if (!S.glass) return null;
    // floating over the board (game-over window, promotion, pop-ups): glass would let the light squares
    // shine through and wash the window out, so these keep their own solid look, children included
    for (let q = el.parentElement; q && q !== document.body; q = q.parentElement) { const s = seen.get(q); if (s && s.solid && s.gen === gen) return { cls: [], solid: true }; }
    if (overBoard(rect)) return { cls: [], solid: true };
    // a light card on a dark page (the coach's speech bubble, tooltips, white cards): see-through it would turn
    // the page colour and its dark text would lose contrast, while its tail or arrow stays white. Keep it solid.
    if (lum(c) > 0.72 && lum(surround(el)) < 0.4) return { cls: res.cls, vars: res.vars, solid: true };
    // inside a glass panel: same colour disappears into the glass, other colours become a light tint
    let p = el.parentElement, host = null;
    while (p && p !== document.body) { const s = seen.get(p); if (s && s.glassRgb) { host = s; break; } p = p.parentElement; }
    const rgb = `${c[0]}, ${c[1]}, ${c[2]}`;
    if (host) {
      if (dist(c, host.glassRgb) < 20) res.cls.push('cfx-clear');
      else { res.cls.push('cfx-tint'); res.vars['--cfx-rgb'] = rgb; }
      return res;
    }
    res.cls.push('cfx-glass');
    if (rect.height < vh * 0.92 && rect.width < vw * 0.92) res.cls.push('cfx-round');
    res.vars['--cfx-rgb'] = rgb;
    res.glassRgb = c;
    return res;
  }

  function apply(el, r) {
    for (const k of r.cls) if (!el.classList.contains(k)) el.classList.add(k);
    for (const k in r.vars) if (el.style.getPropertyValue(k) !== r.vars[k]) el.style.setProperty(k, r.vars[k]);
  }
  const OURS = ['cfx-glass', 'cfx-round', 'cfx-clear', 'cfx-tint', 'cfx-accent', 'cfx-acc-sh'];
  function untag(el) { el.classList.remove(...OURS); el.style.removeProperty('--cfx-rgb'); el.style.removeProperty('--cfx-acc-sh'); }
  function unscanAll() { for (const el of document.querySelectorAll(OURS.map((c) => '.' + c).join(','))) untag(el); }
  // chess.com changed an element's classes (its colour may have changed): forget what we decided for it and its
  // children, so the next scan reads the real colours again. Changes made by us (cfx-*) do not count.
  const own = (v) => String(v || '').split(/\s+/).filter((c) => c && !c.startsWith('cfx-')).sort().join(' ');
  function forget(el) {
    for (const e of [el, ...el.querySelectorAll('*')]) {
      const r = seen.get(e);
      if (!r) continue;
      if (r.cls.length) untag(e);
      seen.delete(e);
    }
  }

  let scanTimer = 0, gen = 0;
  function scan() {
    scanTimer = 0;
    if (!document.body || !scanOn()) return;
    const vw = innerWidth, vh = innerHeight;
    const boardAnc = new Set();
    boardRects = [...document.querySelectorAll(BOARD)].map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0);
    for (const b of document.querySelectorAll(BOARD)) for (let p = b.parentElement; p && p !== document.body; p = p.parentElement) boardAnc.add(p);
    // clocks change colour on every turn and when time runs low: they keep chess.com's own look
    const skip = (el) => el.closest(`${BOARD}, #cfx-bg, #cfx-fps, svg, [class*="cfx-fx"], [class*="clock"]`);
    for (const el of document.body.querySelectorAll('*')) {
      const r = seen.get(el);
      if (r && r.gen === gen) { if (r.cls.length) apply(el, r); continue; }
      if (/^(SCRIPT|STYLE|LINK|META|svg|path|IMG|VIDEO|CANVAS|IFRAME|INPUT|TEXTAREA|SELECT|OPTION|BR|SPAN|I|B|STRONG|EM)$/.test(el.tagName) || skip(el)) {
        if (r && r.cls.length) untag(el);
        seen.set(el, { cls: [], gen }); continue;
      }
      const res = classify(el, vw, vh, boardAnc) || { cls: [] };
      res.gen = gen;
      if (r) for (const k of r.cls) if (!res.cls.includes(k)) el.classList.remove(k); // an older decision (e.g. before a resize)
      seen.set(el, res);
      if (res.cls.length) apply(el, res);
    }
  }
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60));
  function scheduleScan(delay = 350) {
    if (scanTimer || !scanOn()) return;
    scanTimer = setTimeout(() => idle(scan, { timeout: 800 }), delay);
  }
  let mo = null;
  function watch() {
    if (scanOn() && !mo && document.body) {
      // moves on the board and clock ticks are ignored: only new page parts and class changes outside the board count
      const outside = (n) => n.nodeType === 1 && !n.closest(BOARD) && !String(n.id || '').startsWith('cfx-');
      mo = new MutationObserver((muts) => {
        let dirty = false;
        for (const m of muts) {
          if (m.type === 'childList') { if ([...m.addedNodes].some(outside)) dirty = true; continue; }
          if (!outside(m.target) || own(m.oldValue) === own(m.target.getAttribute('class'))) continue;
          forget(m.target); dirty = true;
        }
        if (dirty) scheduleScan();
      });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    } else if (!scanOn() && mo) { mo.disconnect(); mo = null; }
  }

  // ---------- FPS meter ----------
  let fpsEl = null, fpsRaf = 0;
  function fps(on) {
    if (!on) { if (fpsRaf) cancelAnimationFrame(fpsRaf); fpsRaf = 0; if (fpsEl) fpsEl.remove(); fpsEl = null; return; }
    if (fpsRaf) return;
    fpsEl = document.createElement('div'); fpsEl.id = 'cfx-fps';
    document.documentElement.appendChild(fpsEl);
    let frames = 0, worst = 0, last = performance.now(), t0 = last;
    const tick = (now) => {
      frames++; worst = Math.max(worst, now - last); last = now;
      if (now - t0 >= 500) {
        const f = Math.round(frames * 1000 / (now - t0));
        const cls = f >= 50 ? '' : f >= 30 ? 'warn' : 'bad';
        fpsEl.innerHTML = `<b class="${cls}">${f}</b> fps · max ${Math.round(worst)} ms`;
        frames = 0; worst = 0; t0 = now;
      }
      fpsRaf = requestAnimationFrame(tick);
    };
    fpsRaf = requestAnimationFrame(tick);
  }

  // ---------- build ----------
  let lastKey = '';
  function build() {
    S = effective(R);
    const on = !!S.enabled;
    style.textContent = on ? css() : '';
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
    const bg = on && backgroundCss();
    if (bg && !layer) { layer = document.createElement('div'); layer.id = 'cfx-bg'; layer.setAttribute('aria-hidden', 'true'); }
    if (bg && !layer.isConnected) document.documentElement.prepend(layer);
    if (!bg && layer) { layer.remove(); }
    fps(on && R.perfFps);
    // re-tag everything when what the scanner decides on has changed
    const key = JSON.stringify([on, S.glass, S.accentOn, S.pageBg, S.pageClear, !!bg]);
    if (key !== lastKey) { lastKey = key; gen++; unscanAll(); }
    watch();
    if (scanOn()) scheduleScan(50);
  }

  if (hasChrome) {
    chrome.storage.sync.get(DEFAULTS, (v) => { R = { ...DEFAULTS, ...v }; build(); });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.pageBgUpload) { upload = ch.pageBgUpload.newValue || ''; build(); return; }
      if (area !== 'sync') return;
      for (const k in ch) R[k] = ch[k].newValue === undefined ? DEFAULTS[k] : ch[k].newValue;
      build();
    });
    chrome.storage.local.get({ pageBgUpload: '' }, (v) => { upload = v.pageBgUpload || ''; if (upload) build(); });
  }
  const start = () => { build(); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
  addEventListener('resize', () => { gen++; scheduleScan(400); });
  window.__chessPage = { settings: () => S, setLocal: (o) => { Object.assign(R, o); build(); }, scan, css };
})();
