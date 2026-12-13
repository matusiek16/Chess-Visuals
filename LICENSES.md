# Chess Essentials – open source components

Chess Essentials code is licensed under GPL-3.0 (see LICENSE). Third-party parts are listed below, each under its own license.

| Component | License | Where |
|---|---|---|
| Stockfish 19 (stockfish.js, lite single-threaded WASM) | GPL-3.0 | engine/ (full text: engine/COPYING-stockfish.txt) |
| chess.js 1.4.0 | BSD-2-Clause | lib/ (lib/LICENSE-chess.js) |
| lichess-org/chess-openings database | CC0 | data/openings.json |
| Lichess puzzle database (database.lichess.org, a selection) | CC0 | data/puzzles.json |
| Tailwind CSS 4 (compiled into ui.css) | MIT | ui.css (licenses/LICENSE-tailwindcss.txt) |
| daisyUI 5 (compiled into ui.css) | MIT | ui.css (licenses/LICENSE-daisyui.txt) |
| Lucide icons (subset) | ISC | icons.js (licenses/LICENSE-lucide.txt) |
| cburnett pieces (lichess, by Colin M.L. Burnett) | GPLv2+ | pieces/cburnett/ (offline fallback pieces) |
| go-webview2 (loader window) | MIT | loader/ (licenses/LICENSE-go-webview2.txt) |
| go-winloader (go-webview2 dependency) | ISC | loader/ (licenses/LICENSE-go-winloader.txt) |
| golang.org/x/sys | BSD-3-Clause | loader/ (licenses/LICENSE-golang-x-sys.txt) |
| Fonts from @fontsource (Inter, Orbitron, Press Start 2P, Bangers, JetBrains Mono, Caveat, Comic Neue, Righteous, Cinzel, Noto Sans Symbols 2) | SIL OFL 1.1 | fonts/ (LICENSE-* files) |

The extension includes Stockfish under GPL-3.0. If you distribute it, share the source code under the GPL as well.

chess.com board and piece images are not bundled with the extension. The extension's pages (preview, analysis) load them live from images.chesscomfiles.com, the same way chess.com itself does. When the server is unavailable, the cburnett pieces and a CSS-drawn board are used.
