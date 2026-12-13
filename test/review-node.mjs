import { spawn } from 'child_process';
import fs from 'fs';
import { Engine } from '../engine.js';
import { parseGame, reviewGame, explain, terminalScore, CLASSES } from '../review.js';
import { Chess } from '../lib/chess.js';
const openings = JSON.parse(fs.readFileSync(new URL('../data/openings.json', import.meta.url)));
const p = spawn('node', [new URL('../engine/stockfish-19-lite-single.js', import.meta.url).pathname]);
const eng = new Engine((c) => p.stdin.write(c + '\n'));
let buf = ''; p.stdout.on('data', (d) => { buf += d; const i = buf.lastIndexOf('\n'); if (i >= 0) { eng.feed(buf.slice(0, i)); buf = buf.slice(i + 1); } });
const pgn = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : `[Event "Opera Game"]
[White "Morphy"]
[Black "Duke & Count"]
[Result "1-0"]
1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
const depth = +(process.argv[3] || 14);
await eng.init(); await eng.newGame();
const g = parseGame(pgn);
const t0 = Date.now(); const evals = [];
for (const fen of g.fens) {
  const term = terminalScore(new Chess(fen));
  evals.push(term ? { lines: [], terminal: term } : await eng.analyse(fen, depth));
}
const r = reviewGame(g, evals, openings);
console.log('time', Date.now() - t0, 'ms, opening:', r.opening && r.opening.name);
for (const m of r.moves) console.log(String(Math.floor(m.i / 2) + 1).padStart(3), m.ply.color, m.ply.san.padEnd(7), CLASSES[m.cls].label.padEnd(14), 'loss', m.loss.toFixed(3), '|', explain(m));
for (const c of ['w', 'b']) console.log(c, 'acc', r.summary[c].accuracy.toFixed(1), 'rating', r.summary[c].rating, JSON.stringify(r.summary[c].counts));
p.kill();
