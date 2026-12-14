/* Chess Essentials — puzzle trainer. Runs entirely in this extension tab, offline.
 * Puzzles come from the Lichess puzzle database (CC0), bundled in data/puzzles.json.
 * The puzzle rating is a simple Elo kept in chrome.storage.local. Nothing is sent anywhere,
 * and nothing here touches chess.com.
 *
 * Lichess format: FEN is the position before the opponent's move; Moves (UCI) start with that move,
 * then the solution alternates. The solver plays the side to move after the first move.
 */
import { Chess } from './lib/chess.js';

const $ = (s) => document.querySelector(s);
const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
const extUrl = (p) => (hasChrome && chrome.runtime.getURL ? chrome.runtime.getURL(p) : p);
const board = $('#board');
const rand = (a, b) => a + Math.random() * (b - a);

const THEME_OPTS = [['all', 'Wszystkie (wg rankingu)'], ['mateIn1', 'Mat w 1'], ['mateIn2', 'Mat w 2'], ['mateIn3', 'Mat w 3'], ['mate', 'Każdy mat'],
  ['fork', 'Widełki'], ['pin', 'Związanie'], ['skewer', 'Rożen'], ['discoveredAttack', 'Odsłonięty atak'], ['doubleCheck', 'Podwójny szach'],
  ['sacrifice', 'Poświęcenie'], ['deflection', 'Odciągnięcie'], ['attraction', 'Przyciągnięcie'], ['hangingPiece', 'Wisząca figura'],
  ['trappedPiece', 'Złapana figura'], ['backRankMate', 'Mat na ostatniej linii'], ['smotheredMate', 'Mat stłoczony'], ['promotion', 'Promocja'],
  ['quietMove', 'Cichy ruch'], ['defensiveMove', 'Obrona'], ['zugzwang', 'Zugzwang'], ['opening', 'Debiut'], ['middlegame', 'Gra środkowa'],
  ['endgame', 'Końcówki'], ['short', 'Krótkie'], ['long', 'Długie']];
const THEME_NAME = Object.fromEntries(THEME_OPTS);

let S = { ...window.CFX.DEFAULTS };
let DB = null; // { themes: [...], list: [{ id, fen, moves, rating, th: Set<string> }] }
const STATS0 = { rating: 1200, games: 0, solved: 0, failed: 0, streak: 0, best: 0, history: [], recent: [], theme: 'all' };
let stats = { ...STATS0 };
const st = { p: null, chess: null, moves: [], step: 0, orient: 'w', state: 'idle', failed: false, rated: false, sel: null, busy: false, lastDelta: 0 };

// ---------------------------------------------------------------- storage
const loadSettings = () => new Promise((res) => (hasChrome ? chrome.storage.sync.get(window.CFX.DEFAULTS, (v) => { S = { ...S, ...v }; res(); }) : res()));
const loadStats = () => new Promise((res) => (hasChrome ? chrome.storage.local.get({ puzzleStats: null }, (v) => { stats = { ...STATS0, ...(v.puzzleStats || {}) }; res(); }) : res()));
const saveStats = () => { if (hasChrome) chrome.storage.local.set({ puzzleStats: stats }); };
if (hasChrome) chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'sync') return;
  for (const k in ch) S[k] = ch[k].newValue === undefined ? window.CFX.DEFAULTS[k] : ch[k].newValue;
  if (Object.keys(ch).some((k) => k.startsWith('view'))) window.CFXBoard.apply(board, S);
});

// ---------------------------------------------------------------- board
const sqId = (sq) => `${sq.charCodeAt(0) - 96}${sq[1]}`;
const elAt = (sq) => board.querySelector(`.piece.square-${sqId(sq)}:not(.dragging)`) || board.querySelector(`.piece.square-${sqId(sq)}`);
const clear = (cls) => board.querySelectorAll('.' + cls).forEach((e) => e.remove());
function addSq(cls, sq) {
  const d = document.createElement('div');
  d.className = `${cls} square-${sqId(sq)}`;
  board.insertBefore(d, cls.startsWith('highlight') || cls.startsWith('mark') ? board.firstChild : board.querySelector('svg.coordinates'));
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
/** a move on the DOM, the way chess.com does it, so the extension's capture and trail effects play */
function domMove(mv) {
  const mover = elAt(mv.from);
  if (!S.puzzleFx || !mover) return rebuild(st.chess.fen());
  if (mv.captured) {
    const capSq = mv.flags.includes('e') ? mv.to[0] + mv.from[1] : mv.to;
    const v = board.querySelector(`.piece.square-${sqId(capSq)}`);
    if (v && v !== mover) v.remove();
  }
  mover.className = mover.className.replace(/square-\d\d/, `square-${sqId(mv.to)}`);
  if (mv.flags.includes('k') || mv.flags.includes('q')) {
    const rank = mv.from[1], short = mv.flags.includes('k');
    const rook = elAt((short ? 'h' : 'a') + rank);
    if (rook) rook.className = rook.className.replace(/square-\d\d/, `square-${sqId((short ? 'f' : 'd') + rank)}`);
  }
  if (mv.promotion) mover.className = mover.className.replace(/\b([wb])p\b/, `$1${mv.promotion}`);
}
function lastMove(mv) {
  clear('highlight');
  for (const sq of [mv.from, mv.to]) { const h = addSq('highlight', sq); h.style.background = 'rgba(255,255,51,.42)'; }
}
function drawCoords() {
  const svg = board.querySelector('svg.coordinates'), fl = st.orient === 'b';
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
  const fl = st.orient === 'b', f = fl ? 7 - col : col, rk = fl ? row : 7 - row;
  return 'abcdefgh'[f] + (rk + 1);
}

// ---------------------------------------------------------------- sound
let actx = null;
function beep(good) {
  if (!S.puzzleSound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime, g = actx.createGain(); g.connect(actx.destination);
    const notes = good ? [[784, 0], [1047, 0.09]] : [[220, 0], [180, 0.1]];
    for (const [hz, at] of notes) {
      const o = actx.createOscillator(); o.type = good ? 'sine' : 'square'; o.frequency.value = hz;
      const og = actx.createGain(); og.gain.setValueAtTime(0.0001, t + at); og.gain.exponentialRampToValueAtTime(good ? 0.25 : 0.08, t + at + 0.01);
      og.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.22); o.connect(og); og.connect(g); o.start(t + at); o.stop(t + at + 0.25);
    }
  } catch (_) {}
}

// ---------------------------------------------------------------- data and choice
async function loadDb() {
  const raw = await fetch(extUrl('data/puzzles.json')).then((r) => r.json());
  DB = { themes: raw.themes, list: raw.p.map((s) => {
    const [id, fen, moves, rating, th] = s.split('|');
    return { id, fen, moves: moves.split(' '), rating: +rating, th: new Set(th ? th.split(',').map((i) => raw.themes[+i]) : []) };
  }) };
}
function pick() {
  const theme = stats.theme || 'all';
  const pool = theme === 'all' ? DB.list : DB.list.filter((p) => p.th.has(theme));
  const recent = new Set(stats.recent);
  const target = stats.rating + rand(-80, 120);
  // widen the window until there are enough fresh puzzles around the target rating
  for (let w = 75; w < 4000; w *= 1.6) {
    const c = pool.filter((p) => Math.abs(p.rating - target) <= w && !recent.has(p.id));
    if (c.length >= 12 || w * 1.6 >= 4000) return c.length ? c[(Math.random() * c.length) | 0] : pool[(Math.random() * pool.length) | 0];
  }
  return pool[0];
}

// ---------------------------------------------------------------- flow
function uciMove(chess, uci) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
}
function start(p) {
  Object.assign(st, { p, chess: new Chess(p.fen), moves: p.moves, step: 0, state: 'intro', failed: false, rated: false, sel: null, busy: true, lastDelta: 0 });
  st.orient = st.chess.turn() === 'w' ? 'b' : 'w'; // the solver plays after the opponent's first move
  board.classList.toggle('flipped', st.orient === 'b');
  drawCoords(); clear('highlight'); clear('mark'); clear('hint'); clear('capture-hint');
  rebuild(p.fen);
  stats.recent = [p.id, ...stats.recent.filter((x) => x !== p.id)].slice(0, 400); saveStats();
  $('#lichess').href = `https://lichess.org/training/${p.id}`;
  ui();
  setTimeout(() => { if (st.p !== p) return; opponent(); st.state = 'play'; st.busy = false; ui(); }, 650);
}
function opponent() {
  const mv = uciMove(st.chess, st.moves[st.step]);
  if (!mv) return;
  domMove(mv); lastMove(mv); st.step++;
}
function tryMove(from, to) {
  if (st.state !== 'play' || st.busy) return false;
  const exp = st.moves[st.step];
  const legal = st.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
  if (!legal.length) return false;
  const promo = legal.some((m) => m.promotion) ? (exp && exp.slice(0, 4) === from + to && exp[4]) || 'q' : undefined;
  const mv = st.chess.move({ from, to, promotion: promo });
  const uci = from + to + (promo || '');
  clear('mark');
  // the expected move, or any move that mates (Lichess accepts every mate)
  if (uci === exp || st.chess.isCheckmate()) {
    domMove(mv); lastMove(mv); addSq('mark good', to); st.step++;
    if (st.step >= st.moves.length || st.chess.isCheckmate()) { finish(true); return true; }
    beep(true); msg('Dobrze! Graj dalej.', 'good');
    st.busy = true;
    setTimeout(() => { if (st.state !== 'play') return; opponent(); st.busy = false; ui(); }, 450);
  } else {
    domMove(mv); addSq('mark bad', to); beep(false);
    st.chess.undo();
    if (!st.failed) { st.failed = true; rate(false); }
    msg('To nie ten ruch. Spróbuj jeszcze raz.', 'bad');
    st.busy = true;
    setTimeout(() => { rebuild(st.chess.fen()); clear('mark'); st.busy = false; ui(); }, 650);
  }
  ui();
  return true;
}
function rate(won) {
  if (st.rated) return;
  st.rated = true;
  const exp = 1 / (1 + 10 ** ((st.p.rating - stats.rating) / 400));
  const k = stats.games < 15 ? 48 : stats.games < 50 ? 32 : 20;
  st.lastDelta = Math.round(k * ((won ? 1 : 0) - exp)) || (won ? 1 : -1);
  stats.rating = Math.max(100, stats.rating + st.lastDelta);
  stats.games++;
  if (won) { stats.solved++; stats.streak++; stats.best = Math.max(stats.best, stats.streak); } else { stats.failed++; stats.streak = 0; }
  stats.history = [...stats.history, won ? 1 : 0].slice(-30);
  saveStats();
}
function finish(won) {
  st.state = 'done'; st.busy = false;
  if (!st.failed) rate(won);
  if (won && !st.failed) { beep(true); msg('Brawo, rozwiązane!', 'good'); }
  else msg(won ? 'Rozwiązane, ale z błędem.' : 'Oto rozwiązanie.', won ? 'good' : 'info');
  ui();
  if (won && !st.failed && S.puzzleAutoNext) setTimeout(() => { if (st.state === 'done') next(); }, 1100);
}
function showSolution() {
  if (st.state !== 'play' || st.busy) return;
  if (!st.failed) { st.failed = true; rate(false); }
  st.state = 'solution'; st.busy = true; ui();
  const stepOnce = () => {
    if (st.step >= st.moves.length) { finish(false); return; }
    const mv = uciMove(st.chess, st.moves[st.step]);
    if (!mv) { finish(false); return; }
    domMove(mv); lastMove(mv); st.step++;
    setTimeout(stepOnce, 750);
  };
  stepOnce();
}
function hint() {
  if (st.state !== 'play' || st.busy) return;
  if (!st.failed) { st.failed = true; rate(false); }
  clear('mark'); addSq('mark tip', st.moves[st.step].slice(0, 2));
  msg('Ruszasz tą figurą.', 'info'); ui();
}
function next() { start(pick()); }

// ---------------------------------------------------------------- input: click or drag (with the "dragging" class, like chess.com)
let drag = null;
function select(sq) {
  st.sel = sq; clear('hint'); clear('capture-hint');
  for (const m of st.chess.moves({ square: sq, verbose: true })) addSq(m.captured ? 'capture-hint' : 'hint', m.to);
}
function unselect() { st.sel = null; clear('hint'); clear('capture-hint'); }
board.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || st.state !== 'play' || st.busy) return;
  const sq = squareAt(e.clientX, e.clientY);
  if (!sq) return;
  if (st.sel && st.sel !== sq && tryMove(st.sel, sq)) { unselect(); return; }
  const p = st.chess.get(sq);
  if (!p || p.color !== st.chess.turn()) { unselect(); return; }
  select(sq);
  const el = elAt(sq);
  if (!el) return;
  const r = board.getBoundingClientRect(), s = r.width / 8, fl = st.orient === 'b';
  const f = sq.charCodeAt(0) - 97, rk = +sq[1] - 1;
  drag = { sq, el, ox: r.left + ((fl ? 7 - f : f) + 0.5) * s, oy: r.top + ((fl ? rk : 7 - rk) + 0.5) * s };
  board.setPointerCapture(e.pointerId);
  el.classList.add('dragging');
  el.style.transform = `translate(${e.clientX - drag.ox}px, ${e.clientY - drag.oy}px)`;
});
board.addEventListener('pointermove', (e) => {
  if (drag) drag.el.style.transform = `translate(${e.clientX - drag.ox}px, ${e.clientY - drag.oy}px)`;
});
board.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  d.el.style.transform = '';
  const sq = squareAt(e.clientX, e.clientY);
  d.el.classList.remove('dragging');
  if (sq && sq !== d.sq && tryMove(d.sq, sq)) unselect();
});

// ---------------------------------------------------------------- ui
function msg(text, kind) {
  const m = $('#msg');
  m.textContent = text;
  m.className = 'mt-3 rounded-lg px-3 py-2 text-sm font-semibold pop ' +
    (kind === 'good' ? 'bg-success/15 text-success' : kind === 'bad' ? 'bg-error/15 text-error' : 'bg-base-300 text-base-content/80');
}
function ui() {
  $('#rating').textContent = stats.rating;
  const d = $('#delta');
  d.textContent = st.rated && st.lastDelta ? (st.lastDelta > 0 ? '+' : '') + st.lastDelta : '';
  d.className = 'text-sm font-bold ' + (st.lastDelta > 0 ? 'text-success' : 'text-error');
  $('#streak').textContent = stats.streak;
  $('#nSolved').textContent = stats.solved; $('#nFailed').textContent = stats.failed; $('#nBest').textContent = stats.best;
  $('#history').innerHTML = stats.history.map((x) => `<span class="dot ${x ? 'bg-success' : 'bg-error'}"></span>`).join('');
  if (!st.p) return;
  const white = st.orient === 'w', done = st.state === 'done';
  $('#turnDot').style.background = white ? '#f1f1f1' : '#1f1d1b';
  $('#title').textContent = done ? (st.failed ? 'Koniec zadania' : 'Rozwiązane!') : st.state === 'intro' ? 'Przeciwnik się rusza…' : white ? 'Ruch białych' : 'Ruch czarnych';
  const themes = [...st.p.th].map((t) => THEME_NAME[t]).filter(Boolean);
  $('#sub').textContent = done ? themes.join(' · ') : 'Znajdź najlepszy ruch.';
  $('#pRating').textContent = done || st.failed ? st.p.rating : '?';
  if (st.state === 'intro' || (st.state === 'play' && !st.failed)) { $('#msg').classList.add('hidden'); }
  $('#hintBtn').disabled = $('#solBtn').disabled = st.state !== 'play' || st.busy;
  $('#retryBtn').classList.toggle('hidden', !(done && st.failed));
}

$('#hintBtn').addEventListener('click', hint);
$('#solBtn').addEventListener('click', showSolution);
$('#nextBtn').addEventListener('click', next);
$('#retryBtn').addEventListener('click', () => { const p = st.p; start(p); st.failed = true; st.rated = true; });
$('#theme').addEventListener('change', (e) => { stats.theme = e.target.value; saveStats(); history.replaceState(null, '', location.pathname); next(); });
$('#resetBtn').addEventListener('click', () => {
  const q = window.CFXI18N ? CFXI18N.t('Wyzerować ranking i statystyki zadań?') : 'Wyzerować ranking i statystyki zadań?';
  if (!confirm(q)) return;
  stats = { ...STATS0, theme: stats.theme }; saveStats(); st.lastDelta = 0; st.rated = false; ui();
});
$('#optBtn').addEventListener('click', () => (hasChrome ? chrome.runtime.openOptionsPage() : null));
document.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === 'n' || e.key === 'N' || (e.key === 'ArrowRight' && st.state === 'done')) next();
  else if (e.key === 'h' || e.key === 'H') hint();
});

(async () => {
  document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = window.CFX.MARK; });
  window.LucideLite.render();
  await Promise.all([loadSettings(), loadStats()]);
  await window.CFXBoard.apply(board, S);
  $('#theme').innerHTML = THEME_OPTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  const want = (/theme=(\w+)/.exec(location.hash) || [])[1];
  if (want && THEME_NAME[want]) { stats.theme = want; saveStats(); }
  $('#theme').value = THEME_NAME[stats.theme] ? stats.theme : 'all';
  ui();
  await loadDb();
  next();
  window.__puzzles = { st, stats, get db() { return DB; }, tryMove, next }; // tests and debugging
})();
