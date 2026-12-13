/* Chess FX — tiny UCI wrapper around Stockfish (WASM, runs in a Web Worker inside the extension page). */

export function parseInfo(line) {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const t = line.split(' ');
  const get = (k) => { const i = t.indexOf(k); return i >= 0 ? t[i + 1] : undefined; };
  const depth = +get('depth');
  const multipv = +(get('multipv') || 1);
  const si = t.indexOf('score');
  if (si < 0) return null;
  const score = t[si + 1] === 'mate' ? { mate: +t[si + 2] } : { cp: +t[si + 2] };
  if (t[si + 3] === 'lowerbound' || t[si + 3] === 'upperbound') return null;
  const pv = t.slice(t.indexOf('pv') + 1);
  return { depth, multipv, score, pv };
}

export class Engine {
  constructor(send, multiPv = 2) {
    this.send = send;
    this.multiPv = multiPv;
    this.handlers = new Set();
  }
  static worker(url) {
    const w = new Worker(url);
    const e = new Engine((c) => w.postMessage(c));
    w.onmessage = (ev) => e.feed(String(ev.data));
    e.terminate = () => w.terminate();
    return e;
  }
  feed(text) { for (const line of text.split('\n')) for (const h of [...this.handlers]) h(line.trim()); }
  waitFor(pred) {
    return new Promise((res) => {
      const h = (line) => { if (pred(line)) { this.handlers.delete(h); res(line); } };
      this.handlers.add(h);
    });
  }
  async init() {
    const ok = this.waitFor((l) => l === 'uciok');
    this.send('uci');
    await ok;
    this.send(`setoption name MultiPV value ${this.multiPv}`);
    this.send('setoption name Hash value 64');
    await this.ready();
  }
  async ready() { const r = this.waitFor((l) => l === 'readyok'); this.send('isready'); await r; }
  async newGame() { this.send('ucinewgame'); await this.ready(); }

  /** analyse a FEN; returns { lines: [{score, pv, depth}] } with scores from the side to move */
  analyse(fen, depth) {
    const lines = [];
    const h = (line) => {
      const info = parseInfo(line);
      if (info) lines[info.multipv - 1] = info;
    };
    this.handlers.add(h);
    const done = this.waitFor((l) => l.startsWith('bestmove')).then(() => {
      this.handlers.delete(h);
      return { lines: lines.filter(Boolean) };
    });
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}`);
    return done;
  }
}
