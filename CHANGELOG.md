# Changelog

## 2.9.0

- New in Learn: **Chess course**. 30 free lessons in five chapters (the basics, checkmating, tactics, openings, endgames), with exercises on the board: collect stars with a piece, play the lines, choose a good move, solve puzzles from the bundled Lichess database, and play out mates and endgames against Stockfish. Every position and line is checked by Stockfish in the tests. Progress is saved, and `course.html#lesson=…` opens a lesson.
- New in Learn: **Play the coach**. Unlimited games against Stockfish at 11 levels. The coach rates each move, explains mistakes with the better move, offers a takeback, warns when a piece is hanging and when the opponent slips, gives hints, and keeps your record per level. An unfinished game is kept, and a finished one opens in the Analyzer.
- New in Learn: **What to practise**. Reviews your last 10–50 finished chess.com games (public API, Stockfish in the browser, results cached on this computer) and turns them into a plan with links to lessons and puzzle themes, charts by phase and by kind of mistake, opening tables, and your own worst moves as puzzles.
- The Learn pages share a tab bar; puzzles accept `#theme=…`; the settings page and the mini menu link the new pages (a saved mini menu gets them next to Puzzles once).

## 2.8.2

- Fix: the "Game Review – Chess Essentials" button could appear twice in the game-over window. When chess.com redraws the window and swaps its own button for a new one, the old copy is now removed.

## 2.8.1

- Fix: with liquid glass, light cards on the dark page (the coach's speech bubble in "Play with coach", tooltips, white cards) turned see-through and purple, with hard-to-read text and a tail that stayed white. They now keep their solid look.

## 2.8.0

- **Chess Visuals is now Chess Essentials.** The new name everywhere: the extension, its pages, the toolbar menu, the review button tag, the loader and the release files.
- Nothing to do for existing users: the extension ID, your settings, your puzzle rating and the install folder stay the same. Older installs keep using `%LOCALAPPDATA%\ChessVisuals`; new installs go to `%LOCALAPPDATA%\ChessEssentials`.
- The Windows loader is now `ChessEssentialsLoader.exe` (loader 1.2.0). Releases also carry it under the old name, so old download links keep working. Its login entry replaces the old one, so it never starts twice.
- The automatic settings backup is now `Downloads/Chess Essentials/chess-essentials-ustawienia.json`. An older backup file still loads.

## 2.7.0

- New: **Settings → Mini menu**. Choose what the toolbar popup shows: switch each row on or off and set the order with the arrows, with a live preview of the popup next to it. Extra rows to add: piece landing, pieces, accent colour, button corners, shortcuts, FPS counter and the second Game Review button. The default menu is the same as before, and "Defaults" brings it back.

## 2.6.0

- New: **Learn** section with **unlimited puzzles**. About 23,000 puzzles from the Lichess puzzle database (CC0), bundled with the extension, so they work offline with no daily limit. Your own puzzle rating, streaks, hints, show solution, and themes (mate in 1/2/3, forks, pins, endgames and more). Open it from the popup (Learn → Puzzles) or the settings. It runs in its own tab and never touches chess.com.
- The free **Analyzer** moved to the Learn section too.
- "Nuke mate" is now the **Checkmate** page with an effect to choose from. For now there is one effect: Nuke.

## 2.5.0

- New: **piece landing also without a move**. When you drag a piece and let go of it in the air, on an illegal square or back on its own square, it lands with your landing effect (ripple, dust, bounce). On by default whenever a landing effect is chosen; turn it off under Moves → "Also when you drop a piece without a move". A plain click on a piece does nothing.
- Fix: a move made by dragging could play its trail and landing twice.

## 2.4.0

- New: **same rounded corners on all buttons** (Page style → Buttons). On by default at 8 px; change the radius or turn it off to get chess.com's own corners back.
- Fix: the "Game Review (Chess Visuals)" button in the game-over window lines up with chess.com's: the same gap above and below, and the icon and label sit exactly under chess.com's.
- Its icon is now a disc like chess.com's own, with a chart cut out.

## 2.3.1

- Fix: liquid glass no longer touches the clocks. They were see-through, tinted by the board and kept an old colour when it was your turn or time ran low. Clocks now look exactly like on chess.com.
- Fix: when chess.com changes the colour of a panel or button during a game, liquid glass picks up the new colour.

## 2.3.0

- New: **Nuke mate**, a just-for-fun option (off by default, on the "Nuke mate" page). After you play checkmate the screen goes black, a bomber flies over a city and drops a bomb, a mushroom cloud rises and a huge CHECK MATE slams in. Synthesised sound (engines, whistle, blast), your own text, and you can turn off the white flash. Choose whether it plays only for your mates or for every mate, and only in games or everywhere. Click or press any key to skip. "Launch preview" shows it in the settings.
- It starts only for a mate that has just been played: opening a finished game does not start it.

## 2.2.2

- Fix: liquid glass no longer turns windows that sit over the board (the game-over window, pop-ups) see-through and washed out. They keep chess.com's solid look; only their green buttons still take your accent colour.

## 2.2.1

- Fix: the "Game Review (Chess Visuals)" button opened chess.com's own review as well. It now opens only the Chess Visuals Analyzer, with mouse, touch and keyboard.

## 2.2.0

- **Page style** for the whole chess.com site:
  - custom page background: 9 ready-made backgrounds (Aurora, Nebula, Sunset…), your own image from disk, an image URL, a gradient or a colour, with blur, dimming and an optional slow drift;
  - **liquid glass**: chess.com panels, menus and windows turn into frosted glass over your background (blur, opacity, saturation, corner radius, edge and shine);
  - **accent colour**: chess.com's green buttons and highlights in your colour.
- **Performance mode** for less input delay during games: turns off page animations and transitions (the board keeps its own), shadows and blur, hides ads, animated flairs and reactions, isolates the clock, players and move list from the rest of the page, and switches off heavy Chess Visuals effects.
- **FPS counter** to see whether something slows the page down.
- New presets: Liquid glass and Performance.
- Quick toggles for background, liquid glass and performance mode in the toolbar popup.
- The settings backup now also keeps your own background image.

## 2.1.0

First public release.

- **Windows loader** (`ChessVisualsLoader.exe`): downloads the extension from GitHub, keeps it up to date and walks you through adding it to Chrome, Edge, Brave, Opera, Opera GX, Vivaldi or Chromium. English, or Polish on a Polish Windows.
- **Analyzer**: free review of finished games (Stockfish 19 in the browser), with brilliant and great moves, mistakes and explanations.
- A "Game Review (Chess Visuals)" button next to the chess.com review, in the game-over window and in the post-game panel.
- Arrows: classic chess.com style (default) and fancy styles, with colour, width and head options.
- Capture effects, move trails, sounds, custom pieces, boards, fonts and cursor.
- Hide chat, notifications and the stream; fullscreen; square names; double-click to resign.
- English and Polish.
- Automatic settings backup on disk, restored after a reinstall.
