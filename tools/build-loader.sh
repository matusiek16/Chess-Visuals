#!/usr/bin/env bash
# Builds loader/ChessEssentialsLoader.exe. The window uses the extension's own ui.css, icons, fonts and logo.
# usage: tools/build-loader.sh [owner/repo]   (repo built in as the default source; optional)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
web="$root/loader/web"
mkdir -p "$web/fonts"
cp "$root/ui.css" "$root/icons.js" "$web/"
cp "$root/icons/mark.png" "$web/mark.png"
cp "$root"/fonts/inter-latin*-{400,500,600}-normal.woff2 "$root"/fonts/jetbrains-mono-latin-400-normal.woff2 "$web/fonts/"
cd "$root/loader"
go run github.com/tc-hib/go-winres@v0.3.3 make --arch amd64
GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-H windowsgui -s -w -X main.defaultRepo=${1:-}" -o "${OUT:-$root/ChessEssentialsLoader.exe}" .
echo "built ${OUT:-$root/ChessEssentialsLoader.exe}"
