# Chess Visuals

**English** · [Polski](README.pl.md)

A browser extension for Chrome, Edge, Brave, Opera and Vivaldi that restyles chess.com and gives you a free review of your finished games.

- capture effects, move trails, sounds;
- arrows: classic chess.com style or your own (colour, width, head, animations);
- boards, pieces, fonts, a cursor from your own image, square names on every square;
- fewer distractions: hide chat, notifications and the stream on the home page;
- fullscreen, fixed board, double-click to resign;
- **Analyzer**: a "Game Review"-style review computed in your browser by Stockfish 19, for finished games only;
- English and Polish.

Everything runs client-side. During a game the extension only changes how the page looks and never suggests moves.

## Install

**Windows, with automatic updates:** download [ChessVisualsLoader.exe](https://github.com/matusiek16/Chess-Visuals/releases/latest/download/ChessVisualsLoader.exe), run it and follow the steps in the window. The loader always fetches the newest version from the `main` branch.

**Manually:** download `chess-visuals-*.zip` from [Releases](https://github.com/matusiek16/Chess-Visuals/releases/latest) (or "Code" → "Download ZIP"), unzip it, open `chrome://extensions`, turn on "Developer mode", click "Load unpacked" and pick the folder that contains `manifest.json`.

## New versions

Everything goes to `main`. Users' loaders always install the newest commit on `main` (at startup and every 6 hours).

Every push to `main` builds release `vX.Y.Z` for the `version` in `manifest.json`, with the extension zip and `ChessVisualsLoader.exe` (`.github/workflows/release.yml`). Release notes come from the `## X.Y.Z` section of [CHANGELOG.md](CHANGELOG.md). Bump the version for a new release; pushing again with the same version replaces that release.

## Support

The project is free. If you find it useful, you can buy me a coffee (see the "Sponsor" button at the top of the repository).

## License

[GPL-3.0](LICENSE). You may use, change and share it, including modified versions, as long as you share the source under the same license.
Third-party parts and their licenses: [LICENSES.md](LICENSES.md).

**Name and logo.** The GPL covers the code, not the name "Chess Visuals" or the logo. A fork must use a different name and logo and must not pose as the official version. The official Chess Visuals is and always will be free. If anyone asks you to pay for it, get it free from this repository.

Chess Visuals is not affiliated with Chess.com. "Chess.com" is a trademark of its owner.
