// Capture detection in the ways chess.com can update the DOM: drag (class "dragging"), drag ghost, click-move,
// victim removed in a later task, en passant, re-render of the whole board (must NOT fire)
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const EXT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/s/015165839738/scratchpad/';
(async () => {
  fs.rmSync(OUT + 'profile8', { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(OUT + 'profile8', { headless: false,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 700, height: 600 } });
  await ctx.route('https://www.chess.com/**', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(__dirname + '/chesscom-mock.html', 'utf8') }));
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.text().includes('[Chess Essentials]')) logs.push(m.text().replace('[Chess Essentials] ', '')); });
  const logs = [];
  await page.goto('https://www.chess.com/game/live/1'); await page.waitForTimeout(700);
  await page.evaluate(() => localStorage.setItem('cfxDebug', '1'));
  const fx = () => page.evaluate(() => document.querySelector('.cfx-layer').children.length);
  const setup = (pieces) => page.evaluate((ps) => {
    const b = document.querySelector('wc-chess-board');
    b.querySelectorAll('.piece').forEach((p) => p.remove());
    for (const [t, sq] of ps) { const d = document.createElement('div'); d.className = `piece ${t} square-${sq}`; b.appendChild(d); }
  }, pieces);
  const at = (sq) => `wc-chess-board .piece.square-${sq}`;
  const run = async (name, fn) => {
    await setup([['wk', '51'], ['bk', '58'], ['wn', '33'], ['bp', '54'], ['wp', '55'], ['bp', '47'], ['bq', '44']]);
    await page.waitForTimeout(150); logs.length = 0;
    await page.evaluate(() => document.querySelector('.cfx-layer').replaceChildren());
    await fn(); await page.waitForTimeout(120);
    console.log(name.padEnd(34), 'effects:', await fx(), '|', logs.join(', ') || '-');
  };
  const sel = (sq) => `wc-chess-board .piece.square-${sq}`;
  await run('drag (dragging class) Nc3xe4', () => page.evaluate(async () => {
    const n = document.querySelector('.piece.square-33'); n.classList.add('dragging');
    await new Promise((r) => setTimeout(r, 60));
    document.querySelector('.piece.square-54').remove(); n.classList.replace('square-33', 'square-54'); n.classList.remove('dragging');
  }));
  await run('drag with ghost element', () => page.evaluate(async () => {
    const b = document.querySelector('wc-chess-board');
    const g = document.createElement('div'); g.className = 'piece wn square-33 dragging'; b.appendChild(g);
    await new Promise((r) => setTimeout(r, 60));
    g.remove(); document.querySelector('.piece.square-54').remove(); document.querySelector('.piece.square-33').classList.replace('square-33', 'square-54');
  }));
  await run('click move Nc3xd5? no: Nxe4 one task', () => page.evaluate(() => {
    document.querySelector('.piece.square-54').remove(); document.querySelector('.piece.square-33').classList.replace('square-33', 'square-54');
  }));
  await run('victim removed in a later task', () => page.evaluate(async () => {
    document.querySelector('.piece.square-33').classList.replace('square-33', 'square-54');
    await new Promise((r) => setTimeout(r, 80));
    [...document.querySelectorAll('.piece.square-54')].find((p) => p.classList.contains('bp')).remove();
  }));
  await run('black Qxe4? Qd4xe5 (black captures)', () => page.evaluate(() => {
    document.querySelector('.piece.square-55').remove(); document.querySelector('.piece.square-44').classList.replace('square-44', 'square-55');
  }));
  await run('en passant e5xd6', () => page.evaluate(async () => {
    const b = document.querySelector('wc-chess-board');
    const p = document.querySelector('.piece.square-47'); p.classList.replace('square-47', 'square-45');
    await new Promise((r) => setTimeout(r, 60));
    document.querySelector('.piece.square-45').remove(); document.querySelector('.piece.square-55').classList.replace('square-55', 'square-46');
  }));
  await run('full re-render (no capture)', () => page.evaluate(() => {
    const b = document.querySelector('wc-chess-board'); const ps = [...b.querySelectorAll('.piece')];
    ps.forEach((p) => p.remove()); ps.forEach((p) => b.appendChild(p.cloneNode()));
  }));
  await run('quiet move (no capture)', () => page.evaluate(() => document.querySelector('.piece.square-33').classList.replace('square-33', 'square-25')));
  console.log('errors', errs);
  await ctx.close();
})();
