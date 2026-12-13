# Chess Visuals Loader (Windows)

`ChessVisualsLoader.exe` downloads the extension from a public GitHub repository, keeps it up to date
and helps you add it to the browser you choose (Chrome, Edge, Brave, Opera, Opera GX, Vivaldi, Chromium).

- Extension files: `%LOCALAPPDATA%\ChessVisuals\extension` (always the same folder).
- Loader settings: `%LOCALAPPDATA%\ChessVisuals\loader.json`, log: `loader.log`.
- Automatic updates: an entry in `HKCU\...\Run` starts `ChessVisualsLoader.exe --silent`
  (no window; checks at login and every 6 hours). You can turn it off in the loader.
- Version source: the newest commit on the repository's `main` branch.
- Every minute the extension compares the files in its folder with what it has loaded and reloads itself.

Why you have to click "Load unpacked" once by hand: since version 137, Chrome no longer lets programs
load extensions from a folder (`--load-extension`). After that, everything happens automatically.

## Build

    bash tools/build-loader.sh OWNER/REPO

The script copies the extension's shared `ui.css`, icons, fonts and logo into `loader/web`, makes the file icon and builds
`ChessVisualsLoader.exe` (a WebView2 window; without WebView2, Edge in app mode; `--console` gives a text menu).

Without a repository name, the loader asks for one on first run.
`.github/workflows/release.yml` creates a release with the extension zip and the loader when a new `version` in `manifest.json` lands on `main`.
