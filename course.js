/* Chess Essentials — the free chess course. Runs entirely in this extension tab, offline.
 * Lessons live in course-data.js; progress is kept in chrome.storage.local.courseProgress.
 */
import { Chess } from './lib/chess.js';
import { Engine } from './engine.js';
import { LBoard, BOARD_CSS } from './lboard.js';
import { scoreCp, winProb } from './review.js';
import { COURSE, LESSONS } from './course-data.js';

const $ = (s) => document.querySelector(s);
const I = (n, c = '') => window.LucideLite.svg(n, c);
const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
const extUrl = (p) => (hasChrome && chrome.runtime.getURL ? chrome.runtime.getURL(p) : p);
const T = (s) => (window.CFXI18N ? CFXI18N.t(s) : s);
const tx = (pl, en) => (window.CFXI18N && CFXI18N.lang === 'en' ? en : pl);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = (o) => (o ? o[(window.CFXI18N && CFXI18N.lang === 'en') ? 'en' : 'pl'] || o.pl : '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
document.head.insertAdjacentHTML('beforeend', `<style>${BOARD_CSS}</style>`);

let S = { ...window.CFX.DEFAULTS };
let progress = { done: {}, last: null };
let engine = null, puzzleDb = null;
const st = { lesson: null, step: 0, sub: null, pos: null, you: 'w', gen: 0, busy: false, solved: false, tries: 0 };

const board = new LBoard($('#board'), {
  chess: () => st.pos || new Chess(),
  canMove: (c) => !!st.sub && st.sub.input && !st.busy && !st.solved && c === st.you,
  onMove: (f, t, p) => st.sub && st.sub.onMove(f, t, p),
  autoPromote: (f, t) => (st.sub && st.sub.promo ? st.sub.promo(f, t) : null),
  fx: () => S.puzzleFx !== false
});

// ---------------------------------------------------------------- storage
const local = {
  get: (k, d) => new Promise((r) => (hasChrome ? chrome.storage.local.get({ [k]: d }, (v) => r(v[k])) : r(d))),
  set: (o) => new Promise((r) => (hasChrome ? chrome.storage.local.set(o, r) : r()))
};
const saveProgress = () => local.set({ courseProgress: progress });

// ---------------------------------------------------------------- a single piece on an empty board (stars / capture)
const DIRS = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] };
DIRS.q = [...DIRS.r, ...DIRS.b]; DIRS.k = DIRS.q;
const sq = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? 'abcdefgh'[f] + (r + 1) : null);
class Mini {
  constructor(type, from, targets = {}) { this.type = type; this.at = from; this.targets = { ...targets }; }
  turn() { return 'w'; }
  get(s) { return s === this.at ? { type: this.type, color: 'w' } : this.targets[s] ? { type: this.targets[s], color: 'b' } : null; }
  pieces() { return [{ square: this.at, color: 'w', type: this.type }, ...Object.entries(this.targets).map(([s, t]) => ({ square: s, color: 'b', type: t }))]; }
  dests() {
    const f = this.at.charCodeAt(0) - 97, r = +this.at[1] - 1, out = [];
    if (this.type === 'p') {
      const one = sq(f, r + 1);
      if (one && !this.targets[one]) { out.push(one); const two = sq(f, r + 2); if (r === 1 && two && !this.targets[two]) out.push(two); }
      for (const df of [-1, 1]) { const c = sq(f + df, r + 1); if (c && this.targets[c]) out.push(c); }
      return out;
    }
    const slide = 'rbq'.includes(this.type);
    for (const [df, dr] of DIRS[this.type]) {
      for (let k = 1; k < 8; k++) {
        const s = sq(f + df * k, r + dr * k);
        if (!s) break;
        out.push(s);
        if (this.targets[s] || !slide) break;
      }
    }
    return out;
  }
  moves({ square }) {
    if (square !== this.at) return [];
    return this.dests().map((to) => ({ from: this.at, to, color: 'w', piece: this.type, captured: this.targets[to], flags: this.targets[to] ? 'c' : 'n',
      promotion: this.type === 'p' && to[1] === '8' ? 'q' : undefined }));
  }
  move(to) {
    const mv = this.moves({ square: this.at }).find((m) => m.to === to);
    if (!mv) return null;
    delete this.targets[to];
    this.at = to;
    if (mv.promotion) this.type = 'q';
    return mv;
  }
}

// ---------------------------------------------------------------- engine (for "play it out" steps)
async function getEngine() {
  if (!engine) { engine = Engine.worker(extUrl('engine/stockfish-19-lite-single.js')); engine.multiPv = 1; await engine.init(); }
  return engine;
}
async function loadPuzzles() {
  if (puzzleDb) return puzzleDb;
  const raw = await fetch(extUrl('data/puzzles.json')).then((r) => r.json());
  puzzleDb = raw.p.map((s) => {
    const [id, fen, moves, rating, th] = s.split('|');
    return { id, fen, moves: moves.split(' '), rating: +rating, th: new Set(th ? th.split(',').map((i) => raw.themes[+i]) : []) };
  });
  return puzzleDb;
}
const uciOf = (m) => m.from + m.to + (m.promotion || '');
function sanLineToUci(fen, line) {
  const c = new Chess(fen);
  return line.map((san) => uciOf(c.move(san)));
}

// ---------------------------------------------------------------- lesson flow
function openLesson(id, stepIdx = 0) {
  const l = LESSONS.find((x) => x.id === id) || LESSONS[0];
  st.lesson = l; st.step = stepIdx; st.gen++;
  progress.last = l.id; saveProgress();
  const ch = COURSE.find((c) => c.id === l.chapter);
  $('#lChapter').textContent = L(ch.title);
  $('#lTitle').textContent = L(l.title);
  $('#lIcon').innerHTML = I(ch.icon, 'size-5');
  history.replaceState(null, '', '#lesson=' + l.id);
  toc();
  runStep();
}
function runStep() {
  const l = st.lesson, s = l.steps[st.step];
  st.gen++; st.solved = false; st.busy = false; st.tries = 0; st.sub = null;
  board.arrows([]); board.marks([]); board.stars([]); board.lastMove(null); board.unselect();
  msg(null);
  $('#text').innerHTML = fmt(L(s.text));
  $('#dots').innerHTML = l.steps.map((_, i) => `<i class="${i < st.step ? 'done' : i === st.step ? 'cur' : ''}"></i>`).join('');
  buttons({ next: false, hint: false, retry: false });
  KINDS[s.t](s);
}
const fmt = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
function stepDone(text) {
  st.solved = true; st.sub = null;
  if (text) { msg(text, 'good'); beep(true); }
  const last = st.step >= st.lesson.steps.length - 1;
  if (last) {
    progress.done[st.lesson.id] = true; saveProgress(); toc();
    msg(T('Lekcja ukończona!'), 'good');
  }
  buttons({ next: true, nextLabel: last ? (nextLesson() ? 'Następna lekcja' : 'Koniec kursu') : 'Dalej' });
}
function nextLesson() {
  const i = LESSONS.findIndex((x) => x.id === st.lesson.id);
  return LESSONS[i + 1] || null;
}
function next() {
  if (st.step < st.lesson.steps.length - 1) { st.step++; runStep(); return; }
  const n = nextLesson();
  if (n) openLesson(n.id);
}

// ---------------------------------------------------------------- step kinds
const KINDS = {
  info(s) {
    st.pos = new Chess(s.fen); st.you = st.pos.turn();
    board.setOrientation(s.flip ? 'b' : 'w');
    board.render(s.fen);
    board.arrows(s.arrows || []); board.marks(s.marks || []);
    if (st.step >= st.lesson.steps.length - 1) stepDone(); else { st.solved = true; buttons({ next: true }); }
  },
  stars(s) { miniStep(s, false); },
  capture(s) { miniStep(s, true); },
  move(s, onDone) { lineStep(s, onDone); },
  choose(s) {
    st.pos = new Chess(s.fen); st.you = st.pos.turn();
    board.setOrientation(st.you); board.render(s.fen);
    const ok = new Set(s.accept.map((san) => uciOf(new Chess(s.fen).move(san))));
    st.sub = {
      input: true,
      onMove(f, t, p) {
        const mv = st.pos.move({ from: f, to: t, promotion: p });
        if (!mv) return false;
        board.play(mv, st.pos.fen()); board.lastMove(mv);
        if (ok.has(uciOf(mv))) { board.marks([[mv.to, 'good']]); stepDone(T('Dobrze!')); return true; }
        board.marks([[mv.to, 'bad']]); beep(false);
        msg(L(s.why) || T('Spróbuj innego ruchu.'), 'bad');
        st.busy = true;
        const gen = st.gen;
        setTimeout(() => { if (gen !== st.gen) return; st.pos.undo(); board.render(st.pos.fen()); board.lastMove(null); board.marks([]); st.busy = false; }, 900);
        return true;
      }
    };
  },
  play(s) { playStep(s); },
  puzzles(s) { puzzleStep(s); }
};

function miniStep(s, capture) {
  const m = new Mini(s.piece.toLowerCase(), s.from, capture ? s.targets : {});
  let stars = capture ? [] : [...s.stars];
  st.pos = m; st.you = 'w';
  board.setOrientation('w');
  board.renderPieces(m.pieces()); board.stars(stars);
  let moves = 0;
  st.sub = {
    input: true,
    promo: () => 'q',
    onMove(f, t) {
      const mv = m.move(t);
      if (!mv) return false;
      moves++;
      if (S.puzzleFx === false || mv.promotion) board.renderPieces(m.pieces()); else board.play(mv, null);
      board.lastMove(mv);
      stars = stars.filter((x) => x !== t); board.stars(stars);
      const left = capture ? Object.keys(m.targets).length : stars.length;
      if (!left) stepDone(tx(`Brawo! Ruchy: ${moves}.`, `Well done! Moves: ${moves}.`));
      return true;
    }
  };
  buttons({ retry: true });
}

/** play a fixed line; the computer answers. onDone(true) is used by puzzle steps */
function lineStep(s, onDone) {
  st.pos = new Chess(s.fen);
  const line = s.uci || sanLineToUci(s.fen, s.line);
  st.you = s.you || (s.uci ? (st.pos.turn() === 'w' ? 'b' : 'w') : st.pos.turn());
  board.setOrientation(st.you); board.render(s.fen);
  let i = 0;
  const gen = st.gen;
  const auto = async () => {
    while (i < line.length && st.pos.turn() !== st.you) {
      st.busy = true;
      await wait(i === 0 ? 600 : 450);
      if (gen !== st.gen) return;
      const u = line[i++];
      const mv = st.pos.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      board.play(mv, st.pos.fen()); board.lastMove(mv); board.check();
      st.busy = false;
    }
  };
  const finish = () => (onDone ? onDone(true) : stepDone(T('Dobrze!')));
  st.sub = {
    input: true,
    promo: (f, t) => (line[i] && line[i].slice(0, 4) === f + t ? line[i][4] : null),
    async onMove(f, t, p) {
      const exp = line[i];
      const mv = st.pos.move({ from: f, to: t, promotion: p });
      if (!mv) return false;
      board.play(mv, st.pos.fen()); board.lastMove(mv); board.check();
      if (uciOf(mv) === exp || (s.mate && st.pos.isCheckmate())) {
        board.marks([[mv.to, 'good']]); i++; st.tries = 0;
        if (i >= line.length || st.pos.isCheckmate()) { finish(); return true; }
        msg(T('Dobrze! Graj dalej.'), 'good');
        await auto();
        if (gen === st.gen && i >= line.length) finish();
        return true;
      }
      board.marks([[mv.to, 'bad']]); beep(false); st.tries++;
      msg(T(st.tries >= 2 ? 'To nie ten ruch. Zobacz podpowiedź.' : 'To nie ten ruch. Spróbuj jeszcze raz.'), 'bad');
      buttons({ hint: true, retry: !!onDone });
      st.busy = true;
      setTimeout(() => { if (gen !== st.gen) return; st.pos.undo(); board.render(st.pos.fen()); board.marks([]); board.check(); st.busy = false; }, 700);
      return true;
    },
    hint() { const u = line[i]; if (u) { board.marks([[u.slice(0, 2), 'tip']]); if (st.tries >= 2) board.arrows([[u.slice(0, 2), u.slice(2, 4), 'rgba(129,182,76,.9)']]); st.tries++; } },
    get line() { return line; }, get i() { return i; }
  };
  buttons({ hint: true });
  auto();
}

function playStep(s) {
  st.pos = new Chess(s.fen); st.you = st.pos.turn();
  board.setOrientation(st.you); board.render(s.fen);
  const gen = st.gen;
  let used = 0;
  const startPieces = count(st.pos, st.you);
  let pieces = startPieces;
  msg(tx(`Masz ${s.max} ruchów.`, `You have ${s.max} moves.`), 'info');
  const fail = (why) => { st.sub.input = false; beep(false); msg(T(why), 'bad'); buttons({ retry: true }); };
  st.sub = {
    input: true,
    async onMove(f, t, p) {
      const mv = st.pos.move({ from: f, to: t, promotion: p });
      if (!mv) return false;
      used++;
      board.play(mv, st.pos.fen()); board.lastMove(mv); board.check(); board.marks([]);
      if (st.pos.isCheckmate()) { stepDone(tx(`Mat! Udało się w ${used} ruchach.`, `Checkmate! Done in ${used} moves.`)); return true; }
      if (st.pos.isStalemate()) return fail('Pat! To remis. Spróbuj jeszcze raz i zostaw królowi wolne pole.'), true;
      if (st.pos.isDraw()) return fail('Remis. Spróbuj jeszcze raz.'), true;
      st.busy = true;
      const e = await getEngine();
      if (s.goal === 'promote' && mv.promotion) {
        const r = await e.analyse(st.pos.fen(), 12);
        if (gen !== st.gen) return true;
        st.busy = false;
        const youWin = 1 - winProb(scoreCp(r.lines[0] && r.lines[0].score));
        if (youWin >= 0.85) { stepDone(T('Hetman! Udało się.')); return true; }
        return fail('Pion doszedł, ale przewaga przepadła. Spróbuj jeszcze raz.'), true;
      }
      if (s.goal === 'mate' && count(st.pos, st.you) < startPieces) return (st.busy = false), fail('Straciłeś figurę i mata już nie będzie. Spróbuj jeszcze raz.'), true;
      if (used >= s.max) return (st.busy = false), fail(tx(`Koniec ruchów (${s.max}). Spróbuj jeszcze raz.`, `Out of moves (${s.max}). Try again.`)), true;
      msg(tx(`Zostało ruchów: ${s.max - used}.`, `Moves left: ${s.max - used}.`), 'info');
      const r = await e.analyse(st.pos.fen(), 10);
      await wait(250);
      if (gen !== st.gen) return true;
      const u = r.lines[0].pv[0];
      const reply = st.pos.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      board.play(reply, st.pos.fen()); board.lastMove(reply); board.check();
      st.busy = false;
      if (s.goal === 'promote' && count(st.pos, st.you) < pieces) {
        // a trade is fine while the position stays won (e.g. rooks off into a won pawn ending)
        pieces = count(st.pos, st.you);
        st.busy = true;
        const r2 = await e.analyse(st.pos.fen(), 12);
        st.busy = false;
        if (gen !== st.gen) return true;
        if (winProb(scoreCp(r2.lines[0] && r2.lines[0].score)) < 0.8) return fail('Przeciwnik zbił Twojego piona albo figurę. Spróbuj jeszcze raz.'), true;
      }
      if (st.pos.isDraw()) return fail('Remis. Spróbuj jeszcze raz.'), true;
      return true;
    }
  };
  buttons({ retry: true });
  getEngine();
}
const count = (c, color) => c.board().flat().filter((p) => p && p.color === color).length;

async function puzzleStep(s) {
  const gen = st.gen;
  msg(T('Ładuję zadania…'), 'info');
  const db = await loadPuzzles();
  if (gen !== st.gen) return;
  const pool = db.filter((p) => p.th.has(s.theme) && p.rating <= s.max);
  const picked = [];
  while (picked.length < s.n && pool.length) picked.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
  let k = 0;
  const one = () => {
    const p = picked[k];
    msg(tx(`Zadanie ${k + 1} z ${picked.length}`, `Puzzle ${k + 1} of ${picked.length}`), 'info');
    st.gen++;
    lineStep({ fen: p.fen, uci: p.moves, mate: true }, () => {
      beep(true);
      k++;
      if (k >= picked.length) { stepDone(T('Wszystkie zadania rozwiązane!')); return; }
      msg(T('Dobrze! Następne zadanie…'), 'good');
      const g = st.gen;
      setTimeout(() => { if (g === st.gen) one(); }, 900);
    });
    st.puzzle = p;
  };
  st.sub = { input: false };
  one();
}

// ---------------------------------------------------------------- ui
function msg(text, kind) {
  const m = $('#msg');
  if (!text) { m.classList.add('hidden'); return; }
  m.textContent = text;
  m.className = 'mt-3 rounded-lg px-3 py-2 text-sm font-semibold pop ' +
    (kind === 'good' ? 'bg-success/15 text-success' : kind === 'bad' ? 'bg-error/15 text-error' : 'bg-base-300 text-base-content/80');
}
function buttons({ next = false, nextLabel = 'Dalej', hint, retry }) {
  if (next !== undefined) { $('#nextBtn').classList.toggle('hidden', !next); $('#nextBtn span').textContent = T(nextLabel); }
  if (hint !== undefined) $('#hintBtn').classList.toggle('hidden', !hint);
  if (retry !== undefined) $('#retryBtn').classList.toggle('hidden', !retry);
}
function toc() {
  const total = LESSONS.length, done = LESSONS.filter((l) => progress.done[l.id]).length;
  $('#pct').textContent = Math.round((done / total) * 100) + '%';
  $('#pctBar').style.width = (done / total) * 100 + '%';
  $('#toc').innerHTML = COURSE.map((c) => `<div class="ch-title">${I(c.icon)}<span data-noi18n>${esc(L(c.title))}</span></div>` +
    c.lessons.map((l) => `<button data-l="${l.id}" class="ls${progress.done[l.id] ? ' done' : ''}${st.lesson && st.lesson.id === l.id ? ' on' : ''}">
      <span class="st">${progress.done[l.id] ? I('check') : ''}</span><span data-noi18n>${esc(L(l.title))}</span></button>`).join('')).join('');
  $('#lessonSel').innerHTML = COURSE.map((c) => `<optgroup label="${esc(L(c.title))}">${c.lessons.map((l) =>
    `<option value="${l.id}">${progress.done[l.id] ? '✓ ' : ''}${esc(L(l.title))}</option>`).join('')}</optgroup>`).join('');
  if (st.lesson) $('#lessonSel').value = st.lesson.id;
}
let actx = null;
function beep(good) {
  if (S.puzzleSound === false) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    for (const [hz, at] of good ? [[784, 0], [1047, 0.09]] : [[220, 0], [180, 0.1]]) {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = good ? 'sine' : 'square'; o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(good ? 0.2 : 0.06, t + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.2);
      o.connect(g); g.connect(actx.destination); o.start(t + at); o.stop(t + at + 0.22);
    }
  } catch (_) {}
}

$('#toc').addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b) openLesson(b.dataset.l); });
$('#lessonSel').addEventListener('change', (e) => openLesson(e.target.value));
$('#nextBtn').addEventListener('click', () => next());
$('#retryBtn').addEventListener('click', () => runStep());
$('#hintBtn').addEventListener('click', () => { if (st.sub && st.sub.hint) st.sub.hint(); });
$('#optBtn').addEventListener('click', () => (hasChrome ? chrome.runtime.openOptionsPage() : null));
window.addEventListener('hashchange', () => { const id = (/lesson=([\w-]+)/.exec(location.hash) || [])[1]; if (id && (!st.lesson || id !== st.lesson.id)) openLesson(id); });
document.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if ((e.key === 'Enter' || e.key === 'ArrowRight') && !$('#nextBtn').classList.contains('hidden')) $('#nextBtn').click();
});

(async () => {
  document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = window.CFX.MARK; });
  window.LucideLite.render();
  if (window.CFXI18N && CFXI18N.ready) await CFXI18N.ready;
  if (hasChrome) S = await new Promise((r) => chrome.storage.sync.get(window.CFX.DEFAULTS, (v) => r({ ...S, ...v })));
  await window.CFXBoard.apply($('#board'), S);
  progress = { done: {}, last: null, ...(await local.get('courseProgress', {})) };
  const id = (/lesson=([\w-]+)/.exec(location.hash) || [])[1];
  const first = LESSONS.find((l) => !progress.done[l.id]) || LESSONS[0];
  openLesson(id || progress.last || first.id);
  window.__course = { Mini, st, COURSE, LESSONS, openLesson, runStep, next, board, get progress() { return progress; } }; // tests and debugging
})();
