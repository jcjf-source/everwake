"""Three countries, each retaining the key and eight-note call of its first recording."""
from score import Piece


def barrowdowns():
    """The horn under the hill. An answer from each of the open mounds."""
    s = Piece('The Unquiet Cairns', bpm=66, beats=4, bars=40, loop=False, hall=5.7, wet=1,
              tail=4.2, level=-16.9, tonic='A1', seed=504)
    s.tempo = [(0, .91), (3, .97), (8, 1), (14, 1), (16, .89), (19, .94),
               (24, 1), (29, 1.025), (32, .98), (36, .94), (38, .9), (40, .73)]
    s.chords(0, 'A5 Fmaj7/A Am Fmaj7/A | Dm7 Am/C Fmaj7 Esus4:2 Em:2')
    s.chords(8, 'Am Gadd9 Fmaj7 C/E | Dm7 Am/C Bbmaj7 Esus4:2 E:2')
    s.chords(16, 'A5 Bb/A Dm/A Am | Fadd9 C/E Gsus4 Em7')
    s.chords(24, 'Fmaj7 Gadd9 Am Am/G | Dm Fmaj7 Esus4 E')
    s.chords(32, 'Dm7 Am/C Bbmaj7 Esus4:2 E:2 | Am:4 Fmaj7/A Dm/A A5')

    # Three stones. The first two are the fifth on the distant horn,
    # the third is the cello's answer. A high E catches the light.
    lament = 'A3:1.5 E4:.5 C4:1.5 A3:.5 | G3:.75 F3:1.25 E3:1.5 C3:.5'
    s.line('sub', 0, 'A1:16', [.39, .54, .48, .56])
    s.line('basses', 0, 'A2:8 | A2:6 r:2', [.29, .37, .3, .4, .18])
    s.line('cellos', 0, 'E2:7 r:1', [.30, .37, .18])
    s.line('horn', 0, 'r:.5 A2:1.5 E3:4.5 r:1.5', [.27, .47, .42, .16])
    s.hit('nylon', 0, 'A2:.5 E3:1 A3:1.5 r:1 | A2:1 F3:.5 C4 E4:1 C4:1', .53)
    s.line('solo', 2, lament, [.45, .70, .55, .64, .47])
    s.hit('nylon', 2, 'A2:.5 E3:1 C4:.5 A3:1 E3:1 | A2:.5 F3:1 C4:.5 E4:2', .58)
    s.line('violas', 3, 'r:1 A3:3 | D4:2 A3:2 | E4:2 A3:1 r:1', [.16, .33, .3, .42, .19])
    s.beat('taiko', 0, 4, '8... .... .... .... | .... .... 5... 4...', dyn=[.47, .62], rate=.82)

    # The bearers fall into step. Only the smaller skin marks both feet.
    s.line('solo', 4, 'D3:1.5 E3:.5 F3:1 A3:1 | C4:1.5 B3:.5 A3:1 E3:1 | '
           'F3:1.5 E3:.5 A3:1 C4:1 | B3:1.5 A3:.5 G3:1 E3:.5 r:.5',
           [.46, .67, .58, .69, .54, .36])
    s.bass('sub', 4, 12, [.58, .51, .63, .59, .68, .55], lo='C1')
    s.bass('basses', 4, 12, [.36, .48, .43, .54, .37], lo='C2')
    s.hit('nylon', 4, 'D3:.5 A3:1 C4:.5 F4:1 A3:1 | C3:.5 E3:1 A3:.5 C4:1 E4:1', .59)
    s.hit('nylon', 6, 'F2:.5 C3:1 A3:.5 E4:1 C4:1 | E2:.5 B2:.5 E3:.5 A3:.5 G3:1 B3:1', .53)
    s.line('horn', 6, 'r:1 A2:1 E3:2 | E3:3 r:1', [.31, .48, .28])
    s.beat('framedrum', 3, 5, '.... 6... .... 5.34 | .... 6... .... 5...', dyn=[.50, .73])
    s.beat('taiko', 4, 4, '9... .... 6... .... | 8... .... ..5. ....', dyn=[.65, .72], rate=.82)
    s.line('choir', 6, 'C4+E4:4 | A3+E4:2 G3+B3:2', [.23, .48, .42], art='hum')
    s.swell('swellmid', 8, dyn=.38, seconds=2.9)

    # The kneeling stones. One line going up the hill, another coming
    # down, the space between them just wide enough for the traveller.
    s.line('horns', 8, 'A3:1.5 E4:.5 C4:1.5 A3:.5 | G3:2 D4:1 B3:1 | '
           'C4:1.5 A3:.5 F3:1 E3:1 | G3:2.5 r:.5 C4:1', [.45, .67, .61, .53, .42, .52])
    s.line('horns', 12, 'D4:1.5 A4:.5 F4:1.5 D4:.5 | C4:1.5 E4:.5 A3:1 E3:1 | '
           'F3:1 A3:1 Bb3:1 D4:1 | B3:1.5 A3:.5 G#3:1 r:1', [.52, .73, .57, .66, .55, .23])
    s.line('violas', 8, 'E3:2 A3:2 | B3:3 G3:1 | A3:2 C4:2 | E4:3 r:1', [.31, .41, .46, .25])
    s.line('violins2', 8, 'E5:4 | D5:4 | C5:4 | G4:4', [.18, .40, .36, .19])
    s.line('solo', 10, 'r:2 A3:.5 C4:.5 E4:1 | G4:1.5 E4:.5 C4:1 G3:1', [.31, .62, .57, .40])
    s.line('violins', 12, 'A5:4 | E5:2 C5:2 | D5:2 F5:2 | E5:3 r:1', [.22, .46, .39, .5, .14])
    s.pad('violas violins2', 12, 4, [.3, .43, .55, .29], lo='F3', hi='D5', top=68)
    s.line('choir', 8, 'C4+E4:4 | B3+D4:4 | A3+C4:3 r:1 | E4+G4:4', [.34, .58, .46, .57])
    s.line('choir', 12, 'F4+A4:4 | C4+E4:4 | D4+F4:4 | A3+E4:2 G#3+B3:1 r:1', [.5, .66, .55, .68, .29])
    s.figure('cellos', 8, 6, '0> . . 2 3 . . 2 | 0> . 2 . 3 . . .', lo='C2', dyn=[.43, .53, .47, .57])
    s.line('cellos', 14, 'Bb2:1.5 F3:.5 D3:2 | E3:3 r:1', [.54, .49, .24])
    s.hit('nylon', 8, 'A2:.5 E3 A3 C4 E4:1 C4:1 | G2:.5 D3 A3 B3 D4:1 B3:1', .59)
    s.hit('nylon', 10, 'F2:.5 C3 A3 C4 E4:1 A3:1 | E2:.5 G3 C4 E4 G4:2', .61)
    s.beat('framedrum', 8, 7, '.... 7... .... 6.34 | .... 7... .... 6...', dyn=[.72, .81, .76])
    s.beat('frametap', 8, 7, '..4. ..3. ..4. .3.. | ..4. 3... ..4. .3.4', dyn=[.54, .76])
    s.beat('taiko', 8, 8, '9... .... 7... .... | 8... .... 6..4 ....', dyn=[.71, .79, .82, .51], rate=.82)
    s.beat('bassdrum', 8, 7, '9... .... .... .... | .... .... .... ....', dyn=[.62, .69])

    # Somebody knocks twice. The horn sounds again, now below the ground.
    s.beat('framedrum', 16, 1, '.... ..7. .7.. ....', dyn=.64, rate=.78)
    s.line('sub', 16, 'A1:16', [.33, .50, .43, .55])
    s.line('horn', 16, 'r:3 A2:1 | F3:2.5 D3:.5 F3:1 | A2:3 r:1', [.19, .45, .32, .14])
    s.line('bassoon', 17, 'r:2 D3:2 | F3:1.5 E3:.5 D3:1 A2:1 | C3:3 r:1', [.22, .42, .38, .17])
    s.line('solo', 18, 'A2:1.5 D3:.5 F3:1 A3:1 | E3:1.5 C3:.5 A2:1.5 r:.5', [.35, .60, .47, .30])
    s.line('choir', 17, 'Bb3+F4:4 | A3+D4:4 | A3+E4:3 r:1', [.18, .45, .53, .21], art='hum')
    s.hit('nylon', 18, 'A2:1 D3:.5 F3 A3:2 | A2:1 E3:.5 A3 C4:2', .47)
    s.bass('sub', 20, 16, [.46, .61, .55, .70, .64, .68, .47], lo='C1')
    s.bass('basses', 20, 16, [.21, .40, .54, .51, .61, .54, .34], lo='C2')
    s.line('solo', 20, 'C3:1.5 F3:.5 G3:1 A3:1 | G3:1 E3:1 G3:1 C4:1 | '
           'D4:2 C4:1 G3:1 | B3:1.5 D4:.5 E4:1 r:1', [.42, .58, .52, .65, .55, .71, .52])
    s.hit('nylon', 20, 'F2:.5 C3:1 A3:.5 G4:1 C4:1 | E2:.5 G3:1 C4:.5 E4:1 G3:1', .53)
    s.hit('nylon', 22, 'G2:.5 D3 G3 C4 D4:1 G3:.5 C4 | E2:.5 B2 E3 G3 B3:1 D4:1', .59)
    s.line('violas', 21, 'C4:4 | D4:2 G3:2 | B3:4', [.17, .31, .27, .48], art='trem')
    s.line('horn', 22, 'r:1 G3:1 D4:2 | B3:3 r:1', [.27, .52, .38, .19])
    s.beat('framedrum', 20, 4, '.... 6... .... 5.34', dyn=[.52, .72])
    s.beat('taiko', 22, 2, '8... .... .... ..6. | 7... .... 6... 4.55', dyn=[.56, .83], rate=.82)
    s.swell('swelllong', 24, dyn=.52, seconds=5.4)

    # A procession for the Barrow King. Each pair of notes on the first
    # horn gets its answer in a higher register from the next mound.
    s.line('horns', 24, 'A3:1.5 C4:.5 E4:2 | D4:1.5 B3:.5 G3:1 r:1 | '
           'A3:1.5 E4:.5 C4:1.5 A3:.5 | G3:1.5 A3:.5 C4:1 E4:1', [.57, .72, .53, .75, .69])
    s.line('horns', 28, 'F4:1.5 D4:.5 A4:2 | A4:1.5 G4:.5 E4:1 r:1 | '
           'B3:1.5 E4:.5 A4:2 | G#4:2 E4:1 r:1', [.65, .77, .63, .74, .54])
    s.line('violins', 24, 'r:2 A4:1.5 C5:.5 | D5:2 G5:2 | A5:3 E5:1 | C5:1.5 E5:.5 A5:2 | '
           'F5:1.5 D5:.5 A5:2 | C6:1.5 A5:.5 E5:2 | A5:4 | G#5:2 E5:2',
           [.29, .48, .53, .42, .57, .61, .48, .39])
    s.pad('violas violins2', 24, 8, [.35, .5, .44, .56, .41], lo='E3', hi='E5', top=68)
    s.line('choir', 24, 'A3+C4:4 | B3+D4:3 r:1 | C4+E4:4 | E4+A4:4', [.37, .59, .55, .69])
    s.line('choir', 28, 'A3+D4+F4:4 | C4+E4+A4:4 | B3+E4+A4:4 | B3+E4+G#4:3 r:1', [.64, .76, .69, .72, .45])
    s.line('trombones', 27, 'r:2 E3:2 | D3:2 A2:2 | C3:3 r:1 | B2:4 | E3:3 r:1', [.24, .46, .43, .57, .38])
    s.figure('cellos', 24, 4, '0> . 2 0 3 . 2 . | 0> . . 2 3 . . 2', lo='C2', dyn=[.5, .48, .57])
    s.line('cellos', 28, 'D3:1.5^ A3:.5 F3:2 | F2:1.5 C3:.5 A2:2 | E3:2 B2:2 | E2:3 r:1', [.6, .5, .63, .41])
    s.beat('taiko', 24, 8, '9... ..4. 7... .... | 9... .... 7..5 ..6.', dyn=[.79, .74, .88, .85, .66], rate=.82)
    s.beat('framedrum', 24, 8, '.... 7... .... 6.34 | .... 7... .... 7...', dyn=[.74, .86, .70])
    s.beat('taikohi', 26, 6, '.... ..5. .... 4.56 | .... 5... .... 5.4.', dyn=[.62, .81, .61])
    s.beat('bassdrum', 24, 8, '9... .... .... .... | .... .... 6... ....', dyn=[.72, .83, .71])
    s.roll('E2', 31, 2.5, [.2, .56], at=1.5)

    # The last to pass stops and listens. The second knock goes unanswered.
    s.line('violins', 32, 'F5:4 | E5:2 C5:2 | D5:3 r:1', [.42, .33, .29, .11])
    s.line('choir', 32, 'D4+A4:4 | C4+E4:4 | Bb3+F4:4 | B3+E4:3 r:1', [.51, .4, .46, .34, .17], art='hum')
    s.line('solo', 32, 'r:1 A3:1 D4:1.5 C4:.5 | A3:1.5 E3:.5 C3:1 E3:1 | '
           'F3:1 A3:1 D4:1 Bb3:1 | B3:1.5 A3:.5 G#3:1 r:1', [.36, .62, .53, .62, .47, .28])
    s.beat('taiko', 32, 3, '9... .... 5... ....', dyn=[.68, .54, .32], rate=.82)
    s.beat('framedrum', 33, 2, '.... 6... .... 5...', dyn=[.55, .3])
    s.hit('nylon', 34, 'Bb2:.5 F3 A3 D4 F4:1 D4:1 | E2:.5 B2 E3 A3 G#3:1 E3:1', .51)
    s.line('sub', 36, 'A1:15 r:1', [.49, .54, .31, .12])
    s.line('basses', 36, 'A2:8 | A2:6 r:2', [.33, .29, .22, .09])
    s.line('solo', 36, lament, [.42, .60, .51, .47, .34])
    s.hit('nylon', 36, 'A2:.5 E3:1 C4:.5 A3:2 | A2:.5 F3:1 C4:.5 E4:2', .46)
    s.line('horn', 38, 'D3:2 A2:2 | E3:2 r:2', [.23, .36, .27, .1])
    s.hit('nylon', 38, 'A2:1 D3:.5 F3 A3:2 | A2:.5 E3 A3:3', .40)
    s.beat('framedrum', 39, 1, '.... ..7. .7.. ....', dyn=.46, rate=.78)
    return s


def ashlands():
    """The Kiln draws breath. A hammer in five, first three plus two, then the reverse."""
    # In B minor, with the deep drum ringing a fourth below the tonic.
    s = Piece('A Sky of Embers', bpm=84, beats=5, bars=40, loop=False, hall=5.1, wet=1,
              tail=4.2, level=-16.9, tonic='F#1', seed=505, boom=1.52)
    s.trim.update({'@anvil': 2.0, '@anvilhi': 3.0, 'horns': 1.0})
    s.tempo = [(0, .96), (4, 1), (11, 1), (15, 1.03), (16, .92), (19, .88),
               (21, .97), (24, 1.01), (30, 1.045), (34, 1), (36, .92), (40, .79)]
    s.chords(0, 'B5 Bsus2 Gmaj7/B Aadd9/B | Em7 G D/F# F#sus4:3 F#5:2')
    s.chords(8, 'Bmadd9 Asus2 D/F# Gmaj7 | Em7 Cadd9 F#sus4 F#')
    s.chords(16, 'Em7 Bm/D Cmaj7 Bsus2 | Dadd9 A/C# Em/B F#sus4')
    s.chords(24, 'Bsus2 Gmaj7 Aadd9 D/F# | Cmaj7 Em7 Bm/F# F#7')
    s.chords(32, 'Gmaj7 Asus2 Bm B5 | Bsus2 Gmaj7/B Aadd9/B B5')
    ember = 'B2:1 C#3:.5 F#3:3.5 | G3:2 B3:1 D4:2 | C#4:2 E4:2 r:1'

    # Thumb on a low B and the answering ring of steel. Catch the F#
    # half a beat before the hammer falls.
    s.line('sub', 0, 'B1:10 | B1:10', [.42, .52, .57, .52, .5])
    s.line('cellos', 0, 'F#2:8 r:2 | B2:5 | A2:4 r:1', [.32, .42, .29, .51, .34])
    s.beat('gong', 0, 1, '6... .... .... .... ....', dyn=.64, rate=.8)
    s.beat('taiko', 0, 4, '9... .... .... 7... ..4. | 8... .... ..5. .... 5...', dyn=[.71, .64, .75], rate=.91)
    s.beat('anvil', 0, 4, '.... .... .... 8... .... | .... .... .... .... ....', dyn=.61, rate=.83)
    s.hit('guitar', 0, 'B2:1> F#3:.5 B3:1 F#3:.5 B3:2 | B2:.5 F#3 C#4:1 B3:1 F#3:.5 B3 C#4:1', .59)
    s.hit('guitar', 2, 'B2:.5 G3 D4:1 F#4:1 B3:.5 G3 D4:1 | B2:.5 A3 E4:1 C#4:1 B3:1 E3:1', .58)
    s.line('solo', 1, ember, [.45, .67, .53, .69, .65, .48])
    s.line('violas', 2, 'r:2 B3:3 | E4:3 C#4:2', [.18, .39, .31], art='trem')
    s.bass('sub', 4, 12, [.53, .58, .51, .65, .57, .69, .58], lo='C1')
    s.bass('basses', 4, 12, [.34, .45, .42, .52, .59, .42], lo='C2')
    s.line('solo', 4, 'D4:1.5 B3:.5 G3:1 E3:2 | B3:1 D4:1 G4:2 D4:1 | '
           'F#4:2 E4:.5 D4:.5 A3:1 F#3:1 | B3:2 C#4:1 F#3:1 r:1',
           [.6, .46, .71, .63, .58, .67, .39])
    s.line('horn', 4, 'r:3 B2:2 | G3:3 D3:2 | F#3:3 A3:2 | C#4:3 r:2', [.33, .54, .42, .53, .31])
    s.hit('guitar', 4, 'E2:.5 B2 G3:1 D4:1 B3:.5 G3 E3:1 | G2:.5 D3 G3:1 B3:1 D4:1 G3:1', .60)
    s.hit('guitar', 6, 'F#2:.5 A2 D3:1 A3:1 D4:1 A3:1 | F#2:.5 C#3 B3:1 C#4:1 F#3:2', .58)
    s.figure('cellos', 4, 4, 'b> . . 2 . . 0> . 2 . | b> . . 2 . . 3 . . 2', lo='C2', dyn=[.37, .51, .44])
    s.beat('taiko', 4, 4, '9... .... ..4. 7... .5.. | 9... ..5. .... 7... ....', dyn=[.68, .78], rate=.91)
    s.beat('tomlow', 4, 4, '.... ..5. .... .... 6.4. | .... .... 4.5. .... ..4.', dyn=[.57, .74])
    s.beat('anvilhi', 5, 1, '.... .... .... 6... ..4.', dyn=.68, rate=.9)
    s.swell('gongroll', 8, dyn=.46, seconds=4.1)

    # The footprints go out one by one. The high strings climb as the
    # horn falls, turning the last three notes of the call upside down.
    s.line('horns', 8, 'B3:1 C#4:.5 F#4:3.5 | E4:2 B3:1 A3:1 r:1 | '
           'F#3:1 A3:.5 D4:1.5 F#4:2 | D4:2 B3:1 G3:1.5 r:.5',
           [.48, .68, .53, .49, .68, .55, .40])
    s.line('violins', 8, 'r:3 F#4:2 | A4:3 B4:2 | D5:3 A4:2 | B4:2 D5:1 F#5:2', [.22, .39, .33, .47, .43])
    s.pad('violas violins2', 8, 4, [.26, .40, .31, .46], lo='D3', hi='C5', top=66)
    s.figure('guitar', 8, 4, '0> 2 . 1 . 3 4 . 2 . | 0> 2 . 1 3 . 4 . . 1', lo='G2', art='ring', dyn=[.56, .62, .56])
    s.figure('cellos', 8, 4, '0> . 0 2 . . 3> . 2 . | 0> . 2 . 0 . 2> . . 0', lo='C2', dyn=[.48, .56, .51])
    s.line('solo', 12, 'E3:1 G3:.5 B3:1.5 D4:2 | E4:2 D4:1 C4:1 G3:1 | '
           'F#3:1.5 C#4:.5 B3:2 F#3:1 | A#3:2 C#4:1 F#4:1 r:1',
           [.51, .73, .63, .50, .65, .57, .73, .53])
    s.line('choir', 12, 'G3+D4:5 | G3+E4:3 D4:2 | B3+F#4:5 | A#3+C#4:4 r:1', [.34, .58, .67, .71, .29])
    s.line('violins', 12, 'G5:3 E5:2 | D5:2 C5:3 | B4:2 C#5:1 F#5:2 | A#4:4 r:1', [.48, .4, .52, .43, .29])
    s.line('violas', 12, 'B3:3 G3:2 | C4:3 G3:2 | F#3:5 | C#4:4 r:1', [.27, .47, .56, .25], art='trem')
    s.line('cellos', 12, 'E3:3 B2:2 | C3:3 G2:2 | F#2:3 B2:2 | C#3:3 F#2:1 r:1', [.52, .49, .57, .42])
    s.beat('bassdrum', 8, 8, '9... .... .... .... .... | .... .... .... 7... ....', dyn=[.69, .77, .72])
    s.beat('taiko', 8, 8, '9... ..5. .... 8... 5.4. | 9... ..6. ..4. 7... ....', dyn=[.77, .82, .75, .87, .70], rate=.91)
    s.beat('taikohi', 8, 7, '.... 5... ..4. .... ..5. | .... 5... .... .... 5.54', dyn=[.59, .78])
    s.beat('anvil', 8, 7, '.... .... .... 8... .... | .... .... .... .... ....', dyn=[.68, .81], rate=.83)
    s.beat('anvilhi', 11, 4, '.... .... .... .... 7... | .... .... .... .... ....', dyn=[.61, .77])

    # The people of ash stand in the road. Leave one whole measure for
    # the breath of the choir and the harmonic ringing over the guitar.
    s.line('sub', 16, 'E1:5 | D1:5 | C1:5 | B1:3 r:2', [.47, .53, .49, .4, .22])
    s.line('choir', 16, 'B3+G4:5 | F#3+D4:5 | G3+E4:4 r:1 | F#3+C#4:3 r:2', [.36, .51, .4, .54, .14], art='hum')
    s.hit('guitar', 16, 'E2:1 B2:.5 D3 G3:1 B3:2 | D3:.5 F#3 B3:2 F#4:2', .49)
    s.hit('guitar', 18, 'C3:.5 G3 B3:1 E4:2 G3:1 | B2:1 F#3:.5 C#4 B3:3', .51)
    s.line('solo', 17, 'F#3:2 B3:1 D4:2 | C4:2 B3:.5 G3:.5 E3:2 | F#3:2 B2:1.5 r:1.5', [.34, .58, .51, .6, .28])
    s.line('bowed', 16, 'B4:5 | r:5 | E5:3 r:2', [.47, .55, .43, .47, .27])

    # Ash lifts off the ground. The small drums now lead by two beats.
    s.bass('sub', 20, 16, [.44, .61, .55, .6, .67, .58, .64, .52], lo='C1')
    s.bass('basses', 20, 16, [.27, .50, .45, .53, .6, .52, .44], lo='C2')
    s.line('solo', 20, 'D3:2 F#3:.5 A3:.5 D4:2 | E4:2 C#4:1 A3:1 E3:1 | '
           'E3:1 G3:.5 B3:1.5 E4:2 | F#4:2 C#4:1 B3:1 r:1', [.33, .61, .51, .58, .69, .53])
    s.hit('guitar', 20, 'D3:.5 A3 D4:1 E4:.5 F#4 A3:1 F#3:1 | C#3:.5 A3 C#4:1 E4:.5 C#4 A3:1 E3:1', .55)
    s.hit('guitar', 22, 'B2:.5 G3 B3:1 E4:.5 B3 G3:1 E3:1 | F#2:.5 C#3 F#3:1 B3:.5 C#4 F#4:2', .58)
    s.line('horn', 20, 'r:3 A3:2 | C#4:2 A3:3 | G3:2 B3:3 | C#4:4 r:1', [.27, .44, .33, .49, .28])
    s.pad('violas violins2', 21, 3, [.19, .32, .51], lo='F3', hi='B4', top=68, art='trem')
    s.beat('tomhigh', 20, 4, '6... ..4. .... ..5. .... | 6... .... ..5. .... 5.34', dyn=[.45, .72])
    s.beat('taiko', 20, 4, '.... .... 8... .... ..5. | .... .... 8... ..6. ....', dyn=[.56, .78], rate=.91)
    s.roll('F#2', 23, 3, [.15, .62], at=2)
    s.swell('swelllong', 24, dyn=.56, seconds=5.1)

    # The Kilnheart. The horns and violins meet on G, then open out
    # in contrary motion. The first call returns in double time.
    s.line('horns', 24, 'B3:1 C#4:.5 F#4:3.5 | G4:2 D4:1 B3:2 | C#4:2 E4:2 r:1',
           [.54, .73, .70, .59, .66, .49])
    s.line('horns', 27, 'A3:1 D4:.5 F#4:1.5 D4:2 | E4:2 G4:1 E4:1 r:1 | '
           'B3:1 D4:.5 E4:1.5 G4:2 | F#4:2 D4:1 B3:1 r:1 | A#3:2 C#4:1 E4:2',
           [.55, .74, .58, .66, .79, .55, .69, .72])
    s.line('violins', 24, 'F#5:3 C#5:2 | G4:2 B4:1 D5:2 | C#5:2 E5:2 r:1 | '
           'B4:.5 C#5:.25 F#5:1.75 A5:1.5 F#5:1', [.34, .45, .37, .52, .47])
    s.line('violins', 28, 'G5:3 E5:2 | D5:2 B4:1 E5:2 | F#5:2 D5:1 B4:2 | C#5:3 E5:2',
           [.43, .55, .51, .45, .57])
    s.pad('violas violins2', 24, 8, [.38, .48, .43, .52, .54], lo='F3', hi='C5', top=68)
    s.line('choir', 24, 'B3+F#4:5 | G3+D4:5 | A3+E4:5 | A3+F#4:4 r:1', [.36, .61, .52, .69, .49])
    s.line('choir', 28, 'C4+G4:5 | B3+E4:5 | D4+F#4:5 | C#4+E4:5', [.51, .68, .65, .72, .68])
    s.figure('cellos', 24, 6, '0> . 2 . 0> . . 2 . 3 | 0> . . 2 0> . 3 . 2 .', lo='C2', dyn=[.51, .56, .52, .60])
    s.line('cellos', 30, 'F#2:2 B2:1 D3:2 | C#3:2 E3:1 F#3:2', [.48, .6, .53])
    s.line('trombones', 28, 'E3:2 C3:3 | B2:2 E3:2 r:1 | B2:2 D3:3 | C#3:3 F#2:2', [.34, .49, .43, .55])
    s.beat('taiko', 24, 8, '9... ..4. 8... ..6. .... | 9... .... 8..4 .... 6.54', dyn=[.86, .77, .87, .81, .9], rate=.91)
    s.beat('taikohi', 24, 8, '..5. ..4. .... 6... ..5. | .... 5... ..4. 5..4 ....', dyn=[.66, .73, .67, .81])
    s.beat('bassdrum', 24, 8, '9... .... .... .... .... | .... .... 8... .... ....', dyn=[.75, .79, .86])
    s.beat('anvil', 24, 8, '.... .... 8... .... .... | .... .... .... .... 6...', dyn=[.76, .69, .82], rate=.83)
    s.beat('anvilhi', 26, 6, '.... .... .... .... .5.. | .... .... ..5. ..6. ....', dyn=[.6, .75])
    s.swell('swellmid', 32, dyn=.51, seconds=3.3)

    # The columns break. A last pair of blows restores the old pulse.
    s.line('horns', 32, 'D4:2 B3:1 G4:2 | E4:2 B3:1 A3:1 r:1 | B3:2 F#4:3 | B3:4 r:1', [.71, .78, .56, .77, .51, .26])
    s.line('violins', 32, 'G5:2 F#5:1 D5:2 | E5:3 A5:2 | B5:2 F#5:1 D5:2 | B4:3 r:2', [.56, .49, .62, .51, .2])
    s.line('choir', 32, 'B3+D4+G4:5 | B3+E4+A4:5 | D4+F#4+B4:5 | B3+F#4:4 r:1', [.69, .76, .78, .53, .17])
    s.line('cellos', 32, 'G2:3 D3:2 | A2:3 E3:2 | B2:3 F#3:2 | B2:3 r:2', [.61, .52, .57, .25])
    s.beat('taiko', 32, 4, '9... ..4. .... 8... 4.5. | 9... .... .... 8... ....', dyn=[.86, .81, .91, .34], rate=.91)
    s.beat('bassdrum', 32, 3, '9... .... .... .... ....', dyn=[.79, .72, .86])
    s.beat('gong', 34, 1, '8... .... .... .... ....', dyn=.63, rate=.80)
    s.line('sub', 36, 'B1:10 | B1:9 r:1', [.43, .49, .38, .12])
    s.line('cellos', 36, 'F#2:9 r:1 | B2:5 | F#2:3 r:2', [.28, .33, .17, .27, .12])
    s.line('solo', 36, ember, [.35, .56, .44, .58, .53, .33])
    s.line('solo', 39, 'F#3:1 B2:3 r:1', [.42, .33, .15])
    s.hit('guitar', 36, 'B2:.5 F#3 C#4:1 B3:1 F#3:2 | B2:.5 G3 D4:1 B3:1 G3:2', .49)
    s.hit('guitar', 38, 'B2:.5 A3 E4:1 C#4:1 B3:2 | B2:1 F#3:.5 B3:3.5', .43)
    s.beat('anvil', 38, 1, '.... .... .... 7... ....', dyn=.50, rate=.83)
    return s


def palereach():
    """One set of tracks in the snow, a second set on the way back."""
    s = Piece('White Horizon', bpm=60, beats=3, bars=48, loop=False, hall=6.2, wet=1,
              tail=4.2, level=-16.9, tonic='Eb1', seed=506)
    s.tempo = [(0, .93), (4, .99), (12, 1.015), (19, .96), (22, .86), (24, .93),
               (28, 1), (32, 1.02), (37, 1.04), (41, .99), (45, .9), (48, .75)]
    # E-flat minor. B and F-sharp stand for C-flat and G-flat.
    s.chords(0, 'Eb5 Bmaj7/Eb Bbm/Eb Dbadd9/Eb | Ebmadd9 Bmaj7/Eb Dbadd9/Eb Ebmadd9')
    s.chords(8, 'Abm7 Dbadd9 F#add9 Bmaj7 | Abm7 Ebm/Bb Bbsus4 Bbm')
    s.chords(16, 'Ebm Bmaj7 Dbadd9 Ebmadd9 | Bmaj7 Bbm Eb5 Eb5')
    s.chords(24, 'Ebmadd9 Ab/Eb F#add9 Db/F | Bmaj7 Abm7 Bbsus4 Bb')
    s.chords(32, 'Ebmadd9 Bmaj7 Dbadd9 Ebmadd9 | Abadd9 Abm7 F#add9 Db/F')
    s.chords(40, 'Bmaj7 Abm7 Bbsus4 Bbm | Eb5 Bmaj7/Eb Dbadd9/Eb Eb5')
    tracks = 'Eb3:2.5 r:.5 | B2:1.5 Bb2:1.5 | Db3:2 Eb3:1 | F#3:1.5 Bb3:.5 F3:1'

    # The flute is further off than the player can see. A bowed bar
    # and the glockenspiel share a pitch, one attack and one long tail.
    s.line('sub', 0, 'Eb1:12 | Eb1:12', [.38, .48, .41, .57, .51])
    s.line('basses', 0, 'Eb2:6 | Eb2:5 r:1 | Eb2:6 | Eb2:6', [.19, .29, .17, .34, .3])
    s.line('bowed', 0, 'Eb5:5 r:1 | Bb4:3 F5:3', [.32, .59, .33, .51, .29])
    s.hit('glock', 0, 'Bb5:3 | r:2 F#6:1 | F6:3', .57)
    s.line('flute', 0, 'r:1 Eb5:2 | B4:2 r:1 | Bb4:2 Db5:1 | Eb5:2 r:1', [.17, .4, .26, .43, .22])
    s.hit('nylon', 1, 'Eb3:.5 F#3 B3:2 | Eb3:1 Bb3:.5 Db4:1.5 | Eb3:1 Ab3:.5 F4:1.5', .43)

    # First footprints. The low strings breathe in pairs of measures.
    s.line('solo', 4, tracks, [.38, .59, .42, .62, .53])
    s.hit('nylon', 4, 'Eb3:.5 Bb3 F4:1 Bb3:1 | Eb3:.5 B3 F#4:1 Bb3:1', .57)
    s.hit('nylon', 6, 'Eb3:.5 Ab3 Db4:1 F4:1 | Eb3:.5 Bb3 F#4:1 F4:1', .53)
    s.line('choir', 5, 'r:1 F#4:2 | F4:5 r:1', [.23, .49, .31, .15], art='hum')
    s.beat('taiko', 4, 3, '8... .... .... | .... .... ....', dyn=[.55, .48], rate=.81)
    s.bass('sub', 8, 12, [.51, .57, .51, .62, .45], lo='C1')
    s.bass('basses', 8, 12, [.28, .41, .33, .49, .31], lo='C2')
    s.line('solo', 8, 'Eb3:1.5 Ab3:.5 B3:1 | Ab3:1 F3:.5 Eb3:.5 Db3:1 | '
           'F#3:2 Bb3:1 | Eb4:2 B3:.5 r:.5', [.44, .62, .45, .54, .69, .46])
    s.line('flute', 9, 'r:2 Ab5:1 | F#5:1.5 Ab5:.5 Bb5:1 | F#5:2 r:1', [.22, .4, .52, .25])
    s.line('violas', 9, 'Db4:3 | Bb3:3 | B3:2 r:1', [.16, .36, .3, .19], art='trem')
    s.hit('nylon', 8, 'Ab2:.5 Eb3 B3:1 F#4:.5 Eb4 | Db3:.5 Ab3 Db4:1 F4:1', .56)
    s.hit('nylon', 10, 'F#2:.5 Db3 Bb3:1 Ab4:.5 Db4 | B2:.5 F#3 Eb4:1 Bb3:1', .58)
    s.line('horn', 12, 'Ab3:2 Eb4:1 | F#4:1.5 Eb4:.5 Bb3:1 | Eb4:2 Bb3:1 | Db4:2 r:1',
           [.36, .57, .46, .53, .3])
    s.line('solo', 12, 'r:1 B2:1 Eb3:1 | Bb2:2 F#3:1 | F3:1.5 Eb3:.5 Bb2:1 | Db3:1 F3:1 r:1',
           [.34, .53, .39, .54, .26])
    s.hit('nylon', 12, 'Ab2:.5 Eb3 B3:1 Eb4:1 | Bb2:.5 F#3 Bb3:1 Eb4:1', .53)
    s.line('choir', 12, 'B3+F#4:3 | Bb3+Eb4:3 | F4+Bb4:3 | F4+Db5:2 r:1', [.31, .55, .46, .58, .32])

    # The white wolves walk when you walk. The lower drum marks the
    # bar, the higher one three even steps across two bars.
    s.beat('taiko', 8, 8, '9... .... .... | 7... .... ..4.', dyn=[.60, .68, .54, .72], rate=.81)
    s.beat('taikohi', 10, 6, '.... .... 5... | .... 6... ....', dyn=[.51, .65])
    s.line('cellos', 12, 'Eb3:2 Ab2:2 Bb2:2 | Bb2:2 F3:2 Bb2:2', [.24, .41, .33, .48], art='pizz')
    s.swell('swellmid', 16, dyn=.41, seconds=3.7)
    s.line('horn', 16, tracks, [.42, .58, .51, .63, .48], up=12)
    s.line('violins', 16, 'Bb4:3 | F#5:2 Eb5:1 | F5:2 Ab5:1 | Bb5:2 r:1', [.20, .41, .35, .46, .19])
    s.line('choir', 16, 'F#4+Bb4:3 | Eb4+F#4:3 | Db4+F4:3 | Bb3+Eb4:3', [.38, .61, .52, .62, .44])
    s.hit('harp', 16, 'Eb3:.5 Bb3 F#4:2 | B2:.5 F#3 Bb3:.5 Eb4:1.5 | Db3:.5 Ab3 F4:2 | Eb3:.5 Bb3 Eb4:2', .56)
    s.beat('bassdrum', 16, 4, '9... .... .... | .... .... ....', dyn=[.66, .56])
    s.beat('taiko', 16, 4, '9... .... 5... | 7... ..5. ....', dyn=[.73, .66, .45], rate=.81)
    s.line('sub', 20, 'B1:3 | Bb1:2 r:1', [.38, .42, .12])
    s.line('solo', 20, 'B2:1.5 F#3:.5 Eb3:1 | Db3:1 Bb2:1 r:1', [.43, .54, .31, .12])
    s.line('bowed', 20, 'F#5:3 | F5:2 r:1', [.44, .59, .2])

    # Only the hall rings over the ice. Two plucks answer, then A-flat
    # major for the grass at the mouth of the breathing cave.
    s.hit('nylon', 23, 'r:1 Bb3:.5 Eb4:1.5', .39)
    s.line('sub', 24, 'Eb1:6', [.28, .48, .46])
    s.line('cellos', 24, 'Bb2:3 | Ab2:3', [.19, .36, .32])
    s.bass('sub', 26, 18, [.42, .56, .48, .64, .58, .68, .52, .42], lo='C1')
    s.bass('basses', 26, 18, [.22, .38, .45, .41, .54, .44, .29], lo='C2')
    s.line('solo', 24, 'Eb3:1.5 F3:.5 Bb3:1 | C4:2 Ab3:1 | Bb3:1.5 Db4:.5 F#4:1 | '
           'F4:2 Db4:.5 r:.5', [.31, .56, .62, .52, .68, .46])
    s.hit('nylon', 24, 'Eb3:.5 Bb3 F4:.5 Eb4:1.5 | Eb3:.5 Ab3 C4:.5 Eb4:1.5', .51)
    s.hit('nylon', 26, 'F#2:.5 Db3 Bb3:.5 Db4 Ab4:1 | F2:.5 Db3 Ab3:.5 Db4 F4:1', .54)
    s.line('flute', 25, 'r:1 C5:1 Eb5:1 | F#5:1 Ab5:1 Db5:1 | F5:2 r:1', [.23, .45, .37, .48, .24])
    s.line('solo', 28, 'B3:1.5 Bb3:.5 F#3:1 | Eb3:1 Ab3:1 B3:1 | Bb3:1 F4:1 Eb4:1 | D4:2 r:1',
           [.53, .42, .61, .69, .37])
    s.line('choir', 28, 'Eb4+F#4:3 | B3+Eb4:3 | Eb4+F4:3 | D4+F4:3', [.28, .49, .54, .64], art='hum')
    s.hit('nylon', 28, 'B2:.5 F#3 Bb3:.5 Eb4 F#4:1 | Ab2:.5 Eb3 B3:.5 Eb4 F#4:1', .56)
    s.hit('nylon', 30, 'Bb2:.5 F3 Bb3:.5 Eb4 F4:1 | Bb2:.5 F3 Bb3:.5 D4 F4:1', .59)
    s.line('violas', 28, 'F#3:3 | Ab3:2 B3:1 | Bb3:5 r:1', [.17, .31, .41, .49], art='trem')
    s.line('horn', 29, 'r:1 Eb3:2 | F3:1 Bb3:2 | D4:2 r:1', [.25, .42, .53, .34])
    s.beat('taiko', 28, 4, '8... .... .... | 7... .... 5...', dyn=[.49, .63, .79], rate=.81)
    s.beat('taikohi', 30, 2, '.... ..4. .... | .... 4..5 ..5.', dyn=[.51, .65])
    s.swell('swelllong', 32, dyn=.50, seconds=4.7)

    # Old Winter stands up. The staggered footsteps are now the full
    # section and the distant flute crosses the violins at the summit.
    s.line('horns', 32, tracks, [.58, .69, .56, .72, .6], up=12)
    s.line('horns', 36, 'Eb4:1.5 C4:.5 Ab3:1 | B3:1 Eb4:1 F#4:1 | '
           'Ab4:1.5 F#4:.5 Db4:1 | F4:2 r:1', [.58, .51, .72, .75, .49])
    s.line('violins', 32, 'F#5:3 | Eb5:1.5 F#5:.5 Bb5:1 | Ab5:2 F5:1 | Eb5:2 Bb4:1 | '
           'C5:1 Eb5:1 Ab5:1 | B5:2 F#5:1 | Bb5:1.5 Ab5:.5 F#5:1 | F5:3',
           [.31, .48, .4, .51, .46, .55, .59, .45])
    s.line('flute', 36, 'Eb5:2 Ab5:1 | F#5:2 B5:1 | Db6:2 Bb5:1 | Ab5:2 r:1', [.27, .47, .52, .36, .18])
    s.pad('violas violins2', 32, 8, [.31, .44, .39, .54, .43], lo='F3', hi='Eb5', top=69)
    s.line('choir', 32, 'Bb3+F#4:3 | Eb4+Bb4:3 | F4+Ab4:3 | Eb4+F#4:2 r:1', [.47, .64, .58, .67, .44])
    s.line('choir', 36, 'C4+Eb4+Ab4:3 | B3+Eb4+F#4:3 | Bb3+Db4+F#4:3 | Ab3+Db4+F4:3', [.58, .71, .77, .69, .56])
    s.line('cellos', 32, 'Eb3:2 Bb2:2 F#3:2 | Db3:2 Ab2:1 Bb2:2 Eb3:1 | '
           'Ab2:2 Eb3:2 F#3:2 | F#2:2 Db3:2 F3:2', [.42, .51, .46, .57, .45])
    s.beat('taiko', 32, 8, '9... .... 6... | 8... ..4. ..5.', dyn=[.78, .69, .79, .84, .68], rate=.81)
    s.beat('taikohi', 32, 8, '.... .... 6... | .... 7... ....', dyn=[.61, .74, .68])
    s.beat('bassdrum', 32, 8, '9... .... .... | .... .... ....', dyn=[.71, .63, .8, .72])
    s.hit('glock', 35, 'r:2 Bb5:1 | C6:3 | B5:3 | Bb5:3', .61)

    # A second set, close beside the first. The flute has already
    # walked here once. The player catches up on the final fifth.
    s.line('solo', 40, 'Eb4:2 B3:1 | Ab3:1 B3:1 Eb4:1 | F4:1.5 Eb4:.5 Bb3:1 | Db4:1 F3:1 r:1',
           [.51, .64, .50, .62, .41, .29])
    s.line('violins', 40, 'Eb5:3 | F#5:3 | F5:4 r:2', [.39, .34, .29, .12])
    s.line('choir', 40, 'B3+F#4:3 | Ab3+Eb4:3 | Bb3+F4:5 r:1', [.43, .5, .35, .16], art='hum')
    s.beat('taiko', 40, 3, '8... .... ....', dyn=[.71, .58, .36], rate=.81)
    s.hit('nylon', 42, 'Bb2:.5 F3 Eb4:2 | Bb2:.5 F3 Db4:2', .49)
    s.line('sub', 44, 'Eb1:11 r:1', [.38, .48, .36, .12])
    s.line('cellos', 44, 'Bb2:5 r:1 | Eb2:5 r:1', [.21, .33, .19, .24, .09])
    s.line('flute', 44, 'Eb5:2 r:1 | B4:1 Bb4:2 | Db5:1 Eb5:2 | Bb4:2 r:1', [.32, .44, .32, .4, .19])
    s.line('solo', 44, 'r:1 Eb3:2 | r:.5 B2:1 Bb2:1.5 | r:.5 Db3:1 Eb3:1.5 | Bb2:2 r:1', [.29, .51, .37, .48, .19])
    s.hit('nylon', 44, 'Eb3:.5 Bb3:1 Eb4:1.5 | Eb3:.5 B3:1 F#4:1.5 | Eb3:.5 Ab3:1 F4:1.5 | Eb3:3', .43)
    s.line('bowed', 46, 'Eb5:5 r:1', [.19, .49, .13])
    return s
