/* Chess FX — skin: board theme, fonts, pieces, highlights, cursor, page background.
 * Pure client-side CSS injected into the page you are viewing. Changes nothing about the game itself.
 */
(() => {
  'use strict';
  if (window.__chessSkin) return;
  const { DEFAULTS, BOARD_THEMES, fontStack } = globalThis.CFX;
  let S = { ...DEFAULTS };

  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  if (hasChrome) {
    chrome.storage.sync.get(DEFAULTS, (v) => { S = { ...DEFAULTS, ...v }; build(); });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'sync') return;
      for (const k in ch) S[k] = ch[k].newValue === undefined ? DEFAULTS[k] : ch[k].newValue;
      build();
    });
  }

  // custom cursor image: stored in chrome.storage.local, resized here to the chosen size
  let cursorImg = '', cursorSized = { key: '', url: '' };
  if (hasChrome && chrome.storage.local) {
    chrome.storage.local.get({ cursorImage: '' }, (v) => { cursorImg = v.cursorImage || ''; build(); });
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.cursorImage) { cursorImg = ch.cursorImage.newValue || ''; build(); } });
  }
  function sizedCursor(sz) {
    const key = sz + ':' + cursorImg.length + cursorImg.slice(-32);
    if (cursorSized.key === key) return cursorSized.url;
    cursorSized = { key, url: '' };
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = sz;
      const k = Math.min(sz / img.width, sz / img.height), w = img.width * k, h = img.height * k;
      c.getContext('2d').drawImage(img, (sz - w) / 2, (sz - h) / 2, w, h);
      if (cursorSized.key === key) { cursorSized.url = c.toDataURL('image/png'); build(); }
    };
    img.src = cursorImg;
    return '';
  }

  const style = document.createElement('style');
  style.id = 'cfx-skin';
  (document.head || document.documentElement).appendChild(style);

  const B = ':is(wc-chess-board, chess-board)';
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const cssColor = (c, d = '#000') => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : d);
  const cssUrl = (u) => String(u || '').replace(/["'\\()\n\r<>]/g, (c) => encodeURIComponent(c));
  const hexA = (hex, a) => {
    const h = cssColor(hex).slice(1);
    const n = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
    return `rgba(${parseInt(n.slice(0, 2), 16)},${parseInt(n.slice(2, 4), 16)},${parseInt(n.slice(4, 6), 16)},${a})`;
  };
  const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const WHITE = ['wp', 'wn', 'wb', 'wr', 'wq', 'wk'], BLACK = ['bp', 'bn', 'bb', 'br', 'bq', 'bk'];
  const sel = (list) => `${B} .piece:is(${list.map((c) => '.' + c).join(',')})`;

  // ---------- piece sets (generated SVG, no downloads) ----------
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const LETTER = { k: 'K', q: 'H', r: 'W', b: 'G', n: 'S', p: 'P' }; // polskie: Król, Hetman, Wieża, Goniec, Skoczek, Pion
  function pieceSvg(set, c, t) {
    const fill = c === 'w' ? '#ffffff' : '#262421', stroke = c === 'w' ? '#262421' : '#f0f0f0';
    if (set === 'unicode') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="84" font-size="88" text-anchor="middle" font-family="Segoe UI Symbol,DejaVu Sans,Noto Sans Symbols2,sans-serif" fill="${fill}" stroke="${stroke}" stroke-width="2.5">${GLYPH[t]}</text></svg>`;
    }
    if (set === 'letters') {
      const r = t === 'p' ? 30 : 38;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="4"/><text x="50" y="50" dy=".35em" font-size="${t === 'p' ? 30 : 42}" font-weight="800" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" fill="${stroke}">${LETTER[t]}</text></svg>`;
    }
    if (set === 'dots') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="22" fill="${fill}" stroke="${stroke}" stroke-width="4"/></svg>`;
    }
    return '';
  }

  function css() {
    const out = [];
    const add = (s) => out.push(s);

    // ---- fonts ----
    // on the extension's own pages only the board is skinned; page-wide rules are for chess.com
    const OWN_PAGE = location.protocol === 'chrome-extension:';
    const ui = OWN_PAGE ? null : fontStack(S.uiFont, S.uiFontCustom);
    if (ui) {
      const weight = S.uiFontWeight && S.uiFontWeight !== 'default' ? `font-weight:${S.uiFontWeight}!important;` : '';
      const ls = num(S.letterSpacing, 0) ? `letter-spacing:${num(S.letterSpacing, 0)}em!important;` : '';
      add(`body, body *:not([class*="icon"]):not([class*="glyph"]):not([class*="Icon"]):not(svg):not(svg *):not(.cfx-layer *):not(code):not(pre):not(kbd) { font-family:${ui}!important;${weight}${ls} }`);
    }
    const coordF = fontStack(S.coordFont, S.coordFontCustom);
    const ct = `${B} svg.coordinates text, ${B} .coordinates text`;
    if (coordF) add(`${ct} { font-family:${coordF}!important; }`);
    if (num(S.coordSize, 1) !== 1) add(`${ct} { font-size:${(2.8 * num(S.coordSize, 1)).toFixed(2)}px!important; }`);
    if (S.coordBold) add(`${ct} { font-weight:800!important; }`);
    if (S.coordColorMode === 'hidden') add(`${B} svg.coordinates, ${B} .coordinates { display:none!important; }`);
    else if (S.coordColorMode === 'custom') {
      add(`${B} .coordinate-light { fill:${cssColor(S.coordColorLight)}!important; color:${cssColor(S.coordColorLight)}!important; }`);
      add(`${B} .coordinate-dark { fill:${cssColor(S.coordColorDark)}!important; color:${cssColor(S.coordColorDark)}!important; }`);
    }

    // ---- board ----
    let light, dark;
    if (S.boardTheme === 'custom') { light = cssColor(S.boardLight); dark = cssColor(S.boardDark); }
    else if (BOARD_THEMES[S.boardTheme]) { [, light, dark] = BOARD_THEMES[S.boardTheme]; }
    if (light) {
      const layers = [], sizes = [];
      if (S.boardPattern === 'gloss') { layers.push('linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,0) 45%, rgba(0,0,0,.18))'); sizes.push('100% 100%'); }
      if (S.boardPattern === 'grain') { layers.push('repeating-linear-gradient(35deg, rgba(0,0,0,.045) 0 2px, rgba(0,0,0,0) 2px 6px)'); sizes.push('auto'); }
      if (S.boardPattern === 'grid') {
        layers.push('linear-gradient(rgba(0,0,0,.28) 1px, transparent 1px)', 'linear-gradient(90deg, rgba(0,0,0,.28) 1px, transparent 1px)');
        sizes.push('12.5% 12.5%', '12.5% 12.5%');
      }
      layers.push(`conic-gradient(${light} 25%, ${dark} 0 50%, ${light} 0 75%, ${dark} 0)`); sizes.push('25% 25%');
      add(`${B}, ${B}.board { background-image:${layers.join(',')}!important; background-size:${sizes.join(',')}!important; background-color:${light}!important; background-repeat:repeat!important; }`);
    }
    const shadows = [];
    if (num(S.vignette, 0) > 0) shadows.push(`inset 0 0 ${Math.round(20 + 60 * S.vignette)}px rgba(0,0,0,${(0.65 * S.vignette).toFixed(2)})`);
    if (num(S.boardGlow, 0) > 0) shadows.push(`0 0 ${S.boardGlow}px ${hexA(S.boardGlowColor, 0.85)}`);
    if (shadows.length) add(`${B} { box-shadow:${shadows.join(',')}!important; }`);
    if (num(S.boardRadius, 0) > 0) add(`${B} { border-radius:${S.boardRadius}px!important; }`);
    if (num(S.boardBorder, 0) > 0) add(`${B} { outline:${S.boardBorder}px solid ${cssColor(S.boardBorderColor)}!important; outline-offset:0!important; }`);

    // ---- highlights (classified by JS into last-move / mark) ----
    const lc = cssColor(S.lastMoveColor), lo = num(S.lastMoveOpacity, 0.5);
    const last = `${B} .highlight.cfx-hl-last`;
    if (S.lastMoveMode === 'hidden') add(`${last} { display:none!important; }`);
    else if (S.lastMoveMode === 'custom') add(`${last} { background:${lc}!important; opacity:${lo}!important; }`);
    else if (S.lastMoveMode === 'ring') add(`${last} { background:transparent!important; opacity:1!important; box-shadow:inset 0 0 0 4px ${hexA(lc, lo + 0.3)}!important; }`);
    else if (S.lastMoveMode === 'corners') {
      const c = hexA(lc, Math.min(1, lo + 0.3));
      add(`${last} { opacity:1!important; background:
        linear-gradient(to right, ${c} 4px, transparent 4px) 0 0 / 30% 30% no-repeat,
        linear-gradient(to bottom, ${c} 4px, transparent 4px) 0 0 / 30% 30% no-repeat,
        linear-gradient(to left, ${c} 4px, transparent 4px) 100% 0 / 30% 30% no-repeat,
        linear-gradient(to bottom, ${c} 4px, transparent 4px) 100% 0 / 30% 30% no-repeat,
        linear-gradient(to right, ${c} 4px, transparent 4px) 0 100% / 30% 30% no-repeat,
        linear-gradient(to top, ${c} 4px, transparent 4px) 0 100% / 30% 30% no-repeat,
        linear-gradient(to left, ${c} 4px, transparent 4px) 100% 100% / 30% 30% no-repeat,
        linear-gradient(to top, ${c} 4px, transparent 4px) 100% 100% / 30% 30% no-repeat!important; }`);
    }
    const mc = cssColor(S.markColor), mark = `${B} .highlight.cfx-hl-mark`;
    if (S.markMode === 'fill') add(`${mark} { background:${mc}!important; opacity:.8!important; }`);
    else if (S.markMode === 'ring') add(`${mark} { opacity:1!important; background:radial-gradient(circle, transparent 0 58%, ${mc} 60% 70%, transparent 72%)!important; }`);
    else if (S.markMode === 'dot') add(`${mark} { opacity:1!important; background:radial-gradient(circle, ${mc} 0 18%, transparent 20%)!important; }`);
    else if (S.markMode === 'glow') add(`${mark} { opacity:1!important; background:${hexA(mc, 0.25)}!important; box-shadow:inset 0 0 18px 4px ${mc}!important; }`);
    else if (S.markMode === 'cross') add(`${mark} { opacity:1!important; background:
        linear-gradient(45deg, transparent 0 46%, ${mc} 46% 54%, transparent 54%),
        linear-gradient(-45deg, transparent 0 46%, ${mc} 46% 54%, transparent 54%)!important; }`);

    if (S.hintMode && S.hintMode !== 'auto') {
      const hc = hexA(S.hintColor, num(S.hintOpacity, 0.25)), z = num(S.hintSize, 1);
      const h = `${B} .hint`;
      add(`${h} { padding:0!important; border:0!important; border-radius:0!important; background-clip:border-box!important; background-color:transparent!important; }`);
      if (S.hintMode === 'dot') add(`${h} { background:radial-gradient(circle, ${hc} 0 ${(16 * z).toFixed(1)}%, transparent ${(17 * z).toFixed(1)}%)!important; }`);
      if (S.hintMode === 'ring') add(`${h} { background:radial-gradient(circle, transparent 0 ${(14 * z).toFixed(1)}%, ${hc} ${(15 * z).toFixed(1)}% ${(22 * z).toFixed(1)}%, transparent ${(23 * z).toFixed(1)}%)!important; }`);
      if (S.hintMode === 'square') add(`${h} { background:linear-gradient(${hc}, ${hc}) center / ${(26 * z).toFixed(1)}% ${(26 * z).toFixed(1)}% no-repeat!important; }`);
      if (S.hintMode === 'fill') add(`${h} { background:${hc}!important; }`);
      if (!S.captureHintStyle || S.captureHintStyle === 'auto') add(`${B} .capture-hint { border-color:${hc}!important; border-width:${Math.round(5 * z)}px!important; }`);
    }


    // ---- capture hints: chess.com's own "you can capture here" marker, redrawn as a square frame ----
    if (S.captureHintStyle && S.captureHintStyle !== 'auto') {
      const col = hexA(S.captureHintColor || '#ff3b3b', num(S.captureHintOpacity, 0.9));
      const w = Math.max(1, num(S.captureHintWidth, 4)), rad = num(S.captureHintRadius, 2), ins = num(S.captureHintInset, 0);
      const ch = `${B} .capture-hint`;
      add(`${ch} { border:0!important; padding:0!important; background:none!important; border-radius:${rad}px!important;
        box-sizing:border-box!important; overflow:visible!important; }`);
      add(`${ch}::before { content:""; position:absolute; inset:${ins}%; border-radius:${rad}px; pointer-events:none; }`);
      let frame;
      if (S.captureHintStyle === 'square') frame = `box-shadow:inset 0 0 0 ${w}px ${col};`;
      else if (S.captureHintStyle === 'glow') frame = `box-shadow:inset 0 0 0 ${w}px ${col}, inset 0 0 ${w * 4}px ${col}, 0 0 ${w * 3}px ${col};`;
      else if (S.captureHintStyle === 'fill') frame = `background:${hexA(S.captureHintColor || '#ff3b3b', num(S.captureHintOpacity, 0.9) * 0.45)}; box-shadow:inset 0 0 0 ${Math.max(1, w / 2)}px ${col};`;
      else if (S.captureHintStyle === 'double') frame = `box-shadow:inset 0 0 0 ${w}px ${col}; outline:${Math.max(1, w / 2)}px solid ${col}; outline-offset:-${w * 3}px;`;
      else { // corners
        const L = '28%', g = (dir) => `linear-gradient(${dir}, ${col} ${w}px, transparent ${w}px)`;
        frame = `background:
          ${g('to right')} 0 0 / ${L} ${L} no-repeat, ${g('to bottom')} 0 0 / ${L} ${L} no-repeat,
          ${g('to left')} 100% 0 / ${L} ${L} no-repeat, ${g('to bottom')} 100% 0 / ${L} ${L} no-repeat,
          ${g('to right')} 0 100% / ${L} ${L} no-repeat, ${g('to top')} 0 100% / ${L} ${L} no-repeat,
          ${g('to left')} 100% 100% / ${L} ${L} no-repeat, ${g('to top')} 100% 100% / ${L} ${L} no-repeat;`;
      }
      add(`${ch}::before { ${frame} ${S.captureHintPulse ? 'animation:cfx-cap-pulse 1s ease-in-out infinite alternate;' : ''} }`);
      if (S.captureHintPulse) add(`@keyframes cfx-cap-pulse { from { opacity:1; transform:scale(1); } to { opacity:.55; transform:scale(.94); } }`);
      if (S.captureHintIcon && S.captureHintIcon !== 'none') {
        const icon = String(S.captureHintIcon).slice(0, 4).replace(/["\\]/g, '');
        add(`${ch}::after { content:"${icon}"; position:absolute; right:5%; top:3%; font-size:clamp(10px, 1.5vw, 20px); line-height:1; z-index:3;
          color:${cssColor(S.captureHintColor, '#ff3b3b')}; text-shadow:0 1px 2px rgba(0,0,0,.6); pointer-events:none; }`);
      }
    }

    // ---- pieces ----
    if (S.pieceSet && S.pieceSet !== 'default') {
      for (const c of ['w', 'b']) for (const t of 'pnbrqk') {
        let img = null;
        if (S.pieceSet === 'url') { const u = String(S.pieceUrl || ''); if (/^https?:\/\//.test(u)) img = `url("${cssUrl(u.replace(/\{p\}/g, c + t))}")`; }
        else img = svgUrl(pieceSvg(S.pieceSet, c, t));
        if (img) add(`${B} .piece.${c}${t} { background-image:${img}!important; background-size:100% 100%!important; }`);
      }
    }
    if (num(S.pieceScale, 1) !== 1) add(`${B} .piece { scale:${num(S.pieceScale, 1)}; }`);
    const base = [];
    if (S.pieceFilter === 'grayscale') base.push('grayscale(1)');
    if (S.pieceFilter === 'sepia') base.push('sepia(.85)');
    if (S.pieceFilter === 'vivid') base.push('saturate(1.8) contrast(1.1)');
    if (S.pieceFilter === 'hue') base.push(`hue-rotate(${num(S.pieceHue, 180)}deg)`);
    if (S.pieceFilter === 'invert') base.push('invert(1) hue-rotate(180deg)');
    const sh = num(S.pieceShadow, 0);
    if (sh > 0) base.push(`drop-shadow(0 ${(2 + 4 * sh).toFixed(1)}px ${(2 + 5 * sh).toFixed(1)}px rgba(0,0,0,${(0.25 + 0.45 * sh).toFixed(2)}))`);
    const gs = num(S.glowSize, 0);
    const hover = S.hoverEffect;
    for (const [list, col] of [[WHITE, S.whiteGlow], [BLACK, S.blackGlow]]) {
      const f = [...base];
      if (gs > 0) f.push(`drop-shadow(0 0 ${gs}px ${cssColor(col)})`);
      if (f.length) add(`${sel(list)} { filter:${f.join(' ')}; }`);
      if (hover === 'glow' || hover === 'all') add(`${sel(list)}:hover { filter:${[...f, `drop-shadow(0 0 ${Math.max(6, gs + 4)}px ${cssColor(col, '#fff')})`].join(' ')}; }`);
    }
    if (hover === 'lift' || hover === 'all') add(`${B} .piece:hover:not(.dragging) { translate:0 -6%; }`);
    if (hover === 'grow' || hover === 'all') add(`${B} .piece:hover:not(.dragging) { scale:${(num(S.pieceScale, 1) * 1.08).toFixed(3)}; }`);
    if (S.dragStyle === 'tilt') add(`${B} .piece.dragging { rotate:-8deg; scale:1.12; filter:drop-shadow(6px 14px 10px rgba(0,0,0,.45))!important; }`);
    if (S.dragStyle === 'big') add(`${B} .piece.dragging { scale:1.3; }`);
    if (S.dragStyle === 'ghost') add(`${B} .piece.dragging { opacity:.6; }`);

    // ---- cursor ----
    let cur = null;
    if (S.cursor === 'crosshair') cur = 'crosshair';
    else if (S.cursor === 'image' && /^data:image\//.test(cursorImg)) {
      const sz = Math.max(16, Math.min(128, num(S.cursorSize, 28)));
      const url = sizedCursor(sz);
      const hs = S.cursorHotspot === 'tl' ? '0 0' : `${Math.round(sz / 2)} ${Math.round(sz / 2)}`;
      if (url) cur = `url("${url}") ${hs}, auto`;
    }
    else if (S.cursor === 'emoji' || S.cursor === 'dot') {
      const sz = Math.max(16, Math.min(128, num(S.cursorSize, 28)));
      const svg = S.cursor === 'emoji'
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}"><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-size="${sz * 0.8}">${String(S.cursorEmoji || '🗡️').slice(0, 8).replace(/[<>&"]/g, '')}</text></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}"><circle cx="${sz / 2}" cy="${sz / 2}" r="${sz / 4}" fill="${cssColor(S.cursorColor)}" stroke="#000" stroke-width="2"/></svg>`;
      cur = `${svgUrl(svg)} ${Math.round(sz / 2)} ${Math.round(sz / 2)}, auto`;
    }
    if (cur) {
      add(`${B}, ${B} .piece, ${B} .piece.dragging { cursor:${cur}!important; }`);
      if (S.cursorScope === 'page' && !OWN_PAGE) add(`html, body, body * { cursor:${cur}!important; }`);
    }

    if (OWN_PAGE) return out.join('\n');
    // ---- page background ----
    if (S.pageBg === 'color') add(`html body { background:${cssColor(S.pageBgColor)}!important; }`);
    else if (S.pageBg === 'gradient') add(`html body { background:linear-gradient(135deg, ${cssColor(S.pageBgColor)}, ${cssColor(S.pageBgColor2)}) fixed!important; }`);
    else if (S.pageBg === 'image' && /^https?:\/\//.test(S.pageBgImage || '')) add(`html body { background:#111 url("${cssUrl(S.pageBgImage)}") center / cover fixed no-repeat!important; }`);

    if (S.customCss) add(String(S.customCss).replace(/<\/style/gi, ''));
    return out.join('\n');
  }

  // ---------- highlight classification (last move vs. right-click marks) ----------
  function hueSat(c) {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || '');
    if (!m) return null;
    let [r, g, b] = [+m[1] / 255, +m[2] / 255, +m[3] / 255];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return { h: 0, s: 0 };
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(mx + mn - 1) || 1) };
  }
  function classify(root) {
    for (const el of root.querySelectorAll(`${B} .highlight`)) {
      const hs = hueSat(el.style.backgroundColor);
      const op = parseFloat(el.style.opacity || '0.5');
      let isMark;
      if (!hs) isMark = false;
      else if ((hs.h < 25 || hs.h > 335) && hs.s > 0.35) isMark = true;            // red = right-click mark
      else if (hs.h >= 40 && hs.h <= 75) isMark = false;                           // yellow = last move
      else isMark = op >= 0.75;
      el.classList.toggle('cfx-hl-mark', isMark);
      el.classList.toggle('cfx-hl-last', !isMark);
    }
  }
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; classify(document); }); };
  const watched = new WeakSet();
  function scan() {
    for (const b of document.querySelectorAll('wc-chess-board, chess-board')) {
      if (watched.has(b)) continue;
      watched.add(b);
      new MutationObserver((muts) => {
        if (muts.some((m) => m.type === 'childList' || (m.target.classList && m.target.classList.contains('highlight') && m.attributeName === 'style'))) schedule();
      }).observe(b, { childList: true, attributes: true, subtree: true, attributeFilter: ['style'] });
    }
    schedule();
  }

  function build() {
    style.textContent = S.enabled ? css() : '';
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
    schedule();
  }

  build();
  scan();
  setInterval(scan, 1500);
  window.__chessSkin = { settings: () => S, setLocal: (o) => { Object.assign(S, o); build(); }, css };
})();
