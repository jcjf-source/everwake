"""Two country songs. A bell under black water, a flame under the caps."""
from score import Piece


def drownmoor():
    """B flat minor. Two long strokes of the oar per bar, with a moment of still water halfway."""
    s = Piece('Bells Below Water', bpm=136, beats=6, bars=56, loop=False, tail=4.2,
              tonic='Bb1', level=-16.9, hall=6.4, wet=1, seed=503)
    s.tempo = [(0, .94), (7, 1), (14, .98), (20, 1.035), (22, 1), (24, .87), (26, .92),
               (32, 1), (41, 1.045), (45, 1.02), (48, .94), (51, .98), (54, .91), (56, .80)]
    s.trim.update(oboe=2.0, bells=5.0, bowed=1.5, nylon=-1.0)
    s.chords(0, 'Bbsus2 Bbmadd9 Ab/Bb Bbm | Gbmaj7 Db6/F Ebadd9 Ebm6')
    s.chords(8, 'Bbmadd9 Fm/Ab Gbmaj7 Db/F | Ebadd9 Ebm7/Gb F7sus4 Fm7')
    s.chords(16, 'Abadd9 Fm Gbmaj7 Db/F | Ebadd9 Ebm7/Gb F7sus4 Bbm')
    s.chords(24, 'Bbsus2 Bbm/F Gbmaj7 Fsus4 | Ebm7 Db/F Gbmaj7 Abadd9')
    s.chords(32, 'Bbm/Ab Gbmaj7 Ebsus2 F7sus4 | Bbmadd9 Abadd9 Gbmaj7 Db/F')
    s.chords(40, 'Ebm7 Db Cm7b5 F7sus4 | Gbmaj7 Abadd9 Bbm Ebadd9:3 Ebm:3')
    s.chords(48, 'Bbsus2 Bbmadd9 Ab/Bb Bbm | Gbmaj7 Ebm7/Gb F7sus4/Bb Bb5')

    # The bell rope moves on its own. Each time it surfaces a different partial carries on.
    s.hit('bells', 0, 'r:1.5 F4:4.5', .55)
    s.hit('bells', 5, 'r:4 Bb4:2', .43)
    s.hit('bells', 12, 'r:2 Eb4:4', .56)
    s.hit('bells', 15, 'C4:6', .47)
    s.hit('bells', 20, 'r:3 Bb4:3', .57)
    s.hit('bells', 24, 'r:1 F4:5', .46)
    s.hit('bells', 30, 'Db4:6', .48)
    s.hit('bells', 35, 'r:3 C4:3 | Bb4:6', .61)
    s.hit('bells', 44, 'F4:6 | r:3 Eb4:3 | Db4:6', .66)
    s.hit('bells', 51, 'r:3.5 Bb4:2.5', .41)
    s.line('bowed', 0, 'r:3 F5:9', [.09, .47, .21])
    s.line('bowed', 12, 'r:4 Eb5:7 r:1', [.19, .53, .22])
    s.line('bowed', 24, 'r:1.5 F5:10.5', [.14, .36, .15])
    s.line('bowed', 46, 'Db5:5 r:1', [.47, .38, .15])

    # The first three pitches are the wanderer's call. The reply keeps falling one step short.
    call = ('r:1 Bb2:1.5 C3:.5 F3:3 | Db3:2 C3:1 Bb2:2_ r:1 | '
            'Ab2:2 Bb2:.5 C3:.5 Eb3:2 C3:1 | Db3:3 F3:2 r:1')
    s.line('solo', 0, call, [.39, .62, .45, .65, .40])
    s.line('solo', 4, 'r:1 Bb2:1 Db3 F3:2.5 Gb3:.5 | Ab3:3 F3:1 Db3:2 | '
           'G3:3 F3:2 Eb3:1 | Gb3:2 F3:.5 Eb3:1.5 Bb2:2', [.46, .68, .49, .66, .39])
    s.line('sub', 0, 'Bb1:24', [.46, .57, .5, .56])
    s.line('basses', 0, 'F2:12 Eb2:6 Bb1:6', [.25, .36, .29, .41])
    s.line('cellos', 0, 'Bb2:9 r:3 | r:3 Eb2:3 F2:6', [.20, .30, .19, .31])
    s.hit('nylon', 0, 'Bb2:1> F3 C4 F4:1.5 C4:.5 F3:1 | Bb2:1 F3 Db4 F4:2 C4:1', .54)
    s.hit('nylon', 2, 'Bb2:1 Eb3 Ab3 C4:1.5 Eb4:.5 C4:1 | Bb2:1 F3 Bb3 Db4:2 r:1', .49)
    s.hit('nylon', 4, 'Gb2:1 Db3 Bb3 F4:2 Db4:1 | F2:1 Db3 Ab3 Db4 F4:2', .54)
    s.hit('nylon', 6, "Eb3:1 G3:1' Bb3 F4:2 Bb3:1 | Eb3:1 Gb3 Bb3 Eb4:3", .51)
    s.line('oboe', 2, 'r:3 Ab4:2 Eb4:1 | F4:4 Db4:2 | r:1 Bb3:2 Db4:1 F4:2 | Ab4:4 r:2',
           [.30, .58, .36, .54, .25])
    s.line('choir', 4, 'r:2 F4:10 | Bb4:9 Gb4:2 r:1', [.17, .39, .51, .23], art='hum')
    s.beat('taiko', 1, 3, '... ..4 | 7.. ... | ... .53', 1, [.42, .63], .83)

    # The reed has the tune now. The bass descends one step each time the oar goes in.
    s.bass('sub', 4, 19, [.55, .64, .54, .61, .52, .65, .61, .71, .52], lo='C1')
    s.bass('basses', 4, 19, [.36, .43, .32, .43, .34, .49, .38, .51, .33], lo='Eb2')
    s.line('oboe', 7, 'r:3 Bb3:2 C4:1 | F4:4 Db4:1 C4:1 | '
           'Ab4:2 G4:.5 F4:2.5 C4:1 | Db4:2 Eb4:.5 F4:3.5 | Ab4:3 Db5:2 r:1',
           [.38, .66, .49, .64, .43])
    s.line('solo', 8, 'Bb2:3 Db3:2 F3:1 | C3:4 Ab2:2 | Bb2:4 Db3:1 F3:1 | Db3:4 r:2',
           [.45, .54, .37, .58, .34])
    s.line('solo', 12, 'Bb3:2 G3:1 Eb3:2 F3:1 | Gb3:3 Bb3:2 Db4:1 | '
           'C4:2.5 Bb3:.5 F3:2 Eb3:1 | Ab3:2 F3:2 C3:1 r:1',
           [.59, .70, .62, .69, .43])
    s.line('horn', 10, 'r:3 F3:3 | Ab3:3 Db4:3 | Eb4:2 F4:1 G4:2 r:1 | Gb4:3 Eb4:3 | F4:4 r:2',
           [.22, .47, .58, .42, .29])
    s.hit('nylon', 8, "Bb2:1 F3 C4' Db4:1.5 F4:.5 C4:1 | Ab2:1 C3 F3 Ab3 C4:2", .55)
    s.hit('nylon', 10, 'Gb2:1 Db3 Gb3 Bb3 F4 Db4 | F2:1 Db3 F3 Ab3:2 Db4:1', .50)
    s.hit('nylon', 12, 'Eb3:1 Bb3 F4 G4:1.5 F4:.5 Bb3:1 | Gb2:1 Bb2 Eb3 Gb3:2 Bb3:1', .59)
    s.hit('nylon', 14, 'F2:1 C3 Eb3 Bb3 C4:1.5 Bb3:.5 | F2:1 C3 Eb3 Ab3:3', .52)
    s.line('choir', 8, 'F4:10 r:2 | Db4+Bb4:6 Db4+Ab4:5 r:1', [.36, .48, .37, .52, .42], art='hum')
    s.line('choir', 12, 'G4:6 Gb4:6 F4:9 Eb4:2 r:1', [.46, .57, .59, .39, .20])
    s.line('violas', 10, 'Bb3:6 Ab3:6 Bb3:12 | C4:6 Eb4:3 r:3', [.14, .31, .40, .19], art='trem')
    s.beat('taiko', 4, 12, '9..... ..5... | 6..... .....3 | 8..... ....4. | ...... 6..4.3',
           .5, [.59, .67, .61, .72, .52], .83)
    s.beat('framedrum', 8, 8, '..3.4. 6...3. | .3..4. 6..3.4', .5, [.48, .71, .52])
    s.beat('bassdrum', 8, 8, '8.. ... | ... ... | ... ... | 6.. ...', 1, [.57, .61, .54])

    # A first crest, then the pole finds nothing underneath. Give the reed room for a breath.
    s.line('solo', 16, 'C3:2 Eb3:1 Bb3:3 | Ab3:1.75 G3:.25 F3:1 C3:2_ r:1 | '
           'Db3:2 F3:1 Bb3:2.5 Ab3:.5 | Db4:3 Ab3:1 F3:2 | '
           'G3:2 Bb3:1 F4:3 | Eb4:3 Bb3:2 Gb3:1 | F3:2 C3:1 Bb2:2 F2:1 | Bb2:3 r:3',
           [.48, .63, .56, .70, .59, .77, .58, .45, .21])
    s.line('horns', 16, 'r:3 Eb4:3 | C4:4 Ab3:2 | Gb3:3 Bb3:3 | Db4:4 r:2 | '
           'Eb4:6 | Gb4:3 Eb4:2 Db4:1 | C4:4 r:2', [.23, .45, .39, .61, .57, .29])
    s.line('oboe', 18, 'r:4 Bb4:2 | Ab4:3 F4:2 Db4:1 | Eb4:1 F4:2 Bb4:3 | Gb4:3 Eb4:1 Bb3:2 | C4:4 r:2',
           [.32, .53, .67, .46, .28])
    s.line('choir', 16, 'Ab3+Eb4:6 C4+Ab4:6 | Db4+Bb4:6 F4+Ab4:6', [.24, .51, .57, .42], art='hum')
    s.line('choir', 20, 'Eb4+G4+Bb4:6 Eb4+Gb4+Bb4:6 C4+F4+Bb4:4 r:2 | Db4+F4:4 r:2',
           [.44, .67, .56, .32, .15])
    s.line('violins', 18, 'F5:6 Db5:6 Eb5:8 Gb5:2 Eb5:2 | C5:5 r:1', [.15, .33, .45, .29, .14])
    s.figure('cellos', 16, 6, 'b> . 0 2 . 1 | b> . 0 2 . .', 1, [.33, .48, .36], lo='F2')
    s.hit('nylon', 16, 'Ab2:1 Eb3 Bb3 C4 Eb4:2 | F2:1 C3 F3 Ab3 C4:2', .51)
    s.hit('nylon', 18, 'Gb2:1 Db3 Bb3 Db4:2 F4:1 | F2:1 Ab2 Db3 F3 Ab3 Db4', .58)
    s.hit('harp', 19, 'r:4 F4:.5 Ab4 Db5 F5 | G5:3 F5:2 Eb5:1 | Bb4:3 Gb4:3', .48)
    s.beat('taiko', 16, 7, '8.. .4. | 7.. .54 | 9.. 6.. | ..4 6.4', 1, [.63, .74, .80, .33], .83)
    s.beat('bassdrum', 16, 7, '8.. ... | ... ...', 1, [.53, .69, .46])
    s.swell('swellmid', 20, dyn=.44, seconds=3.1)
    s.line('sub', 23, 'Bb1:3 r:3', [.50, .28, .10])
    s.line('oboe', 24, 'r:3 C4:2 F4:1 | Db4:3 Bb3:2 r:1 | Bb3:1 Db4:2 F4:3 | C4:5 r:1',
           [.21, .42, .32, .52, .28])
    s.hit('nylon', 25, 'r:2 F3:1 Bb3 Db4:2 | Gb2:2 Db3:1 F4:2 Db4:1 | F2:1 C3 F3 Bb3:3', .38)

    # The drowned choir gathers in contrary motion. The lower voices sing the call backwards.
    s.bass('sub', 26, 22, [.40, .56, .62, .54, .69, .64, .71, .65, .72, .51], lo='C1')
    s.bass('basses', 27, 21, [.18, .32, .42, .35, .55, .48, .58, .39], lo='F1')
    s.line('choir', 27, 'r:3 F4:3 | Db4:4 Bb3:2 | Ab3:3 Db4:2 F4:1 | Gb4:5 F4:1 | Eb4:4 r:2',
           [.17, .43, .36, .61, .34], art='hum')
    s.line('choir', 28, 'Bb2:4 Db3:2 | F3:4 Db3:2 | Bb2:5 r:1 | Eb3:3 C3:2 Bb2:1',
           [.31, .51, .37, .49], art='hum')
    s.line('horn', 28, 'r:3 Eb3:3 | Db3:2 F3:1 Ab3:3 | Db4:4 Bb3:2 | C4:3 Eb4:2 r:1',
           [.24, .43, .31, .55, .41])
    s.line('solo', 30, 'r:3 Db3:2 F3:1 | Ab3:3 C4:1 Ab3:2 | '
           'Bb3:3 F3:2 Db3:1 | Gb3:2 F3:1 Db3:2 Bb2:1 | Eb3:3 F3:2 Bb3:1 | C4:3 F3:2 r:1',
           [.31, .59, .50, .61, .45, .68, .44])
    s.line('choir', 32, 'Db4+F4:6 Bb3+Gb4:6 | Bb3+F4:3 Eb4+Bb4:3 | C4+F4+Bb4:5 r:1',
           [.41, .56, .49, .71, .51])
    s.hit('nylon', 28, 'Eb3:1 Bb3 Db4 Gb4:2 Db4:1 | F2:1 Ab2 Db3 F3:2 Ab3:1', .47)
    s.hit('nylon', 30, 'Gb2:1 Db3 Bb3 Db4 F4 Db4 | Ab2:1 Eb3 Ab3 C4:1.5 Eb4:.5 C4:1', .52)
    s.hit('nylon', 32, 'Ab2:1 F3 Bb3 Db4 F4 Db4 | Gb2:1 Db3 Gb3 Bb3 Db4 F4', .54)
    s.hit('nylon', 34, 'Eb3:1 F3 Bb3 Eb4:1.5 F4:.5 Bb3:1 | F2:1 C3 Eb3 Bb3:2 C4:1', .60)
    s.line('violas', 32, 'F3:9 Db3:3 | Eb3:6 F3:6', [.19, .34, .45], art='trem')
    s.beat('taiko', 28, 8, '8.. ... | ... .5. | 7.. ..4 | 6.. .43', 1, [.51, .62, .72], .83)
    s.beat('framedrum', 32, 4, '....4. 7...4. | ..3.4. 6..4.3', .5, [.60, .72])
    s.roll('F2', 35, 5, [.16, .53], at=1)
    s.swell('swelllong', 36, dyn=.53, seconds=4.3)

    # When the tree stands up the cello reaches its high F. The bass falls the other way.
    s.line('solo', 36, 'Bb2:2 C3:1 F3:3 | Eb3:2 C3:1 Ab2:2_ r:1 | '
           'Bb2:2 Db3:1 Gb3:2 F3:1 | Ab3:3 Db4:2 Ab3:1 | '
           'Bb3:2 Gb3:1 Eb3:1 Gb3 Bb3 | Db4:3 F4:2 Db4:1 | '
           'Eb4:2 C4:1 Gb3:2 Bb3:1 | C4:3 Bb3:1 F3:1 r:1',
           [.59, .74, .52, .72, .65, .78, .62, .77, .60])
    s.line('horns', 36, 'Bb3:2 C4:1 F4:3 | Eb4:3 C4:2 r:1 | Db4:4 Bb3:2 | Ab3:3 F3:3 | '
           'Gb3:3 Bb3:2 Db4:1 | F4:3 Ab4:2 r:1 | Gb4:4 Eb4:2 | F4:3 C4:2 r:1',
           [.57, .71, .53, .43, .54, .69, .60, .48])
    s.line('choir', 36, 'F4+Bb4:6 Eb4+C5:6 Db4+Bb4:6 F4+Ab4:5 r:1 | '
           'Eb4+Gb4:6 F4+Ab4:6 Eb4+Gb4:6 Eb4+F4:3 C4+F4:3', [.57, .69, .43, .54, .72, .55])
    s.line('choir', 37, 'Ab3:6 F3:12 | Gb3:5 r:1 | Db4:6 C4:6 Bb3:6', [.42, .59, .41, .62, .51], art='hum')
    s.line('violins', 36, 'Db5:6 C5:6 Bb4:3 Db5:2 F5:1 | Ab5:4 F5:2 | Gb5:4 Eb5:2 | '
           'F5:6 Eb5:3 C5:3 | Bb4:3 C5:3', [.32, .44, .39, .49, .36, .53, .42])
    s.line('oboe', 39, 'r:3 Ab4:2 F4:1 | Bb4:3 Db5:2 Bb4:1 | Ab4:3 F4:2 Db4:1 | Eb4:5 r:1',
           [.31, .66, .57, .49, .34])
    s.figure('cellos', 36, 8, 'b> . 0 2 . 0 | b> . 0 2 . .', 1, [.47, .39, .51, .45], lo='C2')
    s.hit('nylon', 36, 'Bb2:1 F3 C4 F4 Db4 Bb3 | Ab2:1 Eb3 Bb3 Eb4 C4 Ab3', .56)
    s.hit('nylon', 38, 'Gb2:1 Db3 Bb3 F4 Db4 Bb3 | F2:1 Db3 Ab3 Db4 Ab4 F4', .52)
    s.hit('nylon', 40, 'Eb3:1 Gb3 Bb3 Db4 Gb4 Db4 | Db3:1 Ab3 Db4 F4 Ab4 F4', .58)
    s.hit('nylon', 42, 'C3:1 Gb3 Bb3 Eb4 Gb4 Eb4 | F2:1 C3 Eb3 Bb3 C4 F4', .61)
    s.beat('taiko', 36, 8, '9..... 6...5. | 8..... ..5.43 | 9...5. 6..... | 7..... 5..4.3',
           .5, [.80, .71, .84, .74], .83)
    s.beat('taikohi', 37, 7, '... 5.4 | ..4 .5.', 1, [.56, .72, .64])
    s.beat('bassdrum', 36, 8, '9.. ... | ... ... | 8.. ... | ... 6..', 1, [.69, .63, .73])
    s.beat('framedrum', 36, 8, '....6. ..3.4. | ..3.4. 7..3.4', .5, [.62, .77, .69])

    # The change from G natural to G flat takes a single stroke now.
    s.swell('swellshort', 44, dyn=.55, seconds=2.1)
    s.line('solo', 44, 'Bb3:2 Db4:1 F4:3 | Eb4:2 C4:1 Bb3:2 Ab3:1 | '
           'Db4:2.25 C4:.25 Bb3:1.5 F3:2 | G3:2 F3:1 Gb3:1 Eb3:1 r:1', [.63, .78, .65, .71, .35])
    s.line('choir', 44, 'Db4+F4+Bb4:6 C4+Eb4+C5:6 Db4+F4+Bb4:5 r:1 | G4:3 Gb4:2 r:1',
           [.63, .74, .69, .56, .28])
    s.line('horns', 44, 'Gb3+Db4:6 Ab3+Eb4:6 Bb3+F4:5 r:1 | Eb4:4 r:2', [.57, .66, .61, .40, .18])
    s.line('violins', 44, 'F5:6 Eb5:6 Db5:4 Bb4:2 | r:6', [.43, .54, .41, .17])
    s.line('cellos', 44, 'Gb2:6 Ab2:6 Bb2:4 F2:2 | Eb2:5 r:1', [.46, .58, .49, .29])
    s.beat('taiko', 44, 3, '9.. .6. | 8.. 5.4 | 9.. ...', 1, [.83, .74, .69], .83)
    s.beat('bassdrum', 44, 3, '9.. ... | ... ... | 9.. ...', 1, [.72, .63])

    # The pole touches bottom again. Only the first half of each answer comes back.
    s.line('sub', 48, 'Bb1:24 | Gb1:12 Bb1:12', [.47, .54, .48, .55, .43, .21])
    s.line('basses', 48, 'F2:9 r:3 | Eb2:6 Bb1:6 | Gb2:9 r:3 | Bb1:9 r:3', [.21, .32, .24, .34, .11])
    s.line('solo', 48, call, [.27, .51, .35, .48, .33])
    s.line('oboe', 50, 'r:3 C4:2 Eb4:1 | F4:3 Db4:2 r:1 | Bb3:2 Db4:1 F4:3 | Eb4:4 r:2',
           [.21, .48, .29, .51, .19])
    s.hit('nylon', 48, "Bb2:1 F3 C4 F4:2 r:1 | Bb2:1 F3 Db4' C4:2 r:1", .43)
    s.hit('nylon', 50, 'r:1 Eb3:1 Ab3 C4:2 Eb4:1 | Bb2:1 F3 Bb3 Db4:3', .41)
    s.hit('nylon', 52, 'Gb2:1 Db3 Bb3 F4:2 Db4:1 | r:1 Gb3:1 Bb3 Eb4:3', .39)
    s.line('choir', 52, 'Db4:6 Eb4:6 F4:9 r:3', [.16, .41, .26, .08], art='hum')
    s.line('solo', 53, 'r:3 Gb3:2 Eb3:1 | F3:2 C3:1 Bb2:8 r:1', [.30, .48, .32, .14])
    s.hit('nylon', 54, 'F3:1 Bb3 C4 F4:3 | Bb2:1 F3 Bb3:4', .36)
    return s


def gloamwood():
    """Five slow steps. As the lights lean, the last two slip in front of the first three."""
    s = Piece('Where Shadows Root', bpm=82, beats=5, bars=40, loop=False, tail=4.2,
              tonic='E1', level=-16.9, hall=6.1, wet=1, seed=507)
    s.tempo = [(0, .95), (4, 1), (10, 1.035), (13, 1), (15, .88), (17, .94),
               (20, 1), (28, 1.04), (32, 1.02), (35, .93), (37, .97), (40, .79)]
    s.chords(0, 'E7sus4 Fmaj7/E Emadd9 Dsus2/E | Cmaj7 Em/B Amadd9 Fmaj7/E')
    s.chords(8, 'Am Cmaj7/G Fmaj7 Gadd9 | Dm/F Em7 E5 Fmaj7/E')
    s.chords(16, 'C7/E Am/E E5 Bm7b5/E | Emadd9 D6/F# Gadd9 Am7')
    s.chords(24, 'Cmaj7 Bm7/F# Fmaj7 E7sus4 | Amadd9 Cmaj7/G Fmaj7 Emadd9')
    s.chords(32, 'Dmadd9 C7/E Am/E Fmaj7/E | E7sus4 Fmaj7/E Emadd9 E5')

    # First one light, then many at the edge of sight. The fifth falls by way of the fourth.
    shadow = ('r:.5 B3:1.5 A3:1 E3:2 | F3:1.5 E3:.5 C3:2 r:1 | '
              'G3:2 F#3:.5 E3:1.5 B2:1 | D3:2 E3:1 A2:1.5 r:.5')
    s.line('solo', 0, shadow, [.45, .62, .40, .66, .52, .37])
    s.line('sub', 0, 'E1:20', [.48, .58, .51, .64, .54])
    s.line('basses', 0, 'E2:10 E2:7 D2:3', [.20, .39, .28, .41, .33])
    s.line('choir', 0, 'E4:8 r:2 | E4:9 r:1', [.19, .45, .27, .51, .27], art='hum')
    s.line('cellos', 0, 'B2:4 r:1 | C3:3 A2:2 | B2:4 r:1 | A2:3 E2:2', [.17, .31, .19, .35, .23])
    s.hit('guitar', 0, 'E2:.75 B2:.25 E3:.5 A3 B3:1 E4:1.5 B3:.5 | E2:1 C3:.5 F3 A3:1 C4:.5 E4:1.5', .54)
    s.hit('guitar', 2, 'E2:.5 B2 E3:1 G3:.5 B3 F#4:1 E4:1 | E2:.75 A2:.25 D3:.5 E3 A3:1 r:2', .50)
    s.line('bowed', 1, 'r:2 E5:6 r:2', [.16, .43, .17])
    s.line('horn', 3, 'r:2 A3:1 D4:1 E4:1 | B3:2 G3:1 E3:1 r:1', [.25, .49, .43, .20])
    s.beat('taiko', 0, 4, '7..... .... | ...... ..4. | 8..... 5... | ....4. ..53',
           .5, [.49, .53, .61], .87)

    # The two voices separate. A high echo gives the hidden fifth away.
    s.line('solo', 4, 'C3:1 E3:.5 G3:1.5 B3:2 | G3:1.5 E3:.5 B2:2 r:1 | '
           'A2:1 B2:.5 E3:1.5 C4:1.5 B3:.5 | A3:2 F3:1 E3:1 r:1',
           [.44, .67, .55, .42, .69, .52, .39])
    s.line('choir', 4, 'E4:5 G4:4 r:1 | E4:5 F4:3 E4:1 r:1', [.37, .56, .39, .58, .35])
    s.line('choir', 4, 'r:2 B3:3 | B3:2 G3:3 | A3:3 C4:2 | C4:4 r:1', [.32, .48, .57, .32], art='hum')
    s.bass('sub', 4, 10, [.58, .51, .65, .59, .69, .61, .49], lo='C1')
    s.bass('basses', 4, 10, [.39, .33, .45, .4, .49, .35, .24], lo='E1')
    s.hit('guitar', 4, 'C3:.5 G3 B3:1 E4:.5 B3 G3:1 E3:1 | B2:.5 E3 G3:1 B3:.5 E4 B3:1 r:1', .52)
    s.hit('guitar', 6, "A2:.75 E3:.25 A3:.5 B3' C4:.5 E4 A4:1 E4:1 | E2:.5 C3 F3 A3 C4:1 E4:2", .57)
    s.hit('glock', 6, 'r:2 B5:.5 A5:1.5 E6:1', .48)
    s.line('violas', 5, 'r:2 E4:3 | C4:5 A3:4 r:1', [.13, .35, .17], art='trem')
    s.beat('taiko', 4, 4, '9..... 6... | 7..... ..4. | 8...5. 6... | ....5. ..43', .5, [.63, .57, .71], .87)
    s.beat('framedrum', 4, 4, '..4..3 6..4 | ..4.3. ...5', .5, [.48, .66])
    s.beat('bassdrum', 6, 1, '8....', 1, .52)

    # Wide wings in the hollow. Bassoon answers the hunting horn from the other side of the fifth.
    s.line('solo', 8, 'E3:1 C4:2 A3:1 E3:1 | G3:1.5 B3:.5 E4:2 r:1 | '
           'C4:2 A3:1 F3:1 E3:1 | D3:1 G3:1.5 A3:.5 B3:2 | A3:2 F3:1 D3:2 | E3:3 r:2',
           [.48, .71, .56, .66, .51, .69, .43, .24])
    s.line('horns', 8, 'A3:1 C4:.5 E4:1.5 C4:1 A3:1 | G3:3 E3:1 r:1 | '
           'F3:2 A3:1 C4:2 | D4:2 G4:2 r:1 | F4:3 D4:2 | B3:2 r:3',
           [.42, .59, .39, .46, .62, .51, .21])
    s.line('bassoon', 9, 'r:1 E3:1 G3:.5 B3:1.5 G3:1 | A3:2 E3:1 F3:1 r:1 | '
           'G3:1 D3:2 B2:2 | D3:3 A2:2 | B2:3 r:2', [.28, .54, .46, .57, .21])
    s.line('choir', 8, 'C4+E4:5 B3+G4:5 | C4+A4:5 D4+B4:4 r:1 | F4+A4:3 D4+F4:2 | B3+E4:3 r:2',
           [.41, .57, .49, .66, .53, .27])
    s.line('choir', 9, 'r:2 E3:3 | F3:5 G3:5 D3:5 E3:3 r:2', [.26, .54, .45, .28], art='hum')
    s.line('violins', 8, 'r:2 E5:8 | C5:4 A4:1 | B4:2 D5:3 | F5:2 A5:2 D5:1 | B4:3 r:2',
           [.11, .35, .24, .46, .35, .10])
    s.figure('cellos', 8, 4, 'b> . . 2 . . 0> . 1 . | b> . 2 . 1 . 0> . . 2',
             dyn=[.36, .43, .38, .48], lo='D2')
    s.hit('guitar', 8, 'A2:.5 E3 A3 C4 E4:1 A3:1 C4:1 | G2:1 C3:.5 E3 G3 B3 E4:1 G4:1', .56)
    s.hit('guitar', 10, 'F2:.5 C3 F3 A3 E4:1 C4:1 A3:1 | G2:.5 D3 G3 A3 B3 D4 G4:1 D4:1', .59)
    s.hit('guitar', 12, 'F2:1 A2:.5 D3 F3 A3 D4:2 | E2:1 B2:.5 G3 D4:1 r:2', .47)
    s.beat('taiko', 8, 6, '9..... 6.4. | 8...4. 6... | 8..... 6.43 | 9...6. 7...',
           .5, [.70, .64, .76, .68, .40], .87)
    s.beat('taikohi', 8, 4, '..4.5. ...3 | ....4. .4.3', .5, [.51, .72])
    s.beat('bassdrum', 8, 5, '8.... | ...6.', 1, [.59, .65, .49])
    s.swell('swellshort', 11, dyn=.43, seconds=2.2)

    # The flame goes out. The Warden's contracted call (E F Bb) is still there in the dark.
    s.line('choir', 14, 'r:2 E4:8 | E4:3 Bb3:2 | A3:3 E4:2 | B3:4 r:1 | D4:3 F4:2',
           [.12, .34, .25, .42, .31, .47], art='hum')
    s.line('sub', 15, 'r:1 E1:9 E1:15', [.24, .48, .51, .41, .62])
    s.line('basses', 16, 'E2:8 r:2 | E2:5 B1:5', [.19, .32, .21, .43])
    s.line('solo', 15, 'r:2 E3:2 F3:1 | Bb3:3 G3:1 E3:1 | A3:2 E3:1 C3:1 r:1 | '
           'B2:2 E3:1 B3:2 | A3:2 F3:1 D3:1 B2:1', [.28, .50, .38, .54, .32, .59, .46])
    s.line('horn', 16, 'r:3 C4:2 | E4:3 C4:1 r:1 | B3:3 E4:2 | F4:2 D4:2 B3:1',
           [.19, .42, .28, .39, .52, .31])
    s.line('choir', 16, 'r:3 G3:2 | C4:4 r:1 | E3:5 B3:5', [.22, .41, .30, .47], art='hum')
    s.line('bowed', 14, 'r:1 B4:4 | C5:5 Bb4:5 A4:3 r:2', [.11, .37, .28, .41, .13])
    s.hit('guitar', 15, "r:2 E3:.5' F3 A3:1 E4:1 | C3:1 G3:.5 Bb3 E4:1 r:2", .37)
    s.hit('guitar', 17, 'E2:1 A2:.5 E3 A3:1 C4:2 | E2:1 B2:.5 E3 B3:1 E4:2', .44)
    s.hit('guitar', 19, 'E2:.5 B2 D3:1 F3:.5 A3 B3 D4 F4:1', .49)
    s.beat('taiko', 17, 3, '...... ..4. | 7..... .... | ....6. ..43', .5, [.42, .61], .82)

    # The same call opens to E F# B. Two beats, then three, until the moth unfolds.
    s.bass('sub', 20, 14, [.61, .54, .67, .56, .70, .61, .72, .63], lo='C1')
    s.bass('basses', 20, 14, [.37, .49, .36, .50, .43, .55, .48], lo='D1')
    s.line('solo', 20, 'E3:1.5 F#3:.5 B3:2 G3:1 | A3:1.5 F#3:.5 D3:2 r:1 | '
           'G3:1 A3:1 D4:1.5 B3:.5 G3:1 | E3:2 C3:1 A2:1 r:1',
           [.43, .66, .52, .43, .72, .51, .33])
    s.line('solo', 24, 'G3:1 B3:1 E4:2 C4:1 | D4:2 B3:1 F#3:1.5 r:.5 | '
           'F3:1 A3:1 E4:2 C4:1 | B3:1 A3:1 E3:2.5 r:.5', [.46, .71, .58, .51, .73, .60, .39])
    s.line('horn', 20, 'r:2 E4:3 | D4:2 A3:3 | B3:3 D4:1 r:1 | C4:2 A3:2 G3:1',
           [.26, .47, .36, .53, .37])
    s.line('choir', 20, 'B3+G4:5 A3+F#4:5 | D4+G4:4 r:1 | C4+E4:5', [.34, .54, .45, .58], art='hum')
    s.line('choir', 24, 'E4+G4:5 D4+F#4:5 C4+F4:5 B3+E4:3 A3+D4:2', [.48, .63, .56, .67, .51])
    s.line('choir', 25, 'r:2 A4:3 | A4:5 B4:4 r:1', [.34, .55, .64, .39])
    s.line('violas', 20, 'G3:3 B3:2 | D4:5 | B3:2 A3:3 | E4:3 C4:2', [.18, .34, .25, .41], art='trem')
    s.line('violins', 24, 'r:2 B4:3 | A4:2 D5:3 | C5:2 A4:3 | B4:2 D5:2 r:1', [.18, .34, .28, .46, .39])
    s.figure('cellos', 20, 8, 'b> . . 0 2> . 1 . 0 . | b> . 1 . 2> . . 0 . 1',
             dyn=[.36, .47, .38, .51, .43], lo='D2')
    s.figure('violas', 24, 4, '0 . 2 . 3> 2 . 1 . 2 | 0 . 2 . 3> . 1 . 2 .',
             dyn=[.32, .46, .38], lo='C3')
    s.hit('guitar', 20, 'E2:.5 B2 E3 G3 B3:1 F#4:.5 E4 B3:1 | F#2:.5 A2 D3 F#3 B3:1 A3:.5 F#3 D3:1', .53)
    s.hit('guitar', 22, 'G2:.5 D3 G3 B3 D4:1 A4:.5 G4 D4:1 | A2:.5 E3 G3 A3 C4:1 E4:.5 C4 G3:1', .57)
    s.hit('guitar', 24, 'C3:.5 E3 G3 B3 E4:1 G4:.5 E4 B3:1 | F#2:.5 B2 D3 A3 B3:1 D4:1 A3:1', .59)
    s.hit('guitar', 26, 'F2:.5 C3 F3 A3 C4:1 E4:.5 C4 A3:1 | E2:.5 B2 D3 A3 B3:1 E4:2', .55)
    s.beat('taiko', 20, 8, '8... 6...5. | 7... 6..4.3 | 9... 6...4. | 7.4. 8....3',
           .5, [.65, .73, .69, .79], .87)
    s.beat('framedrum', 20, 8, '..4. 6..4.3 | ..4. 6.3.5.', .5, [.53, .69, .57, .76])
    s.beat('bassdrum', 20, 8, '8.... | ..6.. | 7.... | .....', 1, [.52, .63, .55, .68])
    s.beat('taikohi', 24, 4, '.... ..5.43 | ..4. ...4..', .5, [.56, .73])
    s.roll('E2', 27, 3, [.21, .59], at=2)
    s.swell('swelllong', 28, dyn=.52, seconds=4.6)

    # The choir has caught the first lament. The horn answers it high over a rising cello.
    s.line('choir', 28, 'B4:2 A4:1 E4:2 | G4:2 E4:1 C4:1 r:1 | '
           'A4:2 F4:1 E4:2 | G4:2 F#4:1 E4:1 B3:1 | '
           'A4:2 F4:1 E4:1 D4:1 | E4:2 G4:1 Bb4:2 | A4:3 E4:1 r:1',
           [.56, .71, .54, .67, .62, .76, .58, .31])
    s.line('choir', 28, 'A3+C4:5 G3+B3:5 | A3+C4:5 G3+B3:4 r:1 | '
           'F3+A3:5 Bb3+C4:5 A3+C4:4 r:1', [.47, .63, .50, .67, .53, .68, .55, .23], art='hum')
    s.line('horns', 28, 'E4:2 C4:1 A3:2 | G3:2 C4:1 E4:1 r:1 | F4:2 E4:1 C4:2 | '
           'B3:2 E4:1 G4:2 | F4:3 D4:2 | C4:2 Bb3:1 G3:2 | A3:3 E3:1 r:1',
           [.52, .63, .49, .66, .58, .74, .58, .41, .23])
    s.line('solo', 28, 'A2:1 B2:1 C3:1 E3:2 | G3:1.5 E3:.5 B2:1 C3:1 r:1 | '
           'C3:1 F3:1 A3:1 C4:2 | B3:1.5 G3:.5 E3:1 F#3:1 G3:1 | '
           'A3:2 D4:1 F4:2 | E4:2 C4:1 Bb3:2 | A3:2 E3:1 A2:1 r:1', [.46, .69, .51, .75, .64, .79, .58, .31])
    s.line('violins', 28, 'E5:5 G5:3 E5:2 | C5:3 A4:2 | B4:3 E5:2 | '
           'F5:3 A5:2 | G5:3 E5:2 | C5:4 r:1', [.34, .46, .31, .48, .53, .41, .17])
    s.line('violins2', 29, 'r:2 B4:3 | A4:2 C5:3 | B4:3 G4:2 | A4:2 D5:3 | C5:4 r:1',
           [.22, .40, .31, .49, .33], art='trem')
    s.line('cellos', 28, 'A2:3^ E3:2 | G2:3 C3:2 | F2:3^ C3:2 | E2:3 B2:2 | '
           'D3:3^ A2:2 | E2:3 G2:2 | A2:3 E2:2', [.47, .51, .42, .55, .50, .27])
    s.hit('guitar', 28, 'A2:1 E3:.5 A3 C4:1 E4:.5 B3 A3:1 | G2:1 C3:.5 G3 B3:1 E4:1 B3:1', .56)
    s.hit('guitar', 30, 'F2:1 C3:.5 F3 A3:1 E4:.5 C4 A3:1 | E2:1 B2:.5 E3 G3:1 F#4:1 B3:1', .61)
    s.hit('guitar', 32, 'D3:1 A3:.5 D4 F4:1 A4:.5 E4 D4:1 | E2:1 C3:.5 G3 Bb3:1 E4:1 G3:1', .59)
    s.beat('taiko', 28, 6, '9...4. 7.5. | 8..... 7.43 | 9...6. 7... | 8..4.5 7.43',
           .5, [.82, .75, .86, .71], .87)
    s.beat('taikohi', 28, 6, '..4.5. .3.4 | ..4..3 ..5.', .5, [.64, .73, .58])
    s.beat('bassdrum', 28, 7, '9.... | ...7. | 8.... | .....', 1, [.68, .63, .75, .58])
    s.swell('swellmid', 32, dyn=.49, seconds=2.8)
    s.beat('taiko', 34, 1, '8....', 1, .65, .87)

    # Fold the wings. The last light is the same single E as the first.
    s.line('sub', 34, 'E1:10 E1:10 E1:10', [.57, .39, .53, .47, .21])
    s.line('basses', 34, 'E2:8 r:2 | E2:7 r:3 | E2:8 r:2', [.43, .21, .29, .35, .13])
    s.line('bowed', 35, 'r:1 E5:7 r:2', [.14, .38, .14])
    s.line('solo', 35, 'r:2 A3:1 F3:1 E3:1 | B3:2 A3:1 E3:2 | F3:1.5 E3:.5 C3:1.5 r:1.5 | '
           'G3:2 F#3:.5 E3:1 B2:1.5 | E3:4 r:1', [.26, .43, .56, .41, .34, .52, .31, .13])
    s.line('choir', 36, 'r:2 E4:8 E4:8 r:2', [.20, .39, .26, .41, .10], art='hum')
    s.hit('guitar', 35, 'r:1 E2:.5 C3 F3 A3 C4:2 | E2:1 B2:.5 E3 A3 B3 E4:2', .42)
    s.hit('guitar', 37, 'r:1 C3:.5 F3 A3:1 E4:2 | E2:1 B2:.5 G3 B3:1 E4:2 | E2:1 B2 E3:3', .37)
    s.hit('glock', 38, 'r:2 B5:1 E6:2', .33)
    return s
