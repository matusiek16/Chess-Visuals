/* Chess FX — client-side cosmetic effects for chess.com boards.
 * Capture ("takedown") animations and redrawn arrows. Reads the board DOM only;
 * nothing about the game is analysed or sent anywhere.
 */
(() => {
  'use strict';
  if (window.__chessFx) return;

  const { DEFAULTS, EFFECTS } = globalThis.CFX;
  // R: stored settings; S: what runs (performance mode switches heavy effects off)
  let R = { ...DEFAULTS }, S = R;
  const eff = () => { S = globalThis.CFX.effective(R); };

  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  if (hasChrome) {
    chrome.storage.sync.get(DEFAULTS, (v) => { R = { ...DEFAULTS, ...v }; eff(); refreshAll(); });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'sync') return;
      for (const k in ch) R[k] = ch[k].newValue === undefined ? DEFAULTS[k] : ch[k].newValue;
      eff(); refreshAll();
    });
  }

  const BOARD_SEL = 'wc-chess-board, chess-board';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const WORDS = ['BOOM!', 'Bam!', 'Pyk!', 'KO!', 'Ała!', 'Zbite!', 'Ups!', 'Pow!'];
  const PALETTES = {
    fire: ['#fff3b0', '#ffc94d', '#ff8a1f', '#ff4d1f'],
    ice: ['#ffffff', '#d6f6ff', '#7fd3ff', '#3fa9ff'],
    toxic: ['#eaffb0', '#9dff4d', '#4dff88', '#1fbf5f'],
    gold: ['#fff8d0', '#ffe27a', '#ffc61a', '#d99a00'],
    rainbow: ['#ff4d4d', '#ffb84d', '#fff04d', '#4dff88', '#4dc3ff', '#b44dff']
  };
  const boards = new Map(); // element -> state

  // ---------- helpers ----------
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const reduced = () => S.reduceMotion && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function pieceInfo(el) {
    if (!el || el.nodeType !== 1 || !el.classList || !el.classList.contains('piece')) return null;
    let type = null, file = 0, rank = 0;
    for (const c of el.classList) {
      if (/^[wb][pnbrqk]$/.test(c)) type = c;
      const m = /^square-(\d)(\d)$/.exec(c);
      if (m) { file = +m[1]; rank = +m[2]; }
    }
    if (!type || !file) return null;
    return { type, color: type[0], kind: type[1], file, rank, el };
  }

  const isFlipped = (board) => board.classList.contains('flipped');

  function squareRect(board, file, rank) {
    const size = board.clientWidth / 8;
    const flipped = isFlipped(board);
    const col = flipped ? 8 - file : file - 1;
    const row = flipped ? rank - 1 : 8 - rank;
    return { x: col * size, y: row * size, size };
  }

  function squareCenterVB(board, sq) {
    const file = sq.charCodeAt(0) - 96, rank = +sq[1];
    const flipped = isFlipped(board);
    const col = flipped ? 8 - file : file - 1;
    const row = flipped ? rank - 1 : 8 - rank;
    return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5, file, rank };
  }

  // position snapshot: a set of "square+type" entries. Dragged pieces count too (chess.com keeps their square
  // class while you drag); a drag ghost (same type, same square) collapses into one entry, while two different
  // pieces briefly sharing a square (capturer arrives before the victim is removed) stay two entries.
  function pieceEls(board) {
    const direct = board.querySelectorAll(':scope > .piece');
    return direct.length ? direct : board.querySelectorAll('.piece:not(.cfx-layer *)');
  }
  function snapshot(board) {
    const pos = new Set();
    for (const el of pieceEls(board)) {
      const p = pieceInfo(el);
      if (p) pos.add(`${p.file}${p.rank}${p.type}`);
    }
    return pos;
  }
  const tally = (pos) => { const c = { w: 0, b: 0 }; for (const e of pos) c[e[2]]++; return c; };
  const debug = (...a) => { try { if (localStorage.getItem('cfxDebug')) console.log('[Chess Essentials]', ...a); } catch (_) {} };

  function cacheImages(board, st) {
    for (const el of pieceEls(board)) {
      const p = pieceInfo(el);
      if (!p) continue;
      const bg = getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none') st.img[p.type] = bg;
    }
  }

  // ---------- board attach ----------
  function attach(board) {
    if (boards.has(board)) return;
    if (getComputedStyle(board).position === 'static') board.style.position = 'relative';

    const layer = document.createElement('div');
    layer.className = 'cfx-layer';
    board.appendChild(layer);

    const st = { layer, svg: null, arrowEls: new Map(), img: {}, pos: snapshot(board), obs: null };
    boards.set(board, st);
    cacheImages(board, st);

    st.obs = new MutationObserver((muts) => onMutations(board, st, muts));
    st.obs.observe(board, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'id', 'style', 'points'] });
    renderArrows(board, st);
  }

  function isOurs(node, st) {
    return node === st.layer || node === st.svg || st.layer.contains(node) || (st.svg && st.svg.contains(node));
  }

  function onMutations(board, st, muts) {
    if (!board.isConnected) { detach(board); return; }
    const relevant = muts.filter((m) => {
      if (isOurs(m.target, st)) return false;
      const nodes = [...m.addedNodes, ...m.removedNodes];
      return !(nodes.length && nodes.every((n) => isOurs(n, st)));
    });
    if (!relevant.length) return;
    if (!st.layer.isConnected) board.appendChild(st.layer);

    // a dragged piece let go: chess.com removes its "dragging" class (or the drag copy). Count only real drags
    // (the piece was carried at least out of its square), not a click on a piece.
    const drops = [];
    for (const m of relevant) {
      const t = m.target;
      if (m.type === 'attributes' && t.classList && t.classList.contains('dragging')) { if (m.attributeName === 'style') st.dragFar = Math.max(st.dragFar || 0, carried(board, t)); }
      else if (m.type === 'attributes' && m.attributeName === 'class' && /\bdragging\b/.test(m.oldValue || '') && t.classList && t.classList.contains('piece')) drops.push(t);
      if (m.type === 'childList') for (const n of m.removedNodes) if (n.nodeType === 1 && n.classList && n.classList.contains('piece') && n.classList.contains('dragging')) drops.push(n);
    }

    const moves = [];
    for (const m of relevant) {
      if (m.type !== 'attributes' || m.attributeName !== 'class' || !board.contains(m.target)) continue;
      const now = pieceInfo(m.target);
      const old = /\bsquare-(\d)(\d)\b/.exec(m.oldValue || '');
      // one piece can change class several times in one batch (drag end + new square): count it once, from its first square
      if (now && old && (now.file !== +old[1] || now.rank !== +old[2]) && !moves.some((mv) => mv.p.el === now.el)) moves.push({ p: now, from: { file: +old[1], rank: +old[2] } });
    }
    if (moves.length) st.lastMoveAt = performance.now();
    if (moves.length && moves.length <= 2 && S.enabled && !reduced()) for (const mv of moves) onMove(board, st, mv);
    if (drops.length) {
      const dragged = (st.dragFar || 0) > 0.6; st.dragFar = 0;
      if (dragged && S.enabled && S.landingDrop !== false && S.landing && S.landing !== 'none' && !reduced()) {
        const t0 = performance.now(), el = drops[0];
        // a legal move lands through onMove; wait a moment so a move that follows the drop is not landed twice
        setTimeout(() => { if ((st.lastMoveAt || 0) < t0 - 30 && board.isConnected) dropLanding(board, st, el); }, 110);
      }
    }

    // capture = the position lost exactly one piece, and it was the opponent's of whoever moved
    const prev = st.pos, pos = snapshot(board);
    const before = tally(prev), after = tally(pos);
    if (before.w + before.b - (after.w + after.b) === 1) {
      const color = after.w === before.w - 1 && after.b === before.b ? 'w' : after.b === before.b - 1 && after.w === before.w ? 'b' : null;
      if (color) {
        // the piece of that colour that is gone; prefer one whose square the capturer now stands on
        const lost = [...prev].filter((e) => e[2] === color && !pos.has(e));
        const hit = lost.find((e) => [...pos].some((x) => x.startsWith(e.slice(0, 2)))) || lost[0];
        if (hit) {
          const sq = hit.slice(0, 2), type = hit.slice(2);
          debug('capture', type, sq);
          onCapture(board, st, { type, color, kind: type[1], file: +sq[0], rank: +sq[1] });
        }
      }
    } else if (prev.size !== pos.size) debug('pieces', prev.size, '->', pos.size);
    st.pos = pos;
    cacheImages(board, st);
    renderArrows(board, st);
  }

  // how far a dragged piece is from the centre of its square, in squares
  function carried(board, el) {
    const p = pieceInfo(el);
    if (!p) return 0;
    const r = el.getBoundingClientRect(), br = board.getBoundingClientRect(), sq = squareRect(board, p.file, p.rank);
    return Math.hypot(r.left - br.left + r.width / 2 - (sq.x + sq.size / 2), r.top - br.top + r.height / 2 - (sq.y + sq.size / 2)) / sq.size;
  }

  // the piece went back to its square (illegal move, or dropped where it was): land it there
  function dropLanding(board, st, el) {
    let p = pieceInfo(el);
    if (!p) return;
    if (!el.isConnected || el.classList.contains('dragging')) { // drag copy removed: land the real piece of that type
      const real = [...pieceEls(board)].map(pieceInfo).filter((q) => q && q.type === p.type && !q.el.classList.contains('dragging'));
      p = real.find((q) => q.file === p.file && q.rank === p.rank) || (real.length === 1 ? real[0] : null);
      if (!p) return;
    }
    landing(board, st, p);
  }

  function detach(board) {
    const st = boards.get(board);
    if (!st) return;
    st.obs.disconnect();
    st.layer.remove();
    st.svg && st.svg.remove();
    board.classList.remove('cfx-arrows-on');
    boards.delete(board);
  }

  function scan() {
    document.querySelectorAll(BOARD_SEL).forEach(attach);
    for (const b of [...boards.keys()]) if (!b.isConnected) detach(b);
  }

  function refreshAll() {
    for (const [b, st] of boards) {
      st.arrowEls.forEach((g) => g.remove());
      st.arrowEls.clear();
      if (st.svg) { st.svg.remove(); st.svg = null; }
      renderArrows(b, st);
    }
  }

  // ---------- capture effects ----------
  const FX = { shatter, explosion, slash, vaporize, pixel, blackhole, fade };

  function onCapture(board, st, victim) {
    if (!S.enabled || !S.captureEnabled || reduced()) return;
    const bottom = isFlipped(board) ? 'b' : 'w';
    if (S.captureWho === 'mine' && victim.color === bottom) return;
    if (S.captureWho === 'theirs' && victim.color !== bottom) return;
    playCapture(board, st, victim, true);
  }

  function chooseEffect(heavy) {
    if (heavy && S.heavyFx && S.heavyFx !== 'same' && FX[S.heavyFx]) return S.heavyFx;
    if (S.captureFx === 'random') {
      const pool = (Array.isArray(S.randomPool) ? S.randomPool : []).filter((k) => FX[k]);
      return pick(pool.length ? pool : Object.keys(FX));
    }
    return FX[S.captureFx] ? S.captureFx : 'shatter';
  }

  function playCapture(board, st, victim, real) {
    const heavy = victim.kind === 'q' || victim.kind === 'r';
    const boost = heavy ? num(S.heavyBoost, 1) : 1;
    const r = squareRect(board, victim.file, victim.rank);
    const kind = chooseEffect(heavy);
    const P = {
      k: num(S.intensity, 1) * boost,
      speed: Math.max(0.1, num(S.speed, 1)),
      parts: num(S.particles, 1) * boost,
      spread: num(S.spread, 1),
      grav: num(S.gravity, 1),
      palette: S.particleTheme === 'custom'
        ? [S.particleColor, lightenHex(S.particleColor, 0.5), '#ffffff']
        : PALETTES[S.particleTheme] || null,
      flash: S.flash, flashColor: S.flashColor || '#ffffff', shock: S.shockwave,
      color: victim.color
    };
    P.dur = (ms) => ms / P.speed;
    FX[kind](st.layer, r, st.img[victim.type] || null, P);

    if (S.shake) shakeBoard(board, num(S.shakeStrength, 1) * Math.min(2, boost));
    if (S.capturerPulse && real) {
      const hit = [...board.children].find((e) => e.classList && e.classList.contains(`square-${victim.file}${victim.rank}`) && pieceInfo(e));
      if (hit) hit.animate([{ scale: '1' }, { scale: '1.22' }, { scale: '0.95' }, { scale: '1' }], { duration: P.dur(320), easing: 'ease-out' });
    }
    if (S.floatText && S.floatText !== 'none') floatText(st.layer, r, victim, P);
    if (S.sound) playSound(kind, boost);
  }

  function el(layer, css) {
    const d = document.createElement('div');
    Object.assign(d.style, css);
    layer.appendChild(d);
    return d;
  }
  function done(anim, node) { anim.onfinish = () => node.remove(); anim.oncancel = () => node.remove(); return anim; }
  const box = (r) => ({ left: r.x + 'px', top: r.y + 'px', width: r.size + 'px', height: r.size + 'px' });

  function ballistic(dx, dy, g, rot, steps = 8, scaleFn) {
    const kf = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      kf.push({
        transform: `translate(${dx * t}px, ${dy * t + g * t * t}px) rotate(${rot * t}deg) scale(${scaleFn ? scaleFn(t) : 1})`,
        opacity: t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4
      });
    }
    return kf;
  }

  function flash(layer, r, P, color, dur = 260) {
    if (!P.flash) return;
    const f = el(layer, { ...box(r), borderRadius: '50%',
      background: `radial-gradient(circle, ${color || P.flashColor} 0%, transparent 70%)` });
    done(f.animate([{ transform: 'scale(0.4)', opacity: 1 }, { transform: `scale(${1.4 + 0.4 * P.k})`, opacity: 0 }],
      { duration: P.dur(dur), easing: 'ease-out' }), f);
  }

  function ring(layer, r, P, color, dur = 450, width = 0.06, delay = 0) {
    if (!P.shock) return;
    const d = el(layer, { ...box(r), borderRadius: '50%', boxSizing: 'border-box',
      border: `${Math.max(2, r.size * width)}px solid ${color}` });
    done(d.animate([{ transform: 'scale(0.2)', opacity: 1 }, { transform: `scale(${1.6 + 0.6 * P.k * P.spread})`, opacity: 0 }],
      { duration: P.dur(dur), delay: P.dur(delay), easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' }), d);
  }

  function ghostPiece(layer, r, img, P) {
    return el(layer, { ...box(r), backgroundImage: img || 'none', backgroundSize: '100% 100%', backgroundRepeat: 'no-repeat',
      backgroundColor: img ? 'transparent' : (P.color === 'w' ? 'rgba(240,240,240,.9)' : 'rgba(30,30,30,.9)'),
      borderRadius: img ? '0' : '50%' });
  }

  const pal = (P, def) => pick(P.palette || def);
  const count = (base, P) => Math.max(1, Math.round(base * P.parts));

  // 1) Shatter
  function shatter(layer, r, img, P) {
    flash(layer, r, P);
    ring(layer, r, P, P.color === 'w' ? 'rgba(255,255,255,.85)' : 'rgba(40,40,40,.85)', 420);
    const n = Math.max(2, Math.min(9, Math.round(4 * Math.sqrt(P.parts))));
    const tile = r.size / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const shard = el(layer, {
        left: r.x + i * tile + 'px', top: r.y + j * tile + 'px', width: tile + 'px', height: tile + 'px',
        backgroundImage: img || 'none', backgroundSize: `${r.size}px ${r.size}px`,
        backgroundPosition: `${-i * tile}px ${-j * tile}px`,
        backgroundColor: img ? 'transparent' : (P.palette ? pick(P.palette) : (P.color === 'w' ? '#eee' : '#222')),
        clipPath: pick(['polygon(0 0,100% 10%,85% 100%,5% 80%)', 'polygon(10% 0,100% 0,90% 90%,0 100%)', 'polygon(0 15%,95% 0,100% 100%,15% 90%)'])
      });
      const cx = (i + 0.5) / n - 0.5, cy = (j + 0.5) / n - 0.5;
      const sp = r.size * rand(1.2, 2.4) * P.k * P.spread;
      done(shard.animate(
        ballistic(cx * sp + rand(-10, 10), cy * sp - r.size * rand(0.4, 1) * P.k, r.size * 2.2 * P.grav, rand(-540, 540) * P.k),
        { duration: P.dur(rand(650, 1000)), easing: 'linear' }), shard);
    }
    sparks(layer, r, P, count(6, P), ['#ffffff', '#dddddd']);
  }

  function sparks(layer, r, P, n, def, glow = 'rgba(255,255,255,.7)') {
    const cx = r.x + r.size / 2, cy = r.y + r.size / 2;
    for (let i = 0; i < n; i++) {
      const s = rand(0.04, 0.09) * r.size;
      const c = pal(P, def);
      const p = el(layer, { left: cx - s / 2 + 'px', top: cy - s / 2 + 'px', width: s + 'px', height: s + 'px', borderRadius: '50%',
        background: c, boxShadow: `0 0 ${s * 2}px ${s / 2}px ${P.palette ? c : glow}` });
      const ang = rand(0, Math.PI * 2), dist = r.size * rand(0.8, 2.2) * P.k * P.spread;
      done(p.animate(ballistic(Math.cos(ang) * dist, Math.sin(ang) * dist - r.size * 0.3, r.size * 1.2 * P.grav, 0, 6, (t) => 1 - t * 0.7),
        { duration: P.dur(rand(500, 900)), easing: 'linear' }), p);
    }
  }

  // 2) Explosion
  function explosion(layer, r, img, P) {
    const g = ghostPiece(layer, r, img, P);
    done(g.animate([
      { transform: 'scale(1)', filter: 'brightness(1)', opacity: 1 },
      { transform: 'scale(1.25)', filter: 'brightness(3)', opacity: 1, offset: 0.25 },
      { transform: 'scale(0.2)', filter: 'brightness(4)', opacity: 0 }
    ], { duration: P.dur(380), easing: 'ease-in' }), g);
    flash(layer, r, P, P.palette ? P.palette[1] : 'rgba(255,220,120,1)', 320);
    ring(layer, r, P, P.palette ? P.palette[2] : 'rgba(255,160,40,.9)', 520, 0.08);
    ring(layer, r, P, 'rgba(255,255,255,.6)', 600, 0.03, 80);
    sparks(layer, r, P, count(26, P), PALETTES.fire, 'rgba(255,140,0,.8)');
    const cx = r.x + r.size / 2, cy = r.y + r.size / 2;
    for (let i = 0; i < count(6, P); i++) {
      const s = r.size * rand(0.35, 0.6);
      const p = el(layer, { left: cx - s / 2 + 'px', top: cy - s / 2 + 'px', width: s + 'px', height: s + 'px', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(90,90,90,.55), rgba(90,90,90,0) 70%)' });
      const ang = rand(0, Math.PI * 2), dist = r.size * rand(0.3, 0.8) * P.spread;
      done(p.animate([
        { transform: 'translate(0,0) scale(.3)', opacity: 0 },
        { transform: `translate(${Math.cos(ang) * dist * 0.5}px, ${Math.sin(ang) * dist * 0.5}px) scale(1)`, opacity: 0.9, offset: 0.25 },
        { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist - r.size * 0.6}px) scale(1.6)`, opacity: 0 }
      ], { duration: P.dur(rand(900, 1300)), easing: 'ease-out', delay: P.dur(60), fill: 'backwards' }), p);
    }
  }

  // 3) Slash
  function slash(layer, r, img, P) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const halves = dir > 0
      ? ['polygon(0 0,100% 0,0 100%)', 'polygon(100% 0,100% 100%,0 100%)']
      : ['polygon(0 0,100% 0,100% 100%)', 'polygon(0 0,100% 100%,0 100%)'];
    const moves = dir > 0 ? [[-0.35, -0.35], [0.35, 0.35]] : [[0.35, -0.35], [-0.35, 0.35]];
    halves.forEach((clip, i) => {
      const h = ghostPiece(layer, r, img, P);
      h.style.clipPath = clip;
      const [mx, my] = moves[i];
      done(h.animate([
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        { transform: `translate(${mx * r.size * 0.15}px, ${my * r.size * 0.15}px) rotate(0)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${mx * r.size * P.k * P.spread}px, ${my * r.size * P.k * P.spread + r.size * 0.9 * P.grav}px) rotate(${(i ? 1 : -1) * dir * 35}deg)`, opacity: 0 }
      ], { duration: P.dur(750), delay: P.dur(90), easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'backwards' }), h);
    });
    const blade = P.palette ? P.palette[P.palette.length - 1] : '#7fd3ff';
    const len = r.size * 1.9;
    const streak = el(layer, {
      left: r.x + r.size / 2 - len / 2 + 'px', top: r.y + r.size / 2 - 2 + 'px', width: len + 'px', height: Math.max(3, r.size * 0.05) + 'px',
      background: `linear-gradient(90deg, transparent, #fff 45%, ${blade} 55%, transparent)`,
      boxShadow: `0 0 12px 3px ${blade}`, borderRadius: '4px'
    });
    const ang = dir > 0 ? -45 : 45;
    done(streak.animate([
      { transform: `rotate(${ang}deg) scaleX(0)`, opacity: 1 },
      { transform: `rotate(${ang}deg) scaleX(1)`, opacity: 1, offset: 0.4 },
      { transform: `rotate(${ang}deg) scaleX(1) scaleY(0.2)`, opacity: 0 }
    ], { duration: P.dur(320), easing: 'ease-out' }), streak);
    for (let i = 0; i < count(10, P); i++) {
      const t = rand(0.1, 0.9), s = Math.max(2, r.size * 0.035);
      const c = pal(P, ['#e8f7ff']);
      const p = el(layer, { left: r.x + r.size * (dir > 0 ? t : 1 - t) + 'px', top: r.y + r.size * (1 - t) + 'px',
        width: s + 'px', height: s + 'px', borderRadius: '50%', background: c, boxShadow: `0 0 6px 2px ${P.palette ? c : blade}` });
      done(p.animate(ballistic(rand(-1, 1) * r.size * 0.6 * P.spread, rand(-1, 0.2) * r.size * 0.6 * P.spread, r.size * 0.8 * P.grav, 0, 5),
        { duration: P.dur(rand(350, 600)), delay: P.dur(60), fill: 'backwards' }), p);
    }
  }

  // 4) Vaporize
  function vaporize(layer, r, img, P) {
    const g = ghostPiece(layer, r, img, P);
    const glow = P.palette ? P.palette[2] : (P.color === 'w' ? '#8be9ff' : '#c58bff');
    done(g.animate([
      { transform: 'translateY(0)', filter: 'brightness(1) blur(0px)', opacity: 1 },
      { transform: 'translateY(-4%)', filter: `brightness(2.2) blur(0px) drop-shadow(0 0 8px ${glow})`, opacity: 1, offset: 0.3 },
      { transform: 'translateY(-25%) scaleX(0.7) scaleY(1.3)', filter: `brightness(3) blur(6px) drop-shadow(0 0 14px ${glow})`, opacity: 0 }
    ], { duration: P.dur(800), easing: 'ease-in' }), g);
    for (let i = 0; i < count(30, P); i++) {
      const s = Math.max(2, r.size * rand(0.025, 0.06));
      const c = P.palette ? pick(P.palette) : glow;
      const p = el(layer, { left: r.x + r.size * rand(0.2, 0.8) + 'px', top: r.y + r.size * rand(0.2, 0.9) + 'px',
        width: s + 'px', height: s + 'px', borderRadius: '50%', background: '#fff', boxShadow: `0 0 ${s * 2}px ${s}px ${c}` });
      done(p.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 0 },
        { transform: `translate(${rand(-6, 6)}px, ${-r.size * 0.2}px) scale(1)`, opacity: 1, offset: 0.2 },
        { transform: `translate(${rand(-1, 1) * r.size * 0.5 * P.spread}px, ${-r.size * rand(0.8, 1.6) * P.k}px) scale(0.2)`, opacity: 0 }
      ], { duration: P.dur(rand(700, 1200)), delay: P.dur(rand(100, 350)), easing: 'ease-out', fill: 'backwards' }), p);
    }
  }

  // 5) Pixel: 8-bit disintegration, top rows go first
  function pixel(layer, r, img, P) {
    const n = Math.max(4, Math.min(12, Math.round(8 * Math.sqrt(P.parts))));
    const t = r.size / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const px = el(layer, {
        left: r.x + i * t + 'px', top: r.y + j * t + 'px', width: Math.ceil(t) + 'px', height: Math.ceil(t) + 'px',
        backgroundImage: img || 'none', backgroundSize: `${r.size}px ${r.size}px`, backgroundPosition: `${-i * t}px ${-j * t}px`,
        backgroundColor: img ? 'transparent' : (P.color === 'w' ? '#eee' : '#222'), imageRendering: 'pixelated'
      });
      const dx = Math.round(rand(0.5, 2) * P.spread * P.k) * t, dy = -Math.round(rand(1, 3) * P.k) * t;
      const tint = P.palette ? pick(P.palette) : null;
      done(px.animate([
        { transform: 'translate(0,0)', opacity: 1, ...(tint ? { backgroundColor: 'transparent' } : {}) },
        { transform: 'translate(0,0)', opacity: 1, offset: 0.15 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 0, ...(tint ? { backgroundColor: tint } : {}) }
      ], { duration: P.dur(500), delay: P.dur(j * 45 + rand(0, 80)), easing: 'steps(5, end)', fill: 'backwards' }), px);
    }
  }

  // 6) Black hole: piece spirals into a vortex that collapses with a flash
  function blackhole(layer, r, img, P) {
    const c = P.palette ? P.palette[P.palette.length - 1] : '#b44dff';
    const hole = el(layer, { ...box(r), borderRadius: '50%',
      background: `radial-gradient(circle, #000 0 28%, ${c} 36%, transparent 62%)`, boxShadow: `0 0 ${r.size * 0.25}px ${c}` });
    done(hole.animate([
      { transform: 'scale(0) rotate(0)', opacity: 0 },
      { transform: `scale(${0.9 + 0.2 * P.k}) rotate(180deg)`, opacity: 1, offset: 0.3 },
      { transform: `scale(${0.9 + 0.2 * P.k}) rotate(400deg)`, opacity: 1, offset: 0.8 },
      { transform: 'scale(0) rotate(600deg)', opacity: 0 }
    ], { duration: P.dur(1000), easing: 'ease-in-out' }), hole);
    const g = ghostPiece(layer, r, img, P);
    done(g.animate([
      { transform: 'scale(1) rotate(0)', opacity: 1 },
      { transform: 'scale(1) rotate(0)', opacity: 1, offset: 0.15 },
      { transform: 'scale(0) rotate(720deg)', opacity: 0.3 }
    ], { duration: P.dur(750), easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' }), g);
    const cx = r.x + r.size / 2, cy = r.y + r.size / 2;
    for (let i = 0; i < count(20, P); i++) {
      const s = Math.max(2, r.size * rand(0.03, 0.06));
      const ang = rand(0, Math.PI * 2), dist = r.size * rand(0.8, 1.6) * P.spread;
      const col = pal(P, ['#ffffff', '#e3c2ff', c]);
      const p = el(layer, { left: cx - s / 2 + 'px', top: cy - s / 2 + 'px', width: s + 'px', height: s + 'px', borderRadius: '50%',
        background: col, boxShadow: `0 0 ${s * 2}px ${col}` });
      done(p.animate([
        { transform: `rotate(${ang}rad) translateX(${dist}px) scale(1)`, opacity: 0 },
        { transform: `rotate(${ang + 1.5}rad) translateX(${dist * 0.6}px) scale(1)`, opacity: 1, offset: 0.4 },
        { transform: `rotate(${ang + 4}rad) translateX(0px) scale(0.2)`, opacity: 0 }
      ], { duration: P.dur(rand(600, 900)), delay: P.dur(rand(0, 250)), easing: 'ease-in', fill: 'backwards' }), p);
    }
    setTimeout(() => { flash(layer, r, P, c, 300); ring(layer, r, P, c, 450, 0.05); }, P.dur(880));
  }

  // 7) Fade: minimal
  function fade(layer, r, img, P) {
    const g = ghostPiece(layer, r, img, P);
    done(g.animate([{ transform: 'scale(1)', opacity: 0.9 }, { transform: `scale(${1 - 0.25 * Math.min(2, P.k)})`, opacity: 0 }],
      { duration: P.dur(350), easing: 'ease-out' }), g);
    ring(layer, r, P, P.palette ? P.palette[1] : 'rgba(255,255,255,.5)', 380, 0.025);
  }

  function floatText(layer, r, victim, P) {
    let txt;
    if (S.floatText === 'value') txt = '+' + (VALUES[victim.kind] || 1);
    else if (S.floatText === 'custom') {
      const list = String(S.floatCustom || '').split(',').map((s) => s.trim()).filter(Boolean);
      txt = list.length ? pick(list) : 'Zbite!';
    } else txt = pick(WORDS);
    const size = r.size * 0.32 * num(S.floatSize, 1);
    const t = el(layer, {
      left: r.x + r.size / 2 + 'px', top: r.y + r.size * 0.3 + 'px', transform: 'translate(-50%,-50%)',
      font: `900 ${size}px/1 ${CFX.fontStack(S.fxFont, S.fxFontCustom) || 'system-ui, "Segoe UI", sans-serif'}`, color: S.floatColor || '#ffd54a', whiteSpace: 'nowrap',
      textShadow: `0 2px 0 #000, 0 0 ${size * 0.4}px rgba(0,0,0,.6)`, WebkitTextStroke: `${Math.max(1, size * 0.04)}px #000`, zIndex: 5
    });
    t.textContent = txt;
    done(t.animate([
      { transform: 'translate(-50%,-20%) scale(0.3) rotate(-8deg)', opacity: 0 },
      { transform: 'translate(-50%,-60%) scale(1.15) rotate(3deg)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-80%) scale(1) rotate(0)', opacity: 1, offset: 0.6 },
      { transform: 'translate(-50%,-160%) scale(0.9)', opacity: 0 }
    ], { duration: P.dur(1100), easing: 'ease-out' }), t);
  }

  function shakeBoard(board, k) {
    const a = 3 * (k || 1);
    board.animate([
      { translate: '0 0' }, { translate: `${a}px ${-a}px` }, { translate: `${-a}px ${a * 0.6}px` },
      { translate: `${a * 0.5}px ${a * 0.4}px` }, { translate: `${-a * 0.3}px ${-a * 0.2}px` }, { translate: '0 0' }
    ], { duration: 240 + 40 * Math.min(4, k), easing: 'ease-out' });
  }


  // ---------- move trails & landing ----------
  function onMove(board, st, { p, from }) {
    const a = squareRect(board, from.file, from.rank), b = squareRect(board, p.file, p.rank);
    const k = Math.max(0.2, num(S.trailLength, 1));
    const color = S.trailColor || '#ffd54a';
    const layer = st.layer, img = st.img[p.type];
    const ax = a.x + a.size / 2, ay = a.y + a.size / 2, bx = b.x + b.size / 2, by = b.y + b.size / 2;
    const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;

    if (S.moveTrail === 'ghost' && img) {
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        const gh = el(layer, { left: a.x + (b.x - a.x) * t + 'px', top: a.y + (b.y - a.y) * t + 'px', width: a.size + 'px', height: a.size + 'px',
          backgroundImage: img, backgroundSize: '100% 100%', opacity: 0 });
        done(gh.animate([{ opacity: 0.12 + 0.1 * i }, { opacity: 0 }], { duration: 450 * k, delay: 20 * i, easing: 'ease-out', fill: 'backwards' }), gh);
      }
    } else if (S.moveTrail === 'streak' || S.moveTrail === 'line') {
      const thick = S.moveTrail === 'line' ? Math.max(2, a.size * 0.04) : a.size * 0.32;
      const sk = el(layer, { left: ax + 'px', top: ay - thick / 2 + 'px', width: len + 'px', height: thick + 'px', transformOrigin: '0 50%',
        borderRadius: thick + 'px', background: `linear-gradient(90deg, transparent, ${color})`,
        boxShadow: S.moveTrail === 'streak' ? `0 0 ${thick * 0.6}px ${color}` : 'none', transform: `rotate(${ang}deg)` });
      done(sk.animate([
        { transform: `rotate(${ang}deg) scaleX(0.2)`, opacity: 0.9 },
        { transform: `rotate(${ang}deg) scaleX(1)`, opacity: 0.8, offset: 0.3 },
        { transform: `rotate(${ang}deg) scaleX(1) scaleY(0.2)`, opacity: 0 }
      ], { duration: 500 * k, easing: 'ease-out' }), sk);
    } else if (S.moveTrail === 'sparkle') {
      const n = Math.max(6, Math.round(len / a.size * 6));
      for (let i = 0; i < n; i++) {
        const t = i / n, s = Math.max(2, a.size * rand(0.03, 0.07));
        const sp = el(layer, { left: ax + (bx - ax) * t + rand(-6, 6) + 'px', top: ay + (by - ay) * t + rand(-6, 6) + 'px', width: s + 'px', height: s + 'px',
          borderRadius: '50%', background: '#fff', boxShadow: `0 0 ${s * 2}px ${s}px ${color}` });
        done(sp.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: `translateY(${rand(-10, 10)}px) scale(0)`, opacity: 0 }],
          { duration: rand(300, 600) * k, delay: t * 120, fill: 'backwards' }), sp);
      }
    }

    landing(board, st, p);
  }

  function landing(board, st, p) {
    const layer = st.layer, b = squareRect(board, p.file, p.rank);
    if (S.landing === 'ripple') {
      const P = { shock: true, k: 0.5, spread: 1, dur: (ms) => ms };
      ring(layer, b, P, S.trailColor || 'rgba(255,255,255,.7)', 420, 0.03, 120);
    } else if (S.landing === 'dust') {
      for (let i = 0; i < 8; i++) {
        const s = b.size * rand(0.1, 0.18), dir = i % 2 ? 1 : -1;
        const d = el(layer, { left: b.x + b.size / 2 - s / 2 + 'px', top: b.y + b.size * 0.82 - s / 2 + 'px', width: s + 'px', height: s + 'px',
          borderRadius: '50%', background: 'radial-gradient(circle, rgba(200,190,170,.7), transparent 70%)' });
        done(d.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 0.9 },
          { transform: `translate(${dir * b.size * rand(0.25, 0.5)}px, ${-b.size * rand(0, 0.15)}px) scale(1.3)`, opacity: 0 }],
        { duration: 500, delay: 140, easing: 'ease-out', fill: 'backwards' }), d);
      }
    } else if (S.landing === 'bounce') {
      p.el.animate([{ scale: '1' }, { scale: '1.12 0.9' }, { scale: '0.95 1.06' }, { scale: '1' }], { duration: 320, delay: 120, easing: 'ease-out' });
    }
  }

  // ---------- sound (synthesised, no files) ----------
  let actx = null;
  const SOUND_FOR = { shatter: 'crack', explosion: 'thump', slash: 'whoosh', vaporize: 'zap', pixel: 'coin', blackhole: 'zap', fade: 'whoosh' };
  function playSound(fx, boost) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const type = S.soundType === 'auto' ? SOUND_FOR[fx] || 'thump' : S.soundType;
      const t = actx.currentTime, vol = num(S.volume, 0.5) * Math.min(1.5, boost || 1);
      const out = actx.createGain(); out.connect(actx.destination);
      const noise = (dur, ftype, freq) => {
        const len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
        const src = actx.createBufferSource(); src.buffer = buf;
        const f = actx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq;
        src.connect(f); f.connect(out); src.start(t);
        return f;
      };
      const tone = (wave, f0, f1, dur) => {
        const o = actx.createOscillator(); o.type = wave;
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        o.connect(out); o.start(t); o.stop(t + dur);
      };
      out.gain.setValueAtTime(vol * 0.6, t);
      if (type === 'thump') { noise(0.4, 'lowpass', 500); tone('sine', 140, 40, 0.3); out.gain.exponentialRampToValueAtTime(0.001, t + 0.4); }
      else if (type === 'crack') { noise(0.25, 'highpass', 1200); out.gain.exponentialRampToValueAtTime(0.001, t + 0.25); }
      else if (type === 'whoosh') {
        const f = noise(0.35, 'bandpass', 600);
        f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(4000, t + 0.3);
        out.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      } else if (type === 'zap') { tone('sawtooth', 1400, 80, 0.3); out.gain.setValueAtTime(vol * 0.25, t); out.gain.exponentialRampToValueAtTime(0.001, t + 0.3); }
      else if (type === 'coin') {
        const o = actx.createOscillator(); o.type = 'square';
        o.frequency.setValueAtTime(988, t); o.frequency.setValueAtTime(1319, t + 0.08);
        o.connect(out); o.start(t); o.stop(t + 0.35);
        out.gain.setValueAtTime(vol * 0.2, t); out.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      }
    } catch (_) { /* audio blocked – ignore */ }
  }

  // ---------- arrows ----------
  function ensureSvg(board, st) {
    if (st.svg && st.svg.isConnected) return st.svg;
    const blur = 1.1 * num(S.glow, 1);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'cfx-arrows');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.innerHTML = `<defs>
      <filter id="cfx-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="${blur}" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <filter id="cfx-shadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0.35" dy="0.5" stdDeviation="${0.25 + 0.3 * num(S.glow, 1)}" flood-color="#000" flood-opacity=".45"/>
      </filter></defs>`;
    board.appendChild(svg);
    st.svg = svg;
    return svg;
  }

  function parseColor(c) {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || '');
    if (m) return [+m[1], +m[2], +m[3]];
    const h = /^#([0-9a-f]{6})$/i.exec(c || '');
    if (h) return [0, 2, 4].map((i) => parseInt(h[1].substr(i, 2), 16));
    return [255, 170, 0];
  }
  const rgb = (a, al = 1) => `rgba(${a[0]},${a[1]},${a[2]},${al})`;
  const lighten = (a, f) => a.map((v) => Math.round(v + (255 - v) * f));
  function lightenHex(hex, f) { return rgb(lighten(parseColor(hex), f)); }
  function hue([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }
  function arrowColor(orig) {
    if (S.colorMode === 'custom') return S.arrowColor;
    if (S.colorMode === 'remap') {
      const h = hue(parseColor(orig));
      if (h < 22 || h >= 330) return S.colorRed;
      if (h < 60) return S.colorOrange;
      if (h < 170) return S.colorGreen;
      return S.colorBlue;
    }
    return orig;
  }

  function renderArrows(board, st) {
    const on = S.enabled && S.arrows;
    board.classList.toggle('cfx-arrows-on', !!on);
    if (!on) { st.arrowEls.forEach((g) => g.remove()); st.arrowEls.clear(); return; }

    const src = board.querySelector('svg.arrows');
    const wanted = new Map();
    if (src) {
      for (const p of src.querySelectorAll('[id^="arrow-"]')) {
        const m = /^arrow-([a-h][1-8])([a-h][1-8])$/.exec(p.id);
        if (!m) continue;
        const orig = p.style.fill || p.getAttribute('fill') || getComputedStyle(p).fill;
        const key = `${m[1]}${m[2]}|${isFlipped(board) ? 1 : 0}|${orig}`;
        wanted.set(key, { from: m[1], to: m[2], color: arrowColor(orig) });
      }
    }
    for (const [key, g] of st.arrowEls) if (!wanted.has(key)) { g.remove(); st.arrowEls.delete(key); }
    if (!wanted.size) return;
    const svg = ensureSvg(board, st);
    for (const [key, a] of wanted) if (!st.arrowEls.has(key)) st.arrowEls.set(key, drawArrow(board, svg, a));
  }

  function drawArrow(board, svg, { from, to, color }) {
    const A = squareCenterVB(board, from), B = squareCenterVB(board, to);
    const df = Math.abs(A.file - B.file), dr = Math.abs(A.rank - B.rank);
    const knight = S.knightL && ((df === 1 && dr === 2) || (df === 2 && dr === 1));

    const style = S.arrowStyle;
    const classic = style === 'classic'; // the plain chess.com look: flat colour, straight ends, wide triangle head
    const W = num(S.arrowWidth, 1), H = num(S.headSize, 1);
    const shape = S.headShape || 'classic';
    const head = (classic ? 4.4 : style === 'clean' ? 4.2 : 4.6) * H * Math.max(0.8, Math.sqrt(W));
    const w = (classic ? 2.9 : style === 'comet' ? 2.6 : 2.2) * W;
    const hw = head * (classic ? 0.82 : 0.62);
    const back = { none: 0.2, round: head * 0.4, chevron: w * 0.4, emoji: head * 0.55, square: head * 0.5 }[shape] ?? head * 0.85;
    const off = num(S.startOffset, 3.6);
    const curve = knight ? 0 : num(S.curve, 0);

    // ---- geometry ----
    let d, start, tip, dS, dE, ctrl = null;
    if (knight) {
      const corner = dr === 2 ? { x: A.x, y: B.y } : { x: B.x, y: A.y };
      dS = norm(corner.x - A.x, corner.y - A.y); dE = norm(B.x - corner.x, B.y - corner.y);
      start = { x: A.x + dS.x * off, y: A.y + dS.y * off };
      tip = { x: B.x - dE.x * 1.2, y: B.y - dE.y * 1.2 };
      const end = { x: tip.x - dE.x * back, y: tip.y - dE.y * back };
      d = `M${f2(start)} L${f2(corner)} L${f2(end)}`;
    } else if (Math.abs(curve) > 0.01) {
      const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
      const px = -(B.y - A.y) / len, py = (B.x - A.x) / len;
      ctrl = { x: (A.x + B.x) / 2 + px * curve * len * 0.4, y: (A.y + B.y) / 2 + py * curve * len * 0.4 };
      dS = norm(ctrl.x - A.x, ctrl.y - A.y); dE = norm(B.x - ctrl.x, B.y - ctrl.y);
      start = { x: A.x + dS.x * off, y: A.y + dS.y * off };
      tip = { x: B.x - dE.x * 1.2, y: B.y - dE.y * 1.2 };
      const end = { x: tip.x - dE.x * back, y: tip.y - dE.y * back };
      d = `M${f2(start)} Q${f2(ctrl)} ${f2(end)}`;
    } else {
      dS = dE = norm(B.x - A.x, B.y - A.y);
      start = { x: A.x + dS.x * off, y: A.y + dS.y * off };
      tip = { x: B.x - dE.x * 1.2, y: B.y - dE.y * 1.2 };
      const end = { x: tip.x - dE.x * back, y: tip.y - dE.y * back };
      d = `M${f2(start)} L${f2(end)}`;
    }

    // ---- paint ----
    const base = parseColor(color);
    const gid = 'cfx-g-' + Math.random().toString(36).slice(2, 8);
    let mode = S.gradientMode || 'style';
    if (mode === 'style') mode = style === 'neon' ? 'soft' : style === 'comet' ? 'fade' : 'flat';
    let defs = '', paint = rgb(base), headPaint = rgb(base);
    const gradTag = (stops) => `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${start.x}" y1="${start.y}" x2="${tip.x}" y2="${tip.y}">${stops}</linearGradient>`;
    if (mode === 'soft' || mode === 'fade') {
      defs = gradTag(`<stop offset="0" stop-color="${rgb(base, mode === 'fade' ? 0 : 0.55)}"/><stop offset="1" stop-color="${rgb(base)}"/>`);
      paint = `url(#${gid})`;
      if (style === 'comet') headPaint = rgb(lighten(base, 0.15));
    } else if (mode === 'two') {
      const c2 = parseColor(S.arrowColor2);
      defs = gradTag(`<stop offset="0" stop-color="${rgb(base)}"/><stop offset="1" stop-color="${rgb(c2)}"/>`);
      paint = `url(#${gid})`; headPaint = rgb(c2);
    } else if (mode === 'rainbow') {
      const cols = ['#ff4d4d', '#ffb84d', '#fff04d', '#4dff88', '#4dc3ff', '#b44dff'];
      defs = gradTag(cols.map((c, i) => `<stop offset="${i / (cols.length - 1)}" stop-color="${c}"/>`).join(''));
      paint = headPaint = `url(#${gid})`;
    }

    const glowOn = (style === 'neon' || style === 'comet') && num(S.glow, 1) > 0;
    const glowF = glowOn ? 'filter="url(#cfx-glow)"' : '';
    const ls = style === 'dashed' && (S.lineStyle || 'solid') === 'solid' ? 'dashed' : (S.lineStyle || 'solid');
    const cap = S.tailShape === 'flat' || classic ? 'butt' : 'round';
    const dash = ls === 'dashed' ? `stroke-dasharray="${(w * 1.2).toFixed(2)} ${(w * 0.9).toFixed(2)}"`
      : ls === 'dotted' ? `stroke-dasharray="0.01 ${(w * 1.1).toFixed(2)}" stroke-linecap="round"` : '';
    const ow = num(S.outlineWidth, 0) + (style === 'outline' ? 0.5 : 0);
    const oc = style === 'outline' && !num(S.outlineWidth, 0) ? '#ffffff' : S.outlineColor || '#000';

    // ---- head / tail markup ----
    const L = (x, y) => ({ x: tip.x + dE.x * x - dE.y * y, y: tip.y + dE.y * x + dE.x * y }); // local -> svg
    const poly = (pts) => pts.map(([x, y]) => f2(L(x, y), ',')).join(' ');
    function headSvg(fill, extra = '', outline = 0) {
      const sw = outline ? `stroke="${oc}" stroke-width="${outline * 2}" stroke-linejoin="round"` : '';
      const h = head;
      switch (shape) {
        case 'none': return '';
        case 'triangle': if (classic) return `<polygon class="cfx-head" points="${poly([[0, 0], [-h, hw], [-h, -hw]])}" fill="${fill}" ${sw} stroke-linejoin="miter" ${extra}/>`;
          return `<polygon class="cfx-head" points="${poly([[0, 0], [-h, hw], [-h, -hw]])}" fill="${fill}" ${sw} ${extra}/>`;
        case 'barb': return `<polygon class="cfx-head" points="${poly([[0, 0], [-h * 1.1, hw * 1.1], [-h * 0.45, 0], [-h * 1.1, -hw * 1.1]])}" fill="${fill}" ${sw} ${extra}/>`;
        case 'diamond': return `<polygon class="cfx-head" points="${poly([[0, 0], [-h * 0.5, hw * 0.8], [-h, 0], [-h * 0.5, -hw * 0.8]])}" fill="${fill}" ${sw} ${extra}/>`;
        case 'square': return `<polygon class="cfx-head" points="${poly([[-h * 0.1, hw * 0.6], [-h * 0.9, hw * 0.6], [-h * 0.9, -hw * 0.6], [-h * 0.1, -hw * 0.6]])}" fill="${fill}" ${sw} ${extra}/>`;
        case 'round': { const c = L(-h * 0.42, 0); return `<circle class="cfx-head" cx="${c.x}" cy="${c.y}" r="${h * 0.42}" fill="${fill}" ${sw} ${extra}/>`; }
        case 'chevron': return `<polyline class="cfx-head" points="${poly([[-h * 0.9, hw], [0, 0], [-h * 0.9, -hw]])}" fill="none" stroke="${outline ? oc : fill}" stroke-width="${w + outline * 2}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
        case 'emoji': {
          if (outline) return '';
          const c = L(-h * 0.45, 0);
          return `<text class="cfx-head" x="${c.x}" y="${c.y}" font-size="${h * 1.5}" text-anchor="middle" dominant-baseline="central" ${extra}>${esc(S.headEmoji || '➤')}</text>`;
        }
        default: return `<polygon class="cfx-head" points="${poly([[0, 0], [-h, hw], [-h * 0.72, 0], [-h, -hw]])}" fill="${fill}" ${sw} ${extra}/>`;
      }
    }
    function tailSvg(fill) {
      const t = S.tailShape;
      if (t === 'dot') return `<circle class="cfx-head" cx="${start.x}" cy="${start.y}" r="${w * 0.95}" fill="${fill}"/>`;
      if (t === 'ring') return `<circle class="cfx-head" cx="${start.x}" cy="${start.y}" r="${w * 1.1}" fill="none" stroke="${fill}" stroke-width="${w * 0.45}"/>`;
      if (t === 'square') {
        const s = w * 0.95, q = (x, y) => f2({ x: start.x + dS.x * x - dS.y * y, y: start.y + dS.y * x + dS.x * y }, ',');
        return `<polygon class="cfx-head" points="${[q(-s, -s), q(s, -s), q(s, s), q(-s, s)].join(' ')}" fill="${fill}"/>`;
      }
      return '';
    }

    // ---- assemble ----
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('opacity', num(S.arrowOpacity, 0.95));
    if (mode === 'rainbow') g.classList.add('cfx-rainbow');
    let body = '';
    const flowDur = (0.9 / Math.max(0.1, num(S.flowSpeed, 1))).toFixed(2) + 's';

    if (ow > 0) {
      body += `<path d="${d}" fill="none" stroke="${oc}" stroke-width="${w + ow * 2}" stroke-linecap="${cap}" stroke-linejoin="round" ${dash}/>`;
      body += headSvg(oc, '', ow);
    }
    if (ls === 'taper') {
      body += `<path class="cfx-taper-src" d="${d}" fill="none" stroke="none"/>`;
    } else if (ls === 'double') {
      body += `<path class="cfx-body" d="${d}" fill="none" stroke="${paint}" stroke-width="${w * 1.25}" stroke-linecap="${cap}" stroke-linejoin="round" ${glowF}/>`;
      body += `<path class="cfx-body" d="${d}" fill="none" stroke="rgba(20,20,20,.55)" stroke-width="${w * 0.45}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
    } else {
      const ants = S.flowDots && dash && ls === 'dashed' ? `class="cfx-flow" style="animation-duration:${flowDur}"` : 'class="cfx-body"';
      body += `<path ${ants} d="${d}" fill="none" stroke="${paint}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round" ${dash} ${glowF}/>`;
    }
    if (style === 'neon' && ls !== 'taper') {
      body += `<path class="cfx-body" d="${d}" fill="none" stroke="${rgb(lighten(base, 0.65))}" stroke-width="${w * 0.3}" stroke-linecap="${cap}" stroke-linejoin="round" opacity=".9" ${dash}/>`;
    }
    if (S.flowDots && ls !== 'dashed' && ls !== 'dotted') {
      body += `<path class="cfx-flow" style="animation-duration:${flowDur}" d="${d}" fill="none" stroke="#fff" stroke-width="${w * 0.45}" stroke-linecap="round" stroke-dasharray="0.01 6" opacity=".85"/>`;
    }
    body += headSvg(headPaint, (style === 'neon' ? `stroke="${rgb(lighten(base, 0.65))}" stroke-width=".35" ` : '') + glowF);
    if (style === 'comet' && shape !== 'none' && shape !== 'emoji') {
      const c = L(-head * 0.5, 0);
      body += `<circle class="cfx-head" cx="${c.x}" cy="${c.y}" r="${w * 0.55}" fill="#fff" opacity=".85" ${glowF}/>`;
    }
    body += tailSvg(paint);

    const shadow = S.arrowShadow && !glowOn ? ' filter="url(#cfx-shadow)"' : '';
    g.innerHTML = `<defs>${defs}</defs><g${shadow}>${body}</g>`;
    svg.appendChild(g);

    // tapered line: many short segments with growing width
    const src = g.querySelector('.cfx-taper-src');
    if (src) {
      const total = src.getTotalLength(), n = 24, frag = [];
      for (let i = 0; i < n; i++) {
        const p0 = src.getPointAtLength(total * i / n), p1 = src.getPointAtLength(total * (i + 1) / n);
        frag.push(`<line x1="${p0.x}" y1="${p0.y}" x2="${p1.x}" y2="${p1.y}" stroke="${paint}" stroke-width="${(w * (0.2 + 1.1 * (i + 1) / n)).toFixed(2)}" stroke-linecap="round"/>`);
      }
      src.insertAdjacentHTML('afterend', `<g class="cfx-taper" ${glowF}>${frag.join('')}</g>`);
    }

    const heads = g.querySelectorAll('.cfx-head');
    for (const h of heads) { h.style.transformBox = 'fill-box'; h.style.transformOrigin = 'center'; }
    if (S.pulse) heads.forEach((h) => h.classList.add('cfx-pulse'));

    if (S.drawIn && !reduced()) {
      const sp = Math.max(0.1, num(S.drawSpeed, 1));
      for (const p of g.querySelectorAll('path.cfx-body')) {
        if (p.getAttribute('stroke-dasharray')) continue;
        const Lp = p.getTotalLength ? p.getTotalLength() : 50;
        p.style.strokeDasharray = `${Lp} ${Lp}`;
        p.animate([{ strokeDashoffset: Lp }, { strokeDashoffset: 0 }], { duration: 220 / sp, easing: 'cubic-bezier(.3,.7,.4,1)' })
          .onfinish = () => { p.style.strokeDasharray = ''; };
      }
      const tg = g.querySelector('.cfx-taper');
      if (tg) [...tg.children].forEach((ln, i) => ln.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60, delay: (i * 8) / sp, fill: 'backwards' }));
      for (const h of heads) {
        h.animate([{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.25)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }],
          { duration: 260 / sp, delay: 160 / sp, easing: 'ease-out', fill: 'backwards' });
      }
    }
    return g;
  }

  const f2 = (p, sep = ' ') => `${p.x.toFixed(2)}${sep}${p.y.toFixed(2)}`;
  const esc = (t) => String(t).slice(0, 8).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function norm(x, y) { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; }

  // ---------- preview (popup / options page) ----------
  function preview(onlyKind) {
    for (const [board, st] of boards) {
      let pieces = [...board.children].map(pieceInfo).filter(Boolean);
      if (onlyKind) { const f = pieces.filter((p) => p.kind === onlyKind); if (f.length) pieces = f; }
      if (pieces.length) { cacheImages(board, st); playCapture(board, st, pick(pieces), false); return true; }
    }
    return false;
  }
  if (hasChrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _s, reply) => {
      if (msg && msg.type === 'cfx-preview') reply({ ok: preview() });
    });
  }

  // ---------- boot ----------
  scan();
  setInterval(scan, 1000);
  window.__chessFx = { boards, settings: () => S, preview, setLocal: (o) => { Object.assign(R, o); eff(); refreshAll(); } };
})();
