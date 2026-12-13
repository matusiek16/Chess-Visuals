# Chess Visuals

[English](README.md) · **Polski**

Rozszerzenie do Chrome, Edge, Brave, Opery i Vivaldi, które zmienia wygląd chess.com i daje darmową analizę zakończonych partii.

- efekty bicia, smugi ruchu, dźwięki;
- strzałki: klasyczne jak na chess.com albo własne (kolor, grubość, grot, animacje);
- plansza, figury, fonty, kursor ze zdjęcia, nazwy pól na każdym kwadracie;
- mniej rozpraszaczy: bez czatu, powiadomień i streamu na stronie głównej;
- pełny ekran, stała plansza, rezygnacja dwuklikiem;
- **Analyzer**: przegląd partii jak „Game Review”, liczony w przeglądarce przez Stockfish 19, tylko dla zakończonych partii;
- polski i angielski.

Wszystko działa po stronie klienta. Podczas partii rozszerzenie zmienia tylko wygląd strony i nie podpowiada ruchów.

## Instalacja

**Windows, z automatycznymi aktualizacjami:** pobierz [ChessVisualsLoader.exe](https://github.com/matusiek16/Chess-Visuals/releases/latest/download/ChessVisualsLoader.exe), uruchom i postępuj według kroków w oknie. Loader sam pobiera najnowszą wersję z gałęzi `main`.

**Ręcznie:** pobierz `chess-visuals-*.zip` z [Releases](https://github.com/matusiek16/Chess-Visuals/releases/latest) (albo „Code” → „Download ZIP”), rozpakuj, wejdź w `chrome://extensions`, włącz „Tryb dewelopera”, kliknij „Załaduj rozpakowane” i wskaż folder z plikiem `manifest.json`.

## Nowa wersja

Wszystko idzie na `main`. Loadery użytkowników zawsze pobierają najnowszy commit z `main` (przy starcie i co 6 godzin).

Każdy push na `main` buduje wydanie `vX.Y.Z` dla `version` z `manifest.json`, z paczką rozszerzenia i `ChessVisualsLoader.exe` (`.github/workflows/release.yml`). Opis wydania pochodzi z sekcji `## X.Y.Z` w [CHANGELOG.md](CHANGELOG.md). Nowa wersja to nowe wydanie, a kolejny push z tą samą wersją podmienia jej wydanie.

## Wsparcie

Projekt jest darmowy. Jeśli Ci się przydaje, możesz postawić kawę (link w przycisku „Sponsor” na górze repozytorium).

## Licencja

[GPL-3.0](LICENSE). Możesz używać, zmieniać i rozpowszechniać, także w zmienionej wersji, pod warunkiem że udostępnisz kod na tej samej licencji.
Części innych autorów i ich licencje: [LICENSES.md](LICENSES.md).

**Nazwa i logo.** Licencja GPL obejmuje kod, ale nie nazwę „Chess Visuals” ani logo. Własna wersja (fork) musi mieć inną nazwę i logo oraz nie może udawać oficjalnej wersji. Oficjalne Chess Visuals jest i zawsze będzie darmowe. Jeśli ktoś każe Ci za nie płacić, pobierz je za darmo z tego repozytorium.

Chess Visuals nie jest powiązane z Chess.com. „Chess.com” jest znakiem towarowym jego właściciela.
