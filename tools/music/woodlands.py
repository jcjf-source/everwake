"""The Greenwood and the Emberwood. Birdsong that stops, leaves that never stop falling."""
from score import Piece


def greenwood():
    s = Piece('Under the Boughs', bpm=72, beats=4, bars=46, loop=False, tonic='C1',
              hall=5.0, wet=1, tail=4.2, level=-16.9, seed=501)
    s.trim.update(recorder=-1.5, solo=1.0)
    s.tempo = [(0, .93), (3, .97), (4, 1), (11, 1.02), (15, .95), (17, 1), (21, 1.02),
               (24, .95), (27, .89), (28, .97), (32, 1.02), (35, 1.04), (37, 1),
               (40, .98), (43, .96), (46, .86)]
    s.chords(0, 'C5 Cmadd9 Bbadd9/C Csus2')
    s.chords(4, 'Cmadd9 Fadd9/C Cm7 F6/C | Abmaj7 Bbadd9 Cm Fadd9 | Abmaj7 Bbadd9 Cmadd9 C5')
    s.chords(16, 'Cm/Eb Abmaj7 Fm7 Gm/D | Cm7/Bb Fadd9/A Fm/Ab Gm7')
    s.chords(24, 'Csus2 Fadd9/C Abmaj7 Gm7 | Cmadd9 Fadd9/C Cm7 F6/C')
    s.chords(32, 'Abmaj7 Bbadd9 Ebadd9 Gm7/D | Fadd9 Fmadd9 Cm7/G Abmaj7')
    s.chords(40, 'Bbadd9 Fm6 Cmadd9 Fadd9/C | Csus2 C5')

    # One bird. The open strings answer it from below.
    s.line('sub', 0, 'C1:16', [.29, .52, .46, .53])
    s.line('basses', 0, 'C2:7 r:1 | C2:7 r:1', [.22, .38, .27, .40, .26])
    s.line('cellos', 0, 'G2:6 r:2 | F2:4 G2:3 r:1', [.16, .31, .20, .34, .24])
    s.line('violas', 0, "C3:1.5' G3:.5' r:2 | C3:1.5' G3:.5' r:1 C3:1'", [.18, .29, .23])
    s.line('recorder', 1, 'r:2 G5:1.25 Eb5:.25 r:.5', [.19, .33, .25])
    s.hit('nylon', 2, 'r:.5 C3:.75 F3:.25 Bb3:1 D4:.5 C4:1 | G3:1 C4:.75 D4:.25 G4:1 r:1', .44)
    s.line('choir', 2, 'F4:3 D4:1 | C4:3 r:1', [.17, .41, .19], art='hum')
    s.beat('framedrum', 3, 1, '.... ..4. .... 5..3', dyn=.49)
    _walking_call(s)
    _birdsong(s)
    _canopy(s)
    return s


def _walking_call(s):
    # An open fifth on the low strings. Let the first change of bass wait
    # until the horn call, so the ground shifts under that held G.
    s.line('sub', 4, 'C1:16', [.48, .56, .52, .60])
    s.bass('sub', 8, 6, [.56, .50, .58, .66, .47], lo='C1')
    s.line('sub', 14, 'C1:8', [.52, .43, .38])
    s.line('basses', 4, 'C2:8 C2:7 r:1', [.24, .34, .27, .41, .35])
    s.line('cellos', 4, 'G2:7 r:1', [.21, .34, .18])
    s.bass('basses', 8, 6, [.45, .34, .42, .53, .32], lo='F1')
    s.line('basses', 14, 'C2:7 r:1', [.34, .26, .19])

    # A broken ascending call, answered once from further up the tree.
    s.line('solo', 4, 'r:2 C3:1 D3:1 | G3:2.5 A3:.5 G3:1 | Bb3:1.5 G3:.5 Eb3:2 | D3:2 C3:1 r:1',
           [.44, .64, .59, .66, .54, .32])
    s.line('horn', 7, 'r:2 C4:1 D4:1 | G4:3 r:1', [.32, .47, .55, .25])
    s.line('solo', 8, 'r:2 C4:1 Bb3:.5 G3:.5 | D4:2.5 C4:.5 Bb3:1 | G3:1.5 Eb3:.5 C3:1 G3:1 | A3:2 G3:1 F3:1',
           [.44, .64, .73, .62, .53, .67, .55])
    s.line('solo', 12, 'Eb3:2 G3:1 C4:1 | Bb3:1.5 F3:.5 D3:1 r:1', [.58, .68, .63, .33])
    s.line('solo', 14, 'r:2 C3:1 D3:1 | G3:2 Eb3:.5 D3:.5 C3:1', [.32, .48, .55, .44, .33])

    # The top strings answer the thumb in groups of three.
    s.hit('nylon', 4, 'C3:.5> G3 D4 Eb4:1 G3:.5 C4:1 | F3:.5 C4 G4 A4:1 G4:.5 F4:1', .57)
    s.hit('nylon', 6, 'G3:.5 Bb3 C4 Eb4:1 G3:.5 Bb3:1 | F3:.5 C4 G4 A4:1 C4:.5 G4:1', .54)
    s.hit('nylon', 8, 'Ab2:.5 Eb3 C4 G4:1.5 Eb4:1 | Bb2:.5 F3 C4 D4 F4:1 Bb3:1', .58)
    s.hit('nylon', 10, 'C3:.5 G3 Eb4 G4:1 C4:.5 G3:1 | F3:.5 C4 G4 A4:1 G4:.5 C4:1', .59)
    s.hit('nylon', 12, 'Ab2:.5 Eb3 C4 G4:2 r:.5 | r:1 F3:.5 C4 D4:1 F4:1', .53)
    s.hit('nylon', 14, 'C3:.5 G3 D4 Eb4:1 G3:.5 C4:1 | r:1 G3:.5 C4 G4:2', .49)

    # Three, three, two. The second measure keeps the accents but leaves
    # the last one to the smaller skin. At the crest the bow stays down.
    s.figure('cellos', 6, 2, 'b> . . 2 . . b . | b> . 0 1 . . . .',
             lo='C2', dyn=[.37, .43, .34], gate=.86)
    s.figure('cellos', 8, 4, '0> . . 2 . 0 3 . | 0> . 0 2 . . . 2',
             lo='C2', dyn=[.47, .40, .45, .54], gate=.9)
    s.line('cellos', 12, 'Ab2:1.5^ Eb3:.5 C3:2 | Bb2:1.5 F3:.5 Bb2:1 r:1', [.54, .47, .38, .2])
    s.line('cellos', 14, 'G2:6 r:2', [.30, .22, .11])
    s.beat('taiko', 4, 2, '8... .... .... .... | .... ..4. .... 5...', dyn=.54, rate=.94)
    s.beat('taiko', 6, 6, '9... ..6. .... 6... | 8... ..5. .... ...4',
           dyn=[.60, .68, .76, .65, .81], rate=.94)
    s.beat('framedrum', 6, 6, '.... 4... .5.. .... | .... 4... .4.. 7.3.', dyn=[.53, .66, .77])
    s.beat('frametap', 8, 4, '..3. .3.. 4..3 ..4. | ..3. .3.. ..4. .3..', dyn=[.63, .76])
    s.beat('bassdrum', 8, 1, '8... .... .... ....', dyn=.63)
    s.beat('taikohi', 10, 2, '.... .... .... ..5. | .... .... 5..5 .6..', dyn=[.48, .70])
    s.beat('bassdrum', 12, 3, '9... .... .... .... | .... .... .... .... | 7... .... .... ....',
           dyn=[.72, .54, .43])
    s.beat('taiko', 12, 2, '9... ..6. .... 6... | 7... ..5. .... ....', dyn=[.78, .61, .45], rate=.94)

    # At the crest the horns and choir reach A natural together. It lowers
    # by half a step with the change of bass and the drums fall away.
    s.line('choir', 6, 'G3+Eb4:4 | A3+F4:4', [.31, .50, .55], art='hum')
    s.line('violas', 7, 'r:1 C4:3 | Eb4:4 | D4:3 r:1', [.18, .34, .33, .19], art='trem')
    s.line('choir', 8, 'C4+G4:4 | D4+F4:3 r:1', [.54, .62, .55, .34])
    s.line('choir', 10, 'G3+Eb4+G4:4 | C4+F4+A4:4 | C4+Eb4+Ab4:4 | Bb3+D4+F4:4 | C4+G4:6 r:2',
           [.40, .61, .73, .69, .58, .41, .12])
    s.line('horns', 10, 'r:2 C4:1 Eb4:1 | F4:2 G4:1 A4:1 | Ab4:2 G4:2 | F4:1.5 D4:.5 C4:2 | G3:3 r:1',
           [.29, .52, .65, .63, .55, .40, .19])
    s.line('violins', 10, 'G5:6 F5:2 | Eb5:4 | D5:4 | C5:4', [.15, .32, .43, .39, .29, .11])
    s.swell('swellmid', 12, dyn=.46, seconds=3.6)


def _birdsong(s):
    # The eight notes the bells used to play here (G Eb C Ab G F Eb D)
    # pass between recorder and flute. The answers get shorter, then stop.
    s.line('recorder', 16, 'G5:1.5 Eb5:.5 C6:2 | Ab5:1.5 r:2.5', [.29, .43, .38, .19])
    s.line('flute', 17, 'r:1.5 G5:2.5 | F5:2.5 Eb5:1.5 | D5:2.5 r:1.5', [.25, .51, .44, .30, .18])
    s.line('recorder', 19, 'r:2.5 Bb5:.75 G5:.25 r:.5 | G5:1 r:3', [.19, .37, .23])
    s.line('flute', 21, 'r:2.5 G5:.75 F5:.25 r:.5', [.24, .37, .13])
    s.bass('sub', 16, 8, [.48, .54, .48, .59, .55, .37], lo='C1')
    s.bass('basses', 16, 8, [.30, .39, .27, .43, .37, .23], lo='F1')
    s.line('violas', 16, 'C4:8 | Ab3:4 Bb3:3 r:1', [.24, .33, .30, .16])
    s.line('cellos', 16, 'G2:1.5 C3:.5 G3:2 | Eb3:1.5 C3:.5 Ab2:2 | F2:2 C3:2 | D3:1.5 Bb2:.5 G2:2',
           [.31, .47, .41, .45, .34])
    s.hit('nylon', 16, 'r:.5 G3:.5 C4:1 G4:.75 Eb4:.25 G3:1 | Ab2:.5 Eb3:.5 C4:1 G4:.75 Eb4:.25 C4:1', .50)
    s.hit('nylon', 18, 'F3:.5 Ab3 C4:1 Eb4:.75 C4:.25 Ab3:1 | G2:.5 D3 Bb3:1 D4:.5 G4:.5 r:1', .49)
    s.beat('framedrum', 16, 4, '.... .... 6... ..4. | 7... .... ...4 ..5.', dyn=[.42, .62, .56])

    # A natural, A flat, G again, this time under the cello.
    s.line('solo', 20, 'Eb4:2 C4:.5 Bb3:.5 G3:1 | A3:1.5 C4:.5 G4:1 F4:1 | '
           'C4:2 Ab3:.75 G3:.25 F3:1 | G3:1.5 F3:.5 D3:1 G2:1', [.50, .57, .68, .61, .52, .33])
    s.line('horn', 20, 'r:1 G3:3 | C4:7 r:1 | Bb3:2 G3:1 r:1', [.18, .38, .45, .36, .21])
    s.line('violins2', 20, 'Bb4:4 A4:4 Ab4:4 G4:3 r:1', [.18, .34, .39, .33, .19])
    s.line('choir', 21, 'F4:4 | Ab3+F4:4 | Bb3+D4:2 r:2', [.21, .48, .40, .14], art='hum')
    s.figure('cellos', 20, 3, 'b> . . 0 . 2 . 0', lo='C2', dyn=[.43, .40, .32], art='pizz')
    s.beat('taiko', 20, 3, '8... ..5. .... .... | .... .... 7... ..4.', dyn=[.66, .61, .45], rate=.94)

    # Stillness in the clearing. Only the thumb and two fingers keep the pulse.
    s.line('sub', 24, 'C1:8', [.39, .45, .38])
    s.line('basses', 24, 'C2:6 r:2', [.15, .25, .13])
    s.hit('nylon', 24, 'C3:.75 G3:.25 D4:.5 G3:1 C4:.5 G3:1 | F3:.5 C4:1 G4:.5 A4:.5 F4:.5 r:1', .49)
    s.hit('nylon', 26, 'Ab2:.75 Eb3:.25 C4:.5 G4:.75 Eb4:.25 C4:.5 r:1 | G2:.5 D3 Bb3:1 D4:1 r:1', .46)
    s.line('sub', 26, 'Ab1:4 G1:3 r:1', [.41, .51, .33])
    s.line('solo', 25, 'r:1 C3:1 F3:.75 G3:.25 A3:1 | Ab3:1.75 G3:.25 Eb3:1 C3:1 | Bb2:2 r:2',
           [.26, .48, .54, .39, .18])
    s.line('violas', 26, 'Eb4:4 | D4:3 r:1', [.11, .33, .18], art='trem')
    s.swell('swellshort', 28, dyn=.28, seconds=1.7)


def _canopy(s):
    # The first two notes take an extra beat. The low strings remember
    # the three, three, two before the drum catches on.
    s.line('sub', 28, 'C1:16', [.49, .55, .60, .66])
    s.line('basses', 28, 'C2:8 | C2:6 D2:1 F2:1', [.31, .42, .39, .53, .49])
    s.line('solo', 28, 'r:1 C3:1.5 D3:1.5 | G3:1.5 A3:.5 C4:1.5 A3:.5 | '
           'Bb3:2 G3:1 Eb3:1 | F3:1.5 G3:.5 A3:1 r:1', [.40, .61, .70, .58, .62, .39])
    s.hit('nylon', 28, 'C3:.5> G3 D4 Eb4:1 G3:.5 C4:1 | F3:.5 C4 G4 A4:1 G4:.5 F4:1', .58)
    s.hit('nylon', 30, 'G3:.5 Bb3 C4 Eb4:1 G3:.5 Bb3:1 | F3:.5 C4 A4 F4:1 D4:.5 C4:1', .59)
    s.line('choir', 28, 'r:2 G3:2 | A3:4 Bb3:4 A3:4', [.24, .44, .48, .61], art='hum')
    s.figure('cellos', 28, 4, 'b> . . 2 . 0 3 . | b> . 0 1 . . 2 .', lo='C2', dyn=[.31, .45, .53])
    s.line('violins2', 30, 'G4:3 Eb4:1 | F4:3 D4:1', [.16, .34, .48])
    s.line('horn', 30, 'r:2 G3:1 Bb3:1 | C4:2 A3:1 r:1', [.23, .43, .37])
    s.beat('framedrum', 28, 4, '.... 4... .5.. .... | .... 4... .4.. 7.3.', dyn=[.48, .61, .79])
    s.beat('taiko', 30, 2, '9... ..6. .... 6... | 8... ..5. .... 6..5', dyn=[.66, .79], rate=.94)
    s.roll('C3', 31, 3, [.16, .53], at=1)
    s.swell('swellmid', 32, dyn=.52, seconds=3.6)

    # Out over the treetops. Now the call lands on the same held G an
    # octave higher. The highest voice waits four bars to show its A.
    s.bass('sub', 32, 8, [.62, .66, .60, .73, .65, .57], lo='C1')
    s.bass('basses', 32, 8, [.51, .49, .57, .62, .57, .43], lo='F1')
    s.line('horns', 32, 'C4:1.5 D4:.5 G4:2 | F4:1.5 Eb4:.5 D4:1 Bb3:.5 r:.5 | '
           'G3:1 Bb3:.5 Eb4:2 F4:.5 | D4:2 Bb3:1 G3:.5 r:.5', [.61, .76, .62, .71, .54])
    s.line('horns', 36, 'A3:1 C4:1 F4:2 | F4:1 G4:.5 Ab4:1.5 F4:1 | G4:2 Eb4:1 C4:1 | Eb4:2 C4:1 r:1',
           [.58, .77, .81, .74, .61, .46])
    s.line('violins', 32, 'r:1 G5:3 | F5:3 D5:1 | Eb5:3 F5:1 | G5:2 D5:1 G5:1',
           [.27, .50, .37, .47, .56])
    s.line('violins', 36, 'A5:3 G5:.5 F5:.5 | Ab5:2 G5:1 F5:1 | G5:2 Eb5:1 Bb4:1 | C5:3 G4:1',
           [.56, .65, .58, .55, .51, .37])
    s.line('violins2', 32, 'C4:2 Eb4:1 G4:1 | F4:2 Bb4:2 | G4:4 | D4:2 G4:2 | '
           'A4:4 Ab4:4 G4:4 | Eb4:3 r:1', [.30, .46, .39, .54, .49, .29])
    s.line('violas', 32, 'Ab3:2 C4:2 | F4:3 D4:1 | Eb4:2 Bb3:2 | G3:2 Bb3:2 | '
           'C4:3 F4:1 | C4:4 | Bb3:2 G3:2 | Ab3:4', [.34, .41, .38, .50, .45, .29])
    s.line('cellos', 32, 'Ab2:1.5^ Eb3:.5 C3:2 | Bb2:1.5 F3:.5 D3:2 | Eb3:3 Bb2:1 | G2:2 D3:2',
           [.49, .58, .48, .53, .46])
    s.figure('cellos', 36, 4, 'b> . 0 2 . 0 3 . | b> . . 2 . . 0 .', lo='C2', dyn=[.55, .62, .51, .41])
    s.line('choir', 33, 'r:2 F4:2 | G4:3 F4:1 | D4:4', [.27, .54, .49, .64])
    s.line('choir', 34, 'Bb3:8 | A3:4 Ab3:4 G3:4 Ab3:4', [.38, .56, .73, .68, .47])
    s.line('choir', 36, 'C4+F4:4 | C4+Ab4:4 | Eb4+G4:4 | C4+Eb4:3 r:1', [.49, .69, .74, .58, .33])
    s.hit('harp', 35, 'r:3 D4:1/3 G4:1/3 Bb4:1/3 | C5:2 G5:2', .59)
    s.beat('taiko', 32, 6, '9... ..6. .... 7... | 8... ..5. .... ..5.', dyn=[.81, .76, .87, .83], rate=.94)
    s.beat('bassdrum', 32, 8, '9... .... .... .... | .... .... .... ....', dyn=[.75, .69, .82, .61])
    s.beat('framedrum', 32, 6, '.... 4... .5.. .... | .... 4... .4.. 7.3.', dyn=[.74, .76, .85, .71])
    s.beat('taikohi', 34, 4, '.... .... .... ..5. | .... .... 5..5 .6..', dyn=[.58, .77, .66])
    s.beat('taiko', 38, 2, '9... ..6. .... 6... | 7... .... .... ....', dyn=[.78, .65, .48], rate=.94)
    s.swell('swellshort', 36, dyn=.53, seconds=2.1)

    # Down the other side. Only after the footfalls cease do we hear
    # the bird again, answering its first bar.
    s.bass('sub', 40, 2, [.52, .59, .50], lo='C1')
    s.bass('basses', 40, 2, [.39, .44, .32], lo='F1')
    s.line('cellos', 40, 'F3:2 D3:2 | C3:3 Ab2:1 | G2:7 r:1', [.39, .32, .30, .25, .13])
    s.line('solo', 39, 'r:2 G3:1 C4:1 | Bb3:1.5 F3:.5 D3:1 F3:1 | Ab3:2 F3:.5 D3:.5 C3:1 | '
           'G3:2 Eb3:.5 D3:.5 C3:1', [.39, .58, .61, .57, .54, .42, .31])
    s.line('choir', 40, 'F4:6 D4:2 | C4:3 r:1', [.43, .48, .32, .14], art='hum')
    s.line('sub', 42, 'C1:16', [.54, .49, .41, .13])
    s.line('basses', 42, 'C2:7 r:1 | C2:8', [.26, .36, .22, .28, .09])
    s.hit('nylon', 40, 'Bb2:.5 F3 C4 D4:1 F3:.5 Bb3:1 | F3:.5 C4 D4 Ab4:1 F4:.5 D4:1', .53)
    s.hit('nylon', 42, 'C3:.75 G3:.25 D4:.5 Eb4:1 C4:.5 G3:1 | F3:.5 C4 G4 A4:1 G4:.5 F4:1', .47)
    s.hit('nylon', 44, 'C3:.5 G3 D4:1 G3:2 | C4:4', .43)
    s.line('recorder', 42, 'r:2 G5:1.25 Eb5:.25 r:.5 | F5:1.5 G5:.5 C5:1 r:1', [.17, .32, .29, .13])
    s.line('solo', 44, 'r:1 C3:1 D3:1 G3:1 | C3:4', [.22, .39, .43, .25, .11])


def emberwood():
    # Six eighths per bar. The Hart's two footfalls come closer together
    # than the two beats of the bar, leaving a long space after them.
    s = Piece('Cinders in the Crown', bpm=146, beats=6, bars=60, loop=False, tonic='D1',
              hall=4.8, wet=1, tail=4.2, level=-16.9, seed=502)
    s.trim.update(solo=1.2, horn=1.0)
    s.tempo = [(0, .92), (3, .96), (8, 1), (12, .98), (18, 1.035), (23, 1.04),
               (26, 1), (28, .91), (32, .94), (35, .97), (40, 1.01), (44, 1.04),
               (48, 1.05), (50, 1), (52, .98), (56, .94), (58, .91), (60, .83)]
    s.chords(0, 'D5 Dmadd9 Bbmaj7/D Dm')
    for bar in (4, 36):
        s.chords(bar, 'Dmadd9 Cadd9/D Bbmaj7/D Asus4/D | Gmadd9 Dm/F Ebmaj7 Dmadd9')
        s.chords(bar + 8, 'Cadd9/E Gm7 Dm/F Am7 | Bbmaj7 Gmadd9 Fadd9/A Dmadd9')
    s.chords(20, 'Bbmaj7 F/A Gmadd9 Dmadd9/F | Ebmaj7 Bbadd9/D Asus4 A7')
    s.chords(28, 'Dmadd9 Dm/C Bbmaj7 F/A | Gm7 Dm/F Ebmaj7 Asus4')
    s.chords(52, 'Ebmaj7 Bb/D Asus4 A7 | Dmadd9 Bbmaj7/D Dmadd9 D5')
    _first_leaves(s)
    _red_hart(s)
    _hollow(s)
    _burning_oak(s)
    _last_leaves(s)
    return s


def _first_leaves(s):
    # A neighbour note and a falling third. First just the heartbeat,
    # then the cello folding a much longer tune around that shape.
    s.line('sub', 0, 'D1:24 D1:24', [.39, .56, .49, .59, .53])
    s.line('basses', 0, 'D2:11 r:1 | D2:12 D2:12 D2:9 r:3', [.25, .39, .30, .41, .36, .48, .35])
    s.line('cellos', 0, 'A2:10 r:2 | F2:6 A2:5 r:1', [.19, .33, .22, .31, .19])
    s.hit('guitar', 0, 'r:3 A3:1 D4:1 A4:1 | E4:2 A3:1 F3:1 D3:2', .51)
    s.hit('guitar', 2, 'Bb2:1 F3 D4 A4:2 F4:1 | D3:1 A3 D4 F4:1.5 A3:.5 r:1', .50)
    s.line('solo', 1, 'r:4 A3:2 | Bb3:1 A3:2 F3:2.5 E3:.5 | D3:3_ r:1 A3:2',
           [.31, .54, .50, .41, .54])
    s.line('solo', 4, 'F4:3 E4:1 D4:2 | G3:3 E3:2 C3:1 | D3:1.5 F3:.5 A3:2 Bb3:2 | A3:3 E3:2 r:1',
           [.65, .59, .48, .54, .67, .44])
    s.line('solo', 8, 'D4:2.5 C4:.5 Bb3:1 A3:1 G3:1 | A3:3 F3:2 D3:1 | '
           'Eb3:1.5 F3:.5 G3:2 Bb3:2 | A3:2 F3:1 D3:2 r:1', [.63, .68, .50, .56, .66, .37])
    s.hit('guitar', 4, 'D3:1 A3 E4 F4:1.5 E4:.5 A3:1 | C3:1 G3 D4 E4:2 G3:1', .55)
    s.hit('guitar', 6, 'Bb2:1 F3 D4 A4:1.5 F4:.5 D4:1 | A2:1 E3 A3 D4:2 E4:1', .57)
    s.hit('guitar', 8, 'G2:1 D3 Bb3 A4:1.5 G4:.5 D4:1 | F2:1 D3 A3 F4:2 D4:1', .55)
    s.hit('guitar', 10, 'Eb3:1 Bb3 G4 D5:1.5 Bb4:.5 G4:1 | D3:1 A3 D4 F4:2 r:1', .51)
    s.line('violas', 4, 'A3:6 G3:6 | F3:6 E3:4 r:2', [.16, .33, .39, .26], art='trem')
    s.line('choir', 5, 'r:3 D4:3 | F4:6 E4:5 r:1', [.19, .43, .49, .29], art='hum')
    s.figure('cellos', 4, 4, 'b> 2 . b . . | b> . 2 b . 0', step=1, lo='C2', dyn=[.36, .43, .46, .39])
    s.bass('sub', 8, 4, [.54, .60, .55], lo='D1')
    s.bass('basses', 8, 4, [.40, .47, .37], lo='F1')
    s.line('cellos', 8, 'G2:3 D3:3 | A2:4 F2:2 | Bb2:3 Eb3:3 | D3:4 r:2', [.39, .44, .42, .46, .32])
    s.line('horn', 9, 'r:3 A4:3 | Bb4:2 G4:1 Eb4:3 | F4:2 E4:1 D4:2 r:1',
           [.24, .46, .50, .44, .26])
    s.line('violins2', 8, 'r:3 D5:3 | A4:6 Bb4:6 A4:5 r:1', [.15, .32, .37, .25])
    s.beat('taiko', 0, 4, '8.5... ...... | ...... ......', step=.5, dyn=[.57, .63], rate=.88)
    s.beat('taiko', 4, 8, '9.5... ...... | 7..... ..4...', step=.5, dyn=[.67, .64, .77, .64], rate=.88)
    s.beat('framedrum', 6, 6, '...... 5...4. | ....4. 6..3..', step=.5, dyn=[.50, .65, .60])
    s.beat('bassdrum', 8, 1, '8.....', step=1, dyn=.64)
    s.swell('swellmid', 12, dyn=.39, seconds=3.1)


def _red_hart(s):
    # The old Emberwood bells' E G F A Bb D A F, now a distant hunting horn.
    # Falling strings answer in two beats. The lower bows divide the bar in three.
    s.bass('sub', 12, 8, [.55, .59, .54, .64, .61], lo='D1')
    s.bass('basses', 12, 8, [.39, .48, .39, .51, .43], lo='F1')
    s.line('horn', 12, 'E3:4 D3:1 E3:1 | G3:3 Bb3:1 D4:2 | F4:4 A3:1 D4:1 | A3:4 r:2',
           [.48, .63, .69, .58, .39])
    s.line('horns', 16, 'Bb3:3 A3:1 F3:2 | D4:3 Bb3:2 G3:1 | A3:3 G3:2 C3:1 | F3:4 E3:1 D3:1',
           [.54, .67, .64, .56, .47])
    s.line('violins2', 12, 'r:3 G4:3 | Bb4:2 G4:1 F4:3 | A4:4 F4:2 | E4:5 r:1', [.17, .38, .43, .37, .21])
    s.line('violins', 15, 'r:3 E5:3 | F5:2 D5:1 A4:3 | Bb4:2 A4:1 G4:2 D5:1 | '
           'C5:3 G4:2 A4:1 | F4:4 r:2', [.19, .46, .41, .52, .45, .24])
    s.line('violas', 14, 'D4:6 C4:6 | D4:6 Bb3:6 | C4:3 A3:3 | D4:5 r:1', [.24, .37, .42, .39, .26])
    s.figure('cellos', 12, 8, 'b> . 0 . 2 . | b . 2 . 0 2', step=1, lo='C2', dyn=[.42, .49, .45, .54, .45])
    s.hit('guitar', 12, 'C3:1 G3 D4 E4:1.5 D4:.5 G3:1 | G2:1 D3 Bb3 F4:2 G4:1', .56)
    s.line('choir', 14, 'F4:6 E4:5 r:1', [.31, .48, .27], art='hum')
    s.line('choir', 16, 'D4+F4:6 | D4+G4:6 | C4+A4:6 | D4+F4:4 r:2', [.41, .61, .65, .55, .32])
    s.beat('taiko', 12, 8, '9.5... ..6... | 8.4... ....4.', step=.5, dyn=[.69, .76, .67, .82, .75], rate=.88)
    s.beat('frametap', 12, 8, '...4.3 ....4. | ...4.3 ..4...', step=.5, dyn=[.62, .83, .71])
    s.beat('tomlow', 14, 6, '....6. ...... | ....6. ..7...', step=.5, dyn=[.58, .73, .63])
    s.beat('bassdrum', 16, 1, '9.....', step=1, dyn=.72)
    s.swell('swellshort', 16, dyn=.46, seconds=1.8)

    # Down a bank of leaves. The bass falls one step every bar until
    # E flat turns it back to D, and the heartbeat is cut short.
    s.bass('sub', 20, 8, [.62, .65, .57, .63, .41], lo='D1')
    s.bass('basses', 20, 8, [.51, .54, .44, .49, .29], lo='D1')
    s.line('cellos', 20, 'Bb2:2^ F3:2 D3:2 | A2:2^ F3:2 C3:2 | G2:2^ D3:2 Bb2:2 | F2:2^ D3:2 A2:2',
           [.43, .55, .48, .42], legato=False)
    s.line('cellos', 24, 'Eb2:3 Bb2:3 | D2:3 Bb2:3 | A2:6 | E2:4 r:2', [.37, .47, .42, .26])
    s.line('violins', 20, 'Bb4:2 A4:1 F4:2 D4:1 | C5:2 A4:1 F4:2 C4:1 | '
           'D5:2 Bb4:1 A4:2 G4:1 | F5:2 E5:1 D5:3', [.51, .57, .51, .59, .52])
    s.line('violins2', 20, 'D4:4 F4:2 | C4:6 | Bb3:4 D4:2 | A3:6', [.29, .41, .35])
    s.line('solo', 21, 'r:3 C3:1 F3:2 | G3:3 D3:3 | A3:3 F3:2 D3:1 | '
           'Eb3:2 G3:1 Bb3:3 | D4:2 C4:1 Bb3:2 F3:1 | E3:2 D3:1 A2:3 | C#3:3 r:3',
           [.33, .55, .49, .56, .66, .55, .51, .29])
    s.line('horns', 23, 'r:3 A3:3 | G3:1 Bb3:2 D4:3 | F4:3 D4:3 | E4:3 D4:3 | C#4:4 r:2',
           [.31, .56, .62, .53, .44, .28])
    s.line('choir', 24, 'G4+Bb4:6 | F4+Bb4:6 | D4+A4:6 | E4+G4:4 r:2', [.49, .69, .57, .46, .21])
    s.line('violas', 24, 'Eb4:6 D4:6 | A3:6 A3:3 r:3', [.31, .46, .39, .20], art='trem')
    s.beat('taiko', 20, 6, '9.5... ..7... | 8...6. ...5..', step=.5, dyn=[.83, .74, .81, .53], rate=.88)
    s.beat('taikohi', 20, 4, '....6. ....5. | ..5... 7...4.', step=.5, dyn=[.65, .77, .63])
    s.beat('bassdrum', 20, 6, '9..... | ......', step=1, dyn=[.71, .77, .60])
    s.beat('taiko', 26, 1, '7.....', step=1, dyn=.52, rate=.88)
    s.swell('swellshort', 24, dyn=.44, seconds=2.6)


def _hollow(s):
    # No footfalls. Pluck the falling third on the other side of the
    # clearing, then give it to the very bottom of the solo cello.
    s.bass('sub', 28, 8, [.43, .47, .36, .49, .55], lo='C1')
    s.line('basses', 28, 'D2:6 C2:5 r:1 | Bb1:6 A1:4 r:2', [.25, .32, .23, .28, .14])
    s.hit('nylon', 28, 'D3:1 A3:.5 D4:.5 F4:2 E4:1 D4:1 | C3:1.5 A3:.5 D4:1 A4:2 r:1', .50)
    s.hit('nylon', 30, 'Bb2:1.5 F3:.5 A3:1 D4:1.5 A3:.5 F3:1 | A2:1 C3 F3 A3:2 r:1', .46)
    s.line('solo', 29, 'r:4 A2:2 | Bb2:1 A2:2 F2:2.5 E2:.5 | F2:3 C3:2 r:1', [.26, .43, .49, .39, .25])
    s.line('violin', 30, 'r:3 D5:2 Bb4:1 | A4:3 F4:2 r:1', [.18, .39, .32, .14])
    s.line('solo', 32, 'D3:2 Bb2:1 G2:2 D3:1 | F3:3 A3:2 D4:1 | Bb3:2 G3:1 Eb3:3 | E3:4 r:2',
           [.34, .46, .55, .58, .40, .28])
    s.line('basses', 32, 'G1:6 F1:6 | Eb1:6 A1:5 r:1', [.16, .29, .34, .39, .32])
    s.line('choir', 32, 'Bb3:6 A3:6 | G3:6 E3:5 r:1', [.18, .32, .44, .47], art='hum')
    s.hit('nylon', 32, 'G2:1 D3 Bb3 F4:1.5 D4:.5 Bb3:1 | F2:1 D3 A3 D4:2 r:1', .48)
    s.hit('nylon', 34, 'Eb3:1 G3 Bb3 D4:2 G4:1 | A2:1 E3 A3 D4:2 r:1', .51)
    s.line('horn', 34, 'r:2 Bb3:1 D4:3 | A3:3 E4:2 r:1', [.16, .36, .43, .26])
    s.beat('taiko', 35, 1, '...... 6.4...', step=.5, dyn=.56, rate=.88)
    s.swell('drumrise', 36, dyn=.44, seconds=2.5)


def _burning_oak(s):
    # The heartbeat returns a half bar early. The falling figure no
    # longer reaches the ground until the fourth bar.
    s.line('sub', 36, 'D1:24', [.55, .61, .64, .58])
    s.line('basses', 36, 'D2:12 D2:10 r:2', [.42, .49, .45, .53, .39])
    s.line('solo', 36, 'A3:3 F4:2 E4:1 | D4:2 C4:1 G3:3 | Bb3:1 A3:2 F3:2.5 E3:.5 | D3:3 A2:2 r:1',
           [.55, .69, .64, .58, .66, .48, .32])
    s.hit('guitar', 36, 'D3:1 A3 E4 F4:1.5 E4:.5 A3:1 | C3:1 G3 D4 E4:2 G3:1', .63)
    s.hit('guitar', 38, 'Bb2:1 F3 D4 A4:1.5 F4:.5 D4:1 | A2:1 E3 A3 D4:1.5 E4:.5 A4:1', .65)
    s.figure('cellos', 36, 4, 'b> 2 . b . 0 | b> . 2 b 0 .', step=1, lo='C2', dyn=[.43, .53, .49])
    s.line('violins2', 36, 'r:3 D5:3 | C5:3 G4:3 | A4:3 F4:2 r:1 | E4:5 r:1', [.21, .39, .43, .47, .34])
    s.line('violas', 36, 'F3:6 | G3:3 E3:3 | F3:3 D3:3 | E3:5 r:1', [.24, .34, .43, .36])
    s.line('choir', 36, 'A3+D4:6 | G3+C4:6 | F3+D4:5 r:1 | A3+E4:5 r:1', [.35, .55, .51, .61, .41], art='hum')

    s.bass('sub', 40, 4, [.59, .67, .62], lo='D1')
    s.bass('basses', 40, 4, [.47, .57, .50], lo='F1')
    s.line('horns', 39, 'r:3 A3:1 D4:2 | Bb3:2 D4:1 G4:3 | A4:3 F4:2 D4:1 | Bb4:2 G4:1 Eb4:3 | '
           'F4:2 E4:1 D4:2 r:1', [.32, .62, .72, .65, .73, .56, .42])
    s.line('solo', 40, 'r:3 D3:1 G3:2 | A3:2 F3:1 D3:3 | Eb3:3 G3:2 Bb3:1 | A3:2 F3:1 D3:2 r:1',
           [.32, .57, .52, .61, .54, .32])
    s.line('cellos', 40, 'G2:3^ D3:3 | A2:4 F2:2 | Bb2:3^ Eb3:3 | D3:4 r:2',
           [.45, .52, .49, .57, .40])
    s.line('violas', 40, 'Bb3:3 G3:3 | A3:6 | Bb3:3 G3:3 | A3:6', [.31, .43, .49, .47], art='trem')
    s.line('violins', 40, 'D5:4 A4:2 | F5:3 D5:3 | Eb5:3 Bb4:3 | D5:3 F5:2 E5:1', [.31, .49, .46, .53, .48])
    s.line('choir', 40, 'G3+D4:6 | A3+F4:6 | G3+Eb4:6 | A3+D4:6', [.47, .61, .64, .52])
    s.hit('harp', 43, 'r:3 A3:.5 D4 F4 A4 D5 E5', .55)
    s.beat('bassdrum', 36, 8, '8..... | ......', step=1, dyn=[.62, .66, .74, .68])
    s.beat('taiko', 36, 8, '9.5... ..6... | 8...6. ...5..', step=.5, dyn=[.72, .78, .71, .84], rate=.88)
    s.beat('framedrum', 36, 8, '...... 5...4. | ....4. 6..3..', step=.5, dyn=[.67, .81, .76])
    s.beat('taikohi', 40, 4, '....6. ....5. | ..5... 7...4.', step=.5, dyn=[.57, .69, .77])
    s.roll('D3', 43, 5, [.24, .58], at=1)
    s.swell('swellmid', 44, dyn=.51, seconds=3.2)

    # The old bell line up an octave. Each answer in the high strings
    # starts higher, while the voices open from one note to three.
    s.bass('sub', 44, 8, [.64, .69, .63, .74, .64], lo='D1')
    s.bass('basses', 44, 8, [.54, .58, .53, .62, .51], lo='F1')
    s.line('horns', 44, 'E4:3 D4:1 E4:2 | G4:3 Bb3:2 D4:1 | F4:3 D4:1 A3:2 | A4:4 r:2',
           [.60, .74, .64, .73, .54])
    s.line('horns', 48, 'Bb4:3 A4:1 F4:2 | D5:2 Bb4:1 G4:3 | A4:3 G4:1 C4:2 | F4:3 E4:1 D4:2',
           [.71, .78, .81, .71, .76, .63, .49])
    s.line('violins', 44, 'G5:3 E5:2 D5:1 | F5:3 D5:2 Bb4:1 | A4:2 D5:1 F5:3 | G5:3 E5:2 C5:1',
           [.48, .55, .47, .54, .58])
    s.line('violins', 48, 'F5:3 D5:3 | G5:3 D5:3 | A5:3 G5:2 F5:1 | D5:4 A4:2',
           [.58, .61, .55, .65, .60, .48])
    s.line('violins2', 44, 'C5:6 | Bb4:4 G4:2 | A4:4 F4:2 | E4:6 | F4:6 | Bb4:3 G4:3 | C5:6 | A4:4 F4:2',
           [.34, .48, .43, .52, .56, .40])
    s.line('violas', 44, 'G3:3 D4:3 | F4:3 D4:3 | A3:3 D4:3 | C4:3 G3:3 | '
           'D4:3 Bb3:3 | G3:3 D4:3 | C4:3 F4:3 | D4:6', [.38, .49, .44, .53, .57, .45])
    s.line('choir', 44, 'E4:6 | F4:6 | D4+F4:6 | C4+E4:5 r:1', [.36, .53, .63, .47])
    s.line('choir', 48, 'Bb3+D4+F4:6 | D4+G4+Bb4:6 | C4+A4+C5:6 | F4+A4+D5:5 r:1',
           [.53, .72, .78, .72, .51])
    s.figure('cellos', 44, 6, 'b> . 0 . 2 . | b> . 2 . 0 2', step=1, lo='C2', dyn=[.49, .58, .53, .61])
    s.line('cellos', 50, 'A2:2^ C3:2 F3:2 | D3:3^ A2:3', [.54, .62, .53, .42])
    s.beat('taiko', 44, 8, '9.5... ..7... | 8.5... 6...5.', step=.5, dyn=[.81, .84, .77, .91, .75], rate=.88)
    s.beat('bassdrum', 44, 8, '9..... | ...6..', step=1, dyn=[.74, .69, .83, .67])
    s.beat('tomlow', 44, 8, '....6. ...... | ....6. ..7...', step=.5, dyn=[.63, .74, .80, .71])
    s.beat('taikohi', 46, 6, '...... 7...5. | ....6. ...45.', step=.5, dyn=[.65, .79, .73])
    s.beat('frametap', 44, 6, '...4.3 ....4. | ...4.3 ..4...', step=.5, dyn=[.74, .88, .79])
    s.swell('swellshort', 48, dyn=.56, seconds=2.2)


def _last_leaves(s):
    # The same descent, losing a player at every turn. One more low
    # double beat, then only an open fifth under the falling third.
    s.bass('sub', 52, 4, [.61, .55, .47], lo='D1')
    s.bass('basses', 52, 4, [.47, .45, .33], lo='F1')
    s.line('horn', 52, 'Bb3:3 Eb4:3 | F4:3 D4:3 | E4:3 D4:3 | C#4:4 r:2', [.46, .56, .50, .46, .25])
    s.line('violas', 52, 'G3:3 Bb3:3 | D4:3 F3:3 | A3:6 E3:5 r:1', [.38, .43, .32, .21])
    s.line('violins', 52, 'Bb4:2 G4:1 Eb4:3 | F4:2 D4:1 Bb3:3', [.42, .49, .34, .19])
    s.line('choir', 52, 'Eb4+G4:6 | D4+F4:6 | A3+E4:6 | G3+E4:4 r:2', [.43, .53, .43, .33, .19], art='hum')
    s.line('solo', 53, 'r:3 Bb3:2 F3:1 | E3:2 D3:1 A2:3 | C#3:3 A2:2 r:1', [.28, .53, .45, .49, .34])
    s.beat('taiko', 52, 4, '8.5... ...... | ...... ......', step=.5, dyn=[.71, .57, .45], rate=.88)
    s.beat('bassdrum', 52, 1, '8.....', step=1, dyn=.61)
    s.hit('guitar', 54, 'A2:1 E3 A3 D4:1.5 E4:.5 A3:1 | A2:1 E3 G3 C#4:2 r:1', .48)
    s.hit('guitar', 56, 'D3:1 A3 E4 F4:1.5 E4:.5 A3:1 | Bb2:1 F3 D4 A4:2 F4:1', .50)
    s.hit('guitar', 58, 'D3:1 A3 D4 F4:1.5 E4:.5 D4:1 | A3:1 D4:5', .42)
    s.line('sub', 56, 'D1:24', [.50, .48, .37, .14])
    s.line('basses', 56, 'D2:11 r:1 | D2:12', [.26, .35, .21, .25, .09])
    s.line('cellos', 56, 'A2:6 F2:6 A2:9 r:3', [.22, .34, .21, .13])
    s.line('solo', 56, 'r:3 A3:3 | Bb3:1 A3:2 F3:2.5 E3:.5 | D3:4 A2:2 | D3:6',
           [.27, .48, .54, .44, .32, .23, .10])
