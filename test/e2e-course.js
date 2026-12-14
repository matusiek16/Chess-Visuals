// Learn → Course: walks through EVERY lesson the way a user would (stars, captures, lines, choices, puzzles, and the
// "play it out" steps against Stockfish, with a second Stockfish playing our side), and checks the content itself:
// Stockfish must agree that every accepted move and every move of a line we teach loses at most a little.
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/course/';
const ONLY = process.argv[2]; // optional lesson id
(async () => {
  fs.rmSync(OUT + 'profile', { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile', { headless: false, deviceScaleFactor: 1,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 1440, height: 900 } });
  const h = require('crypto').createHash('sha256').update(Buffer.from(require(EXT + '/manifest.json').key, 'base64')).digest('hex').slice(0, 32);
  const id = [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
  await new Promise((r) => setTimeout(r, 800));
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  let fails = 0;
  const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(cond ? 'ok  ' : 'FAIL', name, extra); };
  await p.goto(`chrome-extension://${id}/course.html`); await p.waitForFunction(() => window.__course);
  ok('course opens on the first lesson', await p.evaluate(() => window.__course.st.lesson.id === 'rook'));

  // a second engine for "our" side and for the content check
  await p.evaluate(async () => {
    const { Engine } = await import('./engine.js');
    const e = Engine.worker('engine/stockfish-19-lite-single.js'); e.multiPv = 1; await e.init();
    window.__me = e;
  });
  const lessons = await p.evaluate(() => window.__course.LESSONS.map((l) => ({ id: l.id, steps: l.steps.map((s) => s.t) })));
  for (const l of lessons) {
    if (ONLY && l.id !== ONLY) continue;
    await p.evaluate((lid) => window.__course.openLesson(lid), l.id);
    for (let i = 0; i < l.steps.length; i++) {
      const kind = l.steps[i];
      const res = await p.evaluate(async ([kind]) => { try {
        const C = window.__course, st = C.st, s = st.lesson.steps[st.step];
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const until = async (f, ms = 20000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) return false; await sleep(50); } return true; };
        const cp = (sc) => (sc.mate !== undefined ? Math.sign(sc.mate || -1) * (10000 - Math.abs(sc.mate) * 10) : sc.cp);
        const { Chess } = await import('./lib/chess.js');
        const evalOf = async (fen) => { const c = new Chess(fen); if (c.isCheckmate()) return -10000; if (c.isDraw()) return 0; const r = await window.__me.analyse(fen, 14); return cp(r.lines[0].score); };
        const loss = async (fen, san) => { const c = new Chess(fen); const best = await evalOf(fen); c.move(san); return best - -(await evalOf(c.fen())); };
        const notes = [];
        if (kind === 'info') { return { ok: st.solved, notes }; }
        if (kind === 'stars' || kind === 'capture') {
          for (const target of (kind === 'stars' ? s.stars : Object.keys(s.targets))) {
            // shortest route to the next star (a pawn needs several moves)
            const prev = new Map([[st.pos.at, null]]), q = [st.pos.at];
            while (q.length && !prev.has(target)) { const a = q.shift(); for (const d of new C.Mini(st.pos.type, a, st.pos.targets).dests()) if (!prev.has(d)) { prev.set(d, a); q.push(d); } }
            if (!prev.has(target)) return { ok: false, notes: ['cannot reach ' + target + ' from ' + st.pos.at] };
            const path = []; for (let x = target; x !== st.pos.at; x = prev.get(x)) path.unshift(x);
            for (const x of path) st.sub.onMove(st.pos.at, x);
          }
          return { ok: st.solved, notes };
        }
        if (kind === 'choose') {
          for (const san of s.accept) { const lo = await loss(s.fen, san); notes.push(`${san} loses ${lo}`); if (lo > 80) return { ok: false, notes }; }
          // a wrong move is refused
          const c = new Chess(s.fen); const bad = c.moves().find((m) => !s.accept.includes(m));
          const mv = new Chess(s.fen).move(bad);
          st.sub.onMove(mv.from, mv.to, mv.promotion);
          if (st.solved) return { ok: false, notes: ['wrong move accepted: ' + bad] };
          await until(() => !st.busy);
          const good = new Chess(s.fen).move(s.accept[0]);
          st.sub.onMove(good.from, good.to, good.promotion);
          return { ok: st.solved, notes };
        }
        if (kind === 'move') {
          // content: every move of ours in the line is good
          const c = new Chess(s.fen), you = s.you || c.turn();
          for (const san of s.line) {
            if (c.turn() === you && !s.demo) { const lo = await loss(c.fen(), san); if (lo > 80) return { ok: false, notes: [`${san} loses ${lo}`] }; }
            c.move(san);
          }
          while (!st.solved) {
            await until(() => !st.busy && st.sub && st.pos.turn() === st.you);
            const u = st.sub.line[st.sub.i];
            await st.sub.onMove(u.slice(0, 2), u.slice(2, 4), u[4]);
            await sleep(30);
          }
          return { ok: st.solved, notes };
        }
        if (kind === 'puzzles') {
          await until(() => st.sub && st.sub.line);
          let n = 0;
          while (!st.solved && n < 60) {
            if (!(await until(() => (st.solved) || (!st.busy && st.sub && st.sub.line && st.pos.turn() === st.you), 8000))) return { ok: false, notes: ['stuck'] };
            if (st.solved) break;
            const u = st.sub.line[st.sub.i];
            await st.sub.onMove(u.slice(0, 2), u.slice(2, 4), u[4]); n++;
            await sleep(30);
          }
          return { ok: st.solved, notes: [n + ' moves'] };
        }
        if (kind === 'play') {
          const start = await evalOf(s.fen);
          notes.push('start eval ' + start);
          if (start < 300) return { ok: false, notes };
          let moves = 0;
          while (!st.solved && st.sub && st.sub.input !== false && moves < 60) {
            if (!(await until(() => st.solved || (st.sub && st.sub.input === false) || (!st.busy && st.pos.turn() === st.you), 30000))) return { ok: false, notes: ['stuck'] };
            if (st.solved || st.sub.input === false) break;
            const r = await window.__me.analyse(st.pos.fen(), 16);
            const u = r.lines[0].pv[0];
            await st.sub.onMove(u.slice(0, 2), u.slice(2, 4), u[4]); moves++;
          }
          notes.push(moves + ' of ' + s.max + ' moves', document.querySelector('#msg').textContent, st.pos.history().join(' '));
          return { ok: st.solved, notes };
        }
        return { ok: false, notes: ['unknown kind'] };
      } catch (e) { return { ok: false, notes: ['threw: ' + e.message, JSON.stringify({ i: window.__course.st.sub && window.__course.st.sub.i, line: window.__course.st.sub && window.__course.st.sub.line, solved: window.__course.st.solved })] }; }
      }, [kind]);
      ok(`${l.id} #${i + 1} ${kind}`, res.ok, res.notes.join(' | '));
      if (!res.ok) await p.screenshot({ path: OUT + `fail-${l.id}-${i}.png` });
      const more = await p.evaluate(() => { const C = window.__course; if (C.st.step < C.st.lesson.steps.length - 1) { C.next(); return true; } return false; });
      if (!more) break;
    }
    ok(`${l.id} marked done`, await p.evaluate((lid) => !!window.__course.progress.done[lid], l.id));
  }
  if (!ONLY) {
    // progress survives a reload, and the sidebar shows it
    await p.reload(); await p.waitForFunction(() => window.__course);
    const n = await p.evaluate(() => document.querySelectorAll('#toc .ls.done').length);
    ok('progress kept after reload', n === lessons.length, `${n}/${lessons.length}`);
    await p.goto(`chrome-extension://${id}/course.html#lesson=fork`); await p.waitForFunction(() => window.__course);
    ok('#lesson= opens that lesson', await p.evaluate(() => window.__course.st.lesson.id === 'fork'));
    await p.screenshot({ path: OUT + 'course.png' });
  }
  ok('no page errors', !errs.length, JSON.stringify(errs));
  console.log(fails ? `FAILED ${fails}` : 'all ok', 'errors', errs);
  await ctx.close();
})();
