/* Chess FX — board look for the extension's own pages (options preview + analysis).
 * Piece sets and boards are chess.com's own images, loaded live from chess.com's image server
 * (not shipped inside the extension). If that server is unreachable we fall back to the bundled
 * open-source "cburnett" pieces and a CSS board.
 */
(function (g) {
  const CDN = 'https://images.chesscomfiles.com/chess-themes';
  const PIECE_SETS = ['neo', 'classic', 'wood', 'glass', 'gothic', 'game_room', 'alpha', 'bases', 'book', 'bubblegum', 'cases', 'club',
    'condal', 'dash', 'graffiti', 'icy_sea', 'light', 'lolz', 'marble', 'maya', 'metal', 'nature', 'neon', 'neo_wood', 'newspaper',
    'ocean', 'sky', 'space', 'tigers', 'tournament', 'vintage', '8_bit'];
  const BOARDS = ['green', 'brown', 'blue', 'dark_wood', 'glass', 'marble', 'icy_sea', 'neon', 'tournament', 'walnut', 'purple', 'orange',
    'red', 'sky', 'light', 'bases', 'bubblegum', 'burled_wood', 'graffiti', 'lolz', 'metal', 'newspaper', 'overlay', 'parchment', 'sand',
    'stone', 'tan', 'translucent', '8_bit'];
  const nice = (s) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace('8 Bit', '8-bit').replace('Neo Wood', 'Neo Wood');
  const local = (p) => { try { if (g.chrome && chrome.runtime && chrome.runtime.getURL) return chrome.runtime.getURL(p); } catch (_) {} return p; };

  let cdn = null;
  function probe() {
    if (cdn) return cdn;
    cdn = new Promise((res) => {
      const img = new Image();
      const t = setTimeout(() => res(false), 4000);
      img.onload = () => { clearTimeout(t); res(true); };
      img.onerror = () => { clearTimeout(t); res(false); };
      img.src = `${CDN}/pieces/neo/150/wp.png`;
    });
    return cdn;
  }

  /** Writes a <style> that positions squares, draws the board and sets piece images for #id */
  async function apply(boardEl, S, opts = {}) {
    const id = boardEl.id;
    const online = await probe();
    const set = S.viewPieces || 'neo', theme = S.viewBoard || 'green';
    const useLocalPieces = set === 'cburnett' || !online;
    const useCssBoard = theme === 'css' || !online;
    const css = [];
    for (let f = 1; f <= 8; f++) for (let r = 1; r <= 8; r++) {
      css.push(`#${id} .square-${f}${r}{left:${(f - 1) * 12.5}%;top:${(8 - r) * 12.5}%}`);
      css.push(`#${id}.flipped .square-${f}${r}{left:${(8 - f) * 12.5}%;top:${(r - 1) * 12.5}%}`);
    }
    for (const c of 'wb') for (const t of 'pnbrqk') {
      const url = useLocalPieces ? local(`pieces/cburnett/${c}${t}.svg`) : `${CDN}/pieces/${set}/150/${c}${t}.png`;
      css.push(`#${id} .piece.${c}${t}{background-image:url("${url}")}`);
    }
    css.push(useCssBoard
      ? `#${id}{background:conic-gradient(#ebecd0 25%,#739552 0 50%,#ebecd0 0 75%,#739552 0) 0 0/25% 25%}`
      : `#${id}{background:#739552 url("${CDN}/boards/${theme}/150.png") 0 0/100% 100% no-repeat}`);
    css.push(`#${id} .coordinates{display:${S.viewCoords === false ? 'none' : 'block'}}`);
    let el = document.getElementById('cfx-view-' + id);
    if (!el) { el = document.createElement('style'); el.id = 'cfx-view-' + id; document.head.appendChild(el); }
    el.textContent = css.join('\n');
    return { online, pieces: useLocalPieces ? 'cburnett' : set, board: useCssBoard ? 'css' : theme };
  }

  g.CFXBoard = {
    apply, probe,
    PIECE_OPTS: [...PIECE_SETS.map((p) => [p, nice(p)]), ['cburnett', 'Lokalne (cburnett, offline)']],
    BOARD_OPTS: [...BOARDS.map((b) => [b, nice(b)]), ['css', 'Prosta zielona (offline)']]
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
