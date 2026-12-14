/* Chess FX — game review logic (post-game only).
 * Classification follows the expected-points idea chess.com describes publicly:
 * each move is judged by how much of the mover's winning chance it gives away.
 * Thresholds: best 0, excellent ≤0.02, good ≤0.05, inaccuracy ≤0.10, mistake ≤0.20, blunder >0.20.
 * Brilliant / great / miss / book use our own heuristics (chess.com's exact rules are not public).
 */
import { Chess } from './lib/chess.js';

export const CLASSES = {
  brilliant: { label: 'Genialny', sym: '!!', color: '#1baca6' },
  great: { label: 'Wspaniały', sym: '!', color: '#5b8bd6' },
  best: { label: 'Najlepszy', sym: '★', color: '#81b64c' },
  excellent: { label: 'Doskonały', sym: '✓', color: '#96bc4b' },
  good: { label: 'Dobry', sym: '✓', color: '#8aa67a' },
  book: { label: 'Teoria', sym: '≡', color: '#a88865' },
  forced: { label: 'Wymuszony', sym: '→', color: '#8a8a8a' },
  inaccuracy: { label: 'Niedokładność', sym: '?!', color: '#f0c419' },
  mistake: { label: 'Błąd', sym: '?', color: '#ff9b3d' },
  miss: { label: 'Przeoczenie', sym: '✕', color: '#ff6f61' },
  blunder: { label: 'Gruby błąd', sym: '??', color: '#ec3b2a' }
};
export const CLASS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'piona', n: 'skoczka', b: 'gońca', r: 'wieżę', q: 'hetmana', k: 'króla' };

// ---------- evaluation helpers ----------
export const MATE_CP = 10000;
export function scoreCp(score) {
  if (!score) return 0;
  if (score.mate !== undefined && score.mate !== null) {
    if (score.mate === 0) return -MATE_CP;
    return Math.sign(score.mate) * (MATE_CP - Math.abs(score.mate) * 10);
  }
  return score.cp;
}
/** expected points (0..1) for the side to move, lichess win% curve */
export function winProb(cp) {
  return 1 / (1 + Math.exp(-0.00368208 * cp));
}
export const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');

/** eval of a position from the side to move: {cp} | {mate} plus whether it is terminal */
export function terminalScore(chess) {
  if (chess.isCheckmate()) return { mate: 0 };
  if (chess.isDraw() || chess.isStalemate()) return { cp: 0 };
  return null;
}

export function formatScore(score, whiteToMove) {
  // returns eval string from White's point of view
  if (!score) return '0.00';
  const sign = whiteToMove ? 1 : -1;
  if (score.mate !== undefined && score.mate !== null) {
    if (score.mate === 0) return whiteToMove ? '0-1' : '1-0';
    const m = score.mate * sign;
    return (m > 0 ? 'M' : '-M') + Math.abs(m);
  }
  const v = (score.cp * sign) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(2);
}

// ---------- parsing ----------
export function parseGame(pgn) {
  const chess = new Chess();
  chess.loadPgn(pgn.trim());
  const headers = chess.getHeaders();
  const history = chess.history({ verbose: true });
  const start = headers.FEN || new Chess().fen();
  const replay = new Chess(start);
  const plies = [];
  const fens = [replay.fen()];
  for (const mv of history) {
    const legal = replay.moves().length;
    const before = replay.fen();
    replay.move(mv.san);
    plies.push({ san: mv.san, from: mv.from, to: mv.to, uci: mv.from + mv.to + (mv.promotion || ''), color: mv.color,
      piece: mv.piece, captured: mv.captured || null, promotion: mv.promotion || null, before, after: replay.fen(), legal,
      check: replay.inCheck() });
    fens.push(replay.fen());
  }
  const ended = replay.isGameOver();
  const result = headers.Result || (ended ? (replay.isCheckmate() ? (replay.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2') : '*');
  return { headers, plies, fens, result, finished: result !== '*' || ended, final: replay };
}

// ---------- tactics helpers ----------
/** Our non-pawn pieces that the opponent can win after this move (legal capture, accounting for defenders). */
export function hangingAfter(fenAfter, us) {
  const c = new Chess(fenAfter);
  const them = us === 'w' ? 'b' : 'w';
  if (c.turn() !== them) return [];
  const caps = c.moves({ verbose: true }).filter((m) => m.captured);
  const res = [];
  for (const row of c.board()) for (const sq of row) {
    if (!sq || sq.color !== us || sq.type === 'k' || sq.type === 'p') continue;
    const legalCaps = caps.filter((m) => m.to === sq.square);
    if (!legalCaps.length) continue;
    const minAtt = Math.min(...legalCaps.map((m) => VAL[m.piece] || 0.5));
    const defended = c.attackers(sq.square, us).length > 0;
    const net = defended ? VAL[sq.type] - minAtt : VAL[sq.type];
    if (net >= 2) res.push({ square: sq.square, type: sq.type, net });
  }
  return res;
}

export function sacrificeInfo(ply) {
  if (ply.promotion) return null;
  const hanging = hangingAfter(ply.after, ply.color);
  if (!hanging.length) return null;
  const top = hanging.sort((a, b) => b.net - a.net)[0];
  const gained = ply.captured ? VAL[ply.captured] : 0;
  if (top.net - gained < 2) return null;
  return top;
}

function isRecapture(prev, ply) {
  return prev && prev.captured && ply.captured && prev.to === ply.to;
}

// ---------- classification ----------
/**
 * @param game parseGame() result
 * @param evals array (length plies+1) of { lines: [{score, pv:[uci]}], terminal?: score }
 * @param openings map epd -> [eco, name]
 */
export function reviewGame(game, evals, openings = {}) {
  const out = [];
  let inBook = true;
  let opening = null;
  const startEpd = epd(game.fens[0]);
  const standardStart = startEpd === epd(new Chess().fen());

  for (let i = 0; i < game.plies.length; i++) {
    const ply = game.plies[i];
    const E0 = evals[i], E1 = evals[i + 1];
    const best = E0.lines && E0.lines[0];
    const second = E0.lines && E0.lines[1];
    const bestScore = E0.terminal || (best && best.score) || { cp: 0 };
    const afterScore = E1.terminal || (E1.lines && E1.lines[0] && E1.lines[0].score) || { cp: 0 };
    const bestCp = scoreCp(bestScore);
    const afterCp = -scoreCp(afterScore); // from mover's perspective
    const Ebest = winProb(bestCp);
    const Eafter = winProb(afterCp);
    const isBest = !!best && best.pv && best.pv[0] === ply.uci;
    let loss = isBest ? 0 : Math.max(0, Ebest - Eafter);
    const Esecond = second ? winProb(scoreCp(second.score)) : null;
    const prevCls = out[i - 1] && out[i - 1].cls;

    // book
    const key = epd(ply.after);
    let cls;
    if (inBook && standardStart && openings[key]) {
      cls = 'book';
      opening = { eco: openings[key][0], name: openings[key][1] };
    } else {
      inBook = false;
      if (ply.legal === 1) cls = 'forced';
    }

    // Great ("!"): a critical move, the only one that keeps the result. Either the only good move
    // (every other move gives a lot away), or the only way to punish the opponent's mistake.
    // The second-best move is compared on its own merits, so a clearly won position still counts
    // when only this move keeps the win (the old cap at 97% hid almost all of them).
    const isGreat = () => {
      if (!(isBest || loss <= 0.01) || Esecond === null || Eafter < 0.3 || /#/.test(ply.san)) return false;
      const gap = Ebest - Esecond;
      if (bestScore.mate > 0 && second.score.mate > 0) return false; // several ways to mate
      const punish = prevCls === 'mistake' || prevCls === 'blunder' || prevCls === 'miss';
      if (punish && gap >= 0.1 && Eafter >= 0.5 && Esecond <= 0.9) return true;
      return gap >= 0.12 && Esecond <= 0.9 && !isRecapture(game.plies[i - 1], ply);
    };
    let sac = null;
    if (!cls) {
      if (loss <= 0.02) sac = sacrificeInfo(ply);
      if (sac && Eafter >= 0.45 && (Ebest < 0.97 || (isBest && bestScore.mate > 0 && VAL[sac.type] >= 5))) cls = 'brilliant';
      else if (isGreat()) cls = 'great';
      else if (loss >= 0.1 && Ebest >= 0.6 && (prevCls === 'mistake' || prevCls === 'blunder' || prevCls === 'miss' ||
        (bestScore.mate > 0 && !(afterScore.mate < 0)))) cls = 'miss';
      else if (isBest || loss === 0) cls = 'best';
      else if (loss <= 0.02) cls = 'excellent';
      else if (loss <= 0.05) cls = 'good';
      else if (loss <= 0.1) cls = 'inaccuracy';
      else if (loss <= 0.2) cls = 'mistake';
      else cls = 'blunder';
    }

    // accuracy per move (lichess formula on win% 0..100)
    const diff = Math.max(0, (Ebest - Eafter) * 100);
    const acc = cls === 'book' || cls === 'forced' ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * diff) - 3.1669));
    const cpLoss = Math.max(0, Math.min(1000, clampCp(bestCp) - clampCp(afterCp)));

    out.push({ i, ply, cls, loss, Ebest, Eafter, bestScore, afterScore, best, second, acc, cpLoss: isBest ? 0 : cpLoss, sac,
      bestSan: best ? uciToSan(ply.before, best.pv[0]) : null,
      pvSan: best ? pvToSan(ply.before, best.pv.slice(0, 8)) : [],
      opening: cls === 'book' ? opening : null });
  }

  // summary per colour
  const summary = {};
  for (const color of ['w', 'b']) {
    const mv = out.filter((m) => m.ply.color === color);
    const accs = mv.filter((m) => m.cls !== 'book' && m.cls !== 'forced').map((m) => m.acc);
    const counts = Object.fromEntries(CLASS_ORDER.map((c) => [c, mv.filter((m) => m.cls === c).length]));
    const acpl = mv.length ? mv.reduce((s, m) => s + m.cpLoss, 0) / mv.length : 0;
    summary[color] = {
      accuracy: accs.length ? gameAccuracy(accs) : 100,
      counts,
      acpl,
      rating: estimateRating(acpl, accs.length)
    };
  }
  // white's win% after each ply for the graph
  const graph = [winProb(scoreCp(evals[0].terminal || (evals[0].lines[0] || {}).score) * (game.plies[0] && game.plies[0].color === 'b' ? -1 : 1))];
  for (const m of out) graph.push(m.ply.color === 'w' ? m.Eafter : 1 - m.Eafter);
  return { moves: out, summary, opening, graph };
}

const clampCp = (cp) => Math.max(-1000, Math.min(1000, cp));

function gameAccuracy(accs) {
  const mean = accs.reduce((a, b) => a + b, 0) / accs.length;
  const harm = accs.length / accs.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return (mean + harm) / 2;
}

/** rough performance estimate from average centipawn loss (needs enough moves) */
export function estimateRating(acpl, n) {
  if (n < 8) return null;
  const r = 3100 * Math.exp(-0.0153 * acpl);
  return Math.max(100, Math.min(3200, Math.round(r / 50) * 50));
}

export function uciToSan(fen, uci) {
  if (!uci) return null;
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return m.san;
  } catch (_) { return uci; }
}
export function pvToSan(fen, pv) {
  const c = new Chess(fen), out = [];
  for (const u of pv) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch (_) { break; }
  }
  return out;
}

// ---------- explanations ----------
export function explain(m) {
  const san = m.ply.san, best = m.bestSan;
  const ev = (s, w) => formatScore(s, w);
  const moverWhite = m.ply.color === 'w';
  const bestEval = ev(m.bestScore, moverWhite);
  const allowsMate = m.afterScore && m.afterScore.mate > 0;
  const hang = (m.cls === 'mistake' || m.cls === 'blunder') && !m.sac ? hangingAfter(m.ply.after, m.ply.color)[0] : null;
  switch (m.cls) {
    case 'book': return `${san} to ruch teoretyczny${m.opening ? ` (${m.opening.name})` : ''}.`;
    case 'forced': return `${san} był jedynym legalnym ruchem.`;
    case 'brilliant': return `Genialne! ${san} poświęca ${NAME[m.sac.type]} i to działa.`;
    case 'great': return `${san} to wspaniały ruch: jedyny, który ${m.Eafter > 0.65 ? 'utrzymuje przewagę' : m.Eafter > 0.4 ? 'trzyma równowagę' : 'stawia opór'}.`;
    case 'best': return `${san} to najlepszy ruch.`;
    case 'excellent': return `${san} to bardzo dobry ruch. Silnik minimalnie wolał ${best}.`;
    case 'good': return `${san} jest w porządku, ale ${best} było trochę lepsze.`;
    case 'miss': return m.bestScore.mate > 0
      ? `Przeoczenie! ${best} dawało mata w ${m.bestScore.mate}.`
      : `Przeoczenie! ${best} wykorzystywało błąd przeciwnika (${bestEval}).`;
    default: {
      const lead = { inaccuracy: 'Niedokładność.', mistake: 'Błąd.', blunder: 'Gruby błąd!' }[m.cls];
      if (allowsMate) return `${lead} ${san} pozwala na mata w ${m.afterScore.mate}. Lepsze było ${best}.`;
      if (hang) return `${lead} ${san} oddaje ${NAME[hang.type]}. Lepsze było ${best} (${bestEval}).`;
      return `${lead} Lepsze było ${best} (${bestEval}).`;
    }
  }
}
