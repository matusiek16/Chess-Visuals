/* Chess Essentials — interactive board for the Learn pages (course, coach). Runs only in extension pages.
 * Pieces are <div class="piece wq square-41"> like on chess.com, so the extension's own move effects
 * (content.js) play on these boards too. Input: click-click or drag (with the "dragging" class).
 */
import { Chess } from './lib/chess.js';

export const sqId = (sq) => `${sq.charCodeAt(0) - 96}${sq[1]}`;

export class LBoard {
  /**
   * @param el      the <wc-chess-board> element
   * @param o.chess () => Chess  position used for legal moves
   * @param o.canMove (color) => bool  whether the user may move pieces of this colour now
   * @param o.onMove (from, to, promotion) => bool  called for a legal move; return false to refuse it
   * @param o.fx    () => bool  play moves as DOM moves (effects) instead of a rebuild
   */
  constructor(el, o) {
    this.el = el; this.o = o; this.orient = 'w'; this.sel = null; this.drag = null; this.free = false;
    if (!el.querySelector('svg.coordinates')) el.insertAdjacentHTML('beforeend', '<svg class="coordinates" viewBox="0 0 100 100"></svg>');
    el.insertAdjacentHTML('beforeend', '<svg class="arrows" viewBox="0 0 100 100"></svg>');
    this.svgArrows = el.querySelector('svg.arrows');
    this._input();
    this.coords();
  }
  get chess() { return this.o.chess(); }
  elAt(sq) { return this.el.querySelector(`.piece.square-${sqId(sq)}:not(.dragging)`) || this.el.querySelector(`.piece.square-${sqId(sq)}`); }
  clear(cls) { this.el.querySelectorAll('.' + cls.split(' ')[0]).forEach((e) => { if (e.matches('.' + cls.split(' ').join('.'))) e.remove(); }); }
  addSq(cls, sq, html) {
    const d = document.createElement('div');
    d.className = `${cls} square-${sqId(sq)}`;
    if (html) d.innerHTML = html;
    const under = /^(highlight|mark)/.test(cls);
    this.el.insertBefore(d, under ? this.el.firstChild : this.el.querySelector('svg.coordinates'));
    return d;
  }
  setOrientation(c) { this.orient = c; this.el.classList.toggle('flipped', c === 'b'); this.coords(); this.arrows(this._arrows || []); }
  coords() {
    const svg = this.el.querySelector('svg.coordinates'), fl = this.orient === 'b';
    let h = '';
    for (let i = 0; i < 8; i++) {
      const rank = fl ? i + 1 : 8 - i, file = fl ? 8 - i : i + 1;
      h += `<text x="0.75" y="${3.5 + i * 12.5}" font-size="2.8" class="coordinate-${i % 2 ? 'dark' : 'light'}">${rank}</text>`;
      h += `<text x="${10 + i * 12.5}" y="99" font-size="2.8" class="coordinate-${i % 2 ? 'light' : 'dark'}">${'abcdefgh'[file - 1]}</text>`;
    }
    svg.innerHTML = h;
  }
  /** redraw every piece from a FEN (or from an array of {square, color, type} when kings are left out) */
  render(fen) { this.renderPieces(new Chess(fen).board().flat().filter(Boolean)); }
  /** pieces: [{ square, color, type }] */
  renderPieces(pieces) {
    this.el.querySelectorAll('.piece').forEach((e) => e.remove());
    const frag = document.createDocumentFragment();
    for (const p of pieces) {
      const d = document.createElement('div');
      d.className = `piece ${p.color}${p.type} square-${sqId(p.square)}`;
      frag.appendChild(d);
    }
    this.el.insertBefore(frag, this.el.querySelector('svg.coordinates'));
  }
  /** play a chess.js move on the DOM, the way chess.com does it, so move effects can play */
  play(mv, fenAfter) {
    const mover = this.elAt(mv.from);
    if ((this.o.fx && !this.o.fx()) || !mover) return fenAfter ? this.render(fenAfter) : undefined;
    if (mv.captured) {
      const capSq = mv.flags.includes('e') ? mv.to[0] + mv.from[1] : mv.to;
      const v = this.el.querySelector(`.piece.square-${sqId(capSq)}`);
      if (v && v !== mover) v.remove();
    }
    mover.className = mover.className.replace(/square-\d\d/, `square-${sqId(mv.to)}`);
    if (mv.flags.includes('k') || mv.flags.includes('q')) {
      const rank = mv.from[1], short = mv.flags.includes('k');
      const rook = this.elAt((short ? 'h' : 'a') + rank);
      if (rook) rook.className = rook.className.replace(/square-\d\d/, `square-${sqId((short ? 'f' : 'd') + rank)}`);
    }
    if (mv.promotion) mover.className = mover.className.replace(/\b([wb])p\b/, `$1${mv.promotion}`);
  }
  lastMove(mv) {
    this.clear('highlight');
    if (!mv) return;
    for (const sq of [mv.from, mv.to]) this.addSq('highlight', sq).style.background = 'rgba(255,255,51,.42)';
  }
  check() {
    this.clear('mark check');
    const c = this.chess;
    if (!c.inCheck()) return;
    for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === c.turn()) this.addSq('mark check', p.square);
  }
  /** arrows: [[from, to, colour?]] */
  arrows(list) {
    this._arrows = list;
    const pt = (sq) => {
      const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1, fl = this.orient === 'b';
      return [((fl ? 7 - f : f) + 0.5) * 12.5, ((fl ? r : 7 - r) + 0.5) * 12.5];
    };
    this.svgArrows.innerHTML = list.map(([a, b, col = 'rgba(255,170,0,.85)']) => {
      const [x1, y1] = pt(a), [x2, y2] = pt(b);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const head = 4.2, w = 1.35, hw = 3.1, sx = x1 + ux * 3, sy = y1 + uy * 3, ex = x2 - ux * head, ey = y2 - uy * head;
      const nx = -uy, ny = ux;
      const p = [[sx + nx * w, sy + ny * w], [ex + nx * w, ey + ny * w], [ex + nx * hw, ey + ny * hw], [x2, y2],
        [ex - nx * hw, ey - ny * hw], [ex - nx * w, ey - ny * w], [sx - nx * w, sy - ny * w]];
      return `<polygon points="${p.map((q) => q.map((v) => v.toFixed(2)).join(',')).join(' ')}" fill="${col}"/>`;
    }).join('');
  }
  marks(list) { // [[square, 'good'|'bad'|'tip'|'target']]
    this.clear('mark');
    for (const [sq, k] of list) this.addSq('mark ' + k, sq);
  }
  stars(squares) {
    this.clear('star');
    for (const sq of squares) this.addSq('star', sq, '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z"/></svg>');
  }

  // ---------------------------------------------------------------- input
  squareAt(x, y) {
    const r = this.el.getBoundingClientRect();
    const col = Math.floor(((x - r.left) / r.width) * 8), row = Math.floor(((y - r.top) / r.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const fl = this.orient === 'b', f = fl ? 7 - col : col, rk = fl ? row : 7 - row;
    return 'abcdefgh'[f] + (rk + 1);
  }
  select(sq) {
    this.sel = sq; this.clear('hint'); this.clear('capture-hint');
    for (const m of this.chess.moves({ square: sq, verbose: true })) this.addSq(m.captured ? 'capture-hint' : 'hint', m.to);
  }
  unselect() { this.sel = null; this.clear('hint'); this.clear('capture-hint'); }
  async attempt(from, to) {
    const legal = this.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return false;
    let promo;
    if (legal.some((m) => m.promotion)) {
      promo = this.o.autoPromote ? this.o.autoPromote(from, to) : null;
      if (!promo) promo = await this.pickPromotion(to, legal[0].color);
      if (!promo) return true; // cancelled: the click is used up, nothing moves
    }
    this.unselect();
    this.o.onMove(from, to, promo);
    return true;
  }
  pickPromotion(sq, color) {
    return new Promise((res) => {
      const box = document.createElement('div');
      box.className = 'promo-pick';
      const f = sq.charCodeAt(0) - 97, fl = this.orient === 'b';
      box.style.left = ((fl ? 7 - f : f) * 12.5) + '%';
      if ((color === 'w') === fl) { box.style.top = 'auto'; box.style.bottom = '0'; box.style.flexDirection = 'column-reverse'; }
      box.innerHTML = ['q', 'n', 'r', 'b'].map((t) => `<button data-t="${t}" class="piece ${color}${t}" style="position:static;width:100%;height:auto;aspect-ratio:1"></button>`).join('');
      const close = (v) => { box.remove(); document.removeEventListener('pointerdown', out, true); res(v); };
      const out = (e) => { if (!box.contains(e.target)) close(null); };
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) close(b.dataset.t); });
      this.el.appendChild(box);
      setTimeout(() => document.addEventListener('pointerdown', out, true));
    });
  }
  _input() {
    const el = this.el;
    el.addEventListener('pointerdown', async (e) => {
      if (e.button !== 0 || e.target.closest('.promo-pick')) return;
      const sq = this.squareAt(e.clientX, e.clientY);
      if (!sq) return;
      const p = this.chess.get(sq);
      const mine = p && this.o.canMove(p.color) && p.color === this.chess.turn();
      if (this.sel && this.sel !== sq && !mine) { const s = this.sel; if (await this.attempt(s, sq)) return; }
      if (!mine) { this.unselect(); return; }
      this.select(sq);
      const pe = this.elAt(sq);
      if (!pe) return;
      const r = el.getBoundingClientRect(), s = r.width / 8, fl = this.orient === 'b';
      const f = sq.charCodeAt(0) - 97, rk = +sq[1] - 1;
      this.drag = { sq, el: pe, ox: r.left + ((fl ? 7 - f : f) + 0.5) * s, oy: r.top + ((fl ? rk : 7 - rk) + 0.5) * s };
      el.setPointerCapture(e.pointerId);
      pe.classList.add('dragging');
      pe.style.transform = `translate(${e.clientX - this.drag.ox}px, ${e.clientY - this.drag.oy}px)`;
    });
    el.addEventListener('pointermove', (e) => {
      if (this.drag) this.drag.el.style.transform = `translate(${e.clientX - this.drag.ox}px, ${e.clientY - this.drag.oy}px)`;
    });
    el.addEventListener('pointerup', (e) => {
      if (!this.drag) return;
      const d = this.drag; this.drag = null;
      d.el.style.transform = '';
      d.el.classList.remove('dragging');
      const sq = this.squareAt(e.clientX, e.clientY);
      if (sq && sq !== d.sq) this.attempt(d.sq, sq);
    });
  }
}

/** the board CSS the Learn pages share (positions come from boardview.js) */
export const BOARD_CSS = `
  .lb { display: block; position: relative; width: 100%; aspect-ratio: 1; border-radius: 6px; user-select: none; touch-action: none; }
  .lb .piece { position: absolute; width: 12.5%; height: 12.5%; background-size: 100% 100%; cursor: grab; transition: left .15s ease, top .15s ease; }
  .lb .piece.dragging { transition: none; z-index: 120; cursor: grabbing; }
  .lb .highlight, .lb .hint, .lb .capture-hint, .lb .mark, .lb .star { position: absolute; width: 12.5%; height: 12.5%; pointer-events: none; }
  .lb .hint { background-color: rgba(0,0,0,.16); background-clip: content-box; border-radius: 50%; padding: 4.2%; box-sizing: border-box; }
  .lb .capture-hint { border: 5px solid rgba(0,0,0,.16); border-radius: 50%; box-sizing: border-box; }
  .lb .mark.good { background: rgba(129,182,76,.55); } .lb .mark.bad { background: rgba(235,97,80,.6); }
  .lb .mark.tip { box-shadow: inset 0 0 0 4px #f6c431; background: rgba(246,196,49,.25); }
  .lb .mark.target { box-shadow: inset 0 0 0 4px rgba(91,139,214,.9); }
  .lb .mark.check { background: radial-gradient(circle, rgba(255,40,40,.9) 0, rgba(255,40,40,.5) 35%, transparent 72%); }
  .lb .star { display: grid; place-items: center; z-index: 5; }
  .lb .star svg { width: 55%; height: 55%; fill: #f6c431; stroke: #8a5a00; stroke-width: 1; filter: drop-shadow(0 2px 2px rgba(0,0,0,.35)); animation: lb-star 1.6s ease-in-out infinite; }
  @keyframes lb-star { 50% { transform: scale(1.12) rotate(8deg); } }
  .lb .coordinates, .lb .arrows { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .lb .arrows { z-index: 110; }
  .lb .coordinates text { font-weight: 700; }
  .lb .coordinate-light { fill: rgba(0,0,0,.5); } .lb .coordinate-dark { fill: rgba(255,255,255,.85); }
  .lb .promo-pick { position: absolute; top: 0; width: 12.5%; z-index: 130; display: flex; flex-direction: column; background: #fff; border-radius: 4px; box-shadow: 0 6px 24px rgba(0,0,0,.5); }
  .lb .promo-pick button { border: 0; background-color: transparent; cursor: pointer; }
  .lb .promo-pick button:hover { background-color: #e8e8e8; }
`;
