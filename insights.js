/* Chess Essentials — "What to practise": looks at your last finished chess.com games (public API), lets Stockfish
 * review them in this tab, and turns the mistakes into a short plan with links to lessons and puzzles.
 * Only finished games; nothing is sent anywhere; results are cached in chrome.storage.local.insightsGames.
 */
import { Chess } from './lib/chess.js';
import { Engine } from './engine.js';
import { LBoard, BOARD_CSS } from './lboard.js';
import { parseGame, reviewGame, terminalScore, hangingAfter, uciToSan, CLASSES } from './review.js';

const $ = (s) => document.querySelector(s);
const I = (n, c = '') => window.LucideLite.svg(n, c);
const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
const extUrl = (p) => (hasChrome && chrome.runtime.getURL ? chrome.runtime.getURL(p) : p);
const T = (s) => (window.CFXI18N ? CFXI18N.t(s) : s);
const tx = (pl, en) => (window.CFXI18N && CFXI18N.lang === 'en' ? en : pl);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (x) => Math.round(x * 100) + '%';
const local = {
  get: (k, d) => new Promise((r) => (hasChrome ? chrome.storage.local.get({ [k]: d }, (v) => r(v[k])) : r(d))),
  set: (o) => new Promise((r) => (hasChrome ? chrome.storage.local.set(o, r) : r()))
};
document.head.insertAdjacentHTML('beforeend', `<style>${BOARD_CSS}</style>`);

const VERSION = 1;
const DRAWS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
let S = { ...window.CFX.DEFAULTS };
let openings = {};
let engine = null;
let cache = {}; // game url -> record
let run = 0;
let records = [];

// ---------------------------------------------------------------- chess.com (finished games only)
async function fetchJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (r.status === 404) throw new Error('Nie znaleziono takiego gracza.');
  if (r.status === 403 || r.status === 429) throw new Error(`chess.com chwilowo odrzuciło zapytanie (${r.status}). Spróbuj za minutę.`);
  if (!r.ok) throw new Error('chess.com API: ' + r.status);
  return r.json();
}
async function recentGames(user, n, tc) {
  const u = encodeURIComponent(user.trim().toLowerCase());
  const a = await fetchJson(`https://api.chess.com/pub/player/${u}/games/archives`);
  const urls = (a.archives || []).slice(-12).reverse();
  const out = [];
  for (const url of urls) {
    const games = ((await fetchJson(url)).games || [])
      .filter((g) => g.rules === 'chess' && g.pgn && (tc === 'all' || g.time_class === tc))
      .sort((x, y) => y.end_time - x.end_time);
    out.push(...games);
    if (out.length >= n) break;
  }
  return out.slice(0, n);
}

// ---------------------------------------------------------------- one game -> one record
const phaseOf = (fen, idx) => {
  const pieces = fen.split(' ')[0].replace(/[^nbrqNBRQ]/g, '').length;
  if (pieces <= 6) return 'end';
  return idx < 24 ? 'open' : 'mid';
};
function clocks(pgn) {
  // [%clk h:mm:ss(.s)] after every move, in order
  return [...pgn.matchAll(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => +m[1] * 3600 + +m[2] * 60 + +m[3]);
}
function openingName(review, headers) {
  let name = review.opening && review.opening.name;
  if (!name && headers.ECOUrl) name = decodeURIComponent(headers.ECOUrl.split('/').pop()).replace(/-\d.*$/, '').replace(/-/g, ' ');
  return (name || 'Inne').split(':')[0].trim();
}
async function analyse(g, me, depth, onPly) {
  const game = parseGame(g.pgn);
  const color = g.white.username.toLowerCase() === me ? 'w' : 'b';
  if (!engine) { engine = Engine.worker(extUrl('engine/stockfish-19-lite-single.js')); await engine.init(); }
  await engine.newGame();
  const evals = [];
  for (let i = 0; i < game.fens.length; i++) {
    const term = terminalScore(new Chess(game.fens[i]));
    if (term) evals.push({ lines: [], terminal: term });
    else { const r = await engine.analyse(game.fens[i], depth); evals.push({ lines: r.lines.map((l) => ({ score: l.score, pv: l.pv.slice(0, 6) })) }); }
    onPly(i + 1, game.fens.length);
  }
  const rv = reviewGame(game, evals, openings);
  const mine = color === 'w' ? g.white : g.black, opp = color === 'w' ? g.black : g.white;
  const res = mine.result === 'win' ? 'win' : DRAWS.includes(mine.result) ? 'draw' : 'loss';
  const clk = clocks(g.pgn), base = +(String(game.headers.TimeControl || '').split('+')[0]) || 0;
  const rec = { v: VERSION, depth, url: g.url, end: g.end_time, tc: g.time_class, color, res, how: mine.result, user: me,
    rating: mine.rating, opp: opp.username, oppRating: opp.rating, opening: openingName(rv, game.headers),
    acc: rv.summary[color].accuracy, n: 0, counts: {}, phase: { open: 0, mid: 0, end: 0 }, reached: { open: false, mid: false, end: false },
    motifs: { hanging: 0, allowedMate: 0, missedMate: 0, missedTactic: 0, other: 0 }, time: 0, best: 0, worst: 1, errors: [] };
  for (const c of ['inaccuracy', 'mistake', 'miss', 'blunder']) rec.counts[c] = rv.summary[color].counts[c];
  for (const m of rv.moves) {
    const ph = phaseOf(m.ply.before, m.i);
    rec.reached[ph] = true;
    if (m.ply.color !== color) continue;
    rec.n++;
    rec.best = Math.max(rec.best, m.Eafter); rec.worst = Math.min(rec.worst, m.Eafter);
    if (!['mistake', 'blunder', 'miss'].includes(m.cls)) continue;
    rec.phase[ph]++;
    let motif = 'other';
    if (m.bestScore.mate > 0) motif = 'missedMate';
    else if (m.afterScore.mate > 0) motif = 'allowedMate';
    else if (m.cls === 'miss') motif = 'missedTactic';
    else if (hangingAfter(m.ply.after, color).length) motif = 'hanging';
    rec.motifs[motif]++;
    const left = clk[m.i];
    const inTime = base && g.time_class !== 'daily' && left !== undefined && left < Math.max(10, base * 0.1);
    if (inTime) rec.time++;
    if (m.best) rec.errors.push({ fen: m.ply.before, played: m.ply.san, best: m.best.pv[0], bestSan: m.bestSan, alt: m.second && m.Ebest - winOf(m.second) <= 0.03 ? m.second.pv[0] : null,
      loss: +m.loss.toFixed(3), cls: m.cls, motif, ph, move: Math.floor(m.i / 2) + 1, inTime });
  }
  rec.errors = rec.errors.sort((a, b) => b.loss - a.loss).slice(0, 4);
  return rec;
}
const winOf = (line) => 1 / (1 + Math.exp(-0.00368208 * (line.score.mate !== undefined ? Math.sign(line.score.mate) * 10000 : line.score.cp)));

// ---------------------------------------------------------------- run
async function go() {
  const user = $('#user').value.trim();
  if (!user) { err('Wpisz login z chess.com.'); $('#user').focus(); return; }
  if (hasChrome) chrome.storage.sync.set({ analysisUser: user });
  err(null);
  const my = ++run, n = +$('#count').value, tc = $('#tc').value, depth = +$('#depth').value;
  $('#go').disabled = true;
  progress(T('Pobieram listę partii…'), 0);
  let games;
  try { games = await recentGames(user, n, tc); } catch (e) { err(String(e.message || e)); progress(null); $('#go').disabled = false; return; }
  if (!games.length) { err('Brak zakończonych partii w tym tempie.'); progress(null); $('#go').disabled = false; return; }
  const me = user.toLowerCase();
  records = [];
  for (let k = 0; k < games.length; k++) {
    if (my !== run) return;
    const g = games[k];
    let rec = cache[g.url];
    if (!rec || rec.v !== VERSION || rec.depth < depth) {
      try {
        rec = await analyse(g, me, depth, (i, total) => progress(tx(`Partia ${k + 1} z ${games.length} · ruch ${Math.ceil(i / 2)} z ${Math.ceil(total / 2)}`, `Game ${k + 1} of ${games.length} · move ${Math.ceil(i / 2)} of ${Math.ceil(total / 2)}`), (k + i / total) / games.length));
      } catch (e) { continue; }
      if (my !== run) return;
      cache[g.url] = rec;
      const keys = Object.keys(cache);
      if (keys.length > 300) for (const key of keys.sort((a, b) => cache[a].end - cache[b].end).slice(0, keys.length - 300)) delete cache[key];
      local.set({ insightsGames: cache });
    }
    records.push(rec);
    render();
  }
  progress(null);
  $('#go').disabled = false;
  local.set({ insightsLast: { user, n, tc, depth } });
}

// ---------------------------------------------------------------- the plan
const LESSON = (id) => `course.html#lesson=${id}`;
const PUZ = (th) => `puzzles.html#theme=${th}`;
function plan(R) {
  const n = R.length, sum = (f) => R.reduce((a, r) => a + f(r), 0);
  const m = (k) => sum((r) => r.motifs[k]);
  const errs = sum((r) => r.phase.open + r.phase.mid + r.phase.end) || 1;
  const reachedEnd = R.filter((r) => r.reached.end).length;
  const thrown = R.filter((r) => r.best >= 0.9 && r.res !== 'win').length;
  const timeLoss = R.filter((r) => r.res === 'loss' && /timeout/.test(r.how)).length;
  const open = sum((r) => r.phase.open), end = sum((r) => r.phase.end);
  const out = [];
  const add = (score, icon, title, why, acts) => out.push({ score, icon, title, why, acts });
  add(m('hanging') / n * 3, 'shield-alert', 'Pilnuj wiszących figur',
    tx(`W ${n} partiach ${m('hanging')} razy zostawiłeś figurę bez obrony. Przed każdym ruchem sprawdź, co przeciwnik może zbić.`, `In ${n} games you left a piece undefended ${m('hanging')} times. Before every move, check what your opponent can take.`),
    [['Lekcja: wiszące figury', LESSON('hanging')], ['Zadania: wisząca figura', PUZ('hangingPiece')]]);
  add(m('missedTactic') / n * 2.6, 'swords', 'Ćwicz taktykę',
    tx(`${m('missedTactic')} razy przeciwnik się pomylił, a Ty tego nie wykorzystałeś. Szukaj szachów, bić i gróźb po każdym ruchu rywala.`, `${m('missedTactic')} times your opponent slipped and you did not punish it. After every move of theirs, look for checks, captures and threats.`),
    [['Lekcja: widełki', LESSON('fork')], ['Zadania: widełki', PUZ('fork')], ['Zadania mieszane', PUZ('all')]]);
  add((m('allowedMate') / n) * 3.2, 'crown', 'Bezpieczeństwo króla',
    tx(`${m('allowedMate')} razy pozwoliłeś przeciwnikowi na mata. Zrób roszadę wcześnie i zostaw królowi „okienko”.`, `${m('allowedMate')} times you allowed a mate. Castle early and give your king some air.`),
    [['Lekcja: mat na ostatniej linii', LESSON('backrank')], ['Zadania: mat w 2', PUZ('mateIn2')]]);
  add((m('missedMate') / n) * 2.4, 'target', 'Szukaj matów',
    tx(`${m('missedMate')} razy miałeś mata i go nie dałeś. Gdy król przeciwnika jest odsłonięty, licz szachy do końca.`, `${m('missedMate')} times you had a mate and missed it. When the enemy king is exposed, calculate the checks to the end.`),
    [['Zadania: mat w 1', PUZ('mateIn1')], ['Zadania: mat w 2', PUZ('mateIn2')]]);
  add((open / n) * 1.6 + (open / errs > 0.4 ? 0.4 : 0), 'book-open', 'Popraw debiut',
    tx(`${open} błędów w pierwszych 12 ruchach (${pct(open / errs)} wszystkich). Trzymaj się zasad: centrum, rozwój, roszada.`, `${open} mistakes in the first 12 moves (${pct(open / errs)} of all). Stick to the principles: centre, development, castling.`),
    [['Lekcja: zasady debiutu', LESSON('principles')], ['Zadania: debiut', PUZ('opening')]]);
  if (reachedEnd >= 2) add((end / reachedEnd) * 1.4, 'flag', 'Ćwicz końcówki',
    tx(`W ${reachedEnd} partiach doszło do końcówki, a zrobiłeś w nich ${end} błędów.`, `${reachedEnd} games reached an endgame, and you made ${end} mistakes in them.`),
    [['Lekcja: opozycja', LESSON('opposition')], ['Lekcja: Lucena', LESSON('lucena')], ['Zadania: końcówki', PUZ('endgame')]]);
  add((thrown / n) * 3, 'trophy', 'Dokańczaj wygrane partie',
    tx(`W ${thrown} partiach miałeś wygraną pozycję i jej nie wygrałeś. Gdy prowadzisz: upraszczaj, wymieniaj figury i pilnuj kontrataków.`, `In ${thrown} games you had a winning position and did not win. When ahead: simplify, trade pieces and watch for counterplay.`),
    [['Graj z trenerem', 'coach.html'], ['Lekcja: mat hetmanem', LESSON('kq')]]);
  const tt = sum((r) => r.time);
  add((tt / errs) * 1.5 + (timeLoss / n) * 2, 'timer', 'Gospodaruj czasem',
    tx(`${tt} błędów padło w niedoczasie, a ${timeLoss} partii przegrałeś na czas. Nie myśl za długo nad prostymi ruchami w debiucie, a jeśli to częste, zagraj dłuższe tempo.`, `${tt} mistakes came in time trouble, and you lost ${timeLoss} games on time. Don't spend long on simple opening moves, and if it keeps happening, play a slower time control.`),
    []);
  return out.filter((x) => x.score > 0.12).sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- render
function render() {
  const R = records;
  if (!R.length) return;
  $('#empty').classList.add('hidden'); $('#results').classList.remove('hidden');
  const n = R.length, sum = (f) => R.reduce((a, r) => a + f(r), 0);
  const w = R.filter((r) => r.res === 'win').length, d = R.filter((r) => r.res === 'draw').length, l = n - w - d;
  const bl = sum((r) => r.counts.blunder + r.counts.miss), mi = sum((r) => r.counts.mistake);
  $('#tiles').innerHTML = [
    [n, 'Przeanalizowane partie'],
    [`${w}<span class="text-base-content/40 text-lg font-bold"> / ${d} / ${l}</span>`, 'Wygrane / remisy / porażki', `<div class="wdl mt-2"><i style="flex:${w || 0.001};background:#81b64c"></i><i style="flex:${d || 0.001};background:#8a8a8a"></i><i style="flex:${l || 0.001};background:#ec3b2a"></i></div>`],
    [Math.round(sum((r) => r.acc) / n) + '%', 'Średnia celność'],
    [(bl / n).toFixed(1), 'Grube błędy i przeoczenia na partię'],
    [(mi / n).toFixed(1), 'Błędy na partię']
  ].map(([v, k, extra = '']) => `<div class="tile"><div class="v">${v}</div><div class="k">${T(k)}</div>${extra}</div>`).join('');

  const P = plan(R);
  $('#recs').innerHTML = P.slice(0, 4).map((p, i) => `<div class="rec flex gap-4 items-start">
      <span class="grid place-items-center size-10 rounded-xl ${i === 0 ? 'bg-error/15 text-error' : i === 1 ? 'bg-warning/15 text-warning' : 'bg-primary/15 text-primary'} shrink-0">${I(p.icon, 'size-5')}</span>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2"><span class="font-bold">${esc(T(p.title))}</span>
          <span class="sev ${i === 0 ? 'bg-error/15 text-error' : i === 1 ? 'bg-warning/15 text-warning' : 'bg-base-300 text-base-content/60'}">${T(i === 0 ? 'Najważniejsze' : i === 1 ? 'Ważne' : 'Warto')}</span></div>
        <p class="text-sm text-base-content/70 mt-1">${esc(p.why)}</p>
        <div class="flex flex-wrap gap-2 mt-2.5">${p.acts.map(([label, href]) => `<a href="${href}" class="btn btn-xs bg-base-100 gap-1">${I(href.startsWith('puzzles') ? 'puzzle' : href.startsWith('coach') ? 'graduation-cap' : 'book-open', 'size-3.5')}${esc(T(label))}</a>`).join('')}</div>
      </div></div>`).join('') || `<p class="text-sm text-base-content/60">${T('Nie widać wyraźnej słabości. Graj dalej, rozwiązuj zadania i zajrzyj tu po kolejnych partiach.')}</p>`;

  // phases: errors per game in each phase (one hue, one measure)
  const ph = [['open', 'Debiut (1–12)'], ['mid', 'Gra środkowa'], ['end', 'Końcówka']].map(([k, label]) => {
    const games = R.filter((r) => r.reached[k]).length;
    return { label, v: games ? sum((r) => r.phase[k]) / games : 0, games };
  });
  const max = Math.max(0.5, ...ph.map((x) => x.v));
  $('#phases').innerHTML = ph.map((x) => `<div class="hrow" data-tip="${esc(tx(`${x.label}: ${x.v.toFixed(2)} błędu na partię (${x.games} partii z tą fazą)`, `${T(x.label)}: ${x.v.toFixed(2)} mistakes per game (${x.games} games with this phase)`))}">
    <span class="text-base-content/70">${T(x.label)}</span><span><i class="hbar block" style="width:${(x.v / max) * 100}%"></i></span><span class="text-right tabular-nums">${x.v.toFixed(1)}</span></div>`).join('');

  const MOT = [['hanging', 'Oddana figura'], ['missedTactic', 'Niewykorzystany błąd rywala'], ['allowedMate', 'Dopuszczony mat'], ['missedMate', 'Przeoczony mat'], ['other', 'Inne (pozycyjne, rachunek)']];
  const mt = MOT.map(([k, label]) => ({ label, v: sum((r) => r.motifs[k]) }));
  const mmax = Math.max(1, ...mt.map((x) => x.v));
  const tt = sum((r) => r.time);
  $('#motifs').innerHTML = mt.map((x) => `<div class="hrow"><span class="text-base-content/70">${T(x.label)}</span><span><i class="hbar block" style="width:${(x.v / mmax) * 100}%"></i></span><span class="text-right tabular-nums">${x.v}</span></div>`).join('')
    + `<p class="text-xs text-base-content/50 mt-2">${tx(`W niedoczasie: ${tt} z ${sum((r) => r.phase.open + r.phase.mid + r.phase.end)} błędów.`, `In time trouble: ${tt} of ${sum((r) => r.phase.open + r.phase.mid + r.phase.end)} mistakes.`)}</p>`;

  const chron = [...R].sort((a, b) => a.end - b.end);
  $('#acc').innerHTML = chron.map((r) => {
    const col = r.res === 'win' ? '#81b64c' : r.res === 'draw' ? '#8a8a8a' : '#ec3b2a';
    const date = new Date(r.end * 1000).toLocaleDateString(window.CFXI18N && CFXI18N.lang === 'en' ? 'en-GB' : 'pl-PL', { day: '2-digit', month: 'short' });
    const res = T(r.res === 'win' ? 'wygrana' : r.res === 'draw' ? 'remis' : 'porażka');
    return `<span style="height:${Math.max(4, r.acc)}%;background:${col}" data-tip="${esc(`${date} · ${r.opp} (${r.oppRating}) · ${res} · ${T('celność')} ${Math.round(r.acc)}%`)}"></span>`;
  }).join('');

  for (const [id, c] of [['#openW', 'w'], ['#openB', 'b']]) {
    const by = {};
    for (const r of R.filter((x) => x.color === c)) { const o = (by[r.opening] = by[r.opening] || { n: 0, pts: 0, err: 0 }); o.n++; o.pts += r.res === 'win' ? 1 : r.res === 'draw' ? 0.5 : 0; o.err += r.phase.open; }
    const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 6);
    $(id).innerHTML = rows.length ? `<tr><th>${T('Debiut')}</th><th class="num">${T('Partie')}</th><th class="num">${T('Wynik')}</th><th class="num">${T('Błędy w debiucie')}</th></tr>` + rows.map(([name, o]) =>
      `<tr><td data-noi18n>${esc(name)}</td><td class="num">${o.n}</td><td class="num" style="color:${o.pts / o.n >= 0.55 ? '#81b64c' : o.pts / o.n < 0.4 ? '#ec3b2a' : 'inherit'}">${pct(o.pts / o.n)}</td><td class="num">${(o.err / o.n).toFixed(1)}</td></tr>`).join('')
      : `<tr><td class="text-base-content/50">${T('Brak partii tym kolorem.')}</td></tr>`;
  }
  trainerLoad();
}

// ---------------------------------------------------------------- your mistakes as puzzles
const tr = { list: [], k: 0, chess: null, color: 'w', done: false };
const tb = new LBoard($('#tb'), {
  chess: () => tr.chess || new Chess(),
  canMove: (c) => !!tr.chess && !tr.done && c === tr.color,
  onMove: (f, t, p) => trMove(f, t, p),
  fx: () => S.puzzleFx !== false
});
function trainerLoad() {
  const prev = tr.list.length;
  tr.list = records.flatMap((r) => r.errors.map((e) => ({ ...e, url: r.url, color: r.color, opp: r.opp })))
    .filter((e) => e.loss >= 0.15).sort((a, b) => b.loss - a.loss).slice(0, 40);
  $('#trainer').classList.toggle('hidden', !tr.list.length);
  $('#trCount').textContent = tx(`${tr.list.length} pozycji`, `${tr.list.length} positions`);
  if (tr.cur) { const k = tr.list.indexOf(tr.list.find((e) => e.fen === tr.cur.fen && e.played === tr.cur.played)); if (k >= 0) tr.k = k; }
  if ((!prev || !tr.cur) && tr.list.length) trShow(0); else if (tr.cur) trInfo();
}
function trShow(k) {
  tr.k = k % tr.list.length;
  const e = tr.cur = tr.list[tr.k];
  tr.chess = new Chess(e.fen); tr.color = tr.chess.turn(); tr.done = false;
  tb.setOrientation(tr.color); tb.render(e.fen); tb.arrows([]); tb.marks([]); tb.lastMove(null);
  trInfo();
  $('#trGame').href = `analysis.html#game=${(/(\d+)\/?$/.exec(e.url) || [])[1] || ''}`;
  trMsg(null);
}
function trInfo() {
  const e = tr.cur;
  const MOT = { hanging: 'oddana figura', missedTactic: 'niewykorzystany błąd rywala', allowedMate: 'dopuszczony mat', missedMate: 'przeoczony mat', other: 'błąd' };
  $('#trInfo').innerHTML = `<div class="font-bold">${tx(`Pozycja ${tr.k + 1} z ${tr.list.length}`, `Position ${tr.k + 1} of ${tr.list.length}`)}</div>
    <div class="text-base-content/60 text-xs mt-0.5">${esc(tx(`Ruch ${e.move} przeciw ${e.opp} · ${MOT[e.motif]}`, `Move ${e.move} against ${e.opp} · ${T(MOT[e.motif])}`))}${e.inTime ? ' · ' + T('w niedoczasie') : ''}</div>
    <div class="mt-2">${T(tr.color === 'w' ? 'Grasz białymi. Znajdź lepszy ruch.' : 'Grasz czarnymi. Znajdź lepszy ruch.')}</div>`;
}
function trMove(f, t, p) {
  const e = tr.cur;
  const mv = tr.chess.move({ from: f, to: t, promotion: p });
  if (!mv) return false;
  tb.play(mv, tr.chess.fen()); tb.lastMove(mv);
  const u = mv.from + mv.to + (mv.promotion || '');
  if (u === e.best || u === e.alt) {
    tr.done = true; tb.marks([[mv.to, 'good']]);
    trMsg(tx(`Dobrze! W partii zagrałeś ${e.played}.`, `Right! In the game you played ${e.played}.`), 'good');
    return true;
  }
  tb.marks([[mv.to, 'bad']]);
  trMsg(T(u === uciOfSan(e) ? 'To ruch z partii, a on był błędem. Spróbuj inaczej.' : 'Nie ten. Spróbuj jeszcze raz.'), 'bad');
  setTimeout(() => { tr.chess.undo(); tb.render(tr.chess.fen()); tb.marks([]); tb.lastMove(null); }, 700);
  return true;
}
const uciOfSan = (e) => { try { const m = new Chess(e.fen).move(e.played); return m.from + m.to + (m.promotion || ''); } catch (_) { return ''; } };
function trMsg(text, kind) {
  const m = $('#trMsg');
  if (!text) { m.classList.add('hidden'); return; }
  m.textContent = text;
  m.className = 'rounded-lg px-3 py-2 text-sm font-semibold ' + (kind === 'good' ? 'bg-success/15 text-success' : kind === 'bad' ? 'bg-error/15 text-error' : 'bg-base-300');
}
$('#trShow').addEventListener('click', () => {
  const e = tr.cur;
  if (!e) return;
  tb.arrows([[e.best.slice(0, 2), e.best.slice(2, 4), 'rgba(129,182,76,.9)']]);
  trMsg(tx(`Lepiej było ${e.bestSan || uciToSan(e.fen, e.best)}. W partii: ${e.played}.`, `Better was ${e.bestSan || uciToSan(e.fen, e.best)}. In the game: ${e.played}.`), 'info');
  tr.done = true;
});
$('#trNext').addEventListener('click', () => trShow(tr.k + 1));

// ---------------------------------------------------------------- ui bits
function progress(text, frac) {
  $('#prog').classList.toggle('hidden', text === null);
  if (text === null) return;
  $('#progText').textContent = text;
  $('#progBar').value = frac || 0;
}
function err(text) {
  $('#err').classList.toggle('hidden', !text);
  if (text) $('#err').textContent = T(text);
}
const tip = $('#tip');
document.addEventListener('mousemove', (e) => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (!el) { tip.style.display = 'none'; return; }
  tip.textContent = el.getAttribute('data-tip');
  tip.style.display = 'block';
  tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12) + 'px';
  tip.style.top = (e.clientY + 14) + 'px';
});
$('#go').addEventListener('click', go);
$('#user').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
$('#stop').addEventListener('click', () => { run++; progress(null); $('#go').disabled = false; });
$('#optBtn').addEventListener('click', () => (hasChrome ? chrome.runtime.openOptionsPage() : null));

(async () => {
  document.querySelectorAll('[data-mark]').forEach((el) => { el.innerHTML = window.CFX.MARK; });
  window.LucideLite.render();
  if (hasChrome) S = await new Promise((r) => chrome.storage.sync.get(window.CFX.DEFAULTS, (v) => r({ ...S, ...v })));
  await window.CFXBoard.apply($('#tb'), S);
  openings = await fetch(extUrl('data/openings.json')).then((r) => r.json()).catch(() => ({}));
  cache = await local.get('insightsGames', {});
  const last = await local.get('insightsLast', null);
  $('#user').value = S.analysisUser || (last && last.user) || '';
  if (last) { $('#count').value = String(last.n); $('#tc').value = last.tc; $('#depth').value = String(last.depth); }
  // show the last result straight away, from the cache (no engine, no network)
  if (last && last.user && last.user.toLowerCase() === ($('#user').value || '').toLowerCase()) {
    records = Object.values(cache).filter((r) => r.v === VERSION && r.user === last.user.toLowerCase() && (last.tc === 'all' || r.tc === last.tc)).sort((a, b) => b.end - a.end).slice(0, last.n);
    render();
  }
  window.__insights = { go, plan, analyse, get records() { return records; }, set records(v) { records = v; render(); }, tr, trMove }; // tests
})();
