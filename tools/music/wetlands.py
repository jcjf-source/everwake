"""Two country songs. A bell under black water, a flame under the caps."""
from score import Piece


def drownmoor():
    """B flat minor. Two long strokes of the oar per bar, with a moment of still water halfway."""
    s = Piece('Bells Below Water', bpm=136, beats=6, bars=56, loop=False, tail=4.2,
              tonic='Bb1', level=-16.9, hall=6.3, wet=-.6, seed=503)
    s.tempo = [(0, .94), (7, 1), (14, .98), (20, 1.035), (22, 1), (24, .87), (26, .92),
               (32, 1), (41, 1.045), (45, 1.02), (48, .94), (51, .98), (54, .91), (56, .80)]
    s.trim.update(oboe=.3, bells=4., bowed=2.2, nylon=-1.8, solo=-.4, choir=-.55, horns=-2.1,
                  violins=-.9, cellos=-1.4, basses=-1.)
    s.trim.update({'@wood': 1.75, '@rattle': 1.2})
    s.chords(0, 'Bbsus2 Bbmadd9 Ab/Bb Bbm | Gbmaj7 Db6/F Ebadd9 Ebm6')
    s.chords(8, 'Bbmadd9 Fm/Ab Gbmaj7 Db/F | Ebadd9 Ebm7/Gb F7sus4 Fm7')
    s.chords(16, 'Abadd9 Fm Gbmaj7 Db/F | Ebadd9 Ebm7/Gb F7sus4 Bbm')
    s.chords(24, 'Bbsus2 Bbm/F Gbmaj7 Fsus4 | Ebm7 Db/F Gbmaj7 Abadd9')
    s.chords(32, 'Bbm/Ab Gbmaj7 Ebsus2 F7sus4 | Bbmadd9 Abadd9 Gbmaj7 Db/F')
    s.chords(40, 'Ebm7 Db Cm7b5 F7sus4 | Gbmaj7 Abadd9 Bbm Ebadd9:3 Ebm:3')
    s.chords(48, 'Bbsus2 Bbmadd9 Ab/Bb Bbm | Gbmaj7 Ebm7/Gb F7sus4/Bb Bb5')

    # The bell is heard first as a strike, then as one high partial travelling
    # across the water. Its answering pitch takes the place of the oar.
    s.hit('bells', 0, 'r:1.5 F4:4.5', .41)
    s.line('bowed', 0, 'r:3 F5:9', [.09, .38, .14])
    s.line('sub', 0, 'Bb0:24', [.13, .37, .25, .46])
    s.line('cellos', 0, 'F2:10 r:2 | Eb2:6 Bb2:4 r:2', [.13, .25, .14, .30, .11])
    s.hit('nylon', 0, 'r:3 Bb2:1 F3:.75 C4:1.25 | r:2 F3:1 C4:1 F4:2', .44)
    s.hit('nylon', 2, 'r:1.5 Eb3:.5 Ab3:1 C4:2 r:1 | Bb2:1 F3 Bb3 Db4:2 r:1', .43)

    # The wanderer's call. At the far bank the reed finishes what the bow began.
    call = 'r:2 Bb2:1.5 C3:.5 F3:4 Db3:2 C3:.5 Bb2:1 r:.5'
    s.line('solo', 0, call, [.13, .43, .57, .47, .19])
    s.line('oboe', 2, 'r:2 Ab4:3 Eb4:1 | F4:4 Db4:2', [.18, .41, .48, .23])
    s.line('basses', 3, 'r:3 Bb1:3', [.18, .43])
    _ferry(s)
    _still_water(s)
    _drowned_bells(s)
    _far_bank(s, call)
    return s


def _ferry(s):
    # A slow pair of strokes against six small plucks. The first sign of
    # the changing mode is G natural bending back to G flat on the cello.
    s.bass('sub', 4, 11, [.49, .43, .59, .49, .63, .49, .66, .52], lo='Bb0')
    s.bass('basses', 4, 11, [.37, .26, .48, .36, .51, .36], lo='F1')
    s.line('solo', 4, 'r:1 Bb2:1 Db3 F3:2.5 Gb3:.5 | Ab3:3 F3:1 Db3:2 | '
           'G3:3 F3:2 Eb3:1 | Gb3:2 F3:.5 Eb3:1.5 Bb2:2', [.36, .62, .45, .59, .27])
    s.hit('nylon', 4, 'Gb2:1 Db3 Bb3 F4:2 Db4:1 | F2:1 Db3 Ab3 Db4 F4:2', .56)
    s.hit('nylon', 6, "Eb3:1 G3:1' Bb3 F4:2 Bb3:1 | Eb3:1 Gb3 Bb3 r:3", .52)
    s.hit('bells', 5, 'r:4 Bb4:2', .42)
    s.line('choir', 4, 'r:3 F4:7 r:2 | Bb4:5 r:1 | Gb4:2 r:4', [.09, .32, .43, .27, .12], art='solo')
    s.beat('war', 4, 4, '9.. ... | ... 5.. | 8.. ... | ... ...', 1, [.45, .59, .47], .83)
    s.beat('wood', 5, 3, '..4 ... | ... .5. | ..5 ..3', 1, [.43, .64], .82)

    # Descending footsteps, an oboe high above them and an answer on the horn.
    s.line('oboe', 7, 'r:3 Bb3:2 C4:1 | F4:4 Db4:1 C4:1 | '
           'Ab4:2 G4:.5 F4:2.5 C4:1 | Db4:2 Eb4:.5 F4:3.5 | Ab4:3 Db5:2 r:1',
           [.22, .55, .41, .57, .31])
    s.line('violins', 8, 'F4:10 r:2 | Bb4:6 Ab4:3 F4:3', [.18, .42, .28, .47, .32])
    s.line('cellos', 8, 'Bb2:3 Db3:2 F3:1 | C3:4 Ab2:2 | Bb2:4 Db3:1 F3:1 | Db3:4 r:2',
           [.43, .55, .34, .51, .24])
    s.line('horn', 11, 'r:3 Db4:3 | Eb4:2 F4:1 G4:3 | Gb4:3 Eb4:3 | F4:5 r:1',
           [.24, .49, .66, .51, .29])
    s.line('choir', 11, 'r:3 Ab4:3 | Bb4:4 G4:2 | Gb4:3 Bb4:3 | C5:3 Bb4:1 F4:2 | Ab4:3 r:3',
           [.13, .44, .57, .43, .61, .37, .17], shape=.03)
    s.line('violas', 12, 'G3:6 Gb3:6 | Bb3:3 C4:3', [.18, .43, .32, .24], art='trem')
    s.hit('nylon', 8, "Bb2:1 F3 C4' Db4:1.5 F4:.5 C4:1 | Ab2:1 C3 F3 Ab3 C4:2", .58)
    s.hit('nylon', 10, 'Gb2:1 Db3 Gb3 Bb3 F4 Db4 | F2:1 Db3 F3 Ab3:2 Db4:1', .53)
    s.hit('nylon', 12, 'Eb3:1 Bb3 F4 G4:1.5 F4:.5 Bb3:1 | Gb2:1 Bb2 Eb3 Gb3:2 Bb3:1', .61)
    s.hit('nylon', 14, 'F2:1 C3 Eb3 Bb3 C4:1.5 Bb3:.5 | F2:1 C3 Eb3 r:3', .52)
    s.line('sub', 15, 'F1:3 r:3', [.50, .28, .12])
    s.hit('bells', 15, 'r:2 C4:4', .45)
    s.beat('war', 8, 7, '9.. 6.. | 8.. ... | 9.. .5. | 7.. ..4', 1, [.66, .61, .78, .53], .87)
    s.beat('wood', 8, 7, '....3. ...54. | ..4... 7...4.', .5, [.62, .74, .68])
    s.beat('rattle', 10, 5, '..45.3 6.4.5. | 5...4. 6..4.3', .5, [.45, .71, .57], .91)

    # The oars leave the water. One line passes from the horns to the women,
    # still rising as the lower voices sink. Leave the last downbeat to the drone.
    s.swell('swellshort', 16, dyn=.49, seconds=1.31)
    s.beat('flam', 16, 1, '9.. ...', 1, .87, .87)
    s.beat('war', 16, 7, '... 6.. | 8.. .54 | 9.. 7.. | 8.. .5. | 9.. 7.. | 8.. ... | 7.. ...',
           1, [.76, .83, .89, .64], .89)
    s.beat('wood', 16, 6, '..3.7. ..4.8. | ....6. ..5.74', .5, [.72, .82, .88, .65])
    s.beat('rattle', 16, 6, '7.4.5. 7.34.5 | 6.4.53 8.4.6.', .5, [.68, .79, .86, .63])
    s.bass('sub', 16, 7, [.70, .63, .71, .60, .75, .54, .27], lo='C1')
    s.bass('basses', 16, 7, [.53, .41, .52, .61, .50, .21], lo='F1')
    s.line('cellos', 16, 'Ab2:3^ Eb3:2 C3:1 | F2:3 C3:1 Ab2:2 | Gb2:3 Db3:2 Bb2:1 | F2:3 Ab2:1 Db3:2 | '
           'Eb2:3^ Bb2:2 G2:1 | Gb2:4 Bb2:2 | F2:4 r:2', [.44, .52, .41, .52, .63, .43, .17])
    s.line('horns', 16, 'C4:2 Eb4:1 Bb4:3 | Ab4:2 F4:1 C4:2 r:1 | '
           'Db4:2 F4:1 Bb4:3 | Ab4:3 F4:3 | G4:3 Bb4:3 | Gb4:3 Eb4:2 Db4:1 | C4:4 r:2',
           [.42, .66, .54, .70, .57, .69, .53, .25])
    s.line('choir', 16, 'Ab3:4 r:2 | C4:4 r:2 | Db4:6 F4:6',
           [.27, .46, .43, .54, .40], art='hum')
    s.line('violins', 16, 'Eb5:6 C5:4 Ab4:2 | Bb4:3 Db5:3 | Ab5:3 F5:3', [.26, .46, .37, .58, .45])
    answer = 'r:3 F5:3 | G5:4 F5:1 Eb5:1 | Gb5:4 Eb5:2 | C5:4 Bb4:2 | Db5:2 r:4'
    s.line('choir', 19, answer, [.33, .62, .74, .61, .65, .49, .23, .09], shape=.025)
    s.line('violins', 20, 'G5:4 F5:1 Eb5:1 | Gb5:4 Eb5:2 | C5:4 Bb4:2 | Db5:2 r:4',
           [.51, .63, .53, .43, .24, .10])
    s.line('choir', 20, 'G4:4 F4:1 Eb4:1 | Gb4:4 Eb4:2 | C4:4 r:2',
           [.49, .65, .62, .50, .26], shape=.03)
    s.hit('harp', 19, 'r:4 F4:.5 Ab4 Db5 F5 | G5:3 F5:2 Eb5:1 | Bb4:3 Gb4:3', .49)
    s.hit('bells', 20, 'r:3 Bb4:3', .57)
    s.line('sub', 23, 'Bb1:3 r:3', [.33, .20, .07])


def _still_water(s):
    # The pole finds no bottom. Hear the bare reed over distant humming,
    # and the bell's upper partial singing on until the drone returns.
    s.hit('bells', 24, 'r:1 F4:5', .42)
    s.line('bowed', 24, 'r:1.5 F5:10.5', [.12, .29, .11])
    s.line('choir', 24, 'r:4 F3:7 r:1', [.11, .24, .20, .07], art='hum')
    s.line('oboe', 24, 'r:3 C4:2 F4:1 | Db4:3 Bb3:2 r:1 | Bb3:1 Db4:2 F4:3 | C4:5 r:1',
           [.17, .40, .26, .43, .22], shape=.03)
    s.hit('nylon', 25, 'r:2 F3:1 Bb3 Db4:2 | Gb2:2 Db3:1 F4:2 Db4:1 | F2:1 C3 F3 Bb3:3', .42)
    s.line('choir', 26, 'r:3 Db5:3 | C5:3 Bb4:2 r:1', [.09, .28, .36, .17], art='solo')
    s.bass('sub', 26, 9, [.34, .58, .51, .64, .58, .71, .62], lo='C1')
    s.bass('basses', 27, 8, [.16, .36, .45, .32, .49, .54], lo='F1')

    # The men answer from below. The upper voice swims against them.
    s.line('choir', 28, 'Bb2:4 Db3:2 | F3:4 Db3:2 | Bb2:5 r:1 | Eb3:3 C3:2 Bb2:1',
           [.29, .51, .37, .49], art='hum')
    s.line('choir', 28, 'Db4:4 Bb3:2 | Ab3:3 Db4:2 F4:1 | Gb4:4 F4:2 | Eb4:4 r:2',
           [.24, .42, .33, .54, .23])
    s.line('solo', 30, 'r:3 Db3:2 F3:1 | Ab3:3 C4:1 Ab3:2 | '
           'Bb3:3 F3:2 Db3:1 | Gb3:2 F3:1 Db3:2 Bb2:1 | Eb3:3 F3:2 Bb3:1 | C4:2 r:4',
           [.31, .57, .50, .63, .46, .68, .29])
    s.hit('nylon', 28, 'Eb3:1 Bb3 Db4 Gb4:2 Db4:1 | F2:1 Ab2 Db3 F3:2 Ab3:1', .48)
    s.hit('nylon', 30, 'Gb2:1 Db3 Bb3 Db4 F4 Db4 | Ab2:1 Eb3 Ab3 C4:1.5 Eb4:.5 C4:1', .53)
    s.hit('bells', 30, 'Db4:6', .48)
    s.hit('guitar', 32, 'Ab2:1 F3 Bb3 Db4 F4 Db4 | Gb2:1 Db3 Bb3 Gb3 Db4 F4', .55)
    s.hit('guitar', 34, 'Eb3:1 F3 Bb3 Eb4:1.5 F4:.5 Bb3:1 | F2:1 C3:1 r:4', .61)
    s.line('violins', 32, 'F4:4 Db4:2 | Gb4:3 Bb4:3 | F5:3 Eb5:1 Bb4:2 | C5:2 r:4',
           [.16, .38, .51, .63, .35])
    s.line('violas', 32, 'F3:9 Db3:3 | Eb3:6 F3:2 r:4', [.18, .33, .41, .25], art='trem')
    s.beat('taiko', 28, 4, '7.. ... | ... .5. | 8.. ..4 | 6.. .43', 1, [.46, .63], .83)
    s.beat('war', 32, 4, '8.. 6.. | 8.. 7.4 | 9.. 8.. | 9.. ...', 1, [.68, .80, .86, .69])
    s.beat('wood', 32, 3, '....6. 7...5. | ..5.7. ..5.74', .5, [.59, .81])
    s.line('sub', 35, 'F1:2 r:4', [.68, .38, .21])
    s.hit('bells', 35, 'r:3 C4:3', .43)


def _drowned_bells(s):
    # The willow rises. The slow two against three comes from the sticks
    # answering at even intervals across the swaying six.
    s.swell('drumrise', 36, dyn=.41, seconds=.72)
    s.swell('swellmid', 36, dyn=.64, seconds=1.18)
    s.beat('flam', 36, 1, '9.. ...', 1, .93, .86)
    s.beat('war', 36, 7, '... 7.. | 9.. 7.4 | 9.. 7.. | 9.. 7.4 | 9.. 8.. | 9.. 8.5 | 9.. 7..',
           1, [.85, .91, .85, .93, .96, .89], .91)
    s.beat('wood', 36, 7, '....9. ..8... | 6...8. ..9..4 | ....8. ..8.4. | ..4.9. ..7..3',
           .5, [.84, .86, .80, .90, .94, .83])
    s.beat('rattle', 36, 7, '7.5.7. 6.7.54 | 6.4.74 7.6.5.', .5, [.71, .83, .76, .88, .78])
    s.beat('war', 43, 1, '9.. ...', 1, .82, .90)
    s.bass('sub', 36, 7, [.72, .67, .73, .62, .76, .69, .74], lo='Bb0')
    s.bass('basses', 36, 7, [.57, .48, .61, .49, .64, .59, .42], lo='F1')
    s.line('cellos', 36, "Bb2:2^ F3:1' Bb2:2 Db3:1 | Ab2:2 Eb3:1' C3:3 | "
           "Gb2:2 Db3:1' Bb2:2 Db3:1 | F2:2 Ab2:1' Db3:3 | "
           "Eb2:2^ Bb2:1' Gb2:2 Bb2:1 | Db2:2 Ab2:1' F2:3 | C2:3 Gb2:1 Bb2:2",
           [.46, .58, .45, .61, .49, .66, .51])
    s.line('horns', 36, 'Db4:6 Eb4:4 C4:2 | Bb3:4 Db4:2 | Ab3:3 F3:3 | '
           'Gb3:3 Bb3:2 Db4:1 | F4:3 Ab4:2 r:1 | Gb4:4 Eb4:2 | F4:3 r:3',
           [.45, .62, .52, .37, .58, .70, .61, .32])
    s.line('choir', 36, 'Bb2:6 Ab2:5 r:1 | Gb2:4 Db3:2 | F3:5 r:1 | '
           'Eb3:6 Db3:6 C3:4 r:2', [.39, .49, .36, .58, .43, .29], art='hum')
    s.hit('guitar', 36, 'Bb2:1 F3 Bb3 F4 Db4 Bb3 | Ab2:1 Eb3 Bb3 Eb4 C4 Ab3', .61)
    s.hit('guitar', 38, 'Gb2:1 Db3 Bb3 F4 Db4 Bb3 | F2:1 Db3 Ab3 Db4 Ab4 Db4', .57)
    s.hit('guitar', 40, 'Eb3:1 Gb3 Bb3 Db4 Gb4 Db4 | Db3:1 Ab3 Db4 F4 Ab4 Ab3', .63)
    s.hit('guitar', 42, 'C3:1 Gb3 Bb3 Eb4 Gb4 Eb4 | F2:1 C3 Eb3 r:3', .59)
    s.line('sub', 43, 'F1:3 r:3', [.70, .47, .19])

    # At last, the first three notes are sung in two octaves. The high
    # A flat arrives as the bass drops from E flat to D flat.
    ascent = ('Bb4:2 C5:1 F5:3 | Eb5:3.5 C5:.5 Bb4:1 r:1 | Db5:3 F5:2 Bb4:1 | '
              'Ab4:2 Db5:1 F5:3 | Gb5:3.5 F5:.5 Eb5:1 Db5:1 | Ab5:4 F5:2 | '
              'Eb5:3 C5:1 Bb4:2 | C5:3 r:3')
    s.line('choir', 36, ascent, [.53, .77, .66, .75, .71, .83, .89, .76, .68, .54, .28], shape=.026)
    s.line('choir', 36, 'Bb3:2 C4:1 F4:3 | Eb4:3.5 C4:.5 Bb3:1 r:1 | Db4:3 F4:2 Bb3:1 | Ab3:2 Db4:1 F4:2 r:1 | '
           'Gb4:3.5 F4:.5 Eb4:1 Db4:1 | Ab4:4 F4:2 | Eb4:3 C4:1 Bb3:2 | C4:3 r:3',
           [.56, .72, .54, .70, .65, .74, .77, .73, .56, .25], shape=.03)
    s.line('violins', 36, ascent, [.49, .68, .54, .63, .59, .72, .75, .66, .45, .29])
    s.line('violins2', 38, 'r:3 Db5:3 | F4:3 Ab4:3 | Bb4:6 Ab4:6 Gb4:3 Eb4:3',
           [.20, .38, .48, .31, .18], art='trem')
    s.swell('swellshort', 40, dyn=.53, seconds=1.90)

    # Three bells as the old tree turns. The bright G lasts for exactly
    # one pull of the oars before the water takes it back down a semitone.
    s.swell('drumroll', 44, dyn=.52, seconds=1.04)
    s.beat('flam', 44, 1, '9.. ...', 1, .97, .84)
    s.beat('war', 44, 3, '... 8.. | 9.. 7.4 | 9.. ...', 1, [.90, .94, .83], .89)
    s.beat('wood', 44, 2, '....8. ..8... | ..4.8. ..8..3', .5, [.85, .93])
    s.beat('rattle', 44, 2, '8.4.76 6.7.54 | 8.5.64 7.6.5.', .5, [.82, .89])
    s.bass('sub', 44, 4, [.76, .69, .78, .67, .48, .24], lo='Bb0')
    s.bass('basses', 44, 4, [.62, .51, .65, .52, .27, .12], lo='F1')
    s.hit('bells', 44, 'r:1 F4:5 | r:1 Eb4:5 | r:1 Db4:5', .78)
    s.line('bowed', 46, 'Db5:5 r:1', [.51, .35, .17])
    s.line('horns', 44, 'Bb3:2 Db4:1 F4:3 | Eb4:2 C4:1 Bb3:2 Ab3:1 | Db4:3 Bb3:1 F3:2 | Eb3:4 r:2',
           [.55, .72, .62, .71, .47, .16])
    s.line('cellos', 44, 'Gb2:6 Ab2:6 Bb2:4 F2:2 | Eb2:5 r:1', [.53, .65, .56, .33, .14])
    descent = 'F5:6 Eb5:6 Db5:4 Bb4:2'
    s.line('choir', 44, descent, [.69, .87, .81, .85, .71, .41], shape=.024)
    s.line('choir', 44, descent, [.65, .77, .71, .79, .63, .35], up=-12)
    s.line('violins', 44, descent, [.52, .73, .62, .70, .41, .19])
    s.line('choir', 47, 'G4:3 Gb4:3', [.44, .53, .19], art='solo')
    s.line('violins', 47, 'G4:3 Gb4:3', [.27, .41, .17])


def _far_bank(s, call):
    # One last bell behind the cello's unfinished answer.
    s.line('sub', 48, 'Bb0:24 | Gb1:12 Bb0:12', [.31, .49, .35, .48, .41, .15])
    s.line('basses', 48, 'F2:9 r:3 | Eb2:6 Bb1:6 | Gb2:9 r:3 | Bb1:9 r:3', [.17, .28, .21, .32, .08])
    s.line('solo', 48, call, [.14, .45, .52, .45, .19])
    s.line('solo', 50, 'Ab2:2 Bb2:.5 C3:.5 Eb3:2 C3:1 | Db3:3 F3:2 r:1', [.21, .43, .48, .23])
    s.line('oboe', 50, 'r:3 C4:2 Eb4:1 | F4:3 Db4:2 r:1 | Bb3:2 Db4:1 F4:3 | Eb4:4 r:2',
           [.15, .41, .28, .43, .15])
    s.hit('nylon', 48, "Bb2:1 F3 C4 F4:2 r:1 | Bb2:1 F3 Db4' C4:2 r:1", .44)
    s.hit('nylon', 50, 'r:1 Eb3:1 Ab3 C4:2 Eb4:1 | Bb2:1 F3 Bb3 Db4:3', .40)
    s.hit('bells', 51, 'r:3.5 Bb4:2.5', .41)
    s.hit('nylon', 52, 'Gb2:1 Db3 Bb3 F4:2 Db4:1 | r:1 Gb3:1 Bb3 Eb4:3', .39)
    s.line('choir', 52, 'Db4:6 Eb4:6 F4:9 r:3', [.15, .41, .22, .08], art='hum')
    s.line('solo', 53, 'r:3 Gb3:2 Eb3:1 | F3:2 C3:1 Bb2:8 r:1', [.23, .44, .31, .12])
    s.hit('nylon', 54, 'F3:1 Bb3 C4 F4:3 | Bb2:1 F3 Bb3:4', .37)


def gloamwood():
    """Five slow steps. As the lights lean, the last two slip in front of the first three."""
    s = Piece('Where Shadows Root', bpm=82, beats=5, bars=40, loop=False, tail=4.2,
              tonic='E1', level=-16.9, hall=5.8, wet=-.35, seed=507)
    s.tempo = [(0, .95), (4, 1), (10, 1.035), (13, 1), (15, .88), (17, .94),
               (20, 1), (28, 1.04), (32, 1.02), (35, .93), (37, .97), (40, .79)]
    s.chords(0, 'E7sus4 Fmaj7/E Emadd9 Dsus2/E | Cmaj7 Em/B Amadd9 Fmaj7/E')
    s.chords(8, 'Am Cmaj7/G Fmaj7 Gadd9 | Dm/F Em7 E5 Fmaj7/E')
    s.chords(16, 'C7/E Am/E E5 Bm7b5/E | Emadd9 D6/F# Gadd9 Am7')
    s.chords(24, 'Cmaj7 Bm7/F# Fmaj7 E7sus4 | Amadd9 Cmaj7/G Fmaj7 Emadd9')
    s.chords(32, 'Dmadd9 C7/E Am/E Fmaj7/E | E7sus4 Fmaj7/E Emadd9 E5')

    s.trim.update(choir=-.15, guitar=-1.9, solo=-1.1, horns=-2., basses=-1., violins=-1.6,
                  violins2=-1.8, cellos=-.5, glock=-.8, bowed=.4, bassoon=1.)
    s.trim.update({'@wood': 1.9, '@rattle': 1.0})

    # One light. A descending fifth, interrupted on the fourth, leaves the
    # open string ringing. The answer takes the long way back up to it.
    shadow = ('r:1.5 B3:1.5 A3:.75 E3:1.75 F3:1 E3:.5 C3:2 r:1 | '
              'G3:2 F#3:.5 E3:1.5 B2:1 | D3:2 E3:1 A2:1.5 r:.5')
    s.line('sub', 0, 'E1:20', [.21, .48, .39, .56, .46])
    s.line('solo', 0, shadow, [.22, .53, .31, .58, .49, .25])
    s.hit('guitar', 0, 'r:.5 E2:.75 B2:.25 E3:1.5 r:2 | E2:1 C3:.5 F3 A3:1 C4:.5 E4:1.5', .43)
    s.beat('taiko', 1, 1, '9.. ..', 1, .61, .73)
    s.hit('guitar', 2, 'E2:.5 B2 E3:1 B3:.5 G3 F#4:1 E4:1 | E2:.75 A2:.25 D3:.5 E3 A3:1 r:2', .52)
    s.line('bowed', 0, 'E5:5 r:5 | E5:3 r:2', [.05, .19, .07, .23, .11])
    s.line('choir', 1, 'r:2 E4:7 r:1', [.14, .34, .18], art='hum')
    s.line('violin', 2, 'r:3 B4:2 | A4:2 D5:1 E5:2', [.11, .32, .48, .37, .20])
    s.line('basses', 2, 'E2:7 D2:2 r:1', [.18, .42, .39, .17])
    s.beat('wood', 2, 2, '... .4 | 6.. ..', 1, [.47, .60], .84)
    _hollow(s)
    _dark(s)
    _wingbeats(s)
    _pale_moth(s)
    _last_light(s)
    return s


def _hollow(s):
    # Three steps, then two. The high echo takes a whole bar to fall while
    # the low voice already sets off on the next climb.
    s.bass('sub', 4, 9, [.56, .48, .61, .55, .72, .63, .74, .61], lo='C1')
    s.bass('basses', 4, 9, [.37, .48, .31, .46, .55, .43, .58, .50], lo='E1')
    s.line('solo', 4, 'C3:1 E3:.5 G3:1.5 B3:2 | G3:1.5 E3:.5 B2:2 r:1 | '
           'A2:1 B2:.5 E3:1.5 C4:1.5 B3:.5 | A3:2 F3:1 E3:1 r:1',
           [.38, .66, .52, .41, .65, .48, .28])
    s.line('choir', 4, 'r:2 E4:3 | G4:4 r:1 | B4:2 A4:1 E4:2 | F4:2 E4:1 r:2',
           [.16, .33, .44, .31, .55, .49, .18], art='solo')
    s.line('violas', 5, 'r:2 E4:3 | C4:5 A3:3 r:2', [.15, .35, .24, .12], art='trem')
    s.hit('guitar', 4, 'C3:.5 G3 B3:1 E4:.5 B3 G3:1 E3:1 | B2:.5 E3 G3:1 B3:.5 E4 B3:1 r:1', .54)
    s.hit('guitar', 6, "A2:.75 E3:.25 A3:.5 B3' C4:.5 E4 A4:1 E4:1 | E2:.5 C3 F3 A3 C4:1 r:2", .58)
    s.hit('glock', 6, 'r:2 B5:.5 A5:1.5 E6:1', .38)
    s.beat('war', 4, 4, '9.. 5. | 7.. .. | 9.. 6. | 7.. ..', 1, [.63, .54, .72, .60], .81)
    s.beat('wood', 4, 4, '..5..3 ..5. | ..4.5. 6..4 | ..6..4 ..6. | ...45. ....', .5, [.53, .68])
    s.beat('rattle', 5, 3, '....4. ..43 | 5..46. 5.4. | 4.4.5. ....', .5, [.43, .66, .55], 1.14)

    # The hunting horn calls into the hollow. Across the gap, a bassoon.
    s.swell('swellshort', 8, dyn=.40, seconds=.84)
    s.beat('flam', 8, 1, '9.. ..', 1, .84, .90)
    s.beat('war', 8, 5, '... 7. | 8.4 6. | 9.. 7. | 8.5 8. | 9.. 6.', 1, [.72, .82, .73, .85, .71], .89)
    s.beat('wood', 8, 5, '..7.6. ..74 | ..6..4 ..7. | ..7.6. ..74 | ..7.6. .47.', .5, [.76, .81, .89, .73])
    s.beat('rattle', 8, 5, '6.43 6.5. 7.34 6.5. 7.45 | 5.43 6.5. 7.65 6.4. 7.4.', .25, [.67, .82, .77, .88, .62])
    s.line('horns', 8, 'A3:1 C4:.5 E4:1.5 C4:1 A3:1 | G3:3 E3:1 r:1 | '
           'F3:2 A3:1 C4:2 | D4:2 G4:2 r:1 | F4:3 D4:2 | B3:2 r:3',
           [.44, .67, .43, .50, .70, .53, .23])
    s.line('bassoon', 9, 'r:1 E3:1 G3:.5 B3:1.5 G3:1 | A3:2 E3:1 F3:1 r:1 | '
           'G3:1 D3:2 B2:2 | D3:3 A2:2 | B2:3 r:2', [.28, .55, .42, .52, .17])
    s.line('cellos', 8, 'A2:2^ E3:1 A2:2 | G2:2 C3:1 G2:2 | F2:2 C3:1 F2:2 | G2:2 D3:1 G2:2 | F2:3 D3:2',
           [.51, .42, .55, .47, .59, .34])
    s.hit('guitar', 8, 'A2:.5 E3 A3 C4 E4:1 A3:1 C4:1 | G2:1 C3:.5 E3 G3 B3 E4:1 G4:1', .59)
    s.hit('guitar', 10, 'F2:.5 C3 F3 A3 E4:1 C4:1 A3:1 | G2:.5 D3 G3 A3 B3 D4 G4:1 D4:1', .63)
    s.hit('guitar', 12, 'F2:1 A2:.5 D3 F3 A3 D4:2 | E2:1 B2:.5 G3 D4:1 r:2', .51)
    s.line('choir', 8, 'C4:3 E4:2 | B3:2 G4:3 | A4:5 | B4:4 G4:1 | A4:3 F4:2 | E4:3 r:2',
           [.30, .49, .45, .56, .61, .53, .27, .12])
    s.line('violins', 8, 'r:2 E5:8 | C5:3 A4:2 | B4:2 D5:3 | F5:2 A5:2 D5:1 | B4:3 r:2',
           [.15, .47, .35, .56, .65, .49, .23, .09])
    s.line('choir', 10, 'r:3 C5:2 | D5:3 G5:2 | F5:2 A5:2 D5:1 | B4:3 r:2',
           [.17, .49, .68, .55, .26, .11], shape=.025)
    s.swell('swellmid', 12, dyn=.45, seconds=2.03)
    s.line('sub', 13, 'E1:3 r:2', [.51, .37, .16])


def _dark(s):
    # The flame goes out. The Warden's contracted call, E F B flat, is sung
    # over an almost invisible E. The low bow answers on the next bar.
    s.line('bowed', 14, 'r:2 B3:3 | C4:3 r:2 | Bb3:4 r:1 | A3:3 r:2', [.08, .22, .16, .25, .10])
    s.line('cellos', 14, 'r:1.5 B2:3.5 | E2:5', [.11, .31, .24, .09])
    s.line('choir', 14, 'r:2.5 E3:7.5', [.14, .32, .12], art='hum')
    s.line('choir', 15, 'r:1.5 E4:2.5 F4:1 | Bb4:3 G4:1 E4:1 | A4:2 E4:2 r:1',
           [.11, .35, .45, .23, .38, .12], art='solo', shape=.028)
    s.hit('nylon', 15, "r:2 E3:.5' F3 A3:1 E4:1 | C3:1 G3:.5 Bb3 E4:1 r:2", .39)
    s.line('sub', 15, 'r:3 E1:7 E1:15', [.19, .39, .49, .37, .61])
    s.line('basses', 16, 'E2:8 r:2 | E2:5 B1:5', [.16, .30, .19, .43])
    s.line('solo', 16, 'r:3 G3:1 E3:1 | A3:2 E3:1 C3:1 r:1 | B2:2 E3:1 B3:2 | A3:2 F3:1 D3:1 B2:1',
           [.19, .46, .32, .55, .41, .59, .30])
    s.line('choir', 18, 'E3:5 B3:3 r:2', [.24, .44, .33], art='hum')
    s.line('horn', 18, 'r:3 E4:2 | F4:2 D4:2 r:1', [.14, .38, .51, .27])
    s.hit('nylon', 17, 'E2:1 A2:.5 E3 A3:1 C4:2 | E2:1 B2:.5 E3 B3:1 E4:2', .46)
    s.hit('guitar', 19, 'E2:.5 B2 D3:1 F3:.5 A3 B3 D4 F4:1', .54)
    s.beat('taiko', 17, 3, '...... ..4. | 7..... .... | ....6. ..43', .5, [.44, .66], .82)


def _wingbeats(s):
    # The call opens into E F sharp B. The accent slips forward by one
    # step. Keep the two quick strokes audible under long arching bows.
    s.bass('sub', 20, 7, [.64, .53, .69, .57, .72, .62, .75], lo='C1')
    s.bass('basses', 20, 7, [.43, .49, .37, .52, .48, .58, .51], lo='D1')
    s.line('solo', 20, 'E3:1.5 F#3:.5 B3:2 G3:1 | A3:1.5 F#3:.5 D3:2 r:1 | '
           'G3:1 A3:1 D4:1.5 B3:.5 G3:1 | E3:2 C3:1 A2:1 r:1',
           [.39, .66, .51, .45, .69, .48, .28])
    s.line('horn', 20, 'r:2 E4:3 | D4:2 A3:3 | B3:3 D4:1 r:1 | C4:2 A3:2 G3:1',
           [.18, .43, .31, .52, .29])
    s.line('choir', 20, 'B3:4 r:1 | F#4:5 | G4:4 r:1 | E4:5', [.22, .43, .37, .50], art='hum')
    s.line('violins', 22, 'r:1 G4:3 B4:1 | C5:3 E5:2 | G5:3 E5:2 | F#5:2 D5:3 | C5:2 A4:3 | B4:2 r:3',
           [.18, .42, .46, .64, .56, .66, .45, .21])
    s.line('horns', 24, 'G3:1 B3:1 E4:2 C4:1 | D4:2 B3:1 F#3:1.5 r:.5 | '
           'F3:1 A3:1 E4:2 C4:1 | B3:1 A3:1 E3:1 r:2', [.39, .64, .51, .52, .71, .62, .31])
    s.line('choir', 24, 'G4:3 E4:2 | F#4:2 A4:3 | A4:4 F4:1 | E4:2 r:3', [.37, .55, .49, .61, .65, .41, .17])
    s.figure('cellos', 20, 7, 'b> . . 0 2> . 1 . 0 . | b> . 1 . 2> . . 0 . 1',
             dyn=[.38, .46, .40, .52, .45, .56], lo='D2')
    s.figure('violas', 24, 3, '0 . 2 . 3> 2 . 1 . 2 | 0 . 2 . 3> . 1 . 2 .',
             dyn=[.30, .47, .39, .51], lo='C3')
    s.hit('guitar', 20, 'E2:.5 B2 E3 F#3 B3:1 F#4:.5 E4 B3:1 | F#2:.5 A2 D3 F#3 B3:1 A3:.5 F#3 D3:1', .56)
    s.hit('guitar', 22, 'G2:.5 D3 G3 B3 D4:1 A4:.5 G4 D4:1 | A2:.5 E3 G3 A3 C4:1 E4:.5 C4 G3:1', .59)
    s.hit('guitar', 24, 'C3:.5 E3 G3 B3 E4:1 G4:.5 E4 G3:1 | F#2:.5 B2 D3 A3 B3:1 D4:1 A3:1', .62)
    s.hit('guitar', 26, 'F2:.5 C3 F3 A3 C4:1 E4:.5 C4 A3:1 | E2:.5 B2 D3 A3 B3:1 r:2', .57)
    s.beat('war', 20, 7, '8... 6...5. | 7... 6..4.3 | 9... 6...4. | 7.4. 8....3',
           .5, [.69, .74, .67, .80, .88], .88)
    s.beat('wood', 20, 7, '..5. 6..4.3 | ..5. .53.5.', .5, [.53, .70, .60, .78, .84])
    s.beat('rattle', 22, 5, '6.4. 7.5..4 | 5..4 7.43.5', .5, [.51, .73, .65, .80, .88], 1.15)
    s.beat('war', 27, 1, '9.6..', 1, .81, .83)
    s.line('sub', 27, 'E1:3 r:2', [.71, .50, .22])


def _pale_moth(s):
    # The first falling fifth is now a full choir. One octave up, the
    # violins catch the wings opening. Each answer reaches a little higher.
    # A single low voice tries the three notes in the dark. Let us hear
    # its breath and the bowed E from the opening through the gap.
    s.line('choir', 27, 'r:2.75 B3:.75 A3:.5 E3:1', [.41, .64, .54, .70, .31], art='solo')
    s.line('bowed', 27, 'r:2 E5:4 r:4', [.15, .49, .21])
    s.beat('war', 28, 4, '9... 8...6. | 9... 7..4.. | 9... 8...6. | 8... ......',
           .5, [.88, .94, .89, .94, .76], .88)
    s.beat('wood', 28, 4, '..8. ..8.74 | ..8. ..9..4 | ..9. ..7.84 | ..6. ......',
           .5, [.81, .88, .84, .92, .71], 1.08)
    s.beat('rattle', 28, 3, '7.45 6.7. 8.54 6..4 7.45 | 6.5. 7.54 8.6. 6.47 7.45', .25,
           [.73, .85, .79, .87], 1.12)
    s.bass('sub', 28, 6, [.78, .70, .79, .58, .76, .70, .59], lo='C1')
    s.bass('basses', 28, 6, [.55, .44, .61, .47, .63, .46], lo='D1')
    s.line('cellos', 28, 'A2:2^ E3:3 | G2:2 C3:3 | F2:2^ C3:3 | E2:2 r:3 | D3:2^ A2:3 | E2:2 G2:3 | A2:3 E2:2',
           [.53, .61, .48, .62, .53, .68, .55, .31])
    s.line('horns', 28, 'E4:2 C4:1 A3:2 | G3:2 C4:1 E4:1 r:1 | F4:2 E4:1 C4:2 | '
           'B3:2 r:3 | F4:3 D4:2 | C4:2 Bb3:1 G3:2 | A3:3 E3:1 r:1',
           [.49, .65, .51, .68, .57, .73, .55, .37, .22])
    s.line('choir', 28, 'A2:5 G2:5 F2:5 E2:2 r:3 | D3:5 E3:5 A2:4 r:1',
           [.38, .54, .43, .57, .48, .62, .55, .21], art='hum')
    s.line('choir', 28, 'B4:2 A4:1 E4:1.5 r:.5 | G4:1.5 B4:.5 E5:3 | F5:2 A5:2 E5:1 | G4:2 F#4:1 E4:1 r:1',
           [.64, .78, .66, .81, .70, .85, .89, .71, .50, .25], shape=.03)
    s.line('choir', 29, 'r:2 E4:3 | F4:2 A4:2 E4:1', [.25, .61, .74, .73, .49])
    s.line('violins', 28, 'B5:2 A5:1 E5:2 | G5:2 E5:3 | F5:2 A5:2 E5:1 | G5:1.5 E5:.5 r:3',
           [.48, .61, .52, .68, .64, .72, .59, .42, .25])
    s.line('violins2', 29, 'r:2 B4:3 | A4:2 C5:3 | B4:2 r:3', [.17, .36, .33, .43, .18], art='trem')
    s.hit('guitar', 28, 'A2:1 E3:.5 A3 C4:1 E4:.5 B3 A3:1 | G2:1 C3:.5 G3 E4:1 B3:1 E4:1', .62)
    s.hit('guitar', 30, 'F2:1 C3:.5 F3 A3:1 E4:.5 C4 A3:1 | E2:1 B2:.5 E3 r:1 F#4:1 E4:1', .64)

    # A last flash. B flat, the note of the Warden, falls to A here.
    s.swell('swellshort', 32, dyn=.44, seconds=1.24)
    s.beat('flam', 32, 1, '9. ...', 1, .94, .81)
    s.beat('war', 32, 3, '.. 8.6 | 9. 8.. | 9. ...', 1, [.88, .94, .80], .91)
    s.beat('wood', 32, 2, '..8. ..7.74 | ..8. ..74..', .5, [.86, .92, .73])
    s.beat('rattle', 32, 2, '7.45 6.7. 8.54 6..4 7.45 | 6.5. 7.54 8.6. .... ....', .25, [.80, .94, .76])
    s.hit('guitar', 32, 'D3:1 A3:.5 D4 F4:1 A4:.5 E4 D4:1 | E2:1 C3:.5 G3 Bb3:1 E4:1 G3:1', .63)
    arch = 'A5:2.5 F5:.5 E5:1 D5:1 | E5:2 G5:1 Bb4:2 | A4:3 E4:1 r:1'
    s.line('choir', 32, arch, [.80, .86, .75, .84, .70, .62, .40, .18], shape=.026)
    s.line('choir', 32, arch, [.72, .75, .63, .75, .59, .51, .35, .16], up=-12)
    s.line('violins', 32, arch, [.63, .70, .57, .68, .55, .49, .32, .14])


def _last_light(s):
    # Fold the wings. The last light is the same open E as the first.
    s.line('sub', 34, 'E1:10 E1:10 E1:10', [.67, .41, .54, .47, .19])
    s.line('basses', 34, 'E2:8 r:2 | E2:7 r:3 | E2:8 r:2', [.45, .21, .29, .35, .11])
    s.line('bowed', 35, 'r:1 E5:7 r:2', [.14, .38, .14])
    s.line('solo', 35, 'r:2 A3:1 F3:1 E3:1 | B3:2 A3:1 E3:2 | F3:1.5 E3:.5 C3:1.5 r:1.5 | '
           'G3:2 F#3:.5 E3:1 B2:1.5 | E3:4 r:1', [.19, .43, .54, .39, .31, .49, .28, .12])
    s.line('choir', 36, 'r:2 E4:7 r:1', [.11, .36, .18], art='hum')
    s.line('violin', 37, 'r:2 E5:3 | B4:2 G4:1 E4:5 r:2', [.11, .29, .36, .24, .08])
    s.hit('guitar', 35, 'r:1 E2:.5 C3 F3 A3 C4:2 | E2:1 B2:.5 E3 A3 B3 E4:2', .44)
    s.hit('guitar', 37, 'r:1 C3:.5 F3 A3:1 E4:2 | E2:1 B2:.5 G3 B3:1 E4:2 | E2:1 B2 E3:3', .36)
    s.hit('glock', 38, 'r:2 B5:1 E6:2', .35)
