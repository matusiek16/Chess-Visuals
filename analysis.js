/* Chess FX — post-game analysis page. Runs entirely in this extension tab. */
import { Chess } from './lib/chess.js';
import { Engine } from './engine.js';
import { parseGame, reviewGame, explain, terminalScore, CLASSES, CLASS_ORDER, formatScore, winProb, scoreCp, pvToSan } from './review.js';

const $ = (s, r = document) => r.querySelector(s);
const I = (n, c = '') => window.LucideLite.svg(n, c);
const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
const extUrl = (p) => (hasChrome && chrome.runtime.getURL ? chrome.runtime.getURL(p) : p);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = (el, on) => el.classList.toggle('hidden', !on);
const FINISHED_ONLY = 'Analiza działa tylko dla zakończonych partii.';

// classification glyphs: Lucide icons where a symbol reads better than punctuation
const CLS_ICON = { best: 'star', excellent: 'thumbs-up', good: 'check', book: 'book-open', forced: 'arrow-right', miss: 'x' };

let S = { ...window.CFX.DEFAULTS };
let openings = {};
let engine = null;
const st = { game: null, evals: null, review: null, cur: 0, flipped: false, showBest: false, retry: null, sel: null };
const board = $('#board');

function loadSettings() {
  return new Promise((res) => {
    if (!hasChrome) return res();
    chrome.storage.sync.get(window.CFX.DEFAULTS, (v) => { S = { ...S, ...v }; res(); });
  });
}
const saveSetting = (o) => { Object.assign(S, o); if (hasChrome) chrome.storage.sync.set(o); };
if (hasChrome) chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'sync') return;
  for (const k in ch) S[k] = ch[k].newValue;
  if (Object.keys(ch).some((k) => k.startsWith('view'))) window.CFXBoard.apply(board, S);
  if (st.review) render();
});

function badge(cls, size = 'size-5 text-[10px]') {
  const c = CLASSES[cls];
  const inner = CLS_ICON[cls] ? I(CLS_ICON[cls]) : c.sym;
  return `<span class="cls-badge ${size} shrink-0" style="background:${c.color}" title="${c.label}">${inner}</span>`;
}

// ---------------------------------------------------------------- board helpers
const sqId = (sq) => `${sq.charCodeAt(0) - 96}${sq[1]}`;
const elAt = (sq) => board.querySelector(`.piece.square-${sqId(sq)}`);
function clear(cls) { board.querySelectorAll('.' + cls).forEach((e) => e.remove()); }
function addSq(cls, sq, css, html) {
  const d = document.createElement('div');
  d.className = `${cls} square-${sqId(sq)}`;
  if (css) d.setAttribute('style', css);
  if (html) d.innerHTML = html;
  // highlights sit under the pieces (like on chess.com); badges and hints above them
  board.insertBefore(d, cls === 'highlight' ? board.firstChild : board.querySelector('svg.coordinates'));
  return d;
}
function rebuild(fen) {
  clear('piece');
  const c = new Chess(fen), frag = document.createDocumentFragment();
  for (const row of c.board()) for (const p of row) {
    if (!p) continue;
    const d = document.createElement('div');
    d.className = `piece ${p.color}${p.type} square-${sqId(p.square)}`;
    frag.appendChild(d);
  }
  board.insertBefore(frag, board.querySelector('svg.coordinates'));
}
/** play one move on the DOM the way chess.com does (so Chess FX capture/trail effects fire) */
function domMove(ply) {
  const mover = elAt(ply.from);
  if (!mover) return rebuild(ply.after);
  if (ply.captured) {
    let capSq = ply.to;
    if (ply.piece === 'p' && !elAt(ply.to)) capSq = ply.to[0] + ply.from[1]; // en passant
    const v = elAt(capSq);
    if (v) v.remove();
  }
  mover.className = mover.className.replace(/square-\d\d/, `square-${sqId(ply.to)}`);
  if (ply.piece === 'k' && Math.abs(ply.from.charCodeAt(0) - ply.to.charCodeAt(0)) === 2) {
    const rank = ply.from[1], short = ply.to[0] === 'g';
    const rook = elAt((short ? 'h' : 'a') + rank);
    if (rook) rook.className = rook.className.replace(/square-\d\d/, `square-${sqId((short ? 'f' : 'd') + rank)}`);
  }
  if (ply.promotion) mover.className = mover.className.replace(/\b([wb])p\b/, `$1${ply.promotion}`);
}
function drawCoords() {
  const svg = board.querySelector('svg.coordinates');
  let h = '';
  for (let i = 0; i < 8; i++) {
    const rank = st.flipped ? i + 1 : 8 - i, file = st.flipped ? 8 - i : i + 1;
    h += `<text x="0.75" y="${3.5 + i * 12.5}" font-size="2.8" class="coordinate-${i % 2 ? 'dark' : 'light'}">${rank}</text>`;
    h += `<text x="${10 + i * 12.5}" y="99" font-size="2.8" class="coordinate-${i % 2 ? 'light' : 'dark'}">${'abcdefgh'[file - 1]}</text>`;
  }
  svg.innerHTML = h;
}
function center(sq) {
  const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1;
  const col = st.flipped ? 7 - f : f, row = st.flipped ? r : 7 - r;
  return [(col + 0.5) * 12.5, (row + 0.5) * 12.5];
}
/** chess.com-style arrow polygon (also visible when Chess FX arrows are switched off) */
function arrowPoly(from, to) {
  const [x1, y1] = center(from), [x2, y2] = center(to);
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, px = -uy, py = ux;
  const w = 1.4, hw = 3.3, hl = 4.5, sx = x1 + ux * 3.5, sy = y1 + uy * 3.5, bx = x2 - ux * hl, by = y2 - uy * hl;
  const pts = [[sx + px * w, sy + py * w], [bx + px * w, by + py * w], [bx + px * hw, by + py * hw], [x2, y2],
    [bx - px * hw, by - py * hw], [bx - px * w, by - py * w], [sx - px * w, sy - py * w]];
  return pts.map((p) => p.map((n) => n.toFixed(2)).join(',')).join(' ');
}
function setArrows(list) {
  const svg = board.querySelector('svg.arrows');
  svg.innerHTML = list.map(([uci, color]) =>
    `<polygon id="arrow-${uci.slice(0, 4)}" class="arrow" style="fill: ${color}; opacity: 0.8;" points="${arrowPoly(uci.slice(0, 2), uci.slice(2, 4))}"></polygon>`).join('');
}

// ---------------------------------------------------------------- material (captured pieces bar)
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const FULL = { p: 8, n: 2, b: 2, r: 2, q: 1 };
function material(fen) {
  const cnt = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(' ')[0]) {
    const t = ch.toLowerCase();
    if (VAL[t] !== undefined) cnt[ch === t ? 'b' : 'w'][t]++;
  }
  const score = (c) => Object.entries(cnt[c]).reduce((s, [t, n]) => s + VAL[t] * n, 0);
  const taken = (c) => { // pieces of colour c that were captured
    const out = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) for (let i = cnt[c][t]; i < FULL[t]; i++) out.push(t);
    return out;
  };
  return { diff: score('w') - score('b'), takenW: taken('w'), takenB: taken('b') };
}

// ---------------------------------------------------------------- navigation & rendering
function goTo(n, { animate = true } = {}) {
  n = Math.max(0, Math.min(st.game.plies.length, n));
  if (animate && S.analysisFx && n === st.cur + 1) domMove(st.game.plies[st.cur]);
  else rebuild(st.game.fens[n]);
  st.cur = n;
  st.showBest = false;
  render();
}

function render() {
  const { game, review, evals, cur } = st;
  const m = cur > 0 ? review.moves[cur - 1] : null;

  clear('highlight'); clear('cfx-badge'); clear('hint'); clear('capture-hint');
  const arrows = [];
  if (m) {
    addSq('highlight', m.ply.from, 'background-color: rgb(255, 255, 51); opacity: 0.5;');
    addSq('highlight', m.ply.to, 'background-color: rgb(255, 255, 51); opacity: 0.5;');
    if (S.analysisBadges) addSq('cfx-badge', m.ply.to, '', badge(m.cls, ''));
    if (S.analysisBestArrow && m.best && ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(m.cls)) arrows.push([m.best.pv[0], 'rgb(129, 182, 76)']);
  }
  if (st.showBest && evals[cur].lines[0]) arrows.push([evals[cur].lines[0].pv[0], 'rgb(72, 193, 249)']);
  setArrows(arrows);

  const E = evals[cur];
  const whiteToMove = game.fens[cur].split(' ')[1] === 'w';
  const score = E.terminal || (E.lines[0] && E.lines[0].score) || { cp: 0 };
  const wStm = winProb(scoreCp(score));
  const wWhite = whiteToMove ? wStm : 1 - wStm;
  const fill = $('#evalFill'), txt = formatScore(score, whiteToMove);
  fill.style.height = (wWhite * 100).toFixed(1) + '%';
  fill.style.top = st.flipped ? '0' : ''; fill.style.bottom = st.flipped ? 'auto' : '0';
  const et = $('#evalText');
  et.textContent = txt.replace(/^[+-]/, '');
  const whiteSideLabel = (wWhite >= 0.5) !== st.flipped; // label sits on the side that is better
  et.style.bottom = whiteSideLabel ? '4px' : 'auto'; et.style.top = whiteSideLabel ? 'auto' : '4px';
  et.style.color = wWhite >= 0.5 ? '#333' : '#eee';

  renderPlayers();
  renderCurrent(m, txt);
  renderGraph();
  for (const el of document.querySelectorAll('#moveList .mv')) el.classList.toggle('cur', +el.dataset.ply === cur);
  const curEl = $(`#moveList .mv[data-ply="${cur}"]`);
  const ml = $('#moveList');
  if (curEl) {
    const top = curEl.getBoundingClientRect().top - ml.getBoundingClientRect().top + ml.scrollTop, h = ml.clientHeight;
    if (top < ml.scrollTop || top + curEl.offsetHeight > ml.scrollTop + h) ml.scrollTop = top - h / 2;
  }
}

const avatarColor = (name) => `hsl(${[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360} 45% 42%)`;
function renderPlayers() {
  const h = st.game.headers, mat = material(st.game.fens[st.cur]);
  const glyph = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const bar = (c) => {
    const name = h[c === 'w' ? 'White' : 'Black'] || (c === 'w' ? 'Białe' : 'Czarne');
    const elo = h[c === 'w' ? 'WhiteElo' : 'BlackElo'];
    const acc = st.review.summary[c].accuracy;
    const taken = c === 'w' ? mat.takenB : mat.takenW; // what this player has captured
    const adv = c === 'w' ? mat.diff : -mat.diff;
    return `<div class="avatar avatar-placeholder"><div class="w-9 rounded-lg text-white font-bold" style="background:${avatarColor(name)}"><span>${esc(name.slice(0, 1).toUpperCase())}</span></div></div>
      <div class="min-w-0 leading-tight"><div class="font-bold truncate">${esc(name)} ${elo ? `<span class="font-normal text-base-content/50">(${esc(elo)})</span>` : ''}</div>
      <div class="text-[13px] tracking-[-.12em] ${c === 'w' ? 'text-base-content/55' : 'text-base-content/80'}">${taken.map((t) => glyph[t]).join('')}<span class="tracking-normal ml-1 text-xs text-base-content/60">${adv > 0 ? '+' + adv : ''}</span></div></div>
      <span class="ml-auto badge ${c === 'w' ? 'bg-[#f1f1f1] text-[#262421]' : 'bg-[#161513] text-white border-white/10'} font-extrabold tabular-nums">${acc.toFixed(1)}%</span>`;
  };
  $('#pBottom').innerHTML = bar(st.flipped ? 'b' : 'w');
  $('#pTop').innerHTML = bar(st.flipped ? 'w' : 'b');
}

function coach(inner) {
  return `<div class="chat chat-start p-0"><div class="chat-image"><div class="logo-tile size-10">${I('graduation-cap', 'size-5')}</div></div>
    <div class="chat-bubble bg-base-300 text-base-content w-full max-w-full">${inner}</div></div>`;
}

function renderCurrent(m, evalTxt) {
  const box = $('#current');
  if (st.retry) return renderRetry();
  const evPill = `<span class="badge badge-sm ml-auto font-mono font-bold ${evalTxt.startsWith('-') ? 'bg-[#161513] text-white' : 'bg-[#f1f1f1] text-[#262421]'} border-0">${esc(evalTxt)}</span>`;
  if (!m) {
    const best = st.evals[0].lines[0];
    box.innerHTML = coach(`<div class="flex items-center gap-2 font-bold">${I('flag', 'text-primary')}Pozycja początkowa${evPill}</div>
      <p class="mt-1 text-sm text-base-content/75">${st.review.opening ? `Debiut: <b>${esc(st.review.opening.name)}</b> (${esc(st.review.opening.eco)}).` : ''} Użyj ← → albo kliknij ruch, żeby przejść przez partię.</p>
      ${st.showBest && best ? `<div class="mt-2 text-xs font-mono bg-base-200 rounded-lg px-2 py-1.5">${esc(pvToSan(st.game.fens[0], best.pv.slice(0, 10)).join(' '))}</div>` : ''}`)
      + `<div class="flex gap-2 mt-3"><button class="btn btn-sm bg-base-300 gap-2" data-act="best">${I('lightbulb')}${st.showBest ? 'Ukryj' : 'Pokaż'} najlepszy ruch</button>
         <button class="btn btn-sm btn-primary gap-2 ml-auto" data-act="next">Rozpocznij${I('chevron-right')}</button></div>`;
    return;
  }
  const c = CLASSES[m.cls];
  const moveNo = `${Math.floor(m.i / 2) + 1}${m.ply.color === 'w' ? '.' : '…'}`;
  const canRetry = ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(m.cls);
  const nextBest = st.evals[st.cur].lines[0];
  const showLine = m.pvSan.length && !['best', 'book', 'forced', 'brilliant', 'great'].includes(m.cls);
  box.innerHTML = coach(`<div class="flex items-center gap-2">${badge(m.cls, 'size-7 text-sm')}
      <span class="font-extrabold text-lg">${moveNo} ${esc(m.ply.san)}</span><span class="font-bold" style="color:${c.color}">${c.label}</span>${evPill}</div>
      <p class="mt-2 text-[15px] leading-snug">${esc(explain(m))}</p>
      ${showLine ? `<div class="mt-2 text-xs font-mono bg-base-200 rounded-lg px-2 py-1.5 text-base-content/70"><span class="text-primary font-sans font-bold">Najlepsza linia:</span> ${esc(m.pvSan.join(' '))}</div>` : ''}
      ${st.showBest && nextBest ? `<div class="mt-2 text-xs font-mono bg-base-200 rounded-lg px-2 py-1.5 text-base-content/70"><span class="text-info font-sans font-bold">Dalej najlepiej:</span> ${esc(pvToSan(st.game.fens[st.cur], nextBest.pv.slice(0, 10)).join(' '))}</div>` : ''}`)
    + `<div class="flex flex-wrap gap-2 mt-3">
      ${canRetry ? `<button class="btn btn-sm btn-warning gap-2" data-act="retry">${I('rotate-ccw')}Spróbuj ponownie</button>` : ''}
      <button class="btn btn-sm bg-base-300 gap-2" data-act="best">${I('lightbulb')}${st.showBest ? 'Ukryj' : 'Najlepszy'} następny</button>
      <button class="btn btn-sm btn-primary gap-2 ml-auto" data-act="next">Dalej${I('chevron-right')}</button></div>`;
}

$('#current').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'best') { st.showBest = !st.showBest; render(); }
  else if (act === 'next') goTo(st.cur + 1);
  else if (act === 'retry') startRetry();
  else if (act === 'answer') { st.retry.showAnswer = true; renderRetry(); }
  else if (act === 'back') { const back = st.retry.idx + 1; st.retry = null; st.sel = null; rebuild(st.game.fens[back]); st.cur = back; render(); }
});

// ---------------------------------------------------------------- retry mode
function startRetry() {
  const m = st.review.moves[st.cur - 1];
  st.retry = { idx: m.i, m, tries: 0, solved: false, showAnswer: false, msg: '' };
  st.sel = null;
  rebuild(m.ply.before);
  clear('highlight'); clear('cfx-badge'); setArrows([]);
  renderRetry();
}
function renderRetry() {
  const r = st.retry, side = r.m.ply.color === 'w' ? 'białych' : 'czarnych';
  setArrows(r.showAnswer && r.m.best ? [[r.m.best.pv[0], 'rgb(129, 182, 76)']] : []);
  const msg = r.msg ? `<div role="alert" class="alert ${r.solved ? 'alert-success' : 'alert-error'} alert-soft mt-2 py-2 text-sm">${I(r.solved ? 'party-popper' : 'circle-x')}<span>${esc(r.msg)}</span></div>` : '';
  $('#current').innerHTML = coach(`<div class="flex items-center gap-2 font-extrabold text-lg">${I('target', 'text-warning')}Spróbuj ponownie</div>
      <p class="mt-1 text-[15px]">Znajdź lepszy ruch dla ${side} zamiast <b>${esc(r.m.ply.san)}</b>. Kliknij figurę, a potem pole.</p>
      ${msg}
      ${r.showAnswer && r.m.bestSan ? `<div class="mt-2 text-sm bg-base-200 rounded-lg px-2 py-1.5">Odpowiedź: <b>${esc(r.m.bestSan)}</b></div>` : ''}`)
    + `<div class="flex gap-2 mt-3">
      ${!r.solved && !r.showAnswer ? `<button class="btn btn-sm bg-base-300 gap-2" data-act="answer">${I('eye')}Pokaż odpowiedź</button>` : ''}
      <button class="btn btn-sm btn-primary gap-2 ml-auto" data-act="back">${r.solved ? 'Dalej' : 'Wróć do przeglądu'}${I('chevron-right')}</button></div>`;
}
function squareFromEvent(e) {
  const rect = board.getBoundingClientRect();
  const col = Math.floor(((e.clientX - rect.left) / rect.width) * 8), row = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const f = st.flipped ? 7 - col : col, r = st.flipped ? row : 7 - row;
  return 'abcdefgh'[f] + (r + 1);
}
board.addEventListener('click', (e) => {
  const r = st.retry;
  if (!r || r.solved) return;
  const sq = squareFromEvent(e);
  if (!sq) return;
  const c = new Chess(r.m.ply.before);
  const piece = c.get(sq);
  if (piece && piece.color === c.turn()) {
    st.sel = sq;
    clear('hint'); clear('capture-hint');
    for (const mv of c.moves({ square: sq, verbose: true })) addSq(mv.captured ? 'capture-hint' : 'hint', mv.to);
    return;
  }
  if (!st.sel) return;
  const mv = c.moves({ square: st.sel, verbose: true }).find((m) => m.to === sq);
  clear('hint'); clear('capture-hint');
  st.sel = null;
  if (!mv) return;
  const uci = mv.from + mv.to + (mv.promotion || '');
  const best = r.m.best, second = r.m.second;
  const ok = best && uci === best.pv[0];
  const okSecond = !ok && second && uci === second.pv[0] && r.m.Ebest - winProb(scoreCp(second.score)) <= 0.05;
  const ply = { from: mv.from, to: mv.to, piece: mv.piece, captured: mv.captured, promotion: mv.promotion, after: (c.move(mv), c.fen()) };
  if (S.analysisFx) domMove(ply); else rebuild(ply.after);
  r.tries++;
  if (ok || okSecond) {
    r.solved = true;
    r.msg = ok ? `Brawo! ${mv.san} to najlepszy ruch.` : `Dobrze! ${mv.san} też jest bardzo mocne (najlepsze było ${r.m.bestSan}).`;
  } else {
    r.msg = `${mv.san} to nie to. Spróbuj jeszcze raz${r.tries >= 3 ? ' albo pokaż odpowiedź' : ''}.`;
    setTimeout(() => { if (st.retry === r && !r.solved) rebuild(r.m.ply.before); }, 700);
  }
  renderRetry();
});

// ---------------------------------------------------------------- graph
function renderGraph() {
  const svg = $('#graph');
  const W = svg.clientWidth || 600, H = svg.clientHeight || 96;
  const g = st.review.graph, n = g.length - 1 || 1;
  const x = (i) => (i / n) * W, y = (p) => (1 - p) * H;
  const pts = g.map((p, i) => [x(i), y(p)]);
  let d = `M0,${H} L${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2; d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`; }
  d += ` L${W},${H} Z`;
  let dots = '';
  for (const m of st.review.moves) {
    if (!['brilliant', 'great', 'miss', 'mistake', 'blunder'].includes(m.cls)) continue;
    dots += `<circle cx="${x(m.i + 1)}" cy="${y(st.review.graph[m.i + 1])}" r="4.5" fill="${CLASSES[m.cls].color}" stroke="#1f1d1b" stroke-width="2"/>`;
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs><linearGradient id="gW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9d9d9"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="#3a3733" rx="6"/>
    <path d="${d}" fill="url(#gW)"/>
    <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#7b7873" stroke-dasharray="3 4" stroke-width="1"/>
    <line x1="${x(st.cur)}" x2="${x(st.cur)}" y1="0" y2="${H}" stroke="#81b64c" stroke-width="2.5"/>${dots}`;
}
$('#graph').addEventListener('click', (e) => {
  if (!st.review || st.retry) return;
  const rect = e.currentTarget.getBoundingClientRect();
  goTo(Math.round(((e.clientX - rect.left) / rect.width) * st.game.plies.length), { animate: false });
});
window.addEventListener('resize', () => st.review && renderGraph());

// ---------------------------------------------------------------- static panels
function renderStatic() {
  const { game, review } = st;
  const h = game.headers;
  const name = (c) => esc(h[c === 'w' ? 'White' : 'Black'] || (c === 'w' ? 'Białe' : 'Czarne'));
  const sw = review.summary.w, sb = review.summary.b;
  const tile = (c, s) => `<div class="rounded-xl p-3 text-center ${c === 'w' ? 'bg-[#f1f1f1] text-[#262421]' : 'bg-[#161513] text-white border border-white/10'}">
      <div class="text-[11px] font-semibold opacity-60 truncate">${name(c)}</div>
      <div class="text-3xl font-extrabold tabular-nums">${s.accuracy.toFixed(1)}</div>
      <div class="text-[11px] font-semibold opacity-60">celność</div></div>`;
  $('#summary').innerHTML = `
    <div class="flex items-center gap-2 mb-3"><span class="grid place-items-center size-8 rounded-lg bg-primary/15 text-primary">${I('chart-no-axes-column')}</span>
      <h2 class="font-bold">Przegląd partii</h2><span class="ml-auto badge badge-sm bg-base-300 border-0">${esc(game.result)}</span></div>
    <div class="grid grid-cols-2 gap-2">${tile('w', sw)}${tile('b', sb)}</div>
    <div class="flex items-center justify-between mt-3 px-1 text-sm">
      <span class="flex items-center gap-1.5 text-base-content/70">${I('trophy', 'text-warning')}Ranking partii <span class="tooltip" data-tip="Szacunek ze średniej straty centypionów. Metoda chess.com nie jest publiczna.">${I('info', 'size-3.5 opacity-50')}</span></span>
      <span class="flex gap-6 font-extrabold tabular-nums"><span>${sw.rating ?? '—'}</span><span>${sb.rating ?? '—'}</span></span></div>
    <div class="divider my-2"></div>
    <div class="grid grid-cols-[1fr_44px_44px] gap-y-1 text-sm">
      ${CLASS_ORDER.map((c) => `<div class="flex items-center gap-2">${badge(c)}<span>${CLASSES[c].label}</span></div>
        <div class="text-center font-extrabold tabular-nums ${sw.counts[c] ? '' : 'opacity-25'}" style="color:${CLASSES[c].color}">${sw.counts[c]}</div>
        <div class="text-center font-extrabold tabular-nums ${sb.counts[c] ? '' : 'opacity-25'}" style="color:${CLASSES[c].color}">${sb.counts[c]}</div>`).join('')}
    </div>
    <p class="text-[11px] text-base-content/40 mt-3">Głębokość ${S.analysisDepth} · celność i ranking to przybliżenie</p>`;
  $('#opening').innerHTML = review.opening ? `${I('book-open', 'size-3.5')}<b class="text-base-content/80">${esc(review.opening.eco)}</b> ${esc(review.opening.name)}` : `${I('list', 'size-3.5')}Ruchy`;
  let html = '';
  review.moves.forEach((m, i) => {
    if (m.ply.color === 'w' || i === 0) html += `<div class="text-right pr-2 py-1 text-base-content/40 tabular-nums">${Math.floor(i / 2) + 1}.</div>`;
    if (i === 0 && m.ply.color === 'b') html += '<div></div>';
    html += `<div class="mv flex items-center gap-1.5 px-2 py-1 rounded-md cursor-pointer hover:bg-white/5 font-semibold" data-ply="${i + 1}">${badge(m.cls, 'size-4 text-[8px]')}${esc(m.ply.san)}</div>`;
  });
  $('#moveList').innerHTML = html;
}
$('#moveList').addEventListener('click', (e) => {
  const el = e.target.closest('.mv');
  if (el && !st.retry) goTo(+el.dataset.ply, { animate: +el.dataset.ply === st.cur + 1 });
});

function flip() {
  st.flipped = !st.flipped;
  board.classList.toggle('flipped', st.flipped);
  drawCoords();
  render();
}
function nextMoment() {
  const key = ['brilliant', 'great', 'miss', 'mistake', 'blunder'];
  const m = st.review.moves.find((x) => x.i + 1 > st.cur && key.includes(x.cls)) || st.review.moves.find((x) => key.includes(x.cls));
  if (m) goTo(m.i + 1, { animate: m.i + 1 === st.cur + 1 });
}
$('#nav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-nav]');
  if (!b || !st.review) return;
  const a = b.dataset.nav;
  if (st.retry && a !== 'flip') return;
  if (a === 'start') goTo(0, { animate: false });
  if (a === 'prev') goTo(st.cur - 1, { animate: false });
  if (a === 'next') goTo(st.cur + 1);
  if (a === 'end') goTo(st.game.plies.length, { animate: false });
  if (a === 'flip') flip();
  if (a === 'nextMistake') nextMoment();
});
document.addEventListener('keydown', (e) => {
  if (!st.review || st.retry || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowRight') goTo(st.cur + 1);
  else if (e.key === 'ArrowLeft') goTo(st.cur - 1, { animate: false });
  else if (e.key === 'Home') goTo(0, { animate: false });
  else if (e.key === 'End') goTo(st.game.plies.length, { animate: false });
  else if (e.key === 'f' || e.key === 'F') flip();
  else return;
  e.preventDefault();
});

// ---------------------------------------------------------------- analysis run
function progress(text, frac) {
  show($('#progress'), frac !== null);
  $('#progressText').textContent = text;
  const pct = Math.round((frac || 0) * 100);
  $('#progressRing').style.setProperty('--value', pct);
  $('#progressPct').textContent = pct + '%';
}
function showMsg(text) { const el = $('#startMsg'); show(el, !!text); $('span', el).textContent = text || ''; }

async function cacheKey(game, depth) {
  const data = new TextEncoder().encode(game.fens.join('|') + '#' + depth);
  const h = await crypto.subtle.digest('SHA-256', data);
  return 'rv:' + [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const local = {
  get: (k) => new Promise((r) => (hasChrome ? chrome.storage.local.get(k, (v) => r(v[k])) : r(null))),
  set: (o) => new Promise((r) => (hasChrome ? chrome.storage.local.set(o, r) : r()))
};

async function analysePgn(pgn) {
  let game;
  try { game = parseGame(pgn); } catch (e) { showMsg('Nie udało się odczytać PGN: ' + (e.message || e)); return; }
  if (!game.plies.length) { showMsg('Ta partia nie ma żadnych ruchów.'); return; }
  if (!game.finished) { showMsg(`Ta partia jeszcze trwa (wynik „*”). ${FINISHED_ONLY}`); return; }
  showMsg('');
  st.game = game; st.retry = null; st.cur = 0;
  show($('#start'), false); show($('#review'), true); show($('#newBtn'), true);
  board.classList.toggle('flipped', st.flipped);
  drawCoords();
  rebuild(game.fens[0]);

  const depth = Math.max(6, Math.min(24, +S.analysisDepth || 14));
  const key = await cacheKey(game, depth);
  let evals = S.analysisCache ? await local.get(key) : null;
  if (!evals) {
    progress('Uruchamiam silnik…', 0);
    try {
      if (!engine) { engine = Engine.worker(extUrl('engine/stockfish-19-lite-single.js')); await engine.init(); }
      await engine.newGame();
    } catch (e) { progress('', null); showMsg('Nie udało się uruchomić Stockfisha: ' + e); return; }
    evals = [];
    const t0 = performance.now();
    for (let i = 0; i < game.fens.length; i++) {
      const fen = game.fens[i];
      const term = terminalScore(new Chess(fen));
      if (term) evals.push({ lines: [], terminal: term });
      else {
        const r = await engine.analyse(fen, depth);
        evals.push({ lines: r.lines.map((l) => ({ score: l.score, pv: l.pv.slice(0, 12) })) });
      }
      const done = (i + 1) / game.fens.length, el = (performance.now() - t0) / 1000;
      const left = done > 0.05 ? Math.round(el / done - el) : null;
      progress(`Ruch ${Math.ceil((i + 1) / 2)} z ${Math.ceil(game.fens.length / 2)}${left !== null ? ` · ok. ${left} s` : ''}`, done);
    }
    if (S.analysisCache) await local.set({ [key]: evals });
  }
  progress('', null);
  st.evals = evals;
  st.review = reviewGame(game, evals, openings);
  renderStatic();
  render();
}

// ---------------------------------------------------------------- chess.com archive (finished games only)
async function fetchJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (r.status === 404) throw new Error('Nie znaleziono takiego gracza.');
  if (r.status === 403 || r.status === 429) throw new Error(`chess.com chwilowo odrzuciło zapytanie (${r.status}). Spróbuj za minutę albo skopiuj PGN partii (Udostępnij → PGN) i wklej go obok.`);
  if (!r.ok) throw new Error('chess.com API: ' + r.status);
  return r.json();
}
async function loadGames(user, months = 2) {
  const u = encodeURIComponent(user.trim().toLowerCase());
  const a = await fetchJson(`https://api.chess.com/pub/player/${u}/games/archives`);
  const urls = (a.archives || []).slice(-months).reverse();
  const games = [];
  for (const url of urls) games.push(...((await fetchJson(url)).games || []));
  return games.filter((g) => g.rules === 'chess' && g.pgn).sort((x, y) => y.end_time - x.end_time);
}
const DRAWS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
const TC_ICON = { bullet: 'zap', blitz: 'flame', rapid: 'timer', daily: 'sun', classical: 'hourglass' };
function renderGames(games, user) {
  const me = user.toLowerCase();
  $('#games').innerHTML = games.slice(0, 60).map((g, i) => {
    const white = g.white.username.toLowerCase() === me;
    const mine = white ? g.white : g.black, opp = white ? g.black : g.white;
    const res = mine.result === 'win' ? 'win' : DRAWS.includes(mine.result) ? 'draw' : 'loss';
    const date = new Date(g.end_time * 1000).toLocaleString(globalThis.CFXI18N && CFXI18N.lang === 'en' ? 'en-GB' : 'pl-PL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const pill = { win: ['badge-success', 'Wygrana', 'trophy'], loss: ['badge-error', 'Porażka', 'x'], draw: ['!bg-base-300 !text-base-content/75', 'Remis', 'equal'] }[res];
    return `<button data-g="${i}" class="panel panel-hover flex items-center gap-3 p-2.5 text-left w-full cursor-pointer !bg-base-200/60">
      <div class="avatar avatar-placeholder"><div class="w-10 rounded-lg text-white font-bold" style="background:${avatarColor(opp.username)}"><span>${esc(opp.username.slice(0, 1).toUpperCase())}</span></div></div>
      <div class="min-w-0 flex-1"><div class="font-semibold truncate"><span class="inline-block size-2.5 rounded-full mr-1 align-middle ${white ? 'bg-white' : 'bg-black border border-white/30'}"></span>${esc(opp.username)} <span class="text-base-content/45 font-normal">(${esc(opp.rating)})</span></div>
        <div class="flex items-center gap-1.5 text-[11px] text-base-content/50">${I(TC_ICON[g.time_class] || 'clock', 'size-3')}${esc(g.time_class)} · ${date}</div></div>
      <span class="badge badge-sm badge-soft ${pill[0]} gap-1">${I(pill[2], 'size-3')}${pill[1]}</span>
      <span class="btn btn-sm btn-primary btn-square">${I('chart-line')}</span></button>`;
  }).join('') || '<p class="text-base-content/50 text-sm p-4 text-center">Brak zakończonych partii w ostatnich miesiącach.</p>';
  $('#games').onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    const g = games[+b.dataset.g];
    st.flipped = g.black.username.toLowerCase() === me;
    analysePgn(g.pgn);
  };
}
async function onLoadGames(findId) {
  const user = $('#user').value.trim();
  if (!user) { showMsg('Wpisz login z chess.com.'); $('#user').focus(); return; }
  saveSetting({ analysisUser: user });
  $('#loadGames').disabled = true;
  $('#games').innerHTML = Array.from({ length: 4 }, () => '<div class="skeleton h-16 w-full rounded-xl"></div>').join('');
  try {
    const games = await loadGames(user, findId ? 3 : 2);
    renderGames(games, user);
    if (findId) {
      const g = games.find((x) => x.url && x.url.replace(/\/$/, '').endsWith('/' + findId));
      if (g) { st.flipped = g.black.username.toLowerCase() === user.toLowerCase(); await analysePgn(g.pgn); }
      else showMsg(`Nie widzę zakończonej partii #${findId} na koncie ${user}. Jeśli partia jeszcze trwa, analiza będzie dostępna po jej zakończeniu. ${FINISHED_ONLY}`);
    }
  } catch (e) { $('#games').innerHTML = ''; showMsg(String(e.message || e)); }
  $('#loadGames').disabled = false;
}

// ---------------------------------------------------------------- start screen wiring
let pendingId = null;
$('#loadGames').addEventListener('click', () => onLoadGames(pendingId));
$('#user').addEventListener('keydown', (e) => { if (e.key === 'Enter') onLoadGames(pendingId); });
$('#analysePgn').addEventListener('click', () => { st.flipped = false; analysePgn($('#pgn').value); });
$('#pgnFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (f) { $('#pgn').value = await f.text(); st.flipped = false; analysePgn($('#pgn').value); }
});
$('#newBtn').addEventListener('click', () => {
  show($('#review'), false); show($('#start'), true); show($('#newBtn'), false);
  st.review = null; st.retry = null; clear('piece');
});
$('#optBtn').addEventListener('click', () => (hasChrome ? chrome.runtime.openOptionsPage() : null));
window.addEventListener('hashchange', () => location.reload());

(async () => {
  document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = window.CFX.MARK; });
  window.LucideLite.render();
  await loadSettings();
  await window.CFXBoard.apply(board, S);
  openings = await fetch(extUrl('data/openings.json')).then((r) => r.json()).catch(() => ({}));
  $('#user').value = S.analysisUser || '';
  if (location.hash === '#local') {
    const v = await local.get('pendingPgn');
    if (v && v.pgn) { st.flipped = !!v.flipped; history.replaceState(null, '', location.pathname); await analysePgn(v.pgn); }
  }
  const id = (/game=(\d+)/.exec(location.hash) || [])[1];
  if (id) {
    pendingId = id;
    if (S.analysisUser) onLoadGames(id);
    else showMsg(`Wpisz swój login z chess.com i kliknij „Pobierz”, żeby znaleźć partię #${id}.`);
  }
  window.__review = st; // debugging
})();
