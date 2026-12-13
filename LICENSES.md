# Chess Visuals – użyte komponenty open source

Kod Chess Visuals jest na licencji GPL-3.0 (plik LICENSE). Poniżej części innych autorów, każda na swojej licencji.

| Komponent | Licencja | Gdzie |
|---|---|---|
| Stockfish 19 (stockfish.js, lite single-threaded WASM) | GPL-3.0 | engine/ (pełny tekst: engine/COPYING-stockfish.txt) |
| chess.js 1.4.0 | BSD-2-Clause | lib/ (lib/LICENSE-chess.js) |
| Baza debiutów lichess-org/chess-openings | CC0 | data/openings.json |
| Tailwind CSS 4 (skompilowane do ui.css) | MIT | ui.css (licenses/LICENSE-tailwindcss.txt) |
| daisyUI 5 (skompilowane do ui.css) | MIT | ui.css (licenses/LICENSE-daisyui.txt) |
| Lucide icons (podzbiór) | ISC | icons.js (licenses/LICENSE-lucide.txt) |
| Figury cburnett (lichess, autor Colin M.L. Burnett) | GPLv2+ | pieces/cburnett/ (zapasowe figury offline) |
| go-webview2 (okno loadera) | MIT | loader/ (licenses/LICENSE-go-webview2.txt) |
| go-winloader (zależność go-webview2) | ISC | loader/ (licenses/LICENSE-go-winloader.txt) |
| golang.org/x/sys | BSD-3-Clause | loader/ (licenses/LICENSE-golang-x-sys.txt) |
| Fonty z @fontsource (Inter, Orbitron, Press Start 2P, Bangers, JetBrains Mono, Caveat, Comic Neue, Righteous, Cinzel, Noto Sans Symbols 2) | SIL OFL 1.1 | fonts/ (pliki LICENSE-*) |

Rozszerzenie zawiera Stockfisha na licencji GPL-3.0. Jeśli będziesz je rozpowszechniać, udostępniaj też kod źródłowy na zasadach GPL.

Grafiki plansz i figur chess.com nie są dołączone do rozszerzenia. Strony rozszerzenia (podgląd, analiza) ładują je na żywo z serwera images.chesscomfiles.com, tak jak robi to sama strona chess.com. Gdy serwer jest niedostępny, używane są figury cburnett i plansza rysowana w CSS.
