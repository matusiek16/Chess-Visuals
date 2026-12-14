/* Chess Essentials — play against Stockfish with a coach. Runs entirely in this extension tab:
 * two Stockfish workers (the opponent, and the coach that judges every move), nothing sent anywhere,
 * and nothing here touches chess.com. No limits.
 */
import { Chess } from './lib/chess.js';
import { Engine } from './engine.js';
import { LBoard, BOARD_CSS } from './lboard.js';
import { reviewGame, explain, scoreCp, winProb, terminalScore, uciToSan, hangingAfter, CLASSES } from './review.js';

const $ = (s) => document.querySelector(s);
const I = (n, c = '') => window.LucideLite.svg(n, c);
const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
const extUrl = (p) => (hasChrome && chrome.runtime.getURL ? chrome.runtime.getURL(p) : p);
const T = (s) => (window.CFXI18N ? CFXI18N.t(s) : s);
const tx = (pl, en) => (window.CFXI18N && CFXI18N.lang === 'en' ? en : pl);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const local = {
  get: (k, d) => new Promise((r) => (hasChrome ? chrome.storage.local.get({ [k]: d }, (v) => r(v[k])) : r(d))),
  set: (o) => new Promise((r) => (hasChrome ? chrome.storage.local.set(o, r) : r()))
};
document.head.insertAdjacentHTML('beforeend', `<style>${BOARD_CSS}</style>`);

// Strength: the opponent looks at several moves at a small depth and picks among them with some noise
// (T = how many centipawns it may give away, r = chance of a random move). Ratings are rough.
export const LEVELS = [
  { name: 'Nowicjusz', elo: '~250', d: 1, T: 400, r: 0.45 },
  { name: 'Początkujący', elo: '~400', d: 1, T: 260, r: 0.3 },
  { name: 'Uczeń', elo: '~600', d: 2, T: 170, r: 0.18 },
  { name: 'Amator', elo: '~800', d: 3, T: 110, r: 0.1 },
  { name: 'Klubowicz', elo: '~1000', d: 4, T: 75, r: 0.06 },
  { name: 'Średniak', elo: '~1200', d: 5, T: 50, r: 0.035 },
  { name: 'Zaawansowany', elo: '~1400', d: 6, T: 32, r: 0.015 },
  { name: 'Mocny', elo: '~1600', d: 8, T: 20, r: 0.005 },
  { name: 'Ekspert', elo: '~1900', d: 10, T: 10, r: 0 },
  { name: 'Mistrz', elo: '~2200', d: 12, T: 4, r: 0 },
  { name: 'Pełna moc', elo: '2500+', d: 16, T: 0, r: 0 }
];
const COACH_DEPTH = 12;

let S = { ...window.CFX.DEFAULTS };
let opts = { comments: true, threats: true, eval: false, level: 4, color: 'w' };
let stats = {};
let opp = null, coachE = null, enginesReady = null;
const st = { chess: new Chess(), you: 'w', level: 4, on: false, over: null, gen: 0, cls: [], hints: 0, undos: 0, busy: false };
const evalCache = new Map(); // fen -> engine lines (coach)
const board = new LBoard($('#board'), {
  chess: () => st.chess,
  canMove: (c) => st.on && !st.over && c === st.you && !st.busy,
  onMove: (f, t, p) => userMove(f, t, p),
  fx: () => S.puzzleFx !== false
});

// ---------------------------------------------------------------- engines
function engines() {
  if (enginesReady) return enginesReady;
  enginesReady = (async () => {
    opp = Engine.worker(extUrl('engine/stockfish-19-lite-single.js')); opp.multiPv = 8;
    coachE = Engine.worker(extUrl('engine/stockfish-19-lite-single.js')); coachE.multiPv = 2;
    await Promise.all([opp.init(), coachE.init()]);
  })();
  return enginesReady;
}
/** coach's look at a position: { lines } or { terminal } (one at a time, cached) */
let coachQueue = Promise.resolve();
function coachEval(fen) {
  if (evalCache.has(fen)) return evalCache.get(fen);
  const term = terminalScore(new Chess(fen));
  const p = term ? Promise.resolve({ lines: [], terminal: term })
    : (coachQueue = coachQueue.then(async () => { await engines(); const r = await coachE.analyse(fen, COACH_DEPTH); return { lines: r.lines.map((l) => ({ score: l.score, pv: l.pv.slice(0, 10) })) }; }));
  evalCache.set(fen, p);
  return p;
}
const topCp = (E) => scoreCp(E.terminal || (E.lines[0] && E.lines[0].score) || { cp: 0 });

function pickMove(lines, lvl, fen) {
  const c = new Chess(fen), legal = c.moves({ verbose: true });
  if (lvl.r && Math.random() < lvl.r) { const m = legal[(Math.random() * legal.length) | 0]; return m.from + m.to + (m.promotion || ''); }
  if (!lvl.T || lines.length < 2) return lines[0].pv[0];
  const sc = lines.map((l) => scoreCp(l.score)), best = Math.max(...sc);
  const w = sc.map((s) => Math.exp((s - best) / lvl.T)), sum = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * sum;
  for (let i = 0; i < lines.length; i++) { x -= w[i]; if (x <= 0) return lines[i].pv[0]; }
  return lines[0].pv[0];
}

// ---------------------------------------------------------------- game flow
function newGame() {
  st.gen++;
  const color = opts.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : opts.color;
  Object.assign(st, { chess: new Chess(), you: color, level: opts.level, on: true, over: null, cls: [], hints: 0, undos: 0, busy: false });
  board.setOrientation(color);
  board.render(st.chess.fen()); board.lastMove(null); board.arrows([]); board.marks([]); board.check();
  $('#setup').classList.add('hidden'); $('#game').classList.remove('hidden'); $('#endBox').classList.add('hidden');
  say(color === 'w' ? 'Grasz białymi, zaczynasz. Powodzenia!' : 'Grasz czarnymi. Przeciwnik zaczyna.');
  actions([]);
  save(); ui();
  coachEval(st.chess.fen());
  if (color !== 'w') engineMove();
}
async function userMove(from, to, promo) {
  if (!st.on || st.over || st.chess.turn() !== st.you || st.busy) return false;
  const before = st.chess.fen();
  const legal = st.chess.moves({ verbose: true }).length;
  const mv = st.chess.move({ from, to, promotion: promo });
  if (!mv) return false;
  afterMove(mv);
  const gen = st.gen, idx = st.chess.history().length - 1;
  if (!ended()) engineMove();
  // the coach judges the move while the opponent thinks
  const [E0, E1] = await Promise.all([coachEval(before), coachEval(st.chess.fen())]);
  if (gen !== st.gen || st.chess.history().length <= idx) return true;
  const ply = { san: mv.san, from: mv.from, to: mv.to, uci: mv.from + mv.to + (mv.promotion || ''), color: mv.color, piece: mv.piece,
    captured: mv.captured || null, promotion: mv.promotion || null, before, after: mv.after, legal, check: /\+|#/.test(mv.san) };
  const r = reviewGame({ plies: [ply], fens: [before, mv.after] }, [E0, E1], {});
  const m = r.moves[0];
  st.cls[idx] = m.cls;
  renderMoves();
  if (opts.comments && !st.over) comment(m, idx);
  return true;
}
function afterMove(mv) {
  board.play(mv, st.chess.fen()); board.lastMove(mv); board.check(); board.arrows([]); board.marks([]);
  renderMoves(); save(); ended(); ui();
}
async function engineMove() {
  const gen = st.gen, lvl = LEVELS[st.level - 1];
  st.busy = true; ui();
  const t0 = performance.now();
  await engines();
  const fen = st.chess.fen();
  if (lvl.T) opp.send(`setoption name MultiPV value ${lvl.r || lvl.T > 30 ? 8 : 4}`); else opp.send('setoption name MultiPV value 1');
  const res = await opp.analyse(fen, lvl.d);
  const uci = pickMove(res.lines, lvl, fen);
  const wait = 350 + Math.random() * 450 - (performance.now() - t0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (gen !== st.gen || st.chess.fen() !== fen) return;
  const before = fen;
  const mv = st.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  st.busy = false;
  afterMove(mv);
  if (st.over) return;
  // the coach looks at the new position: did the opponent slip? is something of ours hanging?
  const [Eb, Ea] = await Promise.all([coachEval(before), coachEval(st.chess.fen())]);
  if (gen !== st.gen || st.chess.fen() !== mv.after) return;
  const gain = winProb(topCp(Ea)) - (1 - winProb(topCp(Eb)));
  if (!opts.comments) return;
  if (gain > 0.18 && winProb(topCp(Ea)) > 0.55) {
    say(`<span class="tag" style="background:${CLASSES.mistake.color}">${esc(mv.san)}</span>${T('Przeciwnik popełnił błąd! Poszukaj, jak to wykorzystać.')}`, true);
  } else if (opts.threats) {
    const th = threats();
    if (th) say(th, true);
  }
}
/** our pieces the opponent could win if it were their move (a gentle warning, no move shown) */
function threats() {
  const c = st.chess;
  if (c.inCheck()) return T('Szach! Obroń króla.');
  const parts = c.fen().split(' '); parts[1] = parts[1] === 'w' ? 'b' : 'w'; parts[3] = '-';
  let h;
  try { h = hangingAfter(parts.join(' '), st.you); } catch (_) { return null; }
  if (!h.length) return null;
  const top = h.sort((a, b) => b.net - a.net)[0];
  const NAME = { n: 'Skoczek na %s jest zagrożony.', b: 'Goniec na %s jest zagrożony.', r: 'Wieża na %s jest zagrożona.', q: 'Hetman na %s jest zagrożony.' };
  board.marks([[top.square, 'tip']]);
  return `<b>${T('Uwaga!')}</b> ${esc(T(NAME[top.type]).replace('%s', top.square))}`;
}
function ended() {
  const c = st.chess;
  if (st.over || !c.isGameOver()) return !!st.over;
  if (c.isCheckmate()) finish(c.turn() === st.you ? 'loss' : 'win', c.turn() === st.you ? 'Mat. Przegrywasz.' : 'Mat! Wygrywasz!');
  else finish('draw', c.isStalemate() ? 'Pat. Remis.' : c.isThreefoldRepetition() ? 'Trzykrotne powtórzenie. Remis.' : c.isInsufficientMaterial() ? 'Za mało materiału. Remis.' : 'Remis (zasada 50 ruchów).');
  return true;
}
function finish(res, text) {
  st.over = res; st.on = false; st.busy = false;
  const k = String(st.level);
  stats[k] = stats[k] || { w: 0, d: 0, l: 0 };
  stats[k][res === 'win' ? 'w' : res === 'loss' ? 'l' : 'd']++;
  local.set({ coachStats: stats, coachGame: null });
  $('#endBox').classList.remove('hidden');
  $('#endTitle').textContent = T(text);
  const bad = st.cls.filter((c) => c === 'blunder' || c === 'mistake' || c === 'miss').length;
  $('#endSub').textContent = tx(`Poziom ${st.level} (${LEVELS[st.level - 1].elo}) · podpowiedzi: ${st.hints} · cofnięcia: ${st.undos} · błędy: ${bad}`, `Level ${st.level} (${LEVELS[st.level - 1].elo}) · hints: ${st.hints} · takebacks: ${st.undos} · mistakes: ${bad}`);
  say(res === 'win' ? T('Brawo! Spróbuj teraz poziom wyżej albo przeanalizuj partię.') : res === 'loss'
    ? T('Nie szkodzi, każda porażka czegoś uczy. Zobacz w analizie, gdzie był błąd.') : T('Remis. Przeanalizuj partię, żeby zobaczyć, gdzie była szansa na więcej.'));
  actions([]); ui();
  if (window.__cfxMate && res === 'win' && S.mateFx && st.chess.isCheckmate()) window.__cfxMate.play({ preview: false });
}

// ---------------------------------------------------------------- coach talk
const PRAISE = {
  brilliant: ['Genialne! Poświęcenie, które działa.'],
  great: ['Wspaniały ruch! Jedyny, który trzymał pozycję.', 'Świetnie znalezione!'],
  best: ['Najlepszy ruch.', 'Dokładnie tak!', 'Tak zagrałby silnik.', 'Bardzo dobrze.'],
  excellent: ['Bardzo dobry ruch.', 'Solidnie.', 'Dobra decyzja.'],
  good: ['W porządku.', 'Dobry ruch, choć było coś odrobinę lepszego.'],
  forced: ['Jedyny ruch.'], book: ['Ruch z teorii debiutów.']
};
function comment(m, idx) {
  const c = CLASSES[m.cls] || CLASSES.good;
  const bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(m.cls);
  const tag = `<span class="tag" style="background:${c.color}">${esc(m.ply.san)}${bad ? '' : ' · ' + esc(T(c.label))}</span>`;
  if (bad) {
    say(tag + esc(T(explain(m))), true);
    if (m.best) {
      const u = m.best.pv[0];
      showBest = () => { board.arrows([[u.slice(0, 2), u.slice(2, 4), 'rgba(129,182,76,.9)']]); };
      actions([['undo-2', 'Cofnij i spróbuj ponownie', () => undo()], ['eye', 'Pokaż lepszy ruch', () => showBest()]]);
    }
  } else {
    const list = PRAISE[m.cls] || PRAISE.good;
    say(tag + esc(T(list[(idx * 7 + st.chess.history().length) % list.length])), true);
    actions([]);
  }
}
let showBest = () => {};
function say(html, raw) {
  const b = $('#bubble');
  b.innerHTML = raw ? html : esc(T(html));
  b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
}
function actions(list) {
  const box = $('#coachActions');
  box.innerHTML = list.map(([icon, label], i) => `<button data-a="${i}" class="btn btn-xs bg-base-100 gap-1.5">${I(icon, 'size-3.5')}${esc(T(label))}</button>`).join('');
  box.onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) list[+b.dataset.a][2](); };
}

// ---------------------------------------------------------------- buttons
async function hint() {
  if (!st.on || st.over || st.chess.turn() !== st.you || st.busy) return;
  st.hints++;
  const fen = st.chess.fen();
  say('Szukam dobrego ruchu…');
  const E = await coachEval(fen);
  if (st.chess.fen() !== fen || !E.lines[0]) return;
  const u = E.lines[0].pv[0];
  board.marks([[u.slice(0, 2), 'tip']]);
  say(`${T('Spójrz na tę figurę.')} <button id="hint2" class="underline font-bold">${T('Pokaż cały ruch')}</button>`, true);
  $('#hint2').onclick = () => { board.arrows([[u.slice(0, 2), u.slice(2, 4), 'rgba(129,182,76,.9)']]); say(tx(`Najlepszy ruch: ${uciToSan(fen, u)}`, `Best move: ${uciToSan(fen, u)}`)); };
  ui();
}
function undo() {
  if (!st.on && !st.over) return;
  const h = st.chess.history();
  if (!h.length) return;
  st.gen++; st.busy = false;
  if (st.over) { st.over = null; st.on = true; $('#endBox').classList.add('hidden'); }
  st.chess.undo();
  if (st.chess.turn() !== st.you && st.chess.history().length) st.chess.undo();
  if (st.chess.turn() !== st.you) { st.cls.length = st.chess.history().length; redraw(); engineMove(); return; }
  st.cls.length = st.chess.history().length;
  st.undos++;
  redraw();
  say('Cofnięte. Twój ruch.');
  actions([]);
  coachEval(st.chess.fen());
}
function redraw() {
  board.render(st.chess.fen());
  const last = st.chess.history({ verbose: true }).pop();
  board.lastMove(last || null); board.check(); board.arrows([]); board.marks([]);
  renderMoves(); save(); ui();
}
function resign() {
  if (!st.on || st.over) return;
  if (!confirm(T('Poddać partię?'))) return;
  st.gen++;
  finish('loss', 'Poddałeś partię.');
}
async function analyse() {
  const c = new Chess();
  for (const s of st.chess.history()) c.move(s);
  const you = st.you === 'w';
  c.setHeader('Event', 'Chess Essentials coach');
  c.setHeader('White', you ? 'Ty' : `Stockfish ${st.level}`); c.setHeader('Black', you ? `Stockfish ${st.level}` : 'Ty');
  c.setHeader('Result', st.over === 'draw' ? '1/2-1/2' : (st.over === 'win') === you ? '1-0' : '0-1');
  await local.set({ pendingPgn: { pgn: c.pgn(), flipped: !you } });
  location.href = 'analysis.html#local';
}

// ---------------------------------------------------------------- ui
function renderMoves() {
  const h = st.chess.history();
  let html = '';
  for (let i = 0; i < h.length; i += 2) {
    const cell = (j) => {
      if (j >= h.length) return '<span></span>';
      const c = st.cls[j] && CLASSES[st.cls[j]];
      return `<span class="m${j === h.length - 1 ? ' last' : ''}">${c ? `<span class="dot" style="background:${c.color}" title="${esc(c.label)}"></span>` : ''}${esc(h[j])}</span>`;
    };
    html += `<span class="n">${i / 2 + 1}.</span>${cell(i)}${cell(i + 1)}`;
  }
  const box = $('#moves');
  box.innerHTML = html;
  box.scrollTop = box.scrollHeight;
  if (opts.eval) updateEval();
}
async function updateEval() {
  const fen = st.chess.fen();
  const E = await coachEval(fen);
  if (st.chess.fen() !== fen) return;
  const p = winProb(topCp(E)), white = st.chess.turn() === 'w' ? p : 1 - p;
  $('#evalbar .w').style.height = (white * 100).toFixed(1) + '%';
}
function levelUi() {
  const l = LEVELS[opts.level - 1];
  $('#levelName').textContent = `${opts.level}. ${T(l.name)}`;
  $('#levelElo').textContent = tx(`ranking ok. ${l.elo}`, `rating about ${l.elo}`);
  const s = stats[String(opts.level)];
  $('#record').textContent = s ? tx(`Twój bilans na tym poziomie: ${s.w} W · ${s.d} R · ${s.l} P`, `Your record at this level: ${s.w} W · ${s.d} D · ${s.l} L`) : '';
  document.querySelectorAll('#colorPick [data-c]').forEach((b) => { const on = b.dataset.c === opts.color; b.classList.toggle('btn-primary', on); b.classList.toggle('bg-base-100', !on); });
}
function ui() {
  const l = LEVELS[st.level - 1];
  $('#oppLvl').textContent = tx(`poziom ${st.level} · ${l.elo}`, `level ${st.level} · ${l.elo}`);
  $('#youColor').textContent = T(st.you === 'w' ? 'białe' : 'czarne');
  $('#thinking').classList.toggle('hidden', !(st.busy && st.on));
  const yourTurn = st.on && !st.over && st.chess.turn() === st.you && !st.busy;
  $('#hintBtn').disabled = !yourTurn;
  $('#undoBtn').disabled = !st.chess.history().length || (!st.on && !st.over);
  $('#resignBtn').disabled = !st.on || !!st.over;
  $('#evalbar').classList.toggle('hidden', !opts.eval);
}
function save() {
  local.set({ coachGame: st.on && !st.over ? { moves: st.chess.history(), you: st.you, level: st.level, cls: st.cls } : null, coachOpts: opts });
}

$('#level').addEventListener('input', (e) => { opts.level = +e.target.value; levelUi(); save(); });
$('#colorPick').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { opts.color = b.dataset.c; levelUi(); save(); } });
$('#startBtn').addEventListener('click', newGame);
$('#againBtn').addEventListener('click', newGame);
$('#newBtn').addEventListener('click', () => { st.gen++; st.on = false; st.over = null; $('#setup').classList.remove('hidden'); $('#game').classList.add('hidden'); save(); levelUi(); ui(); });
$('#hintBtn').addEventListener('click', hint);
$('#undoBtn').addEventListener('click', undo);
$('#flipBtn').addEventListener('click', () => { board.setOrientation(board.orient === 'w' ? 'b' : 'w'); });
$('#resignBtn').addEventListener('click', resign);
$('#analyseBtn').addEventListener('click', analyse);
for (const [id, k] of [['optComments', 'comments'], ['optThreats', 'threats'], ['optEval', 'eval']]) {
  $('#' + id).addEventListener('change', (e) => { opts[k] = e.target.checked; save(); ui(); if (k === 'eval' && opts.eval) updateEval(); });
}
$('#optBtn').addEventListener('click', () => (hasChrome ? chrome.runtime.openOptionsPage() : null));
document.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox') return;
  if (e.key === 'h' || e.key === 'H') hint();
  else if (e.key === 'ArrowLeft') undo();
  else if (e.key === 'f' || e.key === 'F') $('#flipBtn').click();
});

(async () => {
  document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = window.CFX.MARK; });
  window.LucideLite.render();
  if (hasChrome) S = await new Promise((r) => chrome.storage.sync.get(window.CFX.DEFAULTS, (v) => r({ ...S, ...v })));
  await window.CFXBoard.apply($('#board'), S);
  opts = { ...opts, ...(await local.get('coachOpts', {})) };
  stats = await local.get('coachStats', {});
  $('#level').value = opts.level;
  $('#optComments').checked = opts.comments; $('#optThreats').checked = opts.threats; $('#optEval').checked = opts.eval;
  levelUi();
  const g = await local.get('coachGame', null);
  board.render(st.chess.fen());
  if (g && g.moves) {
    // continue the unfinished game
    Object.assign(st, { chess: new Chess(), you: g.you, level: g.level, on: true, over: null, cls: g.cls || [] });
    for (const s of g.moves) st.chess.move(s);
    board.setOrientation(g.you);
    $('#setup').classList.add('hidden'); $('#game').classList.remove('hidden');
    redraw();
    say('Wracamy do Twojej partii.');
    if (st.chess.turn() !== st.you) engineMove(); else coachEval(st.chess.fen());
  }
  ui();
  engines(); // warm up
  window.__coach = { st, LEVELS, pickMove, userMove, get opts() { return opts; } }; // tests and debugging
})();
