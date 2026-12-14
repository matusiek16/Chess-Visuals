/* Chess Essentials — the free chess course. Our own text and positions; the puzzle steps draw from the bundled
 * Lichess puzzle database (CC0). Every position and line is checked by test/e2e-course.js (legal moves, and
 * Stockfish agrees that the accepted moves are good and the "play it out" positions are won).
 *
 * Step kinds:
 *   info    — read, look at the arrows and marks, press Next
 *   stars   — one piece on an empty board collects every star (piece moves only, no kings)
 *   capture — one piece takes every black piece (they stand still)
 *   move    — play the line; `line` is SAN from the position, the computer plays the other side;
 *             `mate: true` accepts any mating move as well
 *   choose  — any move from `accept` (SAN) is right; anything else is explained
 *   play    — play it out against Stockfish: goal 'mate' or 'promote', within `max` of your moves
 *   (demo: true on a step that shows a rule, so the engine check of the line is skipped)
 *   puzzles — `n` puzzles from the bundled database with this Lichess theme, rated up to `max`
 */
const t = (pl, en) => ({ pl, en });

export const COURSE = [
  { id: 'basics', icon: 'castle', title: t('Podstawy', 'The basics'), desc: t('Jak ruszają się figury i zasady gry', 'How the pieces move, and the rules'), lessons: [
    { id: 'rook', title: t('Wieża', 'The rook'), steps: [
      { t: 'stars', piece: 'R', from: 'a1', stars: ['a6', 'f6', 'f2', 'h2'],
        text: t('Wieża porusza się po liniach prostych, w pionie i w poziomie, o dowolną liczbę pól. Zbierz wszystkie gwiazdki.',
          'The rook moves in straight lines, up and down or sideways, as far as it likes. Collect all the stars.') },
      { t: 'stars', piece: 'R', from: 'h8', stars: ['h3', 'b3', 'b7', 'e7', 'e1'],
        text: t('Świetnie! Jeszcze raz, tym razem więcej gwiazdek.', 'Great! Once more, with more stars.') }
    ]},
    { id: 'bishop', title: t('Goniec', 'The bishop'), steps: [
      { t: 'stars', piece: 'B', from: 'c1', stars: ['e3', 'g5', 'd8', 'a5'],
        text: t('Goniec porusza się po przekątnych. Zawsze zostaje na polach jednego koloru.', 'The bishop moves diagonally. It always stays on squares of one colour.') },
      { t: 'stars', piece: 'B', from: 'f1', stars: ['h3', 'c8', 'a6', 'e2'],
        text: t('Ten goniec chodzi po jasnych polach. Zbierz gwiazdki.', 'This bishop lives on the light squares. Collect the stars.') }
    ]},
    { id: 'queen', title: t('Hetman', 'The queen'), steps: [
      { t: 'stars', piece: 'Q', from: 'd1', stars: ['d5', 'h5', 'e8', 'a4', 'a1'],
        text: t('Hetman to najsilniejsza figura: łączy ruchy wieży i gońca.', 'The queen is the strongest piece: it moves like a rook and a bishop together.') }
    ]},
    { id: 'knight', title: t('Skoczek', 'The knight'), steps: [
      { t: 'stars', piece: 'N', from: 'b1', stars: ['c3', 'd5', 'f6', 'h7'],
        text: t('Skoczek skacze „w kształcie litery L”: dwa pola w jedną stronę i jedno w bok. Jako jedyny przeskakuje inne figury.',
          'The knight jumps in an “L”: two squares one way and one to the side. It is the only piece that jumps over others.') },
      { t: 'stars', piece: 'N', from: 'g1', stars: ['f3', 'g5', 'e6', 'c5', 'a4'],
        text: t('Dobrze! Skoczek po każdym skoku zmienia kolor pola. Jeszcze jedna trasa.', 'Good! A knight changes square colour on every jump. One more route.') }
    ]},
    { id: 'king', title: t('Król', 'The king'), steps: [
      { t: 'stars', piece: 'K', from: 'e1', stars: ['d2', 'c3', 'c4', 'd5'],
        text: t('Król rusza się o jedno pole w dowolną stronę. To najważniejsza figura: gdy zostanie zamatowany, partia się kończy.',
          'The king moves one square in any direction. It is the most important piece: when it is checkmated, the game is over.') }
    ]},
    { id: 'pawn', title: t('Pion', 'The pawn'), steps: [
      { t: 'stars', piece: 'P', from: 'e2', stars: ['e4', 'e6', 'e8'],
        text: t('Pion idzie tylko do przodu, o jedno pole. Z pozycji startowej może pójść o dwa. Na ostatniej linii zamienia się w hetmana!',
          'A pawn only moves forward, one square. From its starting square it may move two. On the last rank it becomes a queen!') }
    ]},
    { id: 'capture', title: t('Bicie', 'Capturing'), steps: [
      { t: 'capture', piece: 'R', from: 'a1', targets: { a5: 'n', e5: 'b', e8: 'p' },
        text: t('Figura bije, stając na polu figury przeciwnika. Zbij wszystkie czarne figury wieżą.', 'A piece captures by moving onto an enemy piece. Take every black piece with the rook.') },
      { t: 'capture', piece: 'P', from: 'c2', targets: { d3: 'p', e4: 'n', f5: 'b' },
        text: t('Pion bije inaczej, niż chodzi: o jedno pole po skosie do przodu.', 'A pawn captures differently from how it moves: one square diagonally forward.') }
    ]},
    { id: 'castling', title: t('Roszada', 'Castling'), steps: [
      { t: 'info', fen: '4k3/8/8/8/8/8/PPPPPPPP/R3K2R w KQ - 0 1', arrows: [['e1', 'g1'], ['h1', 'f1']],
        text: t('Roszada to specjalny ruch króla i wieży: król idzie o dwa pola w stronę wieży, a wieża przeskakuje na drugą stronę króla. Chowa króla i wprowadza wieżę do gry.',
          'Castling is a special move of the king and a rook: the king moves two squares towards the rook, and the rook jumps to the king’s other side. It hides the king and brings the rook into play.') },
      { t: 'move', fen: '4k3/8/8/8/8/8/PPPPPPPP/R3K2R w KQ - 0 1', line: ['O-O'],
        text: t('Zrób krótką roszadę: przesuń króla na g1.', 'Castle short: move the king to g1.') },
      { t: 'move', fen: '4k3/8/8/8/8/5r2/PPPPP1PP/R3K2R w KQ - 0 1', line: ['O-O-O'], demo: true,
        text: t('Nie wolno roszować, gdy król jest szachowany, ani przez pole atakowane. Tu wieża atakuje f1, więc krótka roszada jest zabroniona. Zrób długą.',
          'You may not castle out of check or through an attacked square. Here the rook attacks f1, so castling short is not allowed. Castle long.') }
    ]},
    { id: 'special', title: t('Promocja i bicie w przelocie', 'Promotion and en passant'), steps: [
      { t: 'move', fen: '8/4P3/8/8/8/2k5/8/4K3 w - - 0 1', line: ['e8=Q'],
        text: t('Pion, który dojdzie do ostatniej linii, zamienia się w hetmana, wieżę, gońca albo skoczka. Zrób hetmana.',
          'A pawn that reaches the last rank turns into a queen, rook, bishop or knight. Make a queen.') },
      { t: 'move', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', you: 'w', line: ['d5', 'exd6'], demo: true,
        text: t('Bicie w przelocie: gdy pion przeciwnika przeskoczy o dwa pola obok Twojego piona, możesz go zbić tak, jakby poszedł tylko o jedno. Tylko w następnym ruchu!',
          'En passant: when an enemy pawn jumps two squares and lands next to your pawn, you may take it as if it had moved only one. Only on the very next move!') }
    ]},
    { id: 'check', title: t('Szach, mat i pat', 'Check, mate and stalemate'), steps: [
      { t: 'info', fen: '4k3/8/8/8/8/8/8/R3K3 b - - 0 1', arrows: [['a1', 'a8']], marks: [['e8', 'tip']],
        text: t('Szach to atak na króla. Trzeba się przed nim obronić: uciec królem, zasłonić się albo zbić atakującą figurę.',
          'Check is an attack on the king. You must deal with it: move the king, block, or capture the attacker.') },
      { t: 'move', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', line: ['Ra8#'], mate: true,
        text: t('Mat to szach, przed którym nie ma obrony. Daj mata w jednym ruchu.', 'Checkmate is a check that cannot be answered. Mate in one move.') },
      { t: 'move', fen: 'k7/8/1K6/8/8/8/7Q/8 w - - 0 1', line: ['Qh8#'], mate: true,
        text: t('Jeszcze jeden mat w jednym ruchu.', 'Another mate in one.') },
      { t: 'info', fen: 'k7/8/1Q6/8/8/8/8/K7 b - - 0 1', marks: [['a8', 'tip']],
        text: t('Uwaga na pata! Czarne nie są szachowane, ale nie mają żadnego legalnego ruchu. To remis, choć białe mają hetmana.',
          'Watch out for stalemate! Black is not in check but has no legal move. That is a draw, even though White has a queen.') }
    ]}
  ]},

  { id: 'mates', icon: 'crown', title: t('Matowanie', 'Checkmating'), desc: t('Podstawowe maty, które trzeba umieć', 'The basic mates every player needs'), lessons: [
    { id: 'backrank', title: t('Mat na ostatniej linii', 'Back-rank mate'), steps: [
      { t: 'info', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', arrows: [['d1', 'd8']],
        text: t('Król schowany za własnymi pionami bywa uwięziony. Wieża lub hetman na ostatniej linii daje wtedy mata.',
          'A king behind its own pawns can be trapped. A rook or queen on the back rank then gives mate.') },
      { t: 'move', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', line: ['Rd8#'], mate: true, text: t('Daj mata.', 'Give mate.') },
      { t: 'puzzles', theme: 'backRankMate', n: 3, max: 1500, text: t('Teraz trzy zadania z bazy: mat na ostatniej linii.', 'Now three puzzles from the database: back-rank mates.') }
    ]},
    { id: 'tworooks', title: t('Mat dwiema wieżami', 'Mate with two rooks'), steps: [
      { t: 'info', fen: '8/8/3k4/8/8/8/R7/1R5K w - - 0 1', arrows: [['a2', 'a6'], ['b1', 'b7']],
        text: t('„Drabinka”: jedna wieża odcina króla od reszty planszy, druga daje szacha. Wieże na zmianę spychają króla aż do krawędzi.',
          'The “ladder”: one rook cuts the king off, the other gives check. Taking turns, the rooks push the king to the edge.') },
      { t: 'play', fen: '8/8/3k4/8/8/8/R7/1R5K w - - 0 1', goal: 'mate', max: 15,
        text: t('Zamatuj czarnego króla. Gra Stockfish, bronić się będzie najlepiej, jak umie.', 'Checkmate the black king. Stockfish defends as well as it can.') }
    ]},
    { id: 'kq', title: t('Mat hetmanem', 'Mate with a queen'), steps: [
      { t: 'info', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', arrows: [['d1', 'd4']],
        text: t('Hetmanem zamykasz króla w coraz mniejszym prostokącie, stając „ruchem skoczka” od niego. Potem podchodzisz własnym królem.',
          'With the queen, shrink the king’s box by standing a knight’s move away from it. Then bring your own king closer.') },
      { t: 'info', fen: 'k7/8/1Q6/8/8/8/8/K7 b - - 0 1', marks: [['a8', 'tip']],
        text: t('Najczęstszy błąd: pat. Zawsze zostaw królowi przeciwnika jakiś ruch, dopóki nie dajesz mata.',
          'The most common mistake: stalemate. Always leave the enemy king a move until you give mate.') },
      { t: 'play', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', goal: 'mate', max: 25,
        text: t('Zamatuj króla hetmanem. Uważaj na pata!', 'Checkmate with the queen. Beware of stalemate!') }
    ]},
    { id: 'kr', title: t('Mat wieżą', 'Mate with a rook'), steps: [
      { t: 'info', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', arrows: [['a1', 'a4']],
        text: t('Wieża odcina króla, a Twój król zabiera mu pola. Gdy króle stoją naprzeciw siebie, szach wieżą spycha przeciwnika o linię.',
          'The rook cuts the king off and your king takes its squares away. When the kings face each other, a rook check pushes the enemy back one line.') },
      { t: 'play', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', goal: 'mate', max: 35,
        text: t('Zamatuj króla wieżą. To trudniejsze, nie spiesz się.', 'Checkmate with the rook. It is harder, take your time.') }
    ]},
    { id: 'scholar', title: t('Mat szewski i jak się bronić', 'Scholar’s mate and how to stop it'), steps: [
      { t: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'],
        text: t('Pole f7 broni na początku tylko król. Zagraj: e4, Gc4, Hh5 i mat na f7.', 'At the start f7 is defended only by the king. Play e4, Bc4, Qh5 and mate on f7.') },
      { t: 'choose', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', accept: ['g6', 'Qe7', 'Qf6'],
        text: t('Teraz grasz czarnymi. Białe grożą Hxf7#. Obroń się!', 'Now you play Black. White threatens Qxf7#. Defend!'),
        why: t('Ten ruch nie broni f7. Dobre obrony to g6, He7 albo Hf6.', 'That does not defend f7. Good defences are g6, Qe7 or Qf6.') },
      { t: 'puzzles', theme: 'mateIn1', n: 4, max: 1200, text: t('Na koniec cztery maty w jednym ruchu.', 'To finish, four mates in one.') }
    ]}
  ]},

  { id: 'tactics', icon: 'swords', title: t('Taktyka', 'Tactics'), desc: t('Widełki, związania, rożny i inne motywy', 'Forks, pins, skewers and other motifs'), lessons: [
    { id: 'fork', title: t('Widełki', 'The fork'), steps: [
      { t: 'info', fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', arrows: [['d5', 'c7'], ['c7', 'e8', 'rgba(235,97,80,.85)'], ['c7', 'a8', 'rgba(235,97,80,.85)']],
        text: t('Widełki to atak jedną figurą na dwie naraz. Przeciwnik obroni tylko jedną.', 'A fork is one piece attacking two at once. The opponent can only save one.') },
      { t: 'move', fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', line: ['Nc7+', 'Kd7', 'Nxa8'],
        text: t('Daj szacha skoczkiem tak, żeby jednocześnie zaatakować wieżę, a potem ją zbij.', 'Check with the knight so that it also attacks the rook, then take the rook.') },
      { t: 'puzzles', theme: 'fork', n: 3, max: 1400, text: t('Znajdź widełki w trzech zadaniach.', 'Find the fork in three puzzles.') }
    ]},
    { id: 'pin', title: t('Związanie', 'The pin'), steps: [
      { t: 'info', fen: '4k3/8/2n5/1B6/8/8/8/4K3 b - - 0 1', arrows: [['b5', 'e8']], marks: [['c6', 'tip']],
        text: t('Związana figura nie może się ruszyć, bo odsłoniłaby coś cenniejszego. Tu skoczek nie może zejść z linii, bo stoi za nim król.',
          'A pinned piece cannot move without exposing something more valuable. Here the knight cannot leave the line because the king is behind it.') },
      { t: 'puzzles', theme: 'pin', n: 3, max: 1400, text: t('Wykorzystaj związanie w trzech zadaniach.', 'Use a pin in three puzzles.') }
    ]},
    { id: 'skewer', title: t('Rożen', 'The skewer'), steps: [
      { t: 'info', fen: '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', arrows: [['a1', 'e1'], ['e1', 'e8', 'rgba(235,97,80,.85)']],
        text: t('Rożen to odwrócone związanie: atakujesz cenną figurę, a gdy ucieknie, bijesz tę, która stała za nią.',
          'A skewer is a pin turned around: you attack a valuable piece, and when it moves away you take the one behind it.') },
      { t: 'move', fen: '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', line: ['Re1+', 'Kd6', 'Rxe8'],
        text: t('Szach wieżą po linii e, potem zbij hetmana.', 'Check with the rook on the e-file, then take the queen.') },
      { t: 'puzzles', theme: 'skewer', n: 3, max: 1500, text: t('Trzy zadania z rożnem.', 'Three skewer puzzles.') }
    ]},
    { id: 'discovered', title: t('Odsłonięty atak', 'Discovered attack'), steps: [
      { t: 'info', fen: '4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1', arrows: [['e1', 'e8'], ['e4', 'd6']],
        text: t('Gdy figura zejdzie z linii, atak tej, która stała za nią, nagle się otwiera. Ruszając pierwszą, możesz zaatakować coś jeszcze.',
          'When a piece steps off a line, the piece behind it suddenly attacks. The piece that moves can attack something too.') },
      { t: 'puzzles', theme: 'discoveredAttack', n: 3, max: 1500, text: t('Trzy zadania z odsłoniętym atakiem.', 'Three discovered-attack puzzles.') }
    ]},
    { id: 'hanging', title: t('Wiszące figury', 'Hanging pieces'), steps: [
      { t: 'info', fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', marks: [['e5', 'tip'], ['e4', 'tip']], arrows: [['f3', 'e5', 'rgba(235,97,80,.85)'], ['f6', 'e4', 'rgba(235,97,80,.85)']],
        text: t('Tu oba piony, e4 i e5, są atakowane i nikt ich nie broni. Zanim zagrasz, sprawdź: co przeciwnik może zbić? Czy czegoś nie zostawiasz bez obrony? Większość partii początkujących rozstrzyga się na wiszących figurach.',
          'Here both pawns, e4 and e5, are attacked and nothing defends them. Before you move, ask: what can the opponent take? Am I leaving something undefended? Most beginner games are decided by hanging pieces.') },
      { t: 'puzzles', theme: 'hangingPiece', n: 4, max: 1300, text: t('Zbij to, co wisi: cztery zadania.', 'Take what hangs: four puzzles.') }
    ]}
  ]},

  { id: 'openings', icon: 'book-open', title: t('Debiut', 'The opening'), desc: t('Zasady i popularne debiuty', 'Principles and popular openings'), lessons: [
    { id: 'principles', title: t('Trzy zasady debiutu', 'Three opening principles'), steps: [
      { t: 'info', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', arrows: [['e2', 'e4'], ['d2', 'd4']], marks: [['d4', 'target'], ['e4', 'target'], ['d5', 'target'], ['e5', 'target']],
        text: t('1. Zajmij centrum pionami: pola d4, e4, d5 i e5 są najważniejsze.', '1. Take the centre with pawns: d4, e4, d5 and e5 are the key squares.') },
      { t: 'info', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', arrows: [['g1', 'f3'], ['b1', 'c3'], ['f1', 'c4']],
        text: t('2. Rozwijaj figury: najpierw skoczki i gońce, każdą figurą raczej jeden ruch. Hetmana nie wyprowadzaj za wcześnie.',
          '2. Develop your pieces: knights and bishops first, ideally one move each. Do not bring the queen out too early.') },
      { t: 'info', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5', arrows: [['e1', 'g1']],
        text: t('3. Zrób roszadę: król jest bezpieczny, a wieża wchodzi do gry.', '3. Castle: your king is safe and the rook joins the game.') },
      { t: 'choose', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', accept: ['e4', 'd4', 'Nf3', 'c4'],
        text: t('Zagraj dobry pierwszy ruch.', 'Play a good first move.'), why: t('Spróbuj ruchu, który walczy o centrum: e4, d4, Sf3 albo c4.', 'Try a move that fights for the centre: e4, d4, Nf3 or c4.') },
      { t: 'choose', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', accept: ['Nf3', 'Nc3', 'Bc4'],
        text: t('Rozwiń figurę.', 'Develop a piece.'), why: t('Lepiej rozwinąć skoczka lub gońca: Sf3, Sc3 albo Gc4.', 'Better develop a knight or bishop: Nf3, Nc3 or Bc4.') },
      { t: 'choose', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5', accept: ['O-O'],
        text: t('Schowaj króla.', 'Get your king to safety.'), why: t('Tu najlepiej od razu zrobić roszadę.', 'Here the best is to castle right away.') }
    ]},
    { id: 'italian', title: t('Partia włoska', 'The Italian Game'), steps: [
      { t: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
        text: t('Białe szybko rozwijają figury, goniec na c4 celuje w f7, a c3 i d4 budują centrum. Zagraj cały wariant.',
          'White develops fast, the bishop on c4 eyes f7, and c3 with d4 builds the centre. Play the whole line.') }
    ]},
    { id: 'ruylopez', title: t('Partia hiszpańska', 'The Ruy Lopez'), steps: [
      { t: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
        text: t('Goniec na b5 atakuje skoczka, który broni e5. Jeden z najstarszych i najważniejszych debiutów.',
          'The bishop on b5 attacks the knight that defends e5. One of the oldest and most important openings.') }
    ]},
    { id: 'sicilian', title: t('Obrona sycylijska', 'The Sicilian Defence'), steps: [
      { t: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', you: 'b', line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
        text: t('Grasz czarnymi. Pion c5 walczy o d4 z boku. Po wymianie czarne mają dwa centralne piony przeciw jednemu. To wariant Najdorfa.',
          'You play Black. The c5 pawn fights for d4 from the side. After the exchange Black has two centre pawns against one. This is the Najdorf.') }
    ]},
    { id: 'qgd', title: t('Gambit hetmański', 'The Queen’s Gambit'), steps: [
      { t: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
        text: t('c4 podważa pion d5. Czarne trzymają centrum ruchem e6 (gambit odrzucony).', 'c4 challenges the d5 pawn. Black holds the centre with e6 (the gambit declined).') }
    ]},
    { id: 'london', title: t('System londyński', 'The London System'), steps: [
      { t: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bg3'],
        text: t('Prosty plan na prawie każdą odpowiedź: d4, Gf4, e3, Sf3, c3 i Sbd2.', 'A simple setup against almost anything: d4, Bf4, e3, Nf3, c3 and Nbd2.') }
    ]},
    { id: 'carokann', title: t('Obrona Caro-Kann', 'The Caro-Kann Defence'), steps: [
      { t: 'move', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', you: 'b', line: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
        text: t('Grasz czarnymi. c6 przygotowuje d5. Solidna obrona: goniec z c8 wychodzi przed pionami.', 'You play Black. c6 prepares d5. A solid defence: the c8 bishop gets out before the pawns close it in.') }
    ]}
  ]},

  { id: 'endgames', icon: 'flag', title: t('Końcówki', 'Endgames'), desc: t('Pion, opozycja i pozycja Lucena', 'Pawns, opposition and the Lucena position'), lessons: [
    { id: 'square', title: t('Reguła kwadratu', 'The rule of the square'), steps: [
      { t: 'info', fen: '8/8/8/1k6/7P/8/8/6K1 w - - 0 1', marks: [['e5', 'target'], ['e8', 'target'], ['h8', 'target'], ['h5', 'target']],
        text: t('Narysuj kwadrat od piona do linii przemiany. Jeśli król przeciwnika do niego nie wejdzie (licząc, czyj ruch), pion sam dojdzie do końca.',
          'Draw a square from the pawn to the promotion rank. If the enemy king cannot step into it (counting whose move it is), the pawn queens on its own.') },
      { t: 'play', fen: '8/8/8/1k6/7P/8/8/6K1 w - - 0 1', goal: 'promote', max: 10,
        text: t('Zrób hetmana. Król czarnych jest poza kwadratem.', 'Make a queen. The black king is outside the square.') }
    ]},
    { id: 'opposition', title: t('Opozycja', 'The opposition'), steps: [
      { t: 'info', fen: '4k3/8/4K3/4P3/8/8/8/8 b - - 0 1', arrows: [['e6', 'e8', 'rgba(91,139,214,.8)']],
        text: t('Króle naprzeciw siebie z jednym polem przerwy: kto musi się ruszyć, ten ustępuje. Mieć opozycję to zmusić przeciwnika do ustąpienia.',
          'Kings facing each other with one square between: whoever must move has to give way. Having the opposition means making the other king give way.') },
      { t: 'play', fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', goal: 'promote', max: 12,
        text: t('Doprowadź piona do przemiany. Najpierw król przed pionem!', 'Promote the pawn. King in front of the pawn first!') }
    ]},
    { id: 'lucena', title: t('Pozycja Lucena', 'The Lucena position'), steps: [
      { t: 'info', fen: '4K3/4P1k1/8/8/8/8/3r4/5R2 w - - 0 1', arrows: [['f1', 'g1'], ['g1', 'g4']],
        text: t('Najważniejsza wygrana końcówka wieżowa. Szach odcina króla, potem wieża na 4. linii buduje „most”, który zasłoni Twojego króla przed szachami.',
          'The most important winning rook endgame. A check cuts the king off, then the rook on the 4th rank “builds a bridge” to shield your king from checks.') },
      { t: 'play', fen: '4K3/4P1k1/8/8/8/8/3r4/5R2 w - - 0 1', goal: 'promote', max: 15,
        text: t('Zrób hetmana i nie oddaj przewagi.', 'Make a queen without giving the win away.') },
      { t: 'puzzles', theme: 'endgame', n: 3, max: 1400, text: t('Trzy zadania z końcówek.', 'Three endgame puzzles.') }
    ]}
  ]}
];

export const LESSONS = COURSE.flatMap((c) => c.lessons.map((l) => ({ ...l, chapter: c.id })));
