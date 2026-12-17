"""The Greenwood and the Emberwood. Birdsong that stops, leaves that never stop falling."""
from score import Piece


def greenwood():
    s = Piece('Under the Boughs', bpm=72, beats=4, bars=46, loop=False, tonic='C1',
              hall=5.7, wet=1.6, tail=4.2, level=-16.95, seed=501)
    s.trim.update(recorder=-2.8, nylon=-2, solo=-.5, choir=.1, cellos=-1, horns=-2.8, sub=1.1)
    s.trim.update({'@rattle': 1.6, '@wood': 1.6})
    s.tempo = [(0, .93), (3, .97), (4, 1), (11, 1.02), (15, .95), (17, 1), (21, 1.02),
               (24, .95), (27, .89), (28, .97), (32, 1.02), (35, 1.04), (37, 1),
               (40, .98), (43, .96), (46, .86)]
    s.chords(0, 'C5 Csus2 Abmaj7 Bbadd9')
    s.chords(4, 'Cmadd9 Fadd9/C Fm7/Ab Bbsus4:2 Bb:2 | Abmaj7:4 Bbadd9 Cm Fadd9 | Abmaj7 Bbadd9 Cmadd9 C5')
    s.chords(16, 'Cm/Eb Abmaj7 Fm7 Gm/D | Cm7/Bb Fadd9/A Fm/Ab Gm7')
    s.chords(24, 'Csus2 Fadd9/C Fm/Ab Gm7 | Cmadd9 Fadd9/C Abmaj7 Bbadd9')
    s.chords(32, 'Abmaj7 Bbadd9 Cmadd9 Fadd9 | Fmadd9 Cm7/G Abmaj7 Bbadd9')
    s.chords(40, 'Cmadd9 Fm6 Cmadd9 Fadd9/C | Csus2 C5')
    _walking_call(s)
    _birdsong(s)
    _canopy(s)
    return s


def _walking_call(s):
    # A bird sings the first two notes of the old bell tune. Below it the
    # low C climbs by a step and then a fourth, the call from Set Out.
    s.line('recorder', 0, 'r:.75 G5:1.5 Eb5:.25 r:1.5', [.095, .27, .15])
    s.line('sub', 0, 'C1:8 Ab1:4 Bb1:3 r:1', [.40, .54, .46, .46, .50, .37])
    s.line('basses', 0, 'C2:7 r:1 Ab1:4 Bb1:3 r:1', [.22, .34, .29, .40, .20])
    s.line('cellos', 0, 'G2:6 r:2 Eb3:4 F3:2 r:2', [.14, .32, .28, .38, .17])
    s.line('solo', 0, 'r:2 C3:1 D3:1 | G3:3 A3:.5 Bb3:.5 | G3:1.5 Eb3:.5 C3:2 | D3:2 F3:1 r:1',
           [.34, .49, .54, .65, .52, .58, .44, .52, .23])
    s.hit('nylon', 0, 'r:.5 C3:.5 G3:.75 D4:.25 r:2 | r:1 C3:.5 G3:.5 C4:.75 Eb4:.25 D4:1', .50)
    s.hit('nylon', 2, 'Ab2:.5 Eb3:.5 C4:1 r:1.5 G4:.5 | Bb2:.5 F3:.5 D4:1 r:1 F4:.5 G4:.5', .54)
    s.line('violas', 2, 'C4:5 D4:2 r:1', [.14, .39, .31, .14])
    s.beat('wood', 3, 1, '.... 6..3 .... ....', dyn=.53)

    # One unbroken G crosses the change of bass, brightens at the sixth
    # and falls into shadow. Wait for the low strings to answer.
    s.line('sub', 4, 'C1:8 Ab1:4 Bb1:3 r:1', [.65, .51, .56, .67, .40])
    s.line('basses', 4, 'C2:8 Ab1:4 Bb1:3 r:1', [.52, .41, .38, .52, .61, .27])
    s.line('cellos', 4, 'G2:6 F2:2 C3:4 Bb2:3 r:1', [.29, .44, .31, .48, .60, .35])
    s.line('violins', 4, 'G4:6 A4:1 G4:1 | Ab4:2 C5:1 Eb5:2 D5:2 r:1',
           [.23, .42, .64, .66, .59, .63, .72, .75, .32])
    s.line('solo', 4, 'G4:6 A4:1 G4:1 | Ab4:2 C5:1 Bb4:1 | F4:2 D4:1 r:1', [.31, .49, .63, .72, .57, .66, .44, .24])
    s.hit('nylon', 4, 'C3:.5 G3 D4 Eb4:1 G3:.5 C4:1 | F3:.5 C4 G4 A4:1 G4:.5 F4:1', .61)
    s.hit('nylon', 6, 'Ab2:.5 Eb3 C4 Ab3:1 Eb3:.5 C4:1 | Bb2:.5 F3 Bb3 C4 D4:1 r:1', .64)
    s.line('choir', 5, 'r:1 C4:3 F4:4 Eb4:2 D4:1 r:1', [.24, .42, .55, .50, .67, .31], art='hum')
    s.line('violin', 4, 'r:2 G4:4 A4:1 G4:1 | Ab4:1.75 G4:.25 Ab4:1 Eb5:2 D5:2 r:1', [.18, .36, .63, .51, .48, .63, .28])
    s.line('horn', 6, 'r:1 C4:1 Eb4:1 F4:1 | Bb3:3 r:1', [.20, .41, .51, .44, .15])
    s.beat('war', 4, 4, '9... .... ..4. .... | 7... ..5. .... 6... | 9... ..6. .... 7..5 | 8... ..5. .... ....',
           dyn=[.81, .70, .80, .75], rate=.91)
    s.beat('wood', 4, 3, '.... 6... .6.. 5..3', dyn=[.47, .68, .72])
    s.beat('rattle', 5, 2, '..5. ...3 ..6. ...4', dyn=[.53, .65, .76])

    # The horns take up the walking call. Save the high voices for the
    # top of the climb. The second time through the drum stays silent.
    s.bass('sub', 8, 6, [.64, .72, .63, .70, .45], lo='C1')
    s.bass('basses', 8, 6, [.48, .40, .54, .59, .32], lo='F1')
    s.line('sub', 14, 'C1:8', [.58, .55, .32])
    s.line('basses', 14, 'C2:7 r:1', [.39, .34, .17])
    s.line('horns', 8, 'C4:1.5 D4:.5 G4:2 | F4:1.5 D4:.5 Bb3:1 r:1 | G3:1 Bb3:1 Eb4:2 | F4:2 G4:1 A4:1',
           [.47, .72, .65, .49, .61, .74, .66])
    s.line('choir', 8, 'G4:4 F4:2 D4:1 r:1 | G4:3 Eb4:1 | F4:2 G4:1 A4:1 | Ab4:3 G4:1 | F4:2 D4:2 | C4:6 r:2',
           [.32, .55, .44, .61, .74, .60, .47, .11])
    s.line('choir', 8, 'C3:4 D3:3 r:1 | C3:4 F3:4 Eb3:4 D3:4 C3:6 r:2', [.32, .53, .44, .62, .40, .15], art='hum')
    s.line('violins', 10, 'G5:6 A5:2 | Ab5:2 Eb5:2 | D5:4 | C5:5 r:3', [.18, .39, .52, .39, .28, .11])
    s.line('solo', 12, 'Ab3:2 G3:2 | F3:1.5 D3:.5 C3:1 r:1 | r:2 C3:1 D3:1 | G3:2 Eb3:.5 D3:.5 C3:1',
           [.43, .62, .48, .34, .43, .54, .31])
    s.figure('cellos', 8, 4, '0> . . 2 . 0 3 . | 0> . 0 2 . . . 2', lo='C2', dyn=[.43, .53, .41, .56])
    s.hit('nylon', 8, 'Ab2:.5 Eb3 C4 G4:1.5 Eb3:1 | Bb2:.5 F3 C4 D4 F4:1 Bb3:1', .56)
    s.hit('nylon', 10, 'C3:.5 G3 Eb4 G4:1 G3:.5 Eb4:1 | F3:.5 C4 G4 A4:1 G4:.5 C4:1', .61)
    s.hit('nylon', 12, 'Ab2:.5 Eb3 C4 G4:2 r:.5 | r:1 F3:.5 C4 D4:1 F3:1', .54)
    s.hit('nylon', 14, 'C3:.5 G3 D4 Eb4:1 G3:.5 C4:1 | r:1 G3:.5 C4 G4:2', .49)
    s.beat('war', 8, 4, '9... ..6. .... 7... | 8... ..5. .... .54.', dyn=[.86, .79, .88])
    s.beat('wood', 8, 4, '.... 7... .4.. ..5. | .... 7... ..4. 8.4.', dyn=[.71, .80])
    s.beat('rattle', 8, 4, '5..4 6.3. 5..4 7.3.', dyn=[.68, .85])
    s.swell('swellmid', 12, dyn=.43, seconds=3.3)
    s.beat('war', 12, 1, '9... .... .... ....', dyn=.84, rate=.83)
    s.beat('wood', 12, 2, '.... .... .... 6... | .... 5... .... ....', dyn=.57)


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

    # The singer takes the interval from the bird. Across the clearing
    # the low bow answers in major. Listen for A slipping to A flat.
    s.line('sub', 24, 'C1:8 Ab1:4 G1:3 r:1', [.33, .49, .42, .59, .38])
    s.line('basses', 24, 'C2:6 r:2', [.15, .25, .13])
    s.hit('nylon', 24, 'C3:.75 G3:.25 D4:.5 G3:1 C4:.5 G3:1 | F3:.5 C4:1 G4:.5 A4:.5 F4:.5 r:1', .58)
    s.hit('nylon', 26, 'Ab2:.75 F3:.25 C4:.5 Ab4:.75 F4:.25 C4:.5 r:1 | G2:.5 D3 Bb3:1 D4:1 r:1', .53)
    s.line('choir', 24, 'r:2 G4:2 | C5:1.5 G4:.5 r:2', [.19, .29, .51, .57, .41, .25], art='solo')
    s.line('solo', 25, 'r:1 C3:1 F3:.75 G3:.25 A3:1 | Ab3:1.75 G3:.25 F3:1 C3:1 | Bb2:2 r:2',
           [.32, .59, .75, .69, .56, .27], shape=.074)
    s.line('choir', 26, 'r:2 Ab4:1 C5:1 | Bb4:1.5 G4:1 D4:.75 r:.75',
           [.21, .42, .52, .43, .34, .19], art='solo')
    s.line('violas', 26, 'C4:4 | D4:3 r:1', [.12, .32, .17], art='trem')


def _canopy(s):
    # The cello stretches the first two steps. From there to the summit,
    # the weight moves to the voices and the low strings run beneath them.
    s.line('sub', 28, 'C1:8 Ab1:4 Bb1:2.5 r:1.5', [.49, .56, .60, .64, .31])
    s.line('basses', 28, 'C2:8 Ab1:4 Bb1:2.5 r:1.5', [.31, .42, .39, .53, .24])
    s.line('solo', 28, 'r:1 C3:1.5 D3:1.5 | G3:1.5 A3:.5 C4:1.5 A3:.5 | G3:2 Eb3:1 C3:1 | F3:2 r:2',
           [.35, .60, .66, .53, .49, .27])
    s.hit('nylon', 28, 'C3:.5> G3 D4 Eb4:1 G3:.5 C4:1 | F3:.5 C4 G4 A4:1 G4:.5 F4:1', .61)
    s.hit('nylon', 30, 'Ab2:.5 Eb3 G3 C4:1 Eb3:.5 C4:1 | Bb2:.5 F3 D4 C4:1 r:1.5', .58)
    s.line('choir', 28, 'r:2 G3:2 | A3:3 r:1', [.24, .47, .54, .39], art='hum')
    s.line('choir', 30, 'Eb3:4 F3:2.5 r:1.5', [.19, .54, .61, .21])
    s.line('choir', 30, 'C4:2 Eb4:1 G4:1 | Bb4:2.5 r:1.5', [.24, .49, .65, .69, .31])
    s.figure('cellos', 28, 3, 'b> . . 2 . 0 3 . | b> . 0 1 . . 2 .', lo='C2', dyn=[.31, .45, .53])
    s.line('violins2', 30, 'G4:3 Eb4:1 | F4:2.5 r:1.5', [.16, .34, .54, .19])
    s.beat('wood', 28, 3, '.... 6... .5.. 7..4 | .... 7... .4.. 7.3.', dyn=[.55, .68, .80])
    s.beat('war', 28, 4, '9... .... 7... .... | .... ..6. .... 6... | 9... ..6. .... 7... | 8... ..6. .... ....',
           dyn=[.76, .69, .81, .84], rate=.94)
    s.swell('drumrise', 31, at=2.5, dyn=.59, seconds=1.8)
    s.swell('swellmid', 32, dyn=.52, seconds=1.54)

    # Out over the treetops. An octave apart on the way up, a solo
    # answer between them. At the crest the high A turns to A flat.
    s.bass('sub', 32, 8, [.73, .69, .81, .76, .77, .65], lo='C1')
    s.bass('basses', 32, 8, [.51, .49, .57, .62, .57, .43], lo='F1')
    rise = 'C5:2 Eb5:1 G5:1 | F5:2.5 D5:.5 Bb4:.5 C5:.5 | Eb5:2.5 G5:1.5 | A5:2.5 G5:.5 F5:1'
    s.line('choir', 32, rise, [.62, .70, .63, .71, .64, .68, .65, .77, .71, .79, .75, .67, .51], shape=.026)
    s.line('choir', 32, rise, [.66, .78, .81, .73, .64, .77, .73, .81, .77, .82, .79, .72, .63], up=-12, shape=.026)
    s.line('choir', 33, 'F4:2.5 D4:.5 Bb3:.5 C4:.5', [.57, .66, .49, .59, .54], art='solo')
    s.line('choir', 32, 'Ab2:4 Bb2:4 C3:4 r:4', [.38, .57, .66, .71, .62])
    s.line('choir', 32, 'Eb3:4', [.38, .46, .47])
    s.line('violins', 32, rise, [.48, .57, .53, .66, .53, .61, .70, .73, .71, .59, .43])
    s.line('horns', 32, 'C4:4 | D4:3 F4:1 | G4:4 | A4:2 G4:2', [.52, .63, .72, .77, .80, .67])
    s.line('cellos', 32, 'Ab2:1.5^ Eb3:.5 C3:2 | Bb2:1.5 F3:.5 D3:2 | C3:3 G2:1 | F2:2 C3:2',
           [.49, .58, .48, .53, .46])

    s.line('choir', 36, 'Ab5:3 G5:1 | Eb5:2 G5:1 F5:1 | Eb5:2 C5:1 G4:1 | Bb4:2 D5:1 F5:1 | G5:3 r:1',
           [.61, .74, .62, .57, .65, .78, .32])
    s.line('choir', 36, 'F4:2 G4:1 Ab4:1 | G4:4 | C4:2 Eb4:2 | D4:2 F4:2 | G4:4', [.66, .74, .61, .71, .80, .37])
    s.line('violins', 36, 'Ab5:2 G5:1 F5:1 | G5:3 F5:1 | Eb5:2 C5:1 G4:1 | Bb4:1 C5:1 D5:1 F5:1 | G5:5 r:3',
           [.56, .72, .62, .48, .54, .74, .52, .17])
    s.line('horns', 36, 'C4:4 | Bb3:2 Eb4:2 | C4:1.75 D4:.25 G4:2 | F4:1.5 D4:.5 Bb3:1 F4:1 | G4:3 r:1',
           [.61, .69, .62, .74, .80, .45])
    s.figure('cellos', 36, 4, 'b> . 0 2 . 0 3 . | b> . . 2 . . 0 .', lo='C2', dyn=[.49, .63, .54, .66])

    # The two hands keep different time beneath the choir. The darker
    # guitar doubles the bass on the offbeat, the high course answers.
    s.hit('guitar', 32, 'r:.5 Eb3:.5 Ab3 Eb4:1 C4:.5 G3:1 | Bb2:.5 F3 Bb3 D4 F4 D4 C4 F3', .62)
    s.hit('guitar', 34, 'C3:.5 G3 Eb4 G3 C4 Eb4 G4:1 | F3:.5 C4 A4 G4:1 C4:.5 F4:1', .65)
    s.hit('nylon', 36, 'F3:.5 C4 Ab4 G4:1 C4:.5 F4:1 | G2:.5 Eb3 G3 Bb3 C4 Eb4 Bb3 G3', .66)
    s.hit('nylon', 38, 'Ab2:.5 Eb3 C4 G4:1 C4:.5 G3:1 | Bb2:.5 F3 C4 D4 F4:1 D4:1', .69)
    s.line('violas', 36, 'C4:3 F4:1 | Eb4:2 Bb3:1 G3:1 | Ab3:3 C4:1 | D4:2 F4:1 D4:1 | C4:3 r:1',
           [.42, .53, .48, .56, .67, .30])

    s.beat('flam', 32, 1, '9... .... .... ....', dyn=.94)
    s.beat('war', 32, 4, '.... .... 8... .... | 9... .... 7... ...4 | 9... ..6. .... 8... | 9... .... 8... ..5.',
           dyn=[.93, .88, .96, .94])
    s.beat('wood', 32, 8, '..4. 8... ..4. 8.5. | .... 8.3. ..4. 7..3', dyn=[.81, .94, .98, .91])
    s.beat('rattle', 32, 8, '6.4. 7.34 7.5. 8.45 | 6.4. 8.5. 6.44 8.5.', dyn=[.74, .85, .93, .77, .94])
    s.beat('war', 36, 4, '9... .... 8... ..4. | 8... ..4. 9... ..56 | 9... ..7. .... 8... | 9... ..5. 7..4 ..67',
           dyn=[.96, .80, .95, .91])
    s.swell('swelllong', 36, dyn=.43, seconds=3.7)
    s.roll('G2', 39, 2.5, [.22, .57], at=1.5)
    s.beat('war', 40, 1, '9... .... .... ....', dyn=.97, rate=.82)

    # The high voice dissolves into one singer. The bird takes the last
    # two steps back down to C and the opening call can begin again.
    s.line('sub', 40, 'C1:4 F1:4 C1:16', [.71, .55, .61, .51, .41, .13])
    s.line('basses', 40, 'C2:4 F2:3 r:1 | C2:7 r:1 | C2:8', [.43, .35, .28, .36, .22, .28, .09])
    s.line('cellos', 40, 'G2:4 | C3:3 Ab2:1 | G2:7 r:1', [.46, .32, .30, .25, .13])
    s.line('choir', 41, 'G4:2 F4:2 | C4:3 r:1', [.57, .44, .32, .23, .13], art='solo')
    s.line('choir', 41, 'Ab3:3 r:1 | G3:3 r:1', [.52, .39, .23, .12], art='hum')
    s.hit('nylon', 41, 'r:1 C4:.5 D4 Ab4:1 F4:.5 D4:.5', .52)
    s.hit('nylon', 42, 'C3:.75 G3:.25 D4:.5 Eb4:1 C4:.5 G3:1 | F3:.5 C4 G4 A4:1 G4:.5 F4:1', .47)
    s.hit('nylon', 44, 'C3:.5 G3 D4:1 G3:2 | C4:4', .43)
    s.line('recorder', 42, 'r:2 G5:1.25 Eb5:.25 r:.5 | F5:1.5 G5:.5 C5:1 r:1', [.17, .32, .29, .13])
    s.line('solo', 44, 'r:1 C3:1 D3:1 G3:1 | C3:4', [.22, .39, .43, .25, .11])


def emberwood():
    # Six eighths per bar. The Hart's two footfalls come closer together
    # than the two beats of the bar, leaving a long space after them.
    s = Piece('Cinders in the Crown', bpm=146, beats=6, bars=60, loop=False, tonic='D1',
              hall=5.2, wet=1.5, tail=4.2, level=-16.95, seed=502)
    s.trim.update(solo=-1.2, horn=.3, horns=-1.6, basses=-1.4, cellos=-1, sub=.7, guitar=-.55, choir=.1)
    s.trim.update({'@wood': 3.45, '@rattle': 3.25})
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
    s.line('sub', 0, 'D1:24 D1:24', [.29, .58, .45, .66, .60])
    s.line('basses', 0, 'D2:11 r:1 | D2:12 D2:12 D2:9 r:3', [.25, .39, .30, .41, .36, .48, .35])
    s.line('cellos', 0, 'A2:10 r:2 | F2:6 A2:5 r:1', [.19, .33, .22, .31, .19])
    s.hit('guitar', 0, 'r:3 A3:1 D4:1 A4:1 | E4:2 A3:1 F3:1 D3:2', .48)
    s.line('choir', 0, 'r:1 A2:10 r:1 | D3:8 r:4', [.14, .39, .28, .43, .18], art='hum')
    s.hit('guitar', 2, 'Bb2:1 F3 D4 A4:2 F4:1 | D3:1 A3 D4 F4:1.5 A3:.5 r:1', .50)
    s.line('solo', 1, 'r:4 A3:2 | Bb3:1 A3:2 F3:2.5 E3:.5 | D3:3_ r:1 A3:2',
           [.31, .54, .50, .41, .54])
    # The open A sounds for two full bars before the fire catches.
    # The cello crosses it, then lets a high desk take the melody.
    s.line('solo', 4, 'F3:4 E3:1 D3:1 | G3:3 E3:2 C3:1 | D3:1.5 F3:.5 A3:2 Bb3:2 | A3:4 r:2',
           [.42, .59, .49, .61, .32])
    s.line('violins2', 3, 'A4:12 | G4:4 E4:2 | F4:6 | E4:3 D4:2 r:1',
           [.11, .29, .55, .66, .48, .54, .29])
    s.line('violins', 8, 'D5:4 A4:2 | A4:3 F4:2 D4:1 | Eb4:1.5 F4:.5 G4:2 Bb4:2 | A4:2 F4:1 D4:1 r:2',
           [.52, .66, .51, .53, .70, .27])
    s.line('violin', 9, 'r:3 F4:2 D4:1 | Eb4:1.5 F4:.5 G4:2 Bb4:2 | A4:1.5 F4:.5 D4:2 r:2',
           [.18, .43, .55, .37, .14])
    s.line('choir', 8, 'Bb3:4 A3:1 G3:1 | A3:4 F3:2 | G3:3 Bb3:3 | A3:2 F3:1 D3:1 r:2',
           [.27, .46, .38, .57, .45, .15])
    s.hit('guitar', 4, 'D3:1 A3 E4 F4:1.5 E4:.5 A3:1 | C3:1 G3 D4 E4:2 G3:1', .55)
    s.hit('guitar', 6, 'Bb2:1 F3 D4 A4:1.5 F4:.5 D4:1 | A2:1 E3 A3 D4:2 E4:1', .57)
    s.hit('guitar', 8, 'G2:1 D3 Bb3 A4:1.5 G4:.5 D4:1 | F2:1 D3 A3 F4:2 D4:1', .55)
    s.hit('guitar', 10, 'Eb3:1 Bb3 G4 D5:1.5 Bb4:.5 G4:1 | D3:1 A3 D4 F4:2 r:1', .51)
    s.line('violas', 6, 'F3:6 E3:4 r:2', [.14, .41, .18], art='trem')
    s.line('choir', 5, 'r:3 D3:9 A2:5 r:1', [.22, .47, .38, .15], art='hum')
    s.figure('cellos', 4, 4, 'b> 2 . b . . | b> . 2 b . 0', step=1, lo='C2', dyn=[.36, .43, .46, .39])
    s.bass('sub', 8, 4, [.54, .60, .55], lo='D1')
    s.bass('basses', 8, 4, [.40, .47, .37], lo='F1')
    s.line('cellos', 8, 'G2:3 D3:3 | A2:4 F2:2 | Bb2:3 Eb3:3 | D3:4 r:2', [.39, .44, .42, .46, .32])
    s.line('horn', 9, 'r:3 A4:3 | Bb4:2 G4:1 Eb4:3 | F4:2 E4:1 D4:2 r:1',
           [.24, .46, .50, .44, .26])
    s.beat('taiko', 0, 4, '8.5... ...... | ...... ......', step=.5, dyn=[.62, .53], rate=.83)
    s.beat('war', 4, 7, '9.5... ...... | 7..... ..4...', step=.5, dyn=[.71, .60, .82, .68], rate=.92)
    s.beat('wood', 6, 5, '...... 6...4. | ....5. 7..4..', step=.5, dyn=[.56, .75, .63])
    s.swell('drumrise', 11, at=4, dyn=.39, seconds=1.85)


def _red_hart(s):
    # The old Emberwood bells' E G F A Bb D A F, now a distant hunting horn.
    # Falling strings answer in two beats. The lower bows divide the bar in three.
    s.bass('sub', 12, 8, [.64, .69, .61, .75, .67], lo='D1')
    s.bass('basses', 12, 8, [.39, .48, .39, .51, .43], lo='F1')
    s.line('horn', 12, 'E3:4 D3:1 E3:1 | G3:3 Bb3:1 D4:2 | F4:4 A3:1 D4:1 | A3:4 r:2',
           [.49, .66, .72, .63, .43])
    s.line('horns', 16, 'Bb3:3 A3:1 F3:2 | D4:3 Bb3:2 G3:1 | A3:3 G3:2 C3:1 | F3:4 E3:1 D3:1',
           [.54, .67, .64, .56, .47])
    s.line('violins2', 12, 'r:3 G4:3 | Bb4:2 G4:1 F4:3 | A4:4 F4:2 | E4:5 r:1', [.17, .38, .43, .37, .21])
    s.line('violins', 15, 'r:3 E5:3 | F5:2 D5:1 A4:3 | Bb4:2 A4:1 G4:2 D5:1 | '
           'C5:3 G4:2 A4:1 | F4:4 r:2', [.19, .46, .41, .52, .45, .24])
    s.line('violas', 14, 'D4:6 C4:6 | D4:6 Bb3:6 | C4:3 A3:3 | D4:5 r:1', [.24, .37, .42, .39, .26])
    s.figure('cellos', 12, 8, 'b> . 0 . 2 . | b . 2 . 0 2', step=1, lo='C2', dyn=[.42, .49, .45, .54, .45])
    s.hit('guitar', 12, 'C3:1 G3 D4 E4:1.5 D4:.5 G3:1 | G2:1 D3 Bb3 F4:2 G4:1', .56)
    # Gently at the third, and then, suddenly, a full-throated answer.
    s.line('choir', 14, 'F4:6 E4:5 r:1', [.23, .47, .22], art='hum')
    s.line('choir', 16, 'F5:2 D5:1 A4:3 | Bb4:2 A4:1 G4:2 D5:1 | C5:3 G4:2 A4:1 | F4:4 r:2',
           [.43, .67, .57, .71, .62, .32], shape=.032)
    s.line('choir', 16, 'Bb2:4 F3:2 | G3:5 r:1 | A3:3 G3:2 F3:1 | A3:3 F3:2 r:1', [.34, .53, .64, .46, .22])
    s.beat('flam', 12, 1, '9..... ......', step=.5, dyn=.85, rate=.91)
    s.beat('war', 12, 2, '..6... ..6... | 8..... ....5.', step=.5, dyn=.78, rate=.92)
    s.beat('war', 14, 6, '9.6... ..6... | 8...5. ....4.', step=.5, dyn=[.81, .72, .87, .79], rate=.92)
    s.beat('wood', 12, 8, '...5.3 7...4. | ...4.3 7.4...', step=.5, dyn=[.66, .81, .88, .73])
    s.beat('rattle', 13, 7, '6.4.54 7.4.5. | 6.4.54 7.3.54', step=.5, dyn=[.59, .81, .76])
    s.beat('tomlow', 14, 6, '....6. ...... | ....6. ..7...', step=.5, dyn=[.58, .73, .63])
    s.swell('swellshort', 16, dyn=.49, seconds=1.8)

    # Down a bank of leaves. The bass falls one step every bar until
    # E flat turns it back to D, and the heartbeat is cut short.
    s.bass('sub', 20, 8, [.71, .72, .66, .69, .40], lo='D1')
    s.bass('basses', 20, 8, [.51, .54, .44, .49, .29], lo='D1')
    s.line('cellos', 20, 'Bb2:2^ F3:2 D3:2 | A2:2^ F3:2 C3:2 | G2:2^ D3:2 Bb2:2 | F2:2^ D3:2 A2:2',
           [.43, .55, .48, .42], legato=False)
    s.line('cellos', 24, 'Eb2:3 Bb2:3 | D2:3 Bb2:3 | A2:6 | E2:4 r:2', [.37, .47, .42, .26])
    s.line('violins', 20, 'Bb4:2 A4:1 F4:2 D4:1 | C5:2 A4:1 F4:2 C4:1 | '
           'D5:2 Bb4:1 A4:2 G4:1 | F5:2 E5:1 D5:3', [.54, .65, .53, .71, .55])
    s.line('violins2', 20, 'D4:4 F4:2 | C4:6 | Bb3:4 D4:2 | A3:6', [.29, .41, .35])
    s.line('solo', 21, 'r:3 C3:1 F3:2 | G3:3 D3:3 | A3:3 F3:2 D3:1 | '
           'Eb3:2 G3:1 Bb3:3 | D4:2 C4:1 Bb3:2 F3:1 | E3:2 D3:1 A2:3 | C#3:3 r:3',
           [.33, .55, .49, .56, .66, .55, .51, .29])
    s.line('horns', 23, 'r:3 A3:3 | G3:1 Bb3:2 D4:3 | F4:3 D4:3 | E4:3 D4:3 | C#4:4 r:2',
           [.31, .56, .62, .53, .44, .28])
    s.line('choir', 20, 'Bb4:2 A4:1 F4:2 D4:1 | C5:2 A4:1 F4:2 C4:1 | D5:2 Bb4:1 A4:2 G4:1 | F5:2 E5:1 D5:3',
           [.56, .68, .62, .74, .58])
    s.line('choir', 24, 'G4:3 Bb4:3 | F4:3 D4:3 | A4:4 E4:2 | G4:3 r:3', [.53, .74, .66, .57, .25], art='solo')
    s.line('choir', 24, 'Eb3:6 D3:6 | A2:6 E3:3 r:3', [.36, .65, .47, .31, .17])
    s.line('violas', 24, 'Eb4:6 D4:6 | A3:6 A3:3 r:3', [.31, .46, .39, .20], art='trem')
    s.beat('war', 20, 6, '9.6... ..7... | 8...6. ...5..', step=.5, dyn=[.90, .77, .86, .59], rate=.89)
    s.beat('wood', 20, 4, '....6. 8...5. | ..5... 8...4.', step=.5, dyn=[.73, .85, .72])
    s.beat('rattle', 20, 4, '7.4.5. 7.4.54', step=.5, dyn=[.82, .87, .63])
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
    s.line('choir', 32, 'Bb3:6 A3:6 | G3:6 E3:5 r:1', [.18, .32, .44, .29], art='hum')
    s.line('choir', 32, 'r:3 D4:3 | F4:3 A4:2 D5:1 | Bb4:2 G4:1 Eb4:3 | E4:3 r:3',
           [.16, .38, .55, .52, .38, .16], art='solo')
    s.hit('nylon', 32, 'G2:1 D3 Bb3 F4:1.5 D4:.5 Bb3:1 | F2:1 D3 A3 D4:2 r:1', .48)
    s.hit('nylon', 34, 'Eb3:1 G3 Bb3 D4:2 G4:1 | A2:1 E3 A3 D4:2 r:1', .51)
    s.line('horn', 34, 'r:2 Bb3:1 D4:3 | A3:3 E4:2 r:1', [.16, .36, .43, .26])
    s.beat('wood', 35, 1, '...... 7.5...', step=.5, dyn=.65, rate=.88)
    s.swell('drumrise', 36, dyn=.44, seconds=2.5)


def _burning_oak(s):
    # The heartbeat returns a half bar early. The falling figure no
    # longer reaches the ground until the fourth bar.
    s.line('sub', 36, 'D1:24', [.61, .68, .73, .63])
    s.line('basses', 36, 'D2:12 D2:10 r:2', [.42, .49, .45, .53, .39])
    s.line('solo', 36, 'A3:3 F4:2 E4:1 | D4:2 C4:1 G3:3 | Bb3:1 A3:2 F3:2.5 E3:.5 | D3:3 A2:2 r:1',
           [.55, .69, .64, .58, .66, .48, .32])
    s.hit('guitar', 36, 'D3:1 A3 E4 F4:1.5 E4:.5 A3:1 | C3:1 G3 D4 E4:2 G3:1', .63)
    s.hit('guitar', 38, 'Bb2:1 F3 D4 A4:1.5 F4:.5 D4:1 | A2:1 E3 A3 D4:1.5 E4:.5 A4:1', .65)
    s.figure('cellos', 36, 4, 'b> 2 . b . 0 | b> . 2 b 0 .', step=1, lo='C2', dyn=[.43, .53, .49])
    s.line('violins2', 36, 'r:3 D5:3 | C5:3 G4:3 | A4:3 F4:2 r:1 | E4:5 r:1', [.21, .39, .43, .47, .34])
    s.line('violas', 36, 'F3:6 | G3:3 E3:3 | F3:3 D3:3 | E3:5 r:1', [.24, .34, .43, .36])
    s.line('choir', 36, 'A3:3 D4:3 | G3:5 r:1 | F3:3 D3:3 | A3:3 E3:2 r:1', [.35, .57, .43, .61, .41], art='hum')

    s.bass('sub', 40, 3, [.65, .76, .66], lo='D1')
    s.line('sub', 43, 'D1:4 r:2', [.68, .59, .25])
    s.bass('basses', 40, 3, [.47, .57, .44], lo='F1')
    s.line('horns', 39, 'r:3 A3:1 D4:2 | Bb3:2 D4:1 G4:3 | A4:3 F4:2 D4:1 | Bb4:2 G4:1 Eb4:3 | '
           'F4:2 E4:1 D4:2 r:1', [.32, .62, .72, .65, .73, .56, .42])
    s.line('solo', 40, 'r:3 D3:1 G3:2 | A3:2 F3:1 D3:3 | Eb3:3 G3:2 Bb3:1 | A3:2 F3:1 D3:2 r:1',
           [.32, .57, .52, .61, .54, .32])
    s.line('cellos', 40, 'G2:3^ D3:3 | A2:4 F2:2 | Bb2:3^ Eb3:3 | D3:4 r:2',
           [.45, .52, .49, .57, .40])
    s.line('violas', 40, 'Bb3:3 G3:3 | A3:6 | Bb3:3 G3:3 | A3:6', [.31, .43, .49, .47], art='trem')
    s.line('violins', 40, 'D5:4 A4:2 | F5:3 D5:3 | Eb5:3 Bb4:3 | D5:4 r:2', [.31, .52, .46, .61, .33])
    s.line('choir', 40, 'G3:3 D4:3 | A3:2 D4:2 F4:2 | G4:3 Bb4:3 | A4:4 r:2', [.41, .63, .58, .78, .56, .24])
    s.line('choir', 41, 'D3:3 F3:3 | Eb3:6 | D3:4 r:2', [.31, .61, .69, .41, .19])
    s.hit('harp', 43, 'r:1 A3:.5 D4 F4 A4 D5 E5 r:2', .55)
    s.beat('war', 36, 6, '9.5... ..6... | 8...6. ...5..', step=.5, dyn=[.81, .75, .83, .89], rate=.88)
    s.beat('war', 42, 2, '9.6... ..7.5. | 9..... ......', step=.5, dyn=[.92, .77])
    s.beat('wood', 36, 7, '...... 7...5. | ....5. 7..4..', step=.5, dyn=[.73, .83, .78, .90])
    s.beat('rattle', 36, 7, '5.3.54 7.4.5. | 5.4.54 7.4.54', step=.5, dyn=[.57, .77, .69, .88])
    # The stag breaks cover. Two pairs of hooves gather speed beneath
    # the last bright notes of the harp. Leave a breath before the leap.
    s.roll('D3', 43, 2.5, [.24, .59], at=1)
    s.beat('wood', 43, 1, '............ ....7.5..86.', step=.25, dyn=[.81, .98], rate=.78)
    s.beat('tomlow', 43, 1, '...... ..6...', step=.5, dyn=.78, rate=.89)

    # The old bell line up an octave. Each answer in the high strings
    # starts higher, while the voices open from one note to three.
    s.bass('sub', 44, 8, [.74, .81, .71, .84, .71], lo='D1')
    s.bass('basses', 44, 8, [.54, .58, .53, .62, .51], lo='F1')
    s.line('horns', 44, 'E4:3 D4:1 E4:2 | G4:3 Bb3:2 D4:1 | F4:3 D4:1 A3:2 | A4:4 r:2',
           [.60, .74, .64, .73, .54])
    s.line('horns', 48, 'Bb4:3 A4:1 F4:2 | D5:2 Bb4:1 G4:3 | A4:3 G4:1 C4:2 | F4:3 E4:1 D4:2',
           [.71, .78, .81, .71, .76, .63, .49])
    s.line('violins', 44, 'G5:3 E5:2 D5:1 | F5:3 D5:2 Bb4:1 | A4:2 D5:1 F5:3 | G5:3 E5:2 C5:1',
           [.51, .62, .56, .66, .63])
    s.line('violins', 48, 'F5:3 D5:3 | G5:3 D5:3 | A5:3 G5:2 F5:1 | D5:4 A4:2',
           [.64, .72, .61, .77, .67, .55])
    s.line('violins2', 44, 'C5:6 | Bb4:4 G4:2 | A4:4 F4:2 | E4:6 | F4:6 | Bb4:3 G4:3 | C5:6 | A4:4 F4:2',
           [.34, .48, .43, .52, .56, .40])
    s.line('violas', 44, 'G3:3 D4:3 | F4:3 D4:3 | A3:3 D4:3 | C4:3 G3:3 | '
           'D4:3 Bb3:3 | G3:3 D4:3 | C4:3 F4:3 | D4:6', [.38, .49, .44, .53, .57, .45])
    # The answering voice begins on a repeated E, grows into the
    # old antler call and inverts the falling third over the last A.
    antlers = ('E5:2 E5:1 D5:1 E5:2 | F5:3 D5:2 Bb4:1 | A4:2 D5:1 F5:3 | G5:3 E5:2 C5:1 | '
               'D5:3 F5:2 D5:1 | Bb4:1 D5:2 G5:3 | A5:3 G5:2 F5:1 | D5:4 A4:2')
    s.line('choir', 44, antlers, [.56, .65, .59, .67, .58, .73, .75, .61, .45], shape=.023)
    s.line('choir', 44, antlers, [.68, .77, .69, .79, .72, .85, .81, .69, .47], up=-12, shape=.026)
    s.line('choir', 44, 'E3:6 G3:4 r:2 | F3:6 E3:4 r:2 | Bb2:6 G2:6 | F3:3 A3:3 | D3:5 r:1',
           [.41, .59, .51, .66, .75, .41])
    s.line('choir', 48, 'r:3 F4:2 D4:1 | Bb3:1 D4:2 G4:3 | A4:3 G4:2 F4:1 | D4:5 r:1',
           [.31, .44, .57, .60, .44, .23], art='solo')
    s.figure('cellos', 44, 6, 'b> . 0 . 2 . | b> . 2 . 0 2', step=1, lo='C2', dyn=[.49, .58, .53, .61])
    s.line('cellos', 50, 'A2:2^ C3:2 F3:2 | D3:3^ A2:3', [.54, .62, .53, .42])
    s.beat('taikohi', 44, 1, '9.....', step=1, dyn=.78, rate=.82)
    s.beat('war', 44, 4, '9.6... ..7... | 8.5... 7...5. | 9.6... ..7... | 8.6... 7...5.',
           step=.5, dyn=[.85, .91, .83, .96], rate=.88)
    s.beat('war', 48, 4, '9..... 8.5... | 9.6... 8.5.6. | 9.6... ..8... | 9..... ..7.5.',
           step=.5, dyn=[.98, .87, .98, .85], rate=.94)
    s.beat('wood', 44, 8, '...4.. 8...5. | ....7. .4.56.', step=.5, dyn=[.78, .87, .94, .83])
    s.beat('rattle', 44, 8, '7.4.65 8.4.54 | 7.5.4. 8.5.65', step=.5, dyn=[.80, .89, .83, .96, .78])
    s.beat('tomlow', 44, 7, '....6. ...... | ....6. ..7...', step=.5, dyn=[.63, .74, .80, .71])
    s.hit('guitar', 44, 'E3:1 G3 C4 D4:2 E4:1 | G2:1 D3 Bb3 F4:2 D4:1', .78)
    s.hit('guitar', 46, 'F2:1 D3 A3 F4:2 D4:1 | A2:1 E3 G3 C4:1.5 A3:.5 E3:1', .81)
    s.hit('guitar', 48, 'Bb2:1 F3 D4 A4:1.5 F4:.5 D4:1 | G2:1 D3 Bb3 A4:1.5 G4:.5 D4:1', .83)
    s.hit('guitar', 50, 'A2:1 C3 F3 A3 G4 F4 | D3:1 A3 D4 F4:1.5 D4:.5 A3:1', .79)
    # The lute answers the pair of hoofbeats on its two highest courses.
    s.hit('nylon', 46, 'r:3 A4:1 F4 D4 | C5:1.5 E4:.5 A3:1 r:3', .81)
    s.hit('nylon', 48, 'r:3 D5:1 A4 F4 | D5:1.5 Bb4:.5 G4:1 D4:1 r:2', .83)
    s.swell('swelllong', 50, dyn=.55, seconds=4.4)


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
    s.beat('war', 52, 4, '9.6... ...... | ...... ......', step=.5, dyn=[.89, .63, .43], rate=.86)
    s.hit('guitar', 54, 'A2:1 E3 A3 D4:1.5 E4:.5 A3:1 | A2:1 E3 G3 C#4:2 r:1', .48)
    s.hit('guitar', 56, 'D3:1 A3 E4 F4:1.5 E4:.5 A3:1 | Bb2:1 F3 D4 A4:2 F4:1', .50)
    s.hit('guitar', 58, 'D3:1 A3 D4 F4:1.5 E4:.5 D4:1 | A3:1 D4:5', .42)
    s.line('sub', 56, 'D1:24', [.50, .48, .37, .14])
    s.line('basses', 56, 'D2:11 r:1 | D2:12', [.26, .35, .21, .25, .09])
    s.line('cellos', 56, 'A2:6 F2:6 A2:9 r:3', [.22, .34, .21, .13])
    s.line('solo', 56, 'r:3 A3:3 | Bb3:1 A3:2 F3:2.5 E3:.5 | D3:4 A2:2 | D3:6',
           [.27, .48, .54, .44, .32, .23, .10])
