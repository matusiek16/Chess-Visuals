# Chess Visuals Loader (Windows)

`ChessVisualsLoader.exe` pobiera rozszerzenie z publicznego repozytorium GitHub, trzyma je aktualne
i pomaga dodać je do wybranej przeglądarki (Chrome, Edge, Brave, Opera, Opera GX, Vivaldi).

- Pliki rozszerzenia: `%LOCALAPPDATA%\ChessVisuals\extension` (zawsze ten sam folder).
- Ustawienia loadera: `%LOCALAPPDATA%\ChessVisuals\loader.json`, dziennik: `loader.log`.
- Aktualizacje automatyczne: wpis w `HKCU\...\Run` uruchamia `ChessVisualsLoader.exe --silent`
  (bez okna; sprawdza przy logowaniu i co 6 godzin). Wyłączasz w menu, punkt 4.
- Źródło wersji: najnowszy commit na gałęzi `main` repozytorium.
- Rozszerzenie co minutę porównuje pliki w folderze z tym, co ma załadowane, i samo się przeładowuje.

Dlaczego „Załaduj rozpakowane” trzeba kliknąć raz ręcznie: Chrome od wersji 137 nie pozwala programom
wczytywać rozszerzeń z folderu (`--load-extension`). Później wszystko dzieje się samo.

## Build

    bash tools/build-loader.sh WŁAŚCICIEL/REPO

Skrypt kopiuje do `loader/web` wspólne `ui.css`, ikony, fonty i logo rozszerzenia, robi ikonę pliku i buduje
`ChessVisualsLoader.exe` (okno WebView2; gdy go brak, Edge w trybie aplikacji; `--console` daje menu tekstowe).

Bez nazwy repozytorium loader zapyta o repozytorium przy pierwszym uruchomieniu.
Wydanie z paczką i loaderem tworzy `.github/workflows/release.yml`, gdy na `main` pojawi się nowa `version` w `manifest.json`.
