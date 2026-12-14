/* Chess FX — one schema for every setting. Used by the content script, the popup and the options page. */
(function (g) {
  const EFFECTS = {
    shatter: 'Roztrzaskanie',
    explosion: 'Eksplozja',
    slash: 'Cięcie',
    vaporize: 'Wyparowanie',
    pixel: 'Pikseloza',
    blackhole: 'Czarna dziura',
    fade: 'Subtelne zniknięcie'
  };
  const EFFECT_OPTS = Object.entries(EFFECTS);

  // Bundled fonts (SIL OFL, from @fontsource) — loaded locally from the extension, nothing fetched from the web
  const FONTS = {
    inter: { label: 'Inter (nowoczesny)', weights: [400, 700], ext: true },
    orbitron: { label: 'Orbitron (sci-fi)', weights: [400, 700], ext: false },
    'press-start-2p': { label: 'Press Start 2P (8-bit)', weights: [400], ext: true },
    bangers: { label: 'Bangers (komiks)', weights: [400], ext: true },
    'jetbrains-mono': { label: 'JetBrains Mono', weights: [400, 700], ext: true },
    caveat: { label: 'Caveat (odręczny)', weights: [400, 700], ext: true },
    'comic-neue': { label: 'Comic Neue', weights: [400, 700], ext: false },
    righteous: { label: 'Righteous (retro)', weights: [400], ext: true },
    cinzel: { label: 'Cinzel (elegancki)', weights: [400, 700], ext: true }
  };
  const SYSTEM_FONTS = {
    'sys-sans': 'system-ui, "Segoe UI", Roboto, sans-serif',
    'sys-serif': 'Georgia, "Times New Roman", serif',
    'sys-mono': 'Consolas, "Courier New", monospace',
    'sys-rounded': '"Nunito", "Varela Round", "Arial Rounded MT Bold", system-ui, sans-serif'
  };
  const FONT_OPTS = [['default', 'Domyślny'],
    ...Object.entries(FONTS).map(([k, f]) => [k, f.label]),
    ['sys-sans', 'Systemowy bezszeryfowy'], ['sys-serif', 'Systemowy szeryfowy'], ['sys-mono', 'Systemowy mono'],
    ['sys-rounded', 'Systemowy zaokrąglony'], ['custom', 'Własny (nazwa zainstalowanego fontu)']];

  const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
  const loaded = {};
  function fontUrl(file) {
    const rel = 'fonts/' + file;
    try { if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) return chrome.runtime.getURL(rel); } catch (_) {}
    return rel;
  }
  // Loads a bundled font through the FontFace API (no <link>, no remote request). Returns the CSS font-family stack.
  function fontStack(key, custom) {
    if (!key || key === 'default') return null;
    if (key === 'custom') return custom ? `"${String(custom).replace(/["\\;{}<>]/g, '')}", system-ui, sans-serif` : null;
    if (SYSTEM_FONTS[key]) return SYSTEM_FONTS[key];
    const f = FONTS[key];
    if (!f) return null;
    const family = 'CFX ' + key;
    if (!loaded[key] && typeof FontFace !== 'undefined' && document.fonts) {
      loaded[key] = true;
      for (const w of f.weights) {
        const subsets = [['latin', LATIN]].concat(f.ext ? [['latin-ext', LATIN_EXT]] : []);
        for (const [sub, range] of subsets) {
          const face = new FontFace(family, `url("${fontUrl(`${key}-${sub}-${w}-normal.woff2`)}") format("woff2")`,
            { weight: String(w), unicodeRange: range, display: 'swap' });
          document.fonts.add(face);
          face.load().catch(() => {});
        }
      }
    }
    return `"${family}", system-ui, sans-serif`;
  }

  const VIEW_PIECES = ['neo', 'classic', 'wood', 'glass', 'gothic', 'game_room', 'alpha', 'bases', 'book', 'bubblegum', 'cases', 'club',
    'condal', 'dash', 'graffiti', 'icy_sea', 'light', 'lolz', 'marble', 'maya', 'metal', 'nature', 'neon', 'neo_wood', 'newspaper',
    'ocean', 'sky', 'space', 'tigers', 'tournament', 'vintage', '8_bit'];
  const VIEW_BOARDS = ['green', 'brown', 'blue', 'dark_wood', 'glass', 'marble', 'icy_sea', 'neon', 'tournament', 'walnut', 'purple',
    'orange', 'red', 'sky', 'light', 'bases', 'bubblegum', 'burled_wood', 'graffiti', 'lolz', 'metal', 'newspaper', 'overlay',
    'parchment', 'sand', 'stone', 'tan', 'translucent', '8_bit'];
  const nice = (x) => x.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace('8 Bit', '8-bit');

  const BOARD_THEMES = {
    green: ['Zielona (klasyk)', '#ebecd0', '#779556'],
    ice: ['Lód', '#dfeefa', '#7aa6c8'],
    neon: ['Neon', '#2b2d42', '#14152a'],
    purple: ['Fiolet', '#e8dcf5', '#8a63b8'],
    wood: ['Drewno', '#f0d9b5', '#b58863'],
    ocean: ['Ocean', '#cfe8ef', '#2e7d9a'],
    mono: ['Monochrom', '#d9d9d9', '#6e6e6e'],
    candy: ['Cukierek', '#ffe3f1', '#f28fbf'],
    lava: ['Lawa', '#ffd9b0', '#b23a1d'],
    forest: ['Las', '#dce7c8', '#3f6b3a'],
    midnight: ['Północ', '#5a6378', '#262b38']
  };

  const SCHEMA = [
    { id: 'general', icon: 'power', desc: 'Włączanie i dostępność', title: 'Ogólne', items: [
      { key: 'lang', type: 'select', label: 'Język / Language', def: 'auto', options: [
        ['auto', 'Automatycznie'], ['pl', 'Polski'], ['en', 'English']],
        hint: 'Automatycznie: polski, gdy przeglądarka jest po polsku, w innym wypadku angielski.' },
      { key: 'enabled', type: 'bool', label: 'Rozszerzenie włączone', def: true },
      { key: 'autoBackup', type: 'bool', label: 'Automatyczna kopia ustawień w Pobranych', def: true,
        hint: 'Po każdej zmianie zapisuje plik Pobrane/Chess Essentials/chess-essentials-ustawienia.json. Po ponownej instalacji wczytasz go jednym kliknięciem.' },
      { key: 'reduceMotion', type: 'bool', label: 'Szanuj systemowe „ogranicz ruch”', def: false,
        hint: 'Gdy system prosi o mniej animacji, efekty są wyłączane.' }
    ]},

    { id: 'capture', icon: 'swords', desc: 'Co dzieje się, gdy figura zostaje zbita', title: 'Bicie: efekt', items: [
      { key: 'captureEnabled', type: 'bool', label: 'Animacje bicia', def: true },
      { key: 'captureFx', type: 'select', label: 'Efekt', def: 'shatter',
        options: [...EFFECT_OPTS, ['random', 'Losowy']] },
      { key: 'randomPool', type: 'multi', label: 'Pula dla trybu „Losowy”', def: Object.keys(EFFECTS),
        options: EFFECT_OPTS, showIf: (s) => s.captureFx === 'random' },
      { key: 'captureWho', type: 'select', label: 'Czyje bicia animować', def: 'all',
        options: [['all', 'Wszystkie'], ['mine', 'Tylko moje (strona na dole)'], ['theirs', 'Tylko przeciwnika']] },
      { key: 'heavyFx', type: 'select', label: 'Efekt przy biciu hetmana / wieży', def: 'same',
        options: [['same', 'Taki sam jak zwykle'], ...EFFECT_OPTS] },
      { key: 'heavyBoost', type: 'range', label: 'Wzmocnienie dla hetmana / wieży', def: 1.5, min: 1, max: 3, step: 0.1, unit: '×' },
      { key: 'capturerPulse', type: 'bool', label: 'Figura bijąca „uderza” (podskok)', def: true }
    ]},

    { id: 'tuning', icon: 'sliders-horizontal', desc: 'Siła, szybkość i kolory cząsteczek', title: 'Bicie: parametry', items: [
      { key: 'intensity', type: 'range', label: 'Intensywność', def: 1, min: 0.3, max: 3, step: 0.1, unit: '×' },
      { key: 'speed', type: 'range', label: 'Szybkość animacji', def: 1, min: 0.3, max: 3, step: 0.1, unit: '×' },
      { key: 'particles', type: 'range', label: 'Ilość cząsteczek', def: 1, min: 0.2, max: 3, step: 0.1, unit: '×' },
      { key: 'spread', type: 'range', label: 'Rozrzut', def: 1, min: 0.3, max: 3, step: 0.1, unit: '×' },
      { key: 'gravity', type: 'range', label: 'Grawitacja', def: 1, min: 0, max: 3, step: 0.1, unit: '×' },
      { key: 'particleTheme', type: 'select', label: 'Kolory cząsteczek', def: 'auto',
        options: [['auto', 'Automatyczne (wg efektu)'], ['fire', 'Ogień'], ['ice', 'Lód'], ['toxic', 'Toksyczne'],
          ['gold', 'Złoto'], ['rainbow', 'Tęcza'], ['custom', 'Własny kolor']] },
      { key: 'particleColor', type: 'color', label: 'Własny kolor cząsteczek', def: '#ff3df5', showIf: (s) => s.particleTheme === 'custom' },
      { key: 'flash', type: 'bool', label: 'Błysk', def: true },
      { key: 'flashColor', type: 'color', label: 'Kolor błysku', def: '#ffffff', showIf: (s) => s.flash },
      { key: 'shockwave', type: 'bool', label: 'Fala uderzeniowa', def: true }
    ]},

    { id: 'extras', icon: 'party-popper', desc: 'Trzęsienie planszy i wyskakujące napisy', title: 'Bicie: dodatki', items: [
      { key: 'shake', type: 'bool', label: 'Trzęsienie planszy', def: true },
      { key: 'shakeStrength', type: 'range', label: 'Siła trzęsienia', def: 1, min: 0.2, max: 4, step: 0.1, unit: '×', showIf: (s) => s.shake },
      { key: 'floatText', type: 'select', label: 'Wyskakujący napis', def: 'none',
        options: [['none', 'Brak'], ['value', 'Wartość figury (+3, +9…)'], ['words', 'Okrzyki (BOOM!, Bam!…)'], ['custom', 'Własny tekst']] },
      { key: 'floatCustom', type: 'text', label: 'Własne napisy (oddziel przecinkiem)', def: 'Zbite!, Pa pa!, Do pudełka!',
        showIf: (s) => s.floatText === 'custom' },
      { key: 'floatSize', type: 'range', label: 'Rozmiar napisu', def: 1, min: 0.5, max: 2.5, step: 0.1, unit: '×', showIf: (s) => s.floatText !== 'none' },
      { key: 'floatColor', type: 'color', label: 'Kolor napisu', def: '#ffd54a', showIf: (s) => s.floatText !== 'none' }
    ]},

    { id: 'sound', icon: 'volume-2', desc: 'Syntetyczne dźwięki bicia', title: 'Dźwięk', items: [
      { key: 'sound', type: 'bool', label: 'Dźwięk przy biciu', def: false },
      { key: 'volume', type: 'range', label: 'Głośność', def: 0.5, min: 0, max: 1, step: 0.05, unit: '', pct: true, showIf: (s) => s.sound },
      { key: 'soundType', type: 'select', label: 'Rodzaj dźwięku', def: 'auto', showIf: (s) => s.sound,
        options: [['auto', 'Automatyczny (wg efektu)'], ['thump', 'Uderzenie'], ['crack', 'Trzask'], ['whoosh', 'Świst'], ['zap', 'Laser'], ['coin', 'Moneta']] }
    ]},

    { id: 'mate', icon: 'crown', desc: 'Efekt po zagraniu mata, dla zabawy', title: 'Mat', items: [
      { key: 'mateFx', type: 'bool', label: 'Efekt po macie', def: false,
        hint: 'Rusza dopiero po zagraniu mata. Kliknij lub naciśnij klawisz, aby pominąć.' },
      { key: 'mateEffect', type: 'select', label: 'Efekt', def: 'nuke', showIf: (s) => s.mateFx,
        options: [['nuke', 'Atomówka']],
        hint: 'Atomówka: czarny ekran, samolot zrzuca bombę, rośnie grzyb atomowy i wjeżdża wielki napis.' },
      { key: 'mateWho', type: 'select', label: 'Kiedy', def: 'mine', showIf: (s) => s.mateFx,
        options: [['mine', 'Gdy to ja daję mata'], ['any', 'Przy każdym macie']] },
      { key: 'mateScope', type: 'select', label: 'Gdzie', def: 'games', showIf: (s) => s.mateFx,
        options: [['games', 'Tylko w partiach'], ['all', 'Wszędzie (też zadania i analiza)']] },
      { key: 'mateText', type: 'text', label: 'Napis', def: 'CHECK MATE', showIf: (s) => s.mateFx },
      { key: 'mateSound', type: 'bool', label: 'Dźwięk (silniki, świst, wybuch)', def: true, showIf: (s) => s.mateFx },
      { key: 'mateVolume', type: 'range', label: 'Głośność', def: 0.6, min: 0, max: 1, step: 0.05, unit: '', pct: true, showIf: (s) => s.mateFx && s.mateSound },
      { key: 'mateFlash', type: 'bool', label: 'Biały błysk przy wybuchu', def: true, showIf: (s) => s.mateFx,
        hint: 'Wyłącz, jeśli jasne błyski są dla Ciebie nieprzyjemne.' }
    ]},

    { id: 'arrows', icon: 'move-up-right', desc: 'Styl strzałek rysowanych prawym przyciskiem', title: 'Strzałki: wygląd', items: [
      { key: 'arrows', type: 'bool', label: 'Nowe strzałki', def: true },
      { key: 'arrowStyle', type: 'select', label: 'Styl', def: 'classic',
        hint: 'Klasyczny wygląda jak zwykłe strzałki chess.com. Kolor, grubość, grot i krycie zmienisz poniżej i w sekcjach obok.',
        options: [['classic', 'Klasyczny (jak chess.com)'], ['neon', 'Neon'], ['clean', 'Czysty'], ['comet', 'Kometa'], ['outline', 'Z obwódką'], ['dashed', 'Przerywany']] },
      { key: 'arrowWidth', type: 'range', label: 'Grubość', def: 1, min: 0.4, max: 2.5, step: 0.05, unit: '×' },
      { key: 'headSize', type: 'range', label: 'Wielkość grotu', def: 1, min: 0.5, max: 2, step: 0.05, unit: '×' },
      { key: 'arrowOpacity', type: 'range', label: 'Krycie', def: 0.8, min: 0.2, max: 1, step: 0.05, pct: true },
      { key: 'glow', type: 'range', label: 'Poświata', def: 1, min: 0, max: 3, step: 0.1, unit: '×', showIf: (s) => s.arrowStyle === 'neon' || s.arrowStyle === 'comet' },
      { key: 'startOffset', type: 'range', label: 'Odstęp od figury', def: 3.6, min: 0, max: 6, step: 0.2, unit: '' },
      { key: 'knightL', type: 'bool', label: 'Strzałka skoczka w kształcie L', def: true }
    ]},

    { id: 'arrowAnim', icon: 'wand-sparkles', desc: 'Rysowanie, przepływ i pulsowanie', title: 'Strzałki: animacja', items: [
      { key: 'drawIn', type: 'bool', label: 'Animacja rysowania', def: false },
      { key: 'drawSpeed', type: 'range', label: 'Szybkość rysowania', def: 1, min: 0.3, max: 3, step: 0.1, unit: '×', showIf: (s) => s.drawIn },
      { key: 'flowDots', type: 'bool', label: 'Płynące kropki / mrówki', def: false },
      { key: 'flowSpeed', type: 'range', label: 'Szybkość przepływu', def: 1, min: 0.2, max: 4, step: 0.1, unit: '×', showIf: (s) => s.flowDots },
      { key: 'pulse', type: 'bool', label: 'Pulsujący grot', def: false }
    ]},

    { id: 'arrowColors', icon: 'paint-bucket', desc: 'Kolory strzałek', title: 'Strzałki: kolory', items: [
      { key: 'colorMode', type: 'select', label: 'Tryb kolorów', def: 'auto',
        options: [['auto', 'Jak na chess.com'], ['custom', 'Jeden własny kolor'], ['remap', 'Podmień każdy kolor']] },
      { key: 'arrowColor', type: 'color', label: 'Własny kolor', def: '#ffaa00', showIf: (s) => s.colorMode === 'custom' },
      { key: 'colorOrange', type: 'color', label: 'Zamiast pomarańczowej', def: '#ffb020', showIf: (s) => s.colorMode === 'remap' },
      { key: 'colorGreen', type: 'color', label: 'Zamiast zielonej', def: '#7dff5a', showIf: (s) => s.colorMode === 'remap' },
      { key: 'colorRed', type: 'color', label: 'Zamiast czerwonej', def: '#ff3b5c', showIf: (s) => s.colorMode === 'remap' },
      { key: 'colorBlue', type: 'color', label: 'Zamiast niebieskiej', def: '#3fd0ff', showIf: (s) => s.colorMode === 'remap' }
    ]},
    { id: 'arrowShape', icon: 'spline', desc: 'Groty, łuki, linie i gradienty', title: 'Strzałki: własny kształt', items: [
      { key: 'headShape', type: 'select', label: 'Kształt grotu', def: 'triangle',
        options: [['classic', 'Klasyczny (wcięty)'], ['triangle', 'Trójkąt'], ['chevron', 'Szewron (otwarty)'], ['round', 'Kółko'],
          ['diamond', 'Romb'], ['barb', 'Harpun'], ['square', 'Kwadrat'], ['none', 'Brak'], ['emoji', 'Emoji / tekst']] },
      { key: 'headEmoji', type: 'text', label: 'Emoji / tekst na grocie', def: '⚔️', showIf: (s) => s.headShape === 'emoji' },
      { key: 'tailShape', type: 'select', label: 'Początek strzałki', def: 'none',
        options: [['none', 'Zwykły'], ['dot', 'Kropka'], ['ring', 'Pierścień'], ['square', 'Kwadrat'], ['flat', 'Płaski']] },
      { key: 'lineStyle', type: 'select', label: 'Linia', def: 'solid',
        options: [['solid', 'Ciągła'], ['dashed', 'Kreskowana'], ['dotted', 'Kropkowana'], ['double', 'Podwójna'], ['taper', 'Zwężająca się']] },
      { key: 'curve', type: 'range', label: 'Wygięcie (łuk)', def: 0, min: -1, max: 1, step: 0.05, unit: '' },
      { key: 'gradientMode', type: 'select', label: 'Wypełnienie', def: 'style',
        options: [['style', 'Wg stylu'], ['flat', 'Jednolite'], ['fade', 'Zanikające'], ['two', 'Gradient 2 kolorów'], ['rainbow', 'Tęcza (animowana)']] },
      { key: 'arrowColor2', type: 'color', label: 'Drugi kolor gradientu', def: '#ff3df5', showIf: (s) => s.gradientMode === 'two' },
      { key: 'outlineWidth', type: 'range', label: 'Obwódka', def: 0, min: 0, max: 2, step: 0.1, unit: '' },
      { key: 'outlineColor', type: 'color', label: 'Kolor obwódki', def: '#000000', showIf: (s) => s.outlineWidth > 0 },
      { key: 'arrowShadow', type: 'bool', label: 'Cień pod strzałką', def: false }
    ]},

    { id: 'fonts', icon: 'type', desc: 'Fonty strony, współrzędnych i napisów', title: 'Fonty', items: [
      { key: 'uiFont', type: 'font', label: 'Font całej strony', def: 'default', options: FONT_OPTS,
        hint: 'Ikony chess.com zostają nietknięte. Fonty są wbudowane w rozszerzenie.' },
      { key: 'uiFontCustom', type: 'text', label: 'Nazwa własnego fontu (strona)', def: '', showIf: (s) => s.uiFont === 'custom' },
      { key: 'uiFontWeight', type: 'select', label: 'Grubość tekstu', def: 'default',
        options: [['default', 'Domyślna'], ['400', 'Normalna'], ['700', 'Pogrubiona']], showIf: (s) => s.uiFont !== 'default' },
      { key: 'letterSpacing', type: 'range', label: 'Odstęp liter', def: 0, min: -0.05, max: 0.15, step: 0.01, unit: 'em', showIf: (s) => s.uiFont !== 'default' },
      { key: 'coordFont', type: 'font', label: 'Font współrzędnych planszy', def: 'default', options: FONT_OPTS },
      { key: 'coordFontCustom', type: 'text', label: 'Nazwa własnego fontu (współrzędne)', def: '', showIf: (s) => s.coordFont === 'custom' },
      { key: 'coordSize', type: 'range', label: 'Wielkość współrzędnych', def: 1, min: 0.6, max: 2, step: 0.05, unit: '×' },
      { key: 'coordBold', type: 'bool', label: 'Pogrubione współrzędne', def: false },
      { key: 'coordColorMode', type: 'select', label: 'Kolor współrzędnych', def: 'auto',
        options: [['auto', 'Domyślny'], ['custom', 'Własny'], ['hidden', 'Ukryj']] },
      { key: 'coordColorLight', type: 'color', label: 'Na jasnych polach', def: '#5c7a3d', showIf: (s) => s.coordColorMode === 'custom' },
      { key: 'coordColorDark', type: 'color', label: 'Na ciemnych polach', def: '#f0f0d8', showIf: (s) => s.coordColorMode === 'custom' },
      { key: 'fxFont', type: 'font', label: 'Font napisów przy biciu', def: 'bangers', options: FONT_OPTS },
      { key: 'fxFontCustom', type: 'text', label: 'Nazwa własnego fontu (napisy)', def: '', showIf: (s) => s.fxFont === 'custom' }
    ]},

    { id: 'board', icon: 'grid-3x3', desc: 'Kolory i faktura planszy chess.com', title: 'Plansza: motyw', items: [
      { key: 'boardTheme', type: 'select', label: 'Kolory pól', def: 'off',
        options: [['off', 'Bez zmian (chess.com)'], ...Object.entries(BOARD_THEMES).map(([k, t]) => [k, t[0]]), ['custom', 'Własne kolory']] },
      { key: 'boardLight', type: 'color', label: 'Jasne pola', def: '#eeeed2', showIf: (s) => s.boardTheme === 'custom' },
      { key: 'boardDark', type: 'color', label: 'Ciemne pola', def: '#769656', showIf: (s) => s.boardTheme === 'custom' },
      { key: 'boardPattern', type: 'select', label: 'Faktura', def: 'flat', showIf: (s) => s.boardTheme !== 'off',
        options: [['flat', 'Gładka'], ['gloss', 'Połysk'], ['grain', 'Ziarno'], ['grid', 'Siatka']] },
      { key: 'vignette', type: 'range', label: 'Winieta (ciemne brzegi)', def: 0, min: 0, max: 1, step: 0.05, pct: true },
      { key: 'boardRadius', type: 'range', label: 'Zaokrąglenie rogów', def: 0, min: 0, max: 40, step: 1, unit: 'px' },
      { key: 'boardGlow', type: 'range', label: 'Poświata planszy', def: 0, min: 0, max: 60, step: 1, unit: 'px' },
      { key: 'boardGlowColor', type: 'color', label: 'Kolor poświaty', def: '#81b64c', showIf: (s) => s.boardGlow > 0 },
      { key: 'boardBorder', type: 'range', label: 'Ramka', def: 0, min: 0, max: 16, step: 1, unit: 'px' },
      { key: 'boardBorderColor', type: 'color', label: 'Kolor ramki', def: '#3a2a1a', showIf: (s) => s.boardBorder > 0 }
    ]},

    { id: 'highlights', icon: 'highlighter', desc: 'Ostatni ruch, zaznaczenia i kropki ruchów', title: 'Plansza: podświetlenia', items: [
      { key: 'lastMoveMode', type: 'select', label: 'Ostatni ruch', def: 'auto',
        options: [['auto', 'Domyślnie'], ['custom', 'Własny kolor'], ['ring', 'Ramka'], ['corners', 'Narożniki'], ['hidden', 'Ukryj']] },
      { key: 'lastMoveColor', type: 'color', label: 'Kolor ostatniego ruchu', def: '#4dc3ff', showIf: (s) => s.lastMoveMode !== 'auto' && s.lastMoveMode !== 'hidden' },
      { key: 'lastMoveOpacity', type: 'range', label: 'Krycie ostatniego ruchu', def: 0.5, min: 0.1, max: 1, step: 0.05, pct: true,
        showIf: (s) => s.lastMoveMode !== 'auto' && s.lastMoveMode !== 'hidden' },
      { key: 'markMode', type: 'select', label: 'Zaznaczenia pól (prawy przycisk)', def: 'auto',
        options: [['auto', 'Domyślnie'], ['fill', 'Wypełnienie'], ['ring', 'Pierścień'], ['dot', 'Kropka'], ['glow', 'Świecenie'], ['cross', 'Krzyżyk']] },
      { key: 'markColor', type: 'color', label: 'Kolor zaznaczeń', def: '#ff3b5c', showIf: (s) => s.markMode !== 'auto' },
      { key: 'hintMode', type: 'select', label: 'Kropki możliwych ruchów', def: 'auto',
        options: [['auto', 'Domyślnie'], ['dot', 'Kropka'], ['ring', 'Kółko'], ['square', 'Kwadracik'], ['fill', 'Całe pole']] },
      { key: 'hintColor', type: 'color', label: 'Kolor podpowiedzi ruchów', def: '#000000', showIf: (s) => s.hintMode !== 'auto' },
      { key: 'hintOpacity', type: 'range', label: 'Krycie podpowiedzi', def: 0.25, min: 0.05, max: 1, step: 0.05, pct: true, showIf: (s) => s.hintMode !== 'auto' },
      { key: 'hintSize', type: 'range', label: 'Wielkość podpowiedzi', def: 1, min: 0.4, max: 2, step: 0.05, unit: '×', showIf: (s) => s.hintMode !== 'auto' }
    ]},

    { id: 'captureHints', icon: 'crosshair', desc: 'Ramka wokół pól, które możesz zbić', title: 'Pola do bicia (po kliknięciu figury)', items: [
      { key: 'captureHintStyle', type: 'select', label: 'Wygląd pola, które możesz zbić', def: 'square',
        options: [['auto', 'Domyślny chess.com (kółko)'], ['square', 'Kwadratowa ramka'], ['glow', 'Ramka + poświata'],
          ['corners', 'Narożniki'], ['fill', 'Wypełnione pole'], ['double', 'Podwójna ramka']],
        hint: 'Zmienia tylko wygląd podpowiedzi, które chess.com sam pokazuje po kliknięciu figury (w ustawieniach chess.com musi być włączone „Pokazuj legalne ruchy”).' },
      { key: 'captureHintColor', type: 'color', label: 'Kolor ramki', def: '#ff3b3b', showIf: (s) => s.captureHintStyle !== 'auto' },
      { key: 'captureHintOpacity', type: 'range', label: 'Krycie', def: 0.9, min: 0.2, max: 1, step: 0.05, pct: true, showIf: (s) => s.captureHintStyle !== 'auto' },
      { key: 'captureHintWidth', type: 'range', label: 'Grubość ramki', def: 4, min: 1, max: 12, step: 1, unit: 'px', showIf: (s) => s.captureHintStyle !== 'auto' },
      { key: 'captureHintRadius', type: 'range', label: 'Zaokrąglenie rogów', def: 2, min: 0, max: 24, step: 1, unit: 'px', showIf: (s) => s.captureHintStyle !== 'auto' },
      { key: 'captureHintInset', type: 'range', label: 'Odstęp od krawędzi pola', def: 0, min: 0, max: 12, step: 1, unit: '%', showIf: (s) => s.captureHintStyle !== 'auto' },
      { key: 'captureHintPulse', type: 'bool', label: 'Pulsowanie', def: true, showIf: (s) => s.captureHintStyle !== 'auto' },
      { key: 'captureHintIcon', type: 'select', label: 'Ikonka w rogu', def: 'none', showIf: (s) => s.captureHintStyle !== 'auto',
        options: [['none', 'Brak'], ['⚔', '⚔ miecze'], ['✕', '✕ krzyżyk'], ['🎯', '🎯 cel'], ['💥', '💥 wybuch']] }
    ]},

    { id: 'pieces', icon: 'chess-knight', desc: 'Zestaw figur, filtry, poświata i animacje', title: 'Figury', items: [
      { key: 'pieceSet', type: 'select', label: 'Zestaw figur', def: 'default',
        options: [['default', 'Bez zmian (chess.com)'], ['unicode', 'Symbole Unicode'], ['letters', 'Litery w kółkach'], ['dots', 'Kropki (tryb „ślepy”)'], ['url', 'Własne obrazki (URL)']] },
      { key: 'pieceUrl', type: 'text', label: 'Szablon URL ({p} = wp, bk…)', def: 'https://example.com/pieces/{p}.png',
        showIf: (s) => s.pieceSet === 'url', hint: 'Np. adres do zestawu PNG/SVG. {p} jest zamieniane na wp, wn, wb, wr, wq, wk, bp, … bk.' },
      { key: 'pieceScale', type: 'range', label: 'Wielkość figur', def: 1, min: 0.7, max: 1.2, step: 0.01, unit: '×' },
      { key: 'pieceShadow', type: 'range', label: 'Cień figur', def: 0, min: 0, max: 1, step: 0.05, pct: true },
      { key: 'pieceFilter', type: 'select', label: 'Filtr', def: 'none',
        options: [['none', 'Brak'], ['grayscale', 'Czarno-białe'], ['sepia', 'Sepia'], ['vivid', 'Żywe kolory'], ['hue', 'Przesunięcie barw'], ['invert', 'Odwrócone']] },
      { key: 'pieceHue', type: 'range', label: 'Przesunięcie barw', def: 180, min: 0, max: 360, step: 5, unit: '°', showIf: (s) => s.pieceFilter === 'hue' },
      { key: 'whiteGlow', type: 'color', label: 'Poświata białych', def: '#00e5ff' },
      { key: 'blackGlow', type: 'color', label: 'Poświata czarnych', def: '#ff2bd6' },
      { key: 'glowSize', type: 'range', label: 'Siła poświaty figur', def: 0, min: 0, max: 12, step: 0.5, unit: 'px' },
      { key: 'hoverEffect', type: 'select', label: 'Po najechaniu myszą', def: 'none',
        options: [['none', 'Nic'], ['lift', 'Uniesienie'], ['glow', 'Świecenie'], ['grow', 'Powiększenie'], ['all', 'Wszystko naraz']] },
      { key: 'dragStyle', type: 'select', label: 'Przeciąganie figury', def: 'none',
        options: [['none', 'Normalnie'], ['tilt', 'Przechył + cień'], ['big', 'Powiększenie'], ['ghost', 'Półprzezroczysta']] }
    ]},

    { id: 'trail', icon: 'route', desc: 'Smugi za ruchem i lądowanie', title: 'Ruch figur', items: [
      { key: 'moveTrail', type: 'select', label: 'Smuga za ruchem', def: 'none',
        options: [['none', 'Brak'], ['ghost', 'Duchy figury'], ['streak', 'Smuga świetlna'], ['sparkle', 'Iskierki'], ['line', 'Cienka linia']] },
      { key: 'trailColor', type: 'color', label: 'Kolor smugi', def: '#ffd54a', showIf: (s) => s.moveTrail !== 'none' && s.moveTrail !== 'ghost' },
      { key: 'trailLength', type: 'range', label: 'Czas trwania smugi', def: 1, min: 0.3, max: 3, step: 0.1, unit: '×', showIf: (s) => s.moveTrail !== 'none' },
      { key: 'landing', type: 'select', label: 'Lądowanie figury', def: 'none',
        options: [['none', 'Nic'], ['ripple', 'Fala'], ['dust', 'Kurz'], ['bounce', 'Podskok']] },
      { key: 'landingDrop', type: 'bool', label: 'Też po upuszczeniu figury bez ruchu', def: true, showIf: (s) => s.landing !== 'none',
        hint: 'Gdy przeciągniesz figurę i puścisz ją w powietrzu, na niedozwolonym polu albo z powrotem na jej polu, też ląduje.' }
    ]},

    { id: 'cursor', icon: 'mouse-pointer-2', desc: 'Kursor i własne reguły CSS', title: 'Kursor i strona', items: [
      { key: 'cursor', type: 'select', label: 'Kursor nad planszą', def: 'default',
        options: [['default', 'Domyślny'], ['image', 'Własny obrazek'], ['crosshair', 'Celownik'], ['emoji', 'Emoji'], ['dot', 'Kropka']] },
      { key: 'cursorImage', type: 'image', label: 'Obrazek kursora', def: '', local: true, showIf: (s) => s.cursor === 'image',
        hint: 'PNG, JPG, GIF lub WebP. Obrazek jest zmniejszany do 128 px i zapisywany tylko w tej przeglądarce.' },
      { key: 'cursorHotspot', type: 'select', label: 'Punkt kliknięcia', def: 'center', showIf: (s) => s.cursor === 'image',
        options: [['center', 'Środek obrazka'], ['tl', 'Lewy górny róg (jak strzałka)']] },
      { key: 'cursorScope', type: 'select', label: 'Gdzie zmieniać kursor', def: 'board', showIf: (s) => s.cursor !== 'default',
        options: [['board', 'Tylko nad planszą'], ['page', 'Na całej stronie chess.com']] },
      { key: 'cursorEmoji', type: 'text', label: 'Emoji kursora', def: '🗡️', showIf: (s) => s.cursor === 'emoji' },
      { key: 'cursorSize', type: 'range', label: 'Wielkość kursora', def: 28, min: 16, max: 128, step: 2, unit: 'px', showIf: (s) => ['emoji', 'dot', 'image'].includes(s.cursor) },
      { key: 'cursorColor', type: 'color', label: 'Kolor kropki', def: '#ffd54a', showIf: (s) => s.cursor === 'dot' },
      { key: 'customCss', type: 'textarea', label: 'Własny CSS (dla zaawansowanych)', def: '',
        hint: 'Dowolne reguły CSS, wstrzykiwane tylko u Ciebie.' }
    ]},
    { id: 'pageStyle', icon: 'image', desc: 'Własne tło pod całą stroną chess.com', title: 'Tło strony', items: [
      { key: 'pageBg', type: 'select', label: 'Tło', def: 'off',
        options: [['off', 'Bez zmian'], ['preset', 'Gotowe tło'], ['upload', 'Własny obrazek z dysku'], ['image', 'Obrazek z internetu (URL)'], ['gradient', 'Gradient'], ['color', 'Kolor']] },
      { key: 'pageBgPreset', type: 'select', label: 'Gotowe tło', def: 'aurora', showIf: (s) => s.pageBg === 'preset',
        options: [['aurora', 'Zorza'], ['nebula', 'Mgławica'], ['sunset', 'Zachód słońca'], ['ocean', 'Głębia oceanu'], ['forest', 'Las nocą'],
          ['candy', 'Cukierkowe'], ['ember', 'Żar'], ['graphite', 'Grafit'], ['grass', 'Trawa chess.com']] },
      { key: 'pageBgUpload', type: 'image', label: 'Obrazek tła', def: '', local: true, max: 1920, jpeg: true, showIf: (s) => s.pageBg === 'upload',
        hint: 'JPG, PNG albo WebP. Obrazek jest zmniejszany do 1920 px i zapisywany tylko w tej przeglądarce.' },
      { key: 'pageBgImage', type: 'text', label: 'URL obrazka tła', def: '', showIf: (s) => s.pageBg === 'image', placeholder: 'https://…' },
      { key: 'pageBgColor', type: 'color', label: 'Kolor tła', def: '#1b1a2e', showIf: (s) => s.pageBg === 'color' || s.pageBg === 'gradient' },
      { key: 'pageBgColor2', type: 'color', label: 'Drugi kolor tła', def: '#3a1c4a', showIf: (s) => s.pageBg === 'gradient' },
      { key: 'pageBgAnim', type: 'bool', label: 'Powolny ruch tła', def: false, showIf: (s) => s.pageBg !== 'off' && s.pageBg !== 'color',
        hint: 'Tło delikatnie płynie. Liczy to karta graficzna, ale w trybie wydajności ruch jest wyłączany.' },
      { key: 'pageBgBlur', type: 'range', label: 'Rozmycie tła', def: 0, min: 0, max: 40, step: 1, unit: 'px', showIf: (s) => s.pageBg !== 'off' && s.pageBg !== 'color' },
      { key: 'pageBgDim', type: 'range', label: 'Przyciemnienie tła', def: 0.25, min: 0, max: 0.85, step: 0.05, pct: true, showIf: (s) => s.pageBg !== 'off' && s.pageBg !== 'color' },
      { key: 'pageClear', type: 'bool', label: 'Odsłoń tło spod dużych paneli strony', def: true, showIf: (s) => s.pageBg !== 'off',
        hint: 'Duże jednolite tła chess.com stają się przezroczyste, żeby było widać Twoje tło. Panele z treścią zostają.' }
    ]},
    { id: 'glass', icon: 'gem', desc: 'Panele strony jak z matowego szkła', title: 'Liquid glass', items: [
      { key: 'glass', type: 'bool', label: 'Liquid glass', def: false,
        hint: 'Panele, menu i okna chess.com stają się półprzezroczyste i rozmywają tło pod sobą. Najlepiej wygląda z własnym tłem strony.' },
      { key: 'glassBlur', type: 'range', label: 'Rozmycie szkła', def: 18, min: 0, max: 40, step: 1, unit: 'px', showIf: (s) => s.glass },
      { key: 'glassTint', type: 'range', label: 'Krycie paneli', def: 0.45, min: 0.05, max: 0.95, step: 0.05, pct: true, showIf: (s) => s.glass },
      { key: 'glassSaturate', type: 'range', label: 'Nasycenie kolorów pod szkłem', def: 1.6, min: 1, max: 2.5, step: 0.1, unit: '×', showIf: (s) => s.glass },
      { key: 'glassRadius', type: 'range', label: 'Zaokrąglenie paneli', def: 14, min: 0, max: 28, step: 1, unit: 'px', showIf: (s) => s.glass },
      { key: 'glassEdge', type: 'bool', label: 'Jasna krawędź szkła', def: true, showIf: (s) => s.glass },
      { key: 'glassShine', type: 'bool', label: 'Połysk u góry paneli', def: true, showIf: (s) => s.glass }
    ]},
    { id: 'uiAccent', icon: 'paintbrush', desc: 'Kolor przycisków i wyróżnień chess.com', title: 'Kolor akcentu', items: [
      { key: 'accentOn', type: 'bool', label: 'Własny kolor akcentu', def: false,
        hint: 'Zielone przyciski i wyróżnienia chess.com dostają Twój kolor.' },
      { key: 'accentColor', type: 'color', label: 'Kolor akcentu', def: '#4ea8ff', showIf: (s) => s.accentOn }
    ]},
    { id: 'buttons', icon: 'rectangle-horizontal', desc: 'Przyciski chess.com', title: 'Przyciski', items: [
      { key: 'btnRound', type: 'bool', label: 'Jednakowe zaokrąglenie przycisków', def: true,
        hint: 'Wszystkie przyciski chess.com mają te same rogi.' },
      { key: 'btnRadius', type: 'range', label: 'Zaokrąglenie przycisków', def: 8, min: 0, max: 24, step: 1, unit: 'px', showIf: (s) => s.btnRound }
    ]},
    { id: 'popupMenu', icon: 'panel-top', desc: 'Okienko po kliknięciu ikony rozszerzenia', title: 'Mini menu', items: [
      { key: 'popupItems', type: 'menu', label: 'Co ma być w mini menu', def: ['arrows', 'animations', 'effect', 'moves', 'board', 'background', 'glass', 'hints', 'coords', 'sound',
        'course', 'coach', 'puzzles', 'insights', 'analyzer', 'mate', 'perf', 'chat', 'preset', 'lang', 'all', 'test'],
        hint: 'Włącz lub wyłącz pozycje i ustaw ich kolejność strzałkami. Podgląd obok zmienia się od razu.' }
    ]},
    { id: 'perf', icon: 'gauge', desc: 'Mniej pracy dla przeglądarki w trakcie partii', title: 'Tryb wydajności', items: [
      { key: 'perfMode', type: 'bool', label: 'Tryb wydajności', def: false,
        hint: 'Wyłącza to, co obciąża przeglądarkę w trakcie partii: animacje strony, cienie, reklamy i ciężkie efekty. Mniejsze opóźnienie ruchów i płynniejsza plansza, szczególnie na słabszym komputerze.' },
      { key: 'perfAnimations', type: 'bool', label: 'Wyłącz animacje i przejścia strony', def: true, showIf: (s) => s.perfMode,
        hint: 'Menu, okna i przyciski pojawiają się od razu. Ruch figur na planszy zostaje bez zmian.' },
      { key: 'perfEffects', type: 'bool', label: 'Wyłącz ciężkie efekty Chess Essentials', def: true, showIf: (s) => s.perfMode,
        hint: 'Animacje bicia, smugi, lądowanie, poświaty i cienie figur, liquid glass, ruchome i rozmyte tło. Strzałki i wygląd planszy zostają.' },
      { key: 'perfHide', type: 'bool', label: 'Ukryj reklamy, animowane flary i reakcje', def: true, showIf: (s) => s.perfMode },
      { key: 'perfShadows', type: 'bool', label: 'Bez cieni i rozmyć strony chess.com', def: true, showIf: (s) => s.perfMode },
      { key: 'perfContain', type: 'bool', label: 'Izoluj zegar, graczy i listę ruchów', def: true, showIf: (s) => s.perfMode,
        hint: 'Zegar zmienia się co dziesiątą część sekundy. Dzięki izolacji przeglądarka przelicza tylko zegar, a nie całą stronę.' },
      { key: 'perfFps', type: 'bool', label: 'Licznik FPS w rogu strony', def: false,
        hint: 'Pokazuje, ile klatek na sekundę rysuje strona i jak długo trwała najwolniejsza klatka. Pomaga sprawdzić, czy coś spowalnia grę.' }
    ]},
    { id: 'sqCoords', icon: 'hash', desc: 'Nazwa pola na każdym kwadracie, do nauki notacji', title: 'Współrzędne na każdym polu', items: [
      { key: 'sqCoords', type: 'bool', label: 'Pokaż nazwę na każdym polu', def: false },
      { key: 'sqCoordsPos', type: 'select', label: 'Położenie', def: 'corner', showIf: (s) => s.sqCoords,
        options: [['corner', 'Lewy dolny róg'], ['top', 'Lewy górny róg'], ['center', 'Środek pola']] },
      { key: 'sqCoordsSize', type: 'range', label: 'Wielkość', def: 1, min: 0.6, max: 2.5, step: 0.1, unit: '×', showIf: (s) => s.sqCoords },
      { key: 'sqCoordsOpacity', type: 'range', label: 'Krycie', def: 0.55, min: 0.15, max: 1, step: 0.05, pct: true, showIf: (s) => s.sqCoords },
      { key: 'sqCoordsEmpty', type: 'bool', label: 'Tylko na pustych polach', def: false, showIf: (s) => s.sqCoords }
    ]},

    { id: 'boardKeys', icon: 'keyboard', desc: 'Klawisz z kursorem nad planszą pokazuje ataki i bezpieczne pola', title: 'Skróty na planszy', items: [
      { key: 'keysOn', type: 'bool', label: 'Skróty na planszy', def: true,
        hint: 'Działają na planszy analizy chess.com, w podglądzie i w Analyzerze. W partiach na żywo są wyłączone, bo chess.com traktuje taką pomoc jak oszukiwanie.' },
      { key: 'keyAttacks', type: 'select', label: 'Pola atakowane przez figurę pod kursorem', def: 'a', options: [['none', 'Wyłączony'], ['a', 'A'], ['s', 'S'], ['d', 'D'], ['q', 'Q'], ['w', 'W'], ['e', 'E'], ['z', 'Z'], ['x', 'X'], ['c', 'C']], showIf: (s) => s.keysOn },
      { key: 'keySafe', type: 'select', label: 'Pola bezpieczne (zielone) i bronione przez przeciwnika (czerwone)', def: 's', options: [['none', 'Wyłączony'], ['a', 'A'], ['s', 'S'], ['d', 'D'], ['q', 'Q'], ['w', 'W'], ['e', 'E'], ['z', 'Z'], ['x', 'X'], ['c', 'C']], showIf: (s) => s.keysOn },
      { key: 'keyHanging', type: 'select', label: 'Figury bez obrony, które można zbić', def: 'd', options: [['none', 'Wyłączony'], ['a', 'A'], ['s', 'S'], ['d', 'D'], ['q', 'Q'], ['w', 'W'], ['e', 'E'], ['z', 'Z'], ['x', 'X'], ['c', 'C']], showIf: (s) => s.keysOn },
      { key: 'keyMode', type: 'select', label: 'Działanie klawisza', def: 'toggle', showIf: (s) => s.keysOn,
        options: [['toggle', 'Naciśnij, aby włączyć i wyłączyć'], ['hold', 'Widać tylko, gdy trzymasz klawisz']] },
      { key: 'keySide', type: 'select', label: 'Kto jest przeciwnikiem przy polach bezpiecznych', def: 'top', showIf: (s) => s.keysOn,
        options: [['top', 'Strona na górze planszy'], ['turn', 'Strona, która nie ma ruchu']] },
      { key: 'markAttackColor', type: 'color', label: 'Kolor ataku', def: '#eb6150', showIf: (s) => s.keysOn },
      { key: 'markSafeColor', type: 'color', label: 'Kolor bezpiecznych pól', def: '#4cc38a', showIf: (s) => s.keysOn },
      { key: 'markHangColor', type: 'color', label: 'Kolor figur bez obrony', def: '#ffaa00', showIf: (s) => s.keysOn },
      { key: 'markOpacity', type: 'range', label: 'Krycie zaznaczeń', def: 0.55, min: 0.2, max: 0.9, step: 0.05, pct: true, showIf: (s) => s.keysOn }
    ]},

    { id: 'focus', icon: 'maximize', desc: 'Pełny ekran i strona, która nie skacze w trakcie gry', title: 'Pełny ekran i stała plansza', items: [
      { key: 'fsButton', type: 'bool', label: 'Przycisk pełnego ekranu przy planszy', def: true },
      { key: 'fsKey', type: 'select', label: 'Skrót pełnego ekranu', def: 'none',
        options: [['none', 'Brak'], ['f', 'F'], ['shiftf', 'Shift + F']],
        hint: 'Nie działa, gdy piszesz w polu tekstowym, np. na czacie.' },
      { key: 'fsHideUi', type: 'bool', label: 'W pełnym ekranie ukryj menu strony chess.com', def: true },
      { key: 'lockScroll', type: 'bool', label: 'Zablokuj przewijanie strony z planszą', def: false,
        hint: 'Strona z partią nie przewija się kółkiem ani klawiszami, więc nie ucieka w trakcie HyperBulletu.' },
      { key: 'stableLayout', type: 'bool', label: 'Stały układ (bez skakania przy pasku przewijania)', def: true },
      { key: 'dblResign', type: 'bool', label: 'Rezygnacja dwuklikiem', def: false,
        hint: 'Podwójne kliknięcie przycisku rezygnacji od razu ją potwierdza. Pojedyncze kliknięcie działa jak dotąd.' }
    ]},

    { id: 'quiet', icon: 'bell-off', desc: 'Okienka, powiadomienia, czat i stream na stronie głównej', title: 'Mniej rozpraszaczy', items: [
      { key: 'hideToasts', type: 'bool', label: 'Ukryj wyskakujące powiadomienia', def: false },
      { key: 'hidePrompts', type: 'bool', label: 'Ukryj banery „włącz powiadomienia” i zachęty do premium', def: false },
      { key: 'hideGameOver', type: 'bool', label: 'Ukryj okno końca partii', def: false,
        hint: 'Wynik dalej widać w liście ruchów. Okno nadal możesz otworzyć przyciskiem w panelu.' },
      { key: 'hideChat', type: 'bool', label: 'Wyłącz czat w partii', def: false },
      { key: 'noStream', type: 'bool', label: 'Wyłącz stream na stronie głównej', def: false,
        hint: 'Usuwa odtwarzacze wideo i transmisje ze strony głównej, zanim zaczną pobierać dane.' },
      { key: 'hideSelectors', type: 'textarea', label: 'Własne elementy do ukrycia (selektor CSS w każdej linii)', def: '', placeholder: '.toaster-component\n.chat-room-component',
        hint: 'Gdy chess.com zmieni wygląd strony i coś przestanie się ukrywać, wpisz tu selektor z narzędzi deweloperskich.' }
    ]},

    { id: 'view', icon: 'layout-grid', desc: 'Figury i plansza na stronach rozszerzenia', title: 'Plansza w analizie i podglądzie', items: [
      { key: 'viewPieces', type: 'select', label: 'Zestaw figur', def: 'neo',
        options: [...VIEW_PIECES.map((p) => [p, nice(p)]), ['cburnett', 'Lokalne (cburnett, offline)']],
        hint: 'Zestawy i plansze chess.com są ładowane z serwera obrazków chess.com, nie są częścią rozszerzenia. Bez internetu używane są figury lokalne.' },
      { key: 'viewBoard', type: 'select', label: 'Plansza', def: 'green',
        options: [...VIEW_BOARDS.map((b) => [b, nice(b)]), ['css', 'Prosta zielona (offline)']] },
      { key: 'viewCoords', type: 'bool', label: 'Współrzędne na planszy', def: true }
    ]},

    { id: 'puzzles', icon: 'puzzle', desc: 'Zadania szachowe w rozszerzeniu', title: 'Zadania', items: [
      { key: 'puzzleFx', type: 'bool', label: 'Efekty Chess Essentials na planszach w Learn', def: true, hint: 'Zadania, kurs, trener i „Co ćwiczyć”' },
      { key: 'puzzleAutoNext', type: 'bool', label: 'Następne zadanie od razu po rozwiązaniu', def: false },
      { key: 'puzzleSound', type: 'bool', label: 'Dźwięk przy dobrym i złym ruchu (zadania i kurs)', def: true }
    ]},
    { id: 'analysis', icon: 'chart-line', desc: 'Darmowy przegląd zakończonych partii', title: 'Analiza partii (po grze)', items: [
      { key: 'reviewButton', type: 'bool', label: 'Przycisk „Przegląd partii (Chess Essentials)” po grze', def: true,
        hint: 'Dodaje drugi przycisk w okienku końca partii na chess.com' },
      { key: 'analysisUser', type: 'text', label: 'Twój login na chess.com', def: '',
        hint: 'Służy tylko do pobrania listy Twoich ZAKOŃCZONYCH partii z publicznego API chess.com.' },
      { key: 'analysisDepth', type: 'range', label: 'Głębokość analizy (dokładność)', def: 14, min: 8, max: 22, step: 1, unit: '',
        hint: '12 = szybko, 14–16 = standard, 18+ = dokładnie, ale wolno.' },
      { key: 'analysisBestArrow', type: 'bool', label: 'Strzałka lepszego ruchu przy błędach', def: true },
      { key: 'analysisBadges', type: 'bool', label: 'Ikony oceny na planszy', def: true },
      { key: 'analysisFx', type: 'bool', label: 'Efekty Chess FX na planszy analizy', def: true },
      { key: 'analysisCache', type: 'bool', label: 'Zapamiętuj wyniki analiz (lokalnie)', def: true }
    ]}
  ];

  const DEFAULTS = {};
  // items marked local live in chrome.storage.local (too big for sync), not in DEFAULTS
  for (const sec of SCHEMA) for (const it of sec.items) if (!it.local) DEFAULTS[it.key] = it.def;

  const PRESETS = {
    default: { label: 'Domyślny', icon: 'sparkles', colors: ['#81b64c', '#ebecd0'], values: {} },
    subtle: { label: 'Subtelny', icon: 'feather', colors: ['#9aa5b1', '#dfe6ee'], values: {
      captureFx: 'fade', intensity: 0.7, particles: 0.5, shake: false, flash: false, shockwave: true, capturerPulse: false,
      heavyFx: 'same', arrowStyle: 'clean', glow: 0, flowDots: false, drawSpeed: 1.5, floatText: 'none' } },
    cinema: { label: 'Kino', icon: 'clapperboard', colors: ['#ffb020', '#7a3cff'], values: {
      captureFx: 'random', randomPool: ['shatter', 'explosion', 'slash', 'blackhole'], intensity: 1.4, particles: 1.5,
      speed: 0.8, heavyFx: 'explosion', heavyBoost: 2, shake: true, shakeStrength: 1.5, floatText: 'value', arrowStyle: 'comet', glow: 1.5 } },
    chaos: { label: 'Chaos', icon: 'flame', colors: ['#ff3b5c', '#ffd54a'], values: {
      captureFx: 'random', randomPool: Object.keys(EFFECTS), intensity: 2.5, particles: 3, spread: 2, speed: 1.2,
      particleTheme: 'rainbow', heavyFx: 'blackhole', heavyBoost: 3, shake: true, shakeStrength: 3, floatText: 'words',
      floatSize: 1.8, sound: true, arrowStyle: 'neon', glow: 3, flowSpeed: 2.5, pulse: true, arrowWidth: 1.4 } },
    retro: { label: 'Retro 8-bit', icon: 'gamepad-2', colors: ['#ffd700', '#333333'], values: {
      captureFx: 'pixel', heavyFx: 'pixel', particleTheme: 'gold', floatText: 'value', sound: true, soundType: 'coin',
      arrowStyle: 'clean', lineStyle: 'dashed', headShape: 'square', glow: 0, flowDots: true, flowSpeed: 1.5,
      uiFont: 'press-start-2p', coordFont: 'press-start-2p', fxFont: 'press-start-2p', boardTheme: 'mono', boardPattern: 'grid',
      boardBorder: 6, boardBorderColor: '#222222', cursor: 'dot', moveTrail: 'ghost' } },
    cyber: { label: 'Cyberpunk', icon: 'cpu', colors: ['#00e5ff', '#ff2bd6'], values: {
      captureFx: 'vaporize', heavyFx: 'blackhole', particleTheme: 'custom', particleColor: '#00e5ff', floatText: 'words', fxFont: 'orbitron',
      arrowStyle: 'neon', gradientMode: 'two', arrowColor2: '#ff2bd6', headShape: 'chevron', curve: 0.25, glow: 2,
      uiFont: 'orbitron', coordFont: 'orbitron', coordColorMode: 'custom', coordColorLight: '#ff2bd6', coordColorDark: '#00e5ff',
      boardTheme: 'neon', boardPattern: 'grid', boardGlow: 30, boardGlowColor: '#ff2bd6', boardRadius: 10, vignette: 0.4,
      glowSize: 4, hoverEffect: 'glow', dragStyle: 'tilt', moveTrail: 'streak', trailColor: '#00e5ff', landing: 'ripple',
      lastMoveMode: 'ring', lastMoveColor: '#00e5ff', markMode: 'glow', markColor: '#ff2bd6', hintMode: 'ring', hintColor: '#00e5ff', hintOpacity: 0.6,
      pageBg: 'gradient', pageBgColor: '#0b0b1a', pageBgColor2: '#2a0b3a' } },
    comic: { label: 'Komiks', icon: 'zap', colors: ['#f28fbf', '#111111'], values: {
      captureFx: 'explosion', floatText: 'words', floatSize: 1.6, fxFont: 'bangers', uiFont: 'comic-neue', coordFont: 'bangers', coordSize: 1.4,
      arrowStyle: 'outline', outlineWidth: 0.6, headShape: 'triangle', lineStyle: 'taper', boardTheme: 'candy', boardBorder: 8,
      boardBorderColor: '#111111', boardRadius: 14, pieceShadow: 0.6, landing: 'bounce', moveTrail: 'line', trailColor: '#111111',
      hoverEffect: 'grow', dragStyle: 'big', markMode: 'cross', cursor: 'emoji', cursorEmoji: '👊' } },
    royal: { label: 'Królewski', icon: 'crown', colors: ['#ffd700', '#b58863'], values: {
      captureFx: 'slash', particleTheme: 'gold', floatText: 'value', fxFont: 'cinzel', floatColor: '#ffd700', uiFont: 'cinzel',
      coordFont: 'cinzel', arrowStyle: 'comet', gradientMode: 'two', arrowColor: '#ffd700', colorMode: 'custom', arrowColor2: '#ffffff',
      headShape: 'diamond', tailShape: 'dot', boardTheme: 'wood', boardPattern: 'grain', boardBorder: 10, boardBorderColor: '#4a2c12',
      vignette: 0.35, pieceShadow: 0.5, moveTrail: 'sparkle', trailColor: '#ffd700', landing: 'dust', lastMoveMode: 'corners', lastMoveColor: '#ffd700' } },
    glassy: { label: 'Liquid glass', icon: 'gem', colors: ['#7fd8ff', '#b07cff'], values: { pageBg: 'preset', pageBgPreset: 'aurora', pageBgDim: 0.2, glass: true, pageClear: true } },
    performance: { label: 'Wydajność', icon: 'gauge', colors: ['#81b64c', '#2b2b2b'], values: { perfMode: true, captureEnabled: false, moveTrail: 'none', landing: 'none', glass: false, pageBg: 'off', hideToasts: true, hidePrompts: true, noStream: true } },
    arrowsOnly: { label: 'Tylko strzałki', icon: 'move-up-right', colors: ['#48c1f9', '#81b64c'], values: { captureEnabled: false, arrows: true } }
  };

  // sidebar: flat categories, each page groups one or more schema sections
  // ---------- mini menu (toolbar popup): every row it can show; the "popupItems" setting picks which, in what order ----------
  // kind: toggle (switch for key), select (list for key), preset, link (opens a page of the extension), action (button)
  const POPUP_ITEMS = [
    { id: 'arrows', group: 'Visuals', icon: 'move-up-right', label: 'Arrows', kind: 'toggle', key: 'arrows', open: 'arrows' },
    { id: 'animations', group: 'Visuals', icon: 'swords', label: 'Animations', kind: 'toggle', key: 'captureEnabled', open: 'animations' },
    { id: 'effect', group: 'Visuals', icon: 'sparkles', label: 'Effect', kind: 'select', key: 'captureFx', open: 'animations' },
    { id: 'moves', group: 'Visuals', icon: 'route', label: 'Moves', kind: 'select', key: 'moveTrail', open: 'moves' },
    { id: 'landing', group: 'Visuals', icon: 'arrow-down-to-line', label: 'Lądowanie figury', kind: 'select', key: 'landing', open: 'moves' },
    { id: 'board', group: 'Visuals', icon: 'grid-3x3', label: 'Board', kind: 'select', key: 'boardTheme', open: 'board' },
    { id: 'pieces', group: 'Visuals', icon: 'chess-knight', label: 'Pieces', kind: 'select', key: 'pieceSet', open: 'pieces' },
    { id: 'background', group: 'Visuals', icon: 'image', label: 'Background', kind: 'select', key: 'pageBg', open: 'page' },
    { id: 'glass', group: 'Visuals', icon: 'gem', label: 'Liquid glass', kind: 'toggle', key: 'glass', open: 'page' },
    { id: 'accent', group: 'Visuals', icon: 'paintbrush', label: 'Kolor akcentu', kind: 'toggle', key: 'accentOn', open: 'page' },
    { id: 'buttons', group: 'Visuals', icon: 'rectangle-horizontal', label: 'Jednakowe zaokrąglenie przycisków', kind: 'toggle', key: 'btnRound', open: 'page' },
    { id: 'hints', group: 'Visuals', icon: 'crosshair', label: 'Capture hints', kind: 'select', key: 'captureHintStyle', open: 'board' },
    { id: 'coords', group: 'Visuals', icon: 'grid-2x2', label: 'Coordinates', kind: 'toggle', key: 'sqCoords', open: 'coords' },
    { id: 'keys', group: 'Visuals', icon: 'keyboard', label: 'Shortcuts', kind: 'toggle', key: 'keysOn', open: 'keys' },
    { id: 'sound', group: 'Visuals', icon: 'volume-2', label: 'Sound', kind: 'toggle', key: 'sound', open: 'sound' },
    { id: 'course', group: 'Learn', icon: 'graduation-cap', label: 'Kurs szachowy', kind: 'link', page: 'course.html' },
    { id: 'coach', group: 'Learn', icon: 'bot', label: 'Graj z trenerem', kind: 'link', page: 'coach.html' },
    { id: 'puzzles', group: 'Learn', icon: 'puzzle', label: 'Zadania', kind: 'link', page: 'puzzles.html' },
    { id: 'insights', group: 'Learn', icon: 'target', label: 'Co ćwiczyć', kind: 'link', page: 'insights.html' },
    { id: 'analyzer', group: 'Learn', icon: 'chart-line', label: 'Analyzer', kind: 'link', page: 'analysis.html' },
    { id: 'mate', group: 'Essentials', icon: 'crown', label: 'Efekt po macie', kind: 'toggle', key: 'mateFx', open: 'mate' },
    { id: 'perf', group: 'Essentials', icon: 'gauge', label: 'Tryb wydajności', kind: 'toggle', key: 'perfMode', open: 'perf' },
    { id: 'fps', group: 'Essentials', icon: 'activity', label: 'Licznik FPS', kind: 'toggle', key: 'perfFps', open: 'perf' },
    { id: 'chat', group: 'Essentials', icon: 'message-circle-off', label: 'Wyłącz czat', kind: 'toggle', key: 'hideChat', open: 'quiet' },
    { id: 'review', group: 'Essentials', icon: 'copy-plus', label: 'Drugi przycisk przeglądu partii', kind: 'toggle', key: 'reviewButton', open: 'analyzer' },
    { id: 'preset', group: 'Essentials', icon: 'palette', label: 'Preset', kind: 'preset', open: 'presets' },
    { id: 'lang', group: 'Essentials', icon: 'languages', label: 'Język', kind: 'select', key: 'lang', open: 'general' },
    { id: 'all', group: 'Essentials', icon: 'settings-2', label: 'Wszystkie ustawienia', kind: 'link', page: 'options.html' },
    { id: 'test', group: 'Essentials', icon: 'play', label: 'Pokaż bicie na planszy', kind: 'action' }
  ];
  const POPUP_DEFAULT = ['arrows', 'animations', 'effect', 'moves', 'board', 'background', 'glass', 'hints', 'coords', 'sound',
    'course', 'coach', 'puzzles', 'insights', 'analyzer', 'mate', 'perf', 'chat', 'preset', 'lang', 'all', 'test'];

  const NAV = [
    { label: 'Visuals', pages: [
      { id: 'arrows', label: 'Arrows', icon: 'move-up-right', title: 'Strzałki', lede: 'Strzałki rysowane prawym przyciskiem myszy', sections: ['arrows', 'arrowShape', 'arrowColors', 'arrowAnim'], toggle: 'arrows' },
      { id: 'animations', label: 'Animations', icon: 'swords', title: 'Animacje bicia', lede: 'Co dzieje się na planszy, gdy figura zostaje zbita', sections: ['capture', 'tuning', 'extras'], toggle: 'captureEnabled' },
      { id: 'moves', label: 'Moves', icon: 'route', title: 'Ruch figur', lede: 'Smugi za ruchem i lądowanie figury', sections: ['trail'] },
      { id: 'board', label: 'Board', icon: 'grid-3x3', title: 'Plansza', lede: 'Motyw planszy, podświetlenia i pola do bicia', sections: ['board', 'highlights', 'captureHints', 'view'] },
      { id: 'keys', label: 'Shortcuts', icon: 'keyboard', title: 'Skróty na planszy', lede: 'Najedź kursorem na figurę i naciśnij klawisz. Wypróbuj na podglądzie obok', sections: ['boardKeys'], toggle: 'keysOn' },
      { id: 'coords', label: 'Coordinates', icon: 'grid-2x2', title: 'Współrzędne', lede: 'Nazwa pola na każdym kwadracie. Notacji uczysz się mimochodem', sections: ['sqCoords'], toggle: 'sqCoords' },
      { id: 'pieces', label: 'Pieces', icon: 'chess-knight', title: 'Figury', lede: 'Zestaw figur, filtry i poświata', sections: ['pieces'] },
      { id: 'fonts', label: 'Fonts', icon: 'type', title: 'Fonty', lede: 'Fonty strony, współrzędnych i napisów przy biciu', sections: ['fonts'] },
      { id: 'sound', label: 'Sound', icon: 'volume-2', title: 'Dźwięk', lede: 'Syntetyczne dźwięki bicia', sections: ['sound'], toggle: 'sound' },
      { id: 'mate', label: 'Checkmate', icon: 'crown', title: 'Mat', lede: 'Efekty po zagraniu mata. Tylko dla zabawy, domyślnie wyłączone', sections: ['mate'], toggle: 'mateFx' },
      { id: 'page', label: 'Page style', icon: 'panels-top-left', title: 'Wygląd strony', lede: 'Tło, liquid glass i kolory całej strony chess.com', sections: ['pageStyle', 'glass', 'uiAccent', 'buttons'] },
      { id: 'cursor', label: 'Cursor & CSS', icon: 'mouse-pointer-2', title: 'Kursor i strona', lede: 'Kursor i własne reguły CSS', sections: ['cursor'] }
    ] },
    { label: 'Learn', pages: [
      { id: 'course', label: 'Course', icon: 'graduation-cap', title: 'Kurs szachowy', lede: 'Darmowy kurs od zasad gry po końcówki, z ćwiczeniami na planszy', sections: [] },
      { id: 'coach', label: 'Coach', icon: 'bot', title: 'Graj z trenerem', lede: 'Partie ze Stockfishem bez limitu, a trener komentuje każdy ruch', sections: [] },
      { id: 'puzzles', label: 'Puzzles', icon: 'puzzle', title: 'Zadania', lede: 'Zadania szachowe bez limitu, za darmo i offline. Ranking liczony u Ciebie', sections: ['puzzles'] },
      { id: 'insights', label: 'What to practise', icon: 'target', title: 'Co ćwiczyć', lede: 'Podsumowanie Twoich ostatnich partii z chess.com i plan ćwiczeń', sections: [] },
      { id: 'analyzer', label: 'Analyzer', icon: 'chart-line', title: 'Analiza partii', lede: 'Darmowy przegląd zakończonych partii, liczony w przeglądarce', sections: ['analysis'] }
    ] },
    { label: 'Essentials', pages: [
      { id: 'focus', label: 'Focus', icon: 'maximize', title: 'Pełny ekran i stała plansza', lede: 'Pełny ekran, strona bez skakania i szybsza rezygnacja', sections: ['focus'] },
      { id: 'perf', label: 'Performance', icon: 'gauge', title: 'Tryb wydajności', lede: 'Mniej pracy dla przeglądarki w partii: mniejsze opóźnienia i płynniejsza plansza', sections: ['perf'], toggle: 'perfMode' },
      { id: 'quiet', label: 'Distractions', icon: 'bell-off', title: 'Mniej rozpraszaczy', lede: 'Okienka, powiadomienia, czat i stream na stronie głównej', sections: ['quiet'] },
      { id: 'popup', label: 'Mini menu', icon: 'panel-top', title: 'Mini menu', lede: 'Co widać w okienku po kliknięciu ikony Chess Essentials na pasku przeglądarki', sections: ['popupMenu'] },
      { id: 'presets', label: 'Presets', icon: 'palette', title: 'Presety', lede: 'Gotowe zestawy ustawień. Po wyborze możesz je dalej zmieniać', sections: [] },
      { id: 'general', label: 'General', icon: 'settings-2', title: 'Ogólne', lede: 'Włączanie, dostępność i kopia ustawień', sections: ['general'] }
    ] }
  ];
  // presets with a fancy arrow style keep the old animated look for the arrow options they do not set
  const FANCY_ARROWS = { arrowOpacity: 0.95, drawIn: true, flowDots: true, headShape: 'classic', arrowShadow: true };
  for (const p of Object.values(PRESETS)) {
    if (p.values.arrowStyle && p.values.arrowStyle !== 'classic') p.values = { ...FANCY_ARROWS, ...p.values };
  }
  // the mark: the green pawn (icons/mark.png, transparent background)
  const MARK = '<img src="icons/mark.png" alt="" draggable="false">';

  // performance mode: the settings the page actually runs with (heavy effects switched off)
  const PERF_OFF = { captureEnabled: false, moveTrail: 'none', landing: 'none', shake: false, glass: false, pageBgAnim: false, pageBgBlur: 0,
    pieceShadow: 0, glowSize: 0, hoverEffect: 'none', dragStyle: 'none', drawIn: false, flowDots: false, pulse: false, boardGlow: 0, vignette: 0 };
  const effective = (s) => (s && s.perfMode && s.perfEffects !== false ? { ...s, ...PERF_OFF } : s);

  g.CFX = { POPUP_ITEMS, POPUP_DEFAULT, EFFECTS, SCHEMA, DEFAULTS, PRESETS, FONTS, FONT_OPTS, BOARD_THEMES, fontStack, NAV, MARK, effective };
})(typeof globalThis !== 'undefined' ? globalThis : window);
