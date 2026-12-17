"""The Wake. One phrase, first heard at the ward, finally breaks apart.

Where the traveller goes D E A, the land answers A G E, F E D. The
downward turn survives a change of metre, a shift to the title's key,
and finally the loss of the last note. Bars here start at zero.
"""
from score import Piece


def stirring():
    """A string being tuned in an empty room. Something answers it."""
    s = Piece('The World Stirs', bpm=62, beats=4, bars=60, loop=False, hall=5.6,
              wet=1.4, tonic='A1', seed=513, level=-16.9, tail=4.2)
    s.trim.update(horns=-1.7, horn=-.8, basses=-1.0, cellos=-1.6, nylon=.5, guitar=1.25, sub=.6)
    s.trim.update({'@rattle': 2.8, '@wood': 3.1})
    s.tempo = [(0, .93), (8, 1.01), (15, .96), (23, 1.04), (31, 1.05), (33, .94),
               (38, .975), (45, 1.04), (51, 1.02), (56, .985), (60, .87)]
    s.chords(0, 'D5 Dsus2 Dm Dsus2')
    s.chords(4, 'Dmadd9 Fmaj7/D Gm/D Dm | Bbmaj7 F/A Cadd9 Dsus2')
    s.chords(12, 'Gmadd9 Dm/F Ebmaj7 Dsus2 | Dmadd9 C/D G/D Dm')
    s.chords(20, 'Bbmaj7 F/C Gm Dm/A | Bbmaj7 F Gm7 Asus4')
    s.chords(28, 'Dm F/C Bbmaj7 Cadd9 | Dsus2 D5 Dsus2 Dm')
    s.chords(36, 'Gm7 Fadd9/A Bbmaj7 Asus4 | Dmadd9 Cadd9 Bbmaj7 F/A')
    s.chords(44, 'Gm7 F Ebmaj7 Asus4 | Bbmaj7 Cadd9 Dm7 Dm')
    s.chords(52, 'Gm/D F/D Eb/D Dsus2 | Dmadd9 C/D Dsus2 D5')

    # A thumb strikes the wood. Someone out in the dark answers on
    # the same D a fourth above the hollow A of the string.
    s.beat('wood', 0, 4, '6... .... .... .... | .... .... ..4. ....', dyn=[.74, .53, .61], rate=.76)
    s.line('sub', 0, 'D1:16', [.26, .53, .49, .61, .47])
    s.line('basses', 0, 'r:1 D2:7 | A1:4 D2:3 r:1', [.25, .41, .34, .49, .23])
    s.hit('nylon', 0, 'r:.5 D3:1.5 A3:1 D4:1 | E4:2.5 r:1.5 | D3:.5 A3:1.5 F4:1 A3:1 | E4:3 r:1', .54)
    s.hit('guitar', 1, 'r:1.5 A2:.5 D3:2 | r:1.5 A2:.5 D3:1 F3:1', .42)
    s.line('bowed', 1, 'A4:5 r:3', [.12, .36, .08])
    s.line('solo', 2, 'r:2 D3:1 A3:.75 G3:.25 | E3:3 r:1', [.37, .58, .55, .23])
    s.line('choir', 0, 'r:2 A3:2 | D4:3.5 r:.5 | F4:2 E4:1 D4:1 | E4:3 r:1',
           [.25, .45, .41, .53, .44, .39, .16], art='solo')
    s.line('choir', 1, 'D3:7 r:1 | A2:3 r:1', [.21, .46, .37, .22], art='hum')
    s.beat('war', 2, 1, '8... .... .... ....', dyn=.63, rate=.81)

    # First answer. The fifth is left clear in the plucks so that the
    # falling second in the melody can decide whether the chord is minor.
    answer = 'A3:2 G3:1 E3:1 | F3:2 E3:.5 D3:1.5 | G3:1.5 D3:.5 Bb2:1 D3:1 | A2:3 r:1'
    s.line('solo', 4, answer, [.59, .74, .55, .69, .51, .27])
    s.line('solo', 8, 'F3:1.5 A3:.5 C4:1 Bb3:1 | A3:1.5 G3:.5 F3:1 C3:1 | E3:1 G3:.5 D3:2.5 | D3:3 r:1',
           [.46, .66, .49, .62, .4, .26])
    s.bass('sub', 4, 28, [.64, .61, .71, .51, .64, .68, .74, .81, .46], lo='C1')
    s.bass('basses', 4, 11, [.33, .38, .46, .28], lo='G1')
    s.line('cellos', 4, 'A2:8 | G2:4 A2:3 r:1 | D3:4 C3:4 | G2:4 A2:3 r:1', [.21, .35, .31, .39, .18])
    s.hit('nylon', 4, 'D3:.5 A3 E4:1 A3:.5 F4:1.5 | D3:.5 A3 C4:1 F4:1 C4:.5 A3:.5', .54)
    s.hit('nylon', 6, 'D3:.5 G3 D4:1 G3:.5 Bb3:1 D4:.5 | D3:1 A3:1 F4:.5 E4:1.5', .49)
    s.figure('nylon', 8, 4, 'b . 2 3 . 1 2 . | b 1 2 . 3 . 1 2', lo='A2', art='ring', dyn=[.5, .56, .38])
    s.line('horn', 7, 'r:1 A3:3 | Bb3:3 F3:1 | A3:3 r:1 | G3:1.5 D3:2.5 | A2:4', [.19, .45, .4, .3, .16])
    s.hit('guitar', 8, 'r:.5 F3:.5 D4:1 F4:1 D4:.5 A3:.5 | A2:.5 F3 C4:1 A3:.5 F4:1 A3:.5 | '
          'C3:.5 G3 D4:1 E4:.5 G4:1 C4:.5 | D3:.5 A3 E4:1 D4:2', .61)
    s.line('violins', 8, 'F4:4 A4:4 G4:2 E4:2 A4:3 r:1', [.17, .37, .31, .46, .26, .10])
    s.beat('war', 4, 8, '9... .... .... .... | .... .... 6... ....', dyn=[.75, .63, .78, .69], rate=.83)
    s.beat('wood', 8, 4, '.... 6... .... 5.4. | .... ..4. .... 6...', dyn=[.54, .68, .51])

    # Over a borrowed flat second a second player tries the phrase in
    # reverse. The soloist comes in before she has quite let go.
    s.line('violin', 12, 'D4:1 G4:1 A4:2 | A4:2 F4:1 D4:1 | Eb4:2 D4:.5 Bb3:1.5 | A3:3 r:1', [.3, .59, .46, .53, .25])
    s.line('solo', 13, 'r:2 A2:1 D3:1 | G3:3 F3:.5 Eb3:.5 | D3:3 A2:1', [.26, .55, .6, .43, .25])
    s.line('choir', 14, 'G3:1 Bb3:3 | A3:2 r:2', [.19, .41, .32, .14], art='hum')
    s.line('violins2', 12, 'D5:3 A4:1 | F4:4 | G4:3 D4:1 | E4:4', [.18, .41, .27, .43, .13])
    s.line('cellos', 12, 'D3:6 r:2 | Bb2:4 A2:3 r:1', [.22, .34, .19, .36, .20])
    s.hit('guitar', 12, 'G2:1 D3:.5 A3:1.5 Bb3:1 | F2:1 A2:.5 D3:1.5 A3:1 | Eb3:1 Bb3:.5 D4:1.5 G3:1 | D3:4', .61)
    s.swell('gongroll', 16, dyn=.39, seconds=4.5)
    s.line('solo', 16, 'A3:1.5 A3:.5 G3:1 E3:1 | E3:1 C3:1 G3:2 | B3:1.5 A3:.5 G3:1 D3:1 | F3:2 A3:1 r:1',
           [.51, .68, .57, .62, .48])
    s.line('basses', 16, 'D2:8 D2:8', [.33, .45, .29, .53])
    s.figure('nylon', 16, 4, 'b . 2 1 3 . 2 1 | b 2 . 1 2 . . 3', dyn=[.45, .53, .62], lo='D3', art='ring')
    s.line('violas', 16, 'F3:3 A3:1 | G3:3 E3:1 | D4:2 B3:2 | A3:2 F3:2', [.23, .39, .46, .34])
    s.line('choir', 16, 'A4:2 G4:1 E4:1 | G4:2 E4:1 C4:1 | B3:2 D4:2 | A4:2 r:2',
           [.41, .59, .48, .65, .55, .24], art='solo')
    s.line('choir', 18, 'G3:2 D3:2 | F3:2 r:2', [.29, .53, .44, .18])
    s.beat('war', 16, 3, '8... .... .... 5... | 7... .... .... ....', dyn=[.71, .59, .77])
    s.roll('D3', 19, 2.5, [.12, .62])
    s.swell('swellmid', 20, dyn=.43, seconds=1.33)
    s.beat('framedrum', 15, 5, '.... .... 5... ..3. | 7... .... .... 4...', dyn=[.44, .65, .73])

    # First view of the road. The top voice walks up while the horn walks down.
    s.bass('basses', 20, 12, [.5, .53, .61, .48, .31], lo='F1')
    s.line('horns', 20, 'F4:2 D4:1 A3:1 | C4:2 A3:1 F3:1 | G3:1.75 A3:.25 Bb3:2 | A3:3 r:1',
           [.41, .6, .55, .63, .38])
    s.line('violins', 20, 'D4:4 F4:4 G4:2 Bb4:2 A4:4 | F4:2 A4:2 C5:3 A4:1 Bb4:3 G4:1 E4:4',
           [.26, .43, .49, .63, .49, .26])
    s.line('violins2', 20, 'Bb3:4 C4:4 D4:4 F4:4 | D4:4 F4:4 G4:4 A4:4',
           [.22, .39, .31, .51, .37, .19], art='trem')
    s.bass('cellos', 20, 8, [.43, .51, .47, .63, .43], lo='D2')
    s.line('choir', 20, 'D4:3 F4:1 | A4:2 G4:1 F4:1 | G4:2 D4:1 Bb3:1 | A3:3 r:1',
           [.62, .74, .64, .68, .39, .18])
    s.line('choir', 20, 'Bb2:4 C3:4 | G3:2 D3:2 | A2:3 r:1', [.59, .66, .54, .46, .27])
    s.line('solo', 23, 'r:2 D3:1 A3:1 | Bb3:1.5 A3:.5 F3:2 | C4:2 A3:1 F3:1 | G3:1.5 Bb3:.5 D4:2 | E4:2 D4:1 A3:1',
           [.45, .64, .59, .72, .61, .49])
    # A second answer climbs through the sixth before falling to E.
    s.line('choir', 24, 'F4:2 A4:2 | C5:3 A4:1 | Bb4:2 D5:1 G4:1 | E4:3 r:1',
           [.54, .66, .59, .72, .48, .29])
    s.line('choir', 24, 'D4:4 | C4:2 A3:2 | G3:2 Bb3:2 | A3:3 r:1', [.36, .62, .51, .68, .41, .25])
    s.hit('harp', 23, 'r:3 A3:1/3 D4:1/3 F4:1/3 | A4:2 D5:2', .44)
    s.figure('guitar', 20, 8, 'b 2 . 3 1 . 2 . | b . 2 1 3 . 1 .', lo='G2', art='ring', dyn=[.66, .61, .73, .63])
    s.beat('flam', 20, 1, '9... .... .... ....', dyn=.85)
    s.beat('war', 20, 4, '.... ..6. .... 7... | 8... .... ..6. .... | 9... ..5. .... 7... | 8... .... 7... ..6.',
           dyn=[.76, .87, .73, .89], rate=.87)
    s.beat('war', 24, 4, '9... ..5. .... 7... | 8... .... ..7. ..5. | 9... .... 7... 5... | 8... .... .... ....',
           dyn=[.89, .79, .92, .74], rate=.90)
    s.beat('wood', 20, 7, '.... 8... ..4. 6..4 | .... 7..5 .... 8...', dyn=[.76, .81, .86, .78])
    s.beat('rattle', 20, 7, '6.4. 8.55 6.4. 7.5. | 6.45 7.4. 5.3. 8.54', dyn=[.66, .8, .74, .87])
    s.hit('nylon', 26, 'G3:.5 D4 F4:1 Bb4:.5 D4 F4:1 | A3:.5 D4 E4:1 A4:2', .76)
    s.swell('drumrise', 28, dyn=.62, seconds=2.1)
    s.beat('war', 28, 4, '9... .... .... 5... | 7... .... .... ....', dyn=[.94, .73, .52, .33], rate=.81)
    s.hit('guitar', 28, 'D3:.5 A3 D4 F4:1 A3:.5 D4:1 | C3:.5 F3 A3 C4:1 F4:.5 C4:1 | '
          'Bb2:.5 F3 A3 D4:1 A3:.5 F3:1 | C3:.5 G3 D4:1 G3:1 r:1', .68)
    s.line('violins', 28, 'A4:4 | C5:4 | D5:3 A4:1 | G4:2 r:2', [.29, .55, .46, .10])
    s.line('horn', 28, 'A3:2 G3:1 F3:1 | A3:3 C4:1 | D4:1.5 F4:.5 A3:2 | G3:2 D3:1 r:1', [.62, .68, .56, .43, .19])
    s.line('solo', 28, 'D3:4 C3:4 Bb2:4 C3:3 r:1', [.41, .49, .23])

    # The hand stops. A harmonic seems to keep singing after the string is muted.
    s.line('sub', 32, 'D1:8 D1:8', [.29, .39, .18, .38, .53])
    s.line('choir', 33, 'r:1 A4:1.5 G4:.5 E4:1 | D4:3 E4:1 | F4:2 r:2',
           [.19, .44, .53, .38, .21, .10], art='solo')
    s.hit('nylon', 32, 'D3:2 A3:1 E4:1 | D4:2 r:2 | r:1 A3:1 E4:2 | F4:2 D4:1 A3:1', .37)
    s.line('bowed', 32, 'A4:8 E4:4 F4:4', [.14, .45, .11, .32, .16])
    s.line('solo', 34, 'r:1 E3:2 D3:1 | A2:3 r:1', [.28, .43, .2])
    s.line('clarinet', 35, 'r:2 F4:1 A4:1 | Bb4:1 G4:3 | A4:1 C5:2 A4:1 | F4:3 D4:1 | E4:3 r:1',
           [.18, .49, .36, .55, .33])
    s.bass('sub', 36, 20, [.43, .56, .62, .67, .71, .6, .52, .39], lo='C1')
    s.bass('basses', 36, 18, [.26, .43, .56, .62, .43, .22], lo='F1')
    s.figure('nylon', 36, 8, 'b . 2 . 3 1 . 2 | b 2 . 1 3 . 4 .', art='ring', lo='A2', dyn=[.51, .67, .57, .69])
    s.line('solo', 36, 'D3:2 G3:1 Bb3:1 | C4:2 A3:2 | D4:3 A3:1 | E3:2 A2:1 r:1',
           [.33, .6, .68, .47, .37])
    s.line('choir', 38, 'A4:4 E4:3 r:1', [.21, .48, .34, .14], art='hum')
    s.beat('wood', 36, 4, '.... 5... .... 6.4. | .... 7... ..4. 6...', dyn=[.51, .74, .82])
    s.beat('war', 38, 2, '8... .... .... 6... | 9... .... .... ....', dyn=[.71, .87, .91])
    s.swell('drumroll', 40, dyn=.58, seconds=3)
    s.swell('swelllong', 40, dyn=.53, seconds=5.8)

    # The distant answer has learned the song. For the first time it
    # finishes a full octave above where the player started.
    s.line('solo', 40, 'A3:2 G3:1 E3:1 | G3:1 E3:.5 D3:1.5 C3:1 | F3:1.5 A3:.5 Bb3:2 | C4:3 A3:1',
           [.56, .67, .49, .7, .61])
    s.line('solo', 44, 'Bb3:2 D4:1 F4:1 | C4:2 A3:1 F3:1 | G3:1 Bb3:1 D4:2 | E4:2 D4:1 A3:1 | D4:4',
           [.66, .78, .57, .71, .74, .39])
    s.line('horns', 40, 'F3:3 A3:1 | C4:2 G3:1 r:1 | D4:3 F4:1 | C4:3 r:1 | G3:2 Bb3:2 | A3:2 C4:1 F3:1 | G3:2 Bb3:1 D4:1 | E4:3 r:1',
           [.49, .58, .47, .72, .58, .71, .48])
    s.bass('cellos', 40, 12, [.41, .49, .56, .50, .61, .47, .22], lo='F2')
    s.line('violas', 40, 'D4:4 | C4:2 G3:2 | F3:3 Bb3:1 | C4:4 | G3:3 D4:1 | C4:4 | Bb3:4 | A3:2 r:2',
           [.23, .39, .31, .44, .39, .25], art='trem')
    s.line('violins', 40, 'F4:2 A4:2 | G4:3 E4:1 | F4:2 D5:2 | C5:3 A4:1 | Bb4:3 D5:1 | C5:2 F5:2 | Eb5:3 D5:1 | E5:3 D5:1',
           [.35, .51, .45, .6, .66, .43])
    reply = ('A4:2 G4:1 E4:1 | G4:1 E4:.5 D4:1.5 C4:1 | F4:1.5 A4:.5 Bb4:2 | C5:3 A4:1 | '
             'Bb4:2 D5:1 F5:1 | C5:2 A4:1 F4:1 | G4:1 Bb4:1 D5:2 | E5:2 D5:1 r:1')
    s.line('choir', 40, reply, [.53, .69, .62, .71, .65, .74, .58, .75, .37], shape=.04)
    s.line('choir', 40, 'D3:4 | C3:4 | Bb2:4 | A2:3 r:1 | G3:4 | F3:3 A3:1 | Eb3:4 | A3:2 r:2',
           [.39, .59, .48, .64, .47, .68, .39, .17])
    s.line('choir', 44, 'F4:2 G4:2 | A4:3 C4:1 | Bb3:3 G3:1 | A3:2 r:2', [.35, .61, .49, .65, .22])
    far = 'F5:3 D5:1 | E5:2 G5:2 | F5:2 E5:.5 D5:1.5 | A4:3 r:1'
    s.line('choir', 48, far, [.65, .72, .64, .78, .57, .36, .18])
    s.line('choir', 48, far, [.72, .78, .65, .82, .67, .43, .19], up=-12)
    s.line('choir', 48, 'Bb2:4 | C3:4 | D3:4 | D3:3 r:1', [.43, .65, .53, .72, .46, .19])
    s.line('violins', 48, 'F5:3 D5:1 | E5:2 G5:2 | F5:2 A4:2 | D5:4', [.61, .70, .49, .26])
    s.line('horn', 48, 'D4:2 A3:2 | G3:1 E3:1 G3:2 | F3:2.25 E3:.25 D3:1.5 | A2:3 r:1', [.51, .63, .45, .18])
    s.figure('cellos', 36, 4, '0 . 2 . . 1 . .', dyn=[.36, .54], lo='D2', art='pizz')
    s.hit('guitar', 40, 'D3:.5 A3 E4 F4:1.5 D4:.5 A3:.5 | C3:.5 G3 D4 G3 E4:1 C4:.5 G3:.5', .74)
    s.hit('guitar', 42, 'Bb2:.5 F3 D4 A4:1 F4:.5 D4:1 | A2:.5 F3 A3 C4:1 F4:.5 C4:1', .73)
    s.figure('guitar', 44, 8, 'b 2 1 . 3 . 1 2 | b 1 2 . 1 2 3 .', dyn=[.71, .79, .74, .84, .52], lo='G2', art='ring')
    s.hit('nylon', 48, 'r:1 D4:.5 F4 A4:1 F4:1 | G4:1 D4:.5 E4 G4:1 E4:1 | D4:1 F4:.5 E4 D4:2', .78)
    s.beat('war', 40, 6, '9... ..6. .... 7... | 9... .... ..6. ..5.', dyn=[.88, .79, .93, .85, .96], rate=.91)
    s.beat('war', 46, 2, '9... ..7. .... 7.6. | 9... .... .... ....', dyn=[.93, .88])
    s.beat('wood', 40, 7, '.... 8... .... 8..4 | ..4. 8.5. .... 7...', dyn=[.78, .87, .93, .84, .94])
    s.beat('rattle', 40, 7, '7.4. 8.54 7.5. 8.45 | 5.45 8.6. 7.45 8.56', dyn=[.77, .81, .77, .9, .94])
    # One last test of the tuning. The player's open strings and the
    # thumb on the wood recall the opening, now in half the time.
    s.roll('A2', 47, 1.5, [.21, .67], at=.5)
    s.hit('nylon', 47, 'r:2 A2:.25 D3:.25 A3:.5 D4:.5 E4:.25 D4:.25', .86)
    s.beat('wood', 47, 1, '.... .... 8... ....', dyn=.77, rate=.76)
    s.beat('war', 48, 4, '9... .... 8... ..5. | 9... ..6. .... 8... | 9... .... 7... ..5. | 9... .... .... ....',
           dyn=[.83, .95, .89, .76], rate=.86)
    s.beat('wood', 48, 3, '.... 9... ..5. 8.4.', dyn=[.92, .81, .96, .84])
    s.beat('rattle', 48, 3, '7.4. 8.45 7.54 8.65', dyn=[.87, .96, .82, .63])

    # The tuning figure remains, but it has acquired a shadow.
    s.line('solo', 52, 'Bb3:3 A3:.5 G3:.5 | F3:2 C3:1 D3:1 | Eb3:2 G3:.5 Eb3:.5 Bb2:1 | D3:4', [.42, .56, .4, .48, .19])
    s.hit('nylon', 52, 'D3:.5 G3 Bb3:1 D4:1 G3:1 | D3:.5 A3 C4:1 F4:1 A3:1 | D3:.5 G3 Bb3:1 Eb4:1 G3:1 | D3:2 A3:2', .44)
    s.line('choir', 52, 'D4:8 Bb3:4 A3:4', [.33, .41, .35, .13], art='hum')
    s.line('sub', 56, 'D1:16', [.4, .31, .26, .07])
    s.line('basses', 56, 'D2:8 A1:4 D2:4', [.25, .32, .16, .04])
    s.hit('guitar', 56, 'D3:1 A3:1 E4:2 | G3:1 C4:1 E4:2 | A3:2 E4:2 | D4:4', .43)
    s.line('horn', 56, 'r:2 A3:2 | G3:2 E3:2 | D3:4 | r:4', [.28, .38, .21, .09])
    s.beat('framedrum', 56, 3, '4... .... .... .... | .... .... ..3. ....', dyn=[.53, .22], rate=.8)
    return s


def restless():
    """The World Stirs More. The two strides of a bar keep turning into three."""
    s = Piece('The World Stirs More', bpm=108, beats=6, bars=64, loop=False, hall=5.2,
              wet=1.28, tonic='A1', seed=514, level=-16.9, tail=4.2)
    s.trim.update(horns=-1.6, basses=-1.3, cellos=-2.25, violin=-1.4, violins2=-1.8, sub=.6, nylon=.9)
    s.trim.update({'@rattle': 3.95, '@wood': 3.14})
    s.tempo = [(0, .94), (6, 1), (14, 1.025), (19, .97), (23, 1.03), (31, 1.045),
               (33, .96), (38, .92), (44, 1), (52, 1.055), (58, 1), (64, .89)]
    low = 'Dmadd9 C/D Gm/D Dm'
    sea = 'Bbmaj7 F/A Gm9 Dsus2'
    s.chords(0, low + ' ' + sea)
    s.chords(8, 'Dmadd9 C/D G/D Gm/D | Bbmaj7 Am7 Gm9 Asus4')
    s.chords(16, 'Gm7 F/A Bbmaj7 Cadd9 | Gm7 F/A Ebmaj7 Asus4')
    s.chords(24, 'Dm Cadd9 Bbmaj7 F/A | Gm7 F Ebmaj7 Dm')
    s.chords(32, 'D5 Am/D Gm/D Dsus2 | Ebmaj7 Gm/D Bb/D Asus4')
    s.chords(40, sea + ' | Gm7 Am7 Bbmaj7 Asus4')
    s.chords(48, 'Dmadd9 Cadd9 G/B Bbmaj7 | Gm9 Dm/F Ebmaj7 Asus4')
    s.chords(56, 'Bbmaj7 F/A Gm7 Dm | Eb/D Gm/D Dsus2 D5')
    s.bass('sub', 0, 32, [.59, .69, .74, .63, .77, .71, .81, .76, .53], lo='C1')
    s.bass('basses', 0, 16, [.31, .45, .37, .52, .48], lo='F1')

    # A clock inside the ward. Steel on the upbeats, gut answering on
    # the weaker second stride. The cello only sings after four bars.
    s.hit('guitar', 0, 'D3:1 A3 E4:2 F4:1 E4 | D3:1 G3 E4:2 G4:1 E4', .61)
    s.hit('guitar', 2, 'D3:1 G3 Bb3:2 D4:1 Bb3 | D3:1 A3 D4:2 r:2', .58)
    s.line('cellos', 0, 'A2:3 D3:2 r:1 | G2:3 D3:2 r:1 | Bb2:3 D3:2 r:1 | A2:5 r:1', [.35, .5, .42, .31])
    s.line('horn', 1, 'r:3 E3:3 | D3:6 A2:6', [.22, .4, .34, .18])
    s.line('violas', 2, 'G3:6 F3:6', [.21, .37, .22], art='trem')
    s.line('choir', 0, 'D3:4 A2:2 | D3:5 r:1 | D3:4 G2:2 | A2:5 r:1', [.52, .41, .57, .46, .61, .31])
    s.line('choir', 0, 'r:3 A3:3 | G3:4 E3:2 | G3:4 Bb3:2 | A3:3 F3:2 r:1',
           [.29, .49, .41, .62, .53, .27], art='solo')
    s.beat('wood', 0, 8, '..5... ....74 | ..5... 6...5.', step=.5, dyn=[.65, .72, .61, .77], rate=1.06)
    s.beat('war', 0, 8, '9.. ... | ... .6.', step=1, dyn=[.85, .61, .74, .63, .80], rate=.81)
    s.beat('rattle', 4, 4, '5.4.54 6.4..5 | 6.4..4 6.4.54', step=.5, dyn=[.48, .71, .56])
    s.figure('nylon', 4, 8, 'b . 2 1 . 3 | b 2 3 . 1 2', step=1, dyn=[.59, .71, .64], lo='A2', art='ring')
    s.line('solo', 4, 'F3:2 A3:1 D4:3 | C4:2 A3:.5 G3:.5 F3:2 C3:1 | D3:2 G3:1 A3:1 Bb3:1 G3:1 | E3:3 D3:2 r:1',
           [.41, .69, .52, .66, .48, .34])
    turning = 'A3:3 G3:2 E3:1 | G3:1 E3:1 D3:2 C3:1 D3:1 | B3:3 A3:1 G3:2 | Bb3:2.5 A3:.25 G3:2.25 D3:1'
    s.line('solo', 8, turning, [.5, .69, .45, .66, .58, .36])
    s.line('choir', 6, 'D4:3 G4:2 Bb4:1 | A4:3 E4:2 r:1', [.23, .53, .64, .46, .28], art='solo')
    s.line('violins2', 6, 'Bb3:3 F4:3 | E4:5 r:1', [.14, .43, .37, .17], art='trem')
    s.line('choir', 8, turning, [.51, .63, .53, .67, .54, .46], up=12)
    s.line('choir', 8, 'D3:6 | G3:3 E3:3 | D3:4 G3:2 | D3:4 r:2', [.43, .51, .39, .61, .24], art='hum')
    s.roll('A2', 7, 2, [.26, .59], at=3)
    s.beat('war', 8, 8, '9.6 .7. | 8.. ..6', step=1, dyn=[.82, .73, .84, .76, .63], rate=.91)
    s.beat('wood', 8, 8, '..6... 7...64 | ..7.4. 8..5..', step=.5, dyn=[.71, .79, .88, .68])
    s.beat('rattle', 8, 6, '6.4.54 7.4..5 | 6.4..4 7.4.54', step=.5, dyn=[.73, .80, .76, .59])
    s.line('violas', 8, 'A3:4 E4:2 | C4:4 G3:2 | G3:4 B3:2 | Bb3:3 D4:3', [.27, .44, .34, .42])
    s.line('horns', 12, 'D4:3 A3:2 F3:1 | G3:2 E3:1 C3:2 r:1 | D3:1 G3:2 A3:1 Bb3:2 | A3:3 E3:2 r:1',
           [.45, .64, .46, .61, .52, .31])
    s.line('cellos', 12, 'F3:3 D3:3 | E3:4 r:2 | G2:4 D3:2 | A2:5 r:1', [.29, .46, .35, .48, .27])
    s.line('violins', 12, 'F4:3 A4:3 | C5:2 A4:4 | Bb4:3 F4:3 | E4:3 r:3', [.31, .54, .43, .59, .48, .19])
    s.hit('guitar', 12, 'Bb2:1 F3 A3:2 F3:1 D4 | A2:1 E3 G3:2 E3:1 C4 | G2:1 D3 A3:2 D3:1 Bb3 | A2:1 D3 E3:4', .68)

    # Three steps underneath two. Higher voices walk out of the ward
    # while the low strings keep going around it.
    s.figure('basses', 16, 8, 'b> . b . b . | b . b . b 2', step=1, dyn=[.43, .54, .48, .60, .45, .58, .32], lo='D1', gate=.76)
    s.figure('cellos', 16, 8, '0> 2 . 1 2 . | 0 . 2 3 . 1', step=1, dyn=[.41, .57, .46, .59, .49, .61, .25], lo='G2', gate=.78)
    s.line('solo', 16, 'D3:1 G3:2 Bb3:2 G3:1 | A3:1 C4:2 F4:2 C4:1 | D4:3 A3:2 F3:1 | G3:2 E3:1 D3:2 r:1',
           [.54, .7, .58, .69, .51])
    s.line('solo', 20, 'G3:1 Bb3:2 D4:2 Bb3:1 | C4:1 F4:2 A4:2 F4:1 | G4:3 D4:1 Bb3:2 | A3:3 E3:2 r:1',
           [.59, .72, .7, .62, .49])
    s.line('violins', 16, 'Bb4:4 D5:2 | C5:6 D5:4 F5:2 | E5:3 D5:3 | F5:6 C5:6 Bb4:6 A4:6',
           [.26, .48, .42, .57, .35])
    # The clock vanishes. Three syllables unaccompanied by percussion,
    # then two high voices counting in six while the wood counts in three.
    s.line('choir', 15, 'r:3 A4:1 E4:1 D4:1 | G4:3 Bb4:2 G4:1 | C5:3 A4:2 F4:1 | '
           'D5:3 A4:2 F4:1 | G4:2 E4:1 D4:2 r:1', [.26, .58, .65, .53, .71, .61, .52, .31], art='solo')
    s.line('choir', 16, 'Bb3:4 G3:2 | A3:3 C4:3 | F4:3 D4:3 | C4:3 G3:2 r:1', [.41, .59, .53, .71, .51, .23])
    s.line('choir', 20, 'G4:1 Bb4:2 D5:2 Bb4:1 | C5:1 F5:2 A5:2 F5:1 | G5:3 D5:1 Bb4:2 | A4:3 E4:1 r:2',
           [.53, .65, .55, .59, .53, .61, .43, .18])
    s.line('choir', 20, 'Bb3:3 F4:3 | A3:3 F4:3 | G4:4 D4:2 | E4:3 r:3', [.36, .56, .47, .61, .42, .15])
    s.line('choir', 22, 'Eb3:6 A2:4 r:2', [.36, .57, .46, .21])
    s.hit('nylon', 18, 'Bb2:1 F3 D4 F4:2 D4:1 | C3:1 G3 D4 E4:2 C4:1', .72)
    s.hit('nylon', 20, 'G2:1 D3 Bb3 D4:2 F4:1 | A2:1 F3 A3 F4:2 C4:1 | Eb3:1 G3 Bb3 D4:3 | A2:1 D3 E3:1 r:3', .67)
    s.beat('wood', 16, 7, '8...7. ..8.54 | 7...7. ..8.4.', step=.5, dyn=[.73, .82, .79, .91])
    s.beat('war', 17, 7, '9.. 7.6 | 8.6 .7. | 8.. 6.5 | 9.6 .7.', step=1, dyn=[.82, .73, .84, .91, .81], rate=.86)
    s.beat('rattle', 18, 5, '6.4.65 7.4.54 | 6.5.54 7.4.64', step=.5, dyn=[.71, .79, .82])
    s.swell('swelllong', 24, dyn=.43, seconds=4.3)
    s.bass('basses', 24, 8, [.61, .55, .63, .37], lo='F1')
    s.figure('cellos', 24, 6, 'b> 2 . 1 2 . | b . 2 3 . 1', step=1, dyn=[.54, .66, .58, .51], lo='D2')
    s.line('violas', 24, 'F3:3 A3:3 | G3:3 E3:3 | F3:3 Bb3:3 | C4:6 | D4:6 C4:6 Bb3:6 A3:5 r:1',
           [.39, .51, .47, .54, .39, .22])
    s.line('horns', 24, 'A3:3 G3:2 F3:1 | G3:1 E3:1 D3:2 C3:1 D3:1 | F3:3 A3:2 Bb3:1 | C4:3 A3:2 r:1',
           [.66, .72, .56, .67, .49])
    s.line('horns', 28, 'D4:2 F4:1 Bb3:3 | C4:3 A3:2 F3:1 | G3:2 Bb3:1 D4:3 | A3:5 r:1', [.53, .74, .66, .54, .23])
    s.line('violins', 24, 'D5:5 A4:1 | E5:4 D5:2 | F5:4 D5:2 | C5:5 A4:1 | Bb4:3 D5:3 | A4:6 G4:6 F4:6',
           [.5, .61, .54, .48, .28])
    s.line('choir', 24, 'D4:3 A4:3 | E4:3 G4:3 | F4:3 A4:2 Bb4:1 | C5:3 A4:2 r:1 | '
           'D5:2 F5:1 Bb4:3 | C5:3 A4:2 F4:1 | G4:2 Bb4:1 D5:3 | A4:4 r:2',
           [.58, .72, .63, .75, .64, .76, .61, .69, .49, .18])
    s.line('choir', 24, 'D3:6 E3:6 F3:6 A3:4 r:2 | Bb3:6 A3:3 F3:3 | G3:3 Eb3:3 | D3:4 r:2',
           [.49, .65, .58, .69, .55, .33, .17])
    s.line('choir', 28, 'D4:2 F4:1 Bb3:3 | C4:3 A3:2 F3:1 | G3:2 Bb3:1 D4:3 | A3:4 r:2', [.44, .61, .57, .64, .42, .22])
    s.hit('harp', 24, 'D3:1 A3 D4 F4 A4 D5 | C5:3 G4:3 | F4:2 D4:2 A3:2 | C4:6', .53)
    s.beat('flam', 24, 1, '9.. ...', step=1, dyn=.94)
    s.beat('war', 24, 4, '... 7.5 | 9.6 .7. | 9.. 7.6 | 9.6 .8.', step=1, dyn=[.83, .92, .86, .89])
    s.beat('war', 28, 4, '9.6 .7. | 8.. 7.5 | 8.. ... | 7.. ...', step=1, dyn=[.94, .81, .84, .63])
    s.beat('wood', 24, 6, '..7... 8...54 | ..7.5. 8...65', step=.5, dyn=[.84, .77, .92, .81])
    s.beat('rattle', 24, 6, '6.5.54 8.5.54 | 7.5.64 8.4.65', step=.5, dyn=[.79, .83, .92, .76])
    s.figure('guitar', 24, 7, 'b . 2 3 . 1 | b 1 2 3 2 .', step=1, lo='A2', dyn=[.68, .76, .74, .49], art='ring')

    # At a standstill. The motif sounds from opposite sides of the path.
    s.line('sub', 32, 'D1:24', [.38, .28, .42, .48])
    s.hit('nylon', 32, 'r:2 A3:4 | G3:2 E3:4 | r:2 D3:1 G3:3 | E3:2 D3:4', .38)
    s.hit('guitar', 32, 'D3:6 | r:3 A2:3 | D3:5 D4:1 | A3:6', .34)
    s.line('violin', 33, 'r:3 A4:3 | G4:4 D4:2 | E4:3 A3:2 r:1', [.24, .48, .31, .16])
    s.line('choir', 32, 'A3:4 D4:2 | E4:2 D4:1 C4:2 r:1 | r:3 G4:3 | E4:3 D4:2 r:1',
           [.21, .48, .39, .55, .29, .16], art='solo')
    s.line('choir', 34, 'D3:6 D3:5 r:1', [.21, .41, .23], art='hum')
    s.beat('framedrum', 33, 6, '... .4. | 6.. ...', step=1, dyn=[.48, .64])
    s.bass('sub', 36, 28, [.49, .6, .61, .69, .77, .63, .47, .18], lo='C1')
    s.bass('basses', 36, 24, [.32, .46, .52, .62, .66, .49, .25], lo='F1')
    s.line('solo', 36, 'G3:3 Bb3:2 D4:1 | D4:2 Bb3:1 G3:2 D3:1 | F3:3 Bb3:2 F3:1 | E3:2 D3:1 A2:2 r:1',
           [.3, .55, .47, .6, .44, .3])
    s.line('horn', 36, 'Eb3:4 G3:2 | D3:5 r:1 | Bb2:4 D3:2 | A2:5 r:1', [.32, .47, .38, .51, .25])
    s.figure('nylon', 36, 8, 'b 1 2 . 2 3 | b . 2 3 . 2', step=1, lo='G2', art='ring', dyn=[.4, .52, .59])
    s.swell('gongroll', 40, dyn=.48, seconds=4.8)

    # The six beats divide first under the fingers, then at the bows.
    s.line('solo', 40, 'D4:3 A3:1 Bb3:1 F3:1 | C4:3 G3:1 A3:1 F3:1 | Bb3:3 G3:1 D3:1 G3:1 | A3:4 E3:2',
           [.49, .66, .52, .7, .49])
    s.line('horns', 40, 'F3:4 D3:2 | F3:3 A3:2 r:1 | G3:3 Bb3:3 | A3:5 r:1', [.36, .59, .44, .51, .29])
    s.line('violas', 40, 'A3:6 C4:6 | D4:6 E4:6', [.21, .44, .39, .52], art='trem')
    s.figure('cellos', 40, 8, 'b> . 2 . 1 . | b . 2 1 . 2', step=1, lo='D2', dyn=[.41, .56, .52, .62, .49, .61, .38], gate=.82)
    s.figure('violins2', 44, 4, '0> . 1 2 . 3 | 0 1 . 2 1 .', step=1, lo='G3', dyn=[.28, .42, .35, .46, .29])
    s.hit('nylon', 44, 'G2:1 D3 G3 Bb3:2 D4:1 | A2:1 E3 A3 C4:2 E4:1 | '
          'Bb2:1 F3 D4 A4:2 F4:1 | A2:1 E3 A3 D4:1 r:2', .73)
    s.line('violin', 44, 'D5:3 F5:1 D5:2 | E5:3 G5:1 E5:2 | F5:3 A5:1 F5:2 | E5:4 D5:2',
           [.4, .63, .49, .68, .59])
    s.line('solo', 44, 'D3:3 F3:1 D3:2 | E3:3 G3:1 E3:2 | F3:3 A3:1 F3:2 | E3:4 D3:2',
           [.49, .61, .52, .7, .6])
    s.line('choir', 40, 'F4:6 | A4:3 F4:3 | G4:3 D4:3 | E4:4 r:2', [.21, .49, .38, .62, .32, .21], art='solo')
    s.line('choir', 42, 'Bb3:6 | A3:6 | G3:4 D3:2 | A3:4 E3:2 | Bb3:4 F3:2 | A3:3 r:3',
           [.23, .47, .39, .62, .49, .68, .35, .17])
    s.line('choir', 44, 'D4:3 F4:1 D4:2 | E4:3 G4:1 E4:2 | F4:3 A4:1 F4:2 | E4:3 r:3',
           [.43, .59, .55, .69, .54, .71, .27])
    s.beat('war', 40, 7, '9.. 7.. | 8.6 .7.', step=1, dyn=[.70, .83, .76, .89], rate=.81)
    s.beat('wood', 40, 7, '....6. ...5.. | 7...6. ..8...', step=.5, dyn=[.61, .73, .81, .91])
    s.beat('rattle', 42, 5, '5.4..5 7.4.54 | 6.4.54 7.5.64', step=.5, dyn=[.63, .84, .73, .88])
    s.roll('A2', 47, 4, [.16, .42, .74])
    s.swell('swellmid', 48, dyn=.55, seconds=1.4)

    # The altered third in bar 50 lifts the earth. The fall back to B flat
    # happens against an A in the distant choir.
    s.line('horns', 48, 'A3:3 G3:2 E3:1 | G3:1 E3:1 D3:2 C3:1 D3:1 | B3:3 A3:1 G3:2 | Bb3:3 D4:2 r:1',
           [.68, .76, .62, .8, .65])
    s.line('horns', 52, 'D4:4 F4:2 | A3:4 D4:2 | G3:2 Bb3:1 D4:3 | E4:4 D4:1 r:1',
           [.7, .81, .66, .79, .54])
    s.line('violas', 48, 'D4:6 | C4:3 G3:3 | G3:6 F3:6 | D3:6 A3:6 | Bb3:6 A3:6',
           [.34, .52, .46, .57, .39, .25], art='trem')
    s.line('violins', 48, 'F5:4 E5:2 | G5:3 E5:2 D5:1 | D5:3 G5:3 | F5:4 D5:2 | Bb4:3 F5:3 | A4:4 F4:2 | G4:1 Bb4:2 D5:3 | E5:4 D5:2',
           [.55, .72, .6, .68, .51, .66, .56])
    s.line('choir', 48, turning, [.62, .72, .63, .75, .67, .79, .64], up=12, shape=.028)
    s.line('choir', 48, 'D3:3 F3:3 | E3:3 G3:3 | D3:6 | F3:6 | G3:4 D3:2 | F3:6 | Eb3:6 | A3:4 r:2',
           [.49, .65, .58, .73, .61, .72, .49, .29])
    s.line('choir', 51, 'A4:3 D5:2 r:1', [.39, .61, .47], art='solo')
    crest = 'D5:4 F5:2 | A4:4 D5:2 | G4:2 Bb4:1 D5:3 | E5:4 D5:1 r:1'
    s.line('choir', 52, crest, [.64, .73, .67, .78, .61, .74, .51], shape=.031)
    s.line('choir', 52, crest, [.72, .82, .74, .83, .69, .79, .55], up=-12, shape=.025)
    s.line('solo', 48, 'D3:3 A3:3 | E3:3 G3:3 | G3:2 B3:1 D4:3 | F4:2 D4:1 Bb3:2 F3:1 | '
           'G3:2 A3:1 Bb3:2 D4:1 | A3:3 F3:2 D3:1 | G3:3 Eb3:2 G3:1 | A3:4 E3:2',
           [.57, .66, .74, .58, .71, .64, .53])
    s.figure('cellos', 48, 8, 'b> . 2 1 . 2 | b> 2 . 1 2 .', step=1, lo='D2', dyn=[.62, .58, .65, .51])
    s.figure('guitar', 48, 12, 'b 2 1 3 . 2 | b 1 . 3 2 1', step=1, lo='A2', dyn=[.76, .71, .84, .73, .53], art='ring')
    s.hit('nylon', 50, 'r:2 G3:1 B3:1 D4:1 G4:1 | F4:2 D4:1 A3:2 r:1 | '
          'G3:1 Bb3 D4 F4:2 A4:1 | F4:1.5 D4:.5 A3:1 D4:1 A3:2', .77)
    s.beat('war', 48, 8, '9.6 .7. | 9.. 7.6 | 9.7 .8. | 9.. 7..', step=1, dyn=[.97, .84, .92, .86, .98], rate=.89)
    s.beat('wood', 48, 8, '..7... 8...65 | ..7.5. 8...64', step=.5, dyn=[.91, .82, .95, .84, .93])
    s.beat('rattle', 48, 8, '7.5.64 8.5.65 | 7.5.64 8.5.54', step=.5, dyn=[.87, .81, .9, .82, .97])
    s.beat('taikohi', 48, 8, '... 6.5 | .6. .56', step=1, dyn=[.69, .84, .77])
    s.beat('cymbal', 48, 1, '8.. ...', step=1, dyn=.62)
    s.swell('drumrise', 56, dyn=.59, seconds=2.6)
    s.beat('war', 56, 4, '9.. 7.5 | 8.6 .7. | 8.. ..6 | 8.. ...', step=1, dyn=[.96, .85, .79, .63], rate=.82)
    s.beat('wood', 56, 3, '..7... 8...74', step=.5, dyn=[.89, .72, .59])
    s.line('violins', 56, 'F5:6 C5:3 A4:3 | Bb4:4 G4:2 A4:6', [.65, .54, .45, .32])
    s.line('choir', 56, 'D5:3 A4:2 F4:1 | C5:3 A4:2 F4:1 | G4:1 D4:2 Bb3:2 G3:1 | A3:5 r:1',
           [.73, .65, .71, .61, .43, .26], art='solo')
    s.line('choir', 56, 'F4:4 D4:2 | C4:6 | Bb3:3 G3:3 | D3:5 r:1', [.6, .68, .57, .61, .46, .23])
    s.line('solo', 56, 'D4:3 A3:2 F3:1 | C4:3 A3:2 F3:1 | G3:1 D3:2 Bb2:2 G2:1 | A2:5 r:1', [.64, .53, .61, .34])

    s.line('horn', 60, 'G3:4 Eb3:2 | D3:4 Bb2:2 | A2:6 D3:5 r:1', [.38, .43, .31, .16])
    s.line('choir', 60, 'Bb3:12 A3:12', [.26, .38, .09], art='hum')
    s.hit('nylon', 60, 'D3:2 G3:1 Bb3:2 Eb4:1 | D3:2 G3:1 D4:3 | D3:2 A3:1 E4:3 | A3:3 D3:3', .38)
    s.beat('framedrum', 60, 3, '6.. ... | ... .4.', step=1, dyn=[.54, .3])
    return s


def surging():
    """The Tide Ascends. Twelve bars to find shelter. The second wave is higher."""
    s = Piece('The Tide Ascends', bpm=88, beats=4, bars=56, loop=False, hall=5.4,
              wet=1.48, tonic='G1', seed=508, level=-16.95, tail=4.2, boom=2)
    s.trim.update(horns=-1.8, horn=-.83, basses=-1.7, sub=1.5, guitar=1, cellos=-2.65, violins=.75)
    s.trim.update({'@rattle': 3.65, '@wood': 3.1})
    s.tempo = [(0, .95), (8, 1), (15, 1.02), (23, 1.045), (27, .99), (31, .93),
               (36, 1), (47, 1.045), (52, .985), (56, .93)]
    sky = 'Cmadd9 Abmaj7 Bbadd9 Cm | Fm7 Abmaj7 Bbadd9 Gsus4'
    s.chords(0, 'C5 Csus2 Cm Cm | ' + sky)
    s.chords(12, 'Abmaj7 Bb6 Cm Eb/G | Fm7 Eb/G Abmaj7 Bbadd9')
    s.chords(20, 'Cm Gm/Bb Abmaj7 Eb/G | Fm7 Gm7 Abmaj7 Gsus4')
    s.chords(28, 'C5 Csus2 Ab/C Fm/C | Dbmaj7/C Abmaj7/C Fm Gsus4')
    s.chords(36, sky + ' | Abmaj7 Bbadd9 Cm Gm/Bb | Abmaj7 Eb/G Fm7 Gsus4')
    s.chords(52, 'Cm Ab/C Gm/C Cm')

    # A tremor well below the horizon. The old eight bell pitches are
    # now the tops of two broken chords in the cello and guitar.
    call = 'C3:1.5 Eb3:.5 G3:2 | Ab3:1.5 C4:2.5 | D4:2 G3:2 | Eb3:3 r:1'
    s.line('sub', 0, 'C1:16', [.56, .73, .62, .70])
    s.line('basses', 0, 'C2:8 G1:4 C2:4', [.34, .45, .29, .5])
    s.hit('guitar', 0, 'C3:.5 G3 C4:2 G3:1 | C3:.5 G3 D4:2 G3:1 | C3:.5 G3 Eb4:2 G3:1 | C3:.5 G3 Eb4:1 G4:1 r:1', .71)
    s.line('solo', 1, 'r:2 G3:1 D3:1 | Eb3:2 D3:1 C3:1 | G2:3 r:1', [.49, .63, .48, .33])
    s.line('violas', 0, 'G3:8 G3:4 Eb3:4', [.11, .37, .22, .49], art='trem')
    # The men count three, three, two beneath the plucks. A woman
    # takes a single breath to sing the whole way down to C.
    s.line('choir', 0, 'C3:1.5 G2:1.5 C3:1 | D3:1.5 G2:1.5 C3:1 | Eb3:1.5 G2:1.5 C3:1 | C3:3 r:1',
           [.49, .59, .47, .65, .52, .58, .33, .17], art='hum', legato=False)
    s.line('choir', 0, 'r:2 G4:2 | F4:1.5 D4:2.5 | Eb4:1.5 D4:.5 C4:2 | G3:3 r:1',
           [.36, .63, .52, .68, .44, .49, .18], art='solo')
    s.beat('war', 0, 4, '9... ..6. .... 6... | 7... .... .... ....', dyn=[.84, .69, .76, .59], rate=.8)
    s.beat('wood', 0, 4, '.... .... 6... ..54 | ..4. ..6. .... 5...', dyn=[.53, .66, .58], rate=.83)
    s.swell('gongroll', 4, dyn=.49, seconds=3.2)
    s.bass('sub', 4, 24, [.69, .63, .74, .77, .68, .81, .85, .54], lo='C1')
    s.bass('basses', 4, 24, [.44, .5, .54, .46, .61, .67, .42], lo='F1')
    s.line('solo', 4, call, [.54, .67, .6, .75, .57, .34])
    s.line('solo', 8, 'Ab3:1.5 C4:.5 F4:2 | Eb4:1 C4:.5 Bb3:.5 Ab3:1 G3:1 | F3:1.5 Bb3:.5 D4:1 C4:1 | G3:3 r:1',
           [.55, .75, .56, .63, .74, .41])
    s.figure('nylon', 4, 8, 'b 2 . 3 2 1 . 2 | b . 2 3 . 1 2 .', dyn=[.64, .72, .59, .76], lo='G2', art='ring')
    s.figure('cellos', 4, 8, 'b> . . 2 . . b . | b> . 2 . 0 . . 2', dyn=[.44, .54, .48, .59], lo='C2')
    s.line('violins', 4, 'G4:3 Eb4:1 | Ab4:3 C5:1 | Bb4:3 F4:1 | G4:3 r:1',
           [.22, .45, .37, .58, .43, .25])
    s.line('violins2', 8, 'Ab4:2 C5:2 | G4:3 Eb4:1 | F4:3 Bb4:1 | G4:2 r:2',
           [.33, .46, .39, .55, .27], art='trem')
    s.line('horn', 6, 'r:1 F3:1 Bb3:2 | G3:3 r:1 | C4:2 Ab3:1 F3:1 | Eb3:3 r:1 | F3:2 D4:2 | C4:2 G3:2',
           [.38, .53, .41, .52, .34, .57, .47])
    s.line('choir', 8, 'C4:2 Eb4:2 | G4:1 Eb4:1 C4:2 | D4:2 F4:1 Bb4:1 | G4:2 r:2',
           [.36, .54, .46, .71, .49, .25])
    s.line('choir', 8, 'F3:3 C3:1 | Eb3:4 | Bb2:2 D3:2 | G3:2 r:2', [.36, .57, .43, .62, .25])
    s.beat('war', 4, 7, '9... ..7. .... 7... | 9... .... ..5. ..6.', dyn=[.74, .67, .83, .74, .88], rate=.9)
    s.beat('wood', 4, 7, '.... 7..5 6... ..4. | ...5 7.4. .... 8...', dyn=[.64, .77, .84, .75])
    s.beat('rattle', 6, 5, '6.4. 7.45 6.4. 8.54 | 6.43 7.4. 6.54 7.5.', dyn=[.59, .79, .73, .84])
    s.roll('G2', 11, 3, [.16, .5, .67])
    s.swell('swellmid', 12, dyn=.45, seconds=1.28)

    # Twelve turns of the Wake. Every bar opens with a blow. Rising
    # solo voices move at half the speed of the falling horn.
    s.beat('flam', 12, 1, '9... .... .... ....', dyn=.94, rate=.89)
    s.beat('war', 12, 4, '.... ..7. ...4 7... | 9... .... 7... ..5. | 9... ..6. ...4 7... | 9... .... .... 7...',
           dyn=[.83, .89, .81, .87], rate=.91)
    s.beat('war', 16, 8, '9... ..7. .... 7... | 9... .... 7... ..6. | 9... ..7. .... 7..4 | 9... ..6. 7... ....',
           dyn=[.91, .81, .96, .85, .93], rate=.84)
    s.beat('war', 24, 4, '9... .... .... 7... | .... ..7. .... 8... | 9... .... .... 7... | 9... .... .... ....',
           dyn=[.89, .78, .88, .72], rate=.84)
    s.beat('wood', 12, 14, '.... 8... ..5. .4.. | ..5. 8..4 .... 8.4.', dyn=[.87, .76, .92, .81, .95, .72])
    s.beat('rattle', 12, 12, '7.5. 8.45 7.54 8.56 | 6.54 8.5. 7.5. 8.65', dyn=[.81, .73, .86, .79, .92, .72])
    s.beat('tomlow', 14, 10, '.... .... ..6. ..5. | .... ..5. .6.. 7...', dyn=[.66, .72, .81, .66])
    s.line('horns', 12, 'G3:1.5 C4:.5 Eb4:2 | D4:1.5 C4:.5 Bb3:1 G3:1 | C4:2.5 G3:.5 Eb3:1 | G3:3 r:1',
           [.59, .74, .63, .75, .47])
    s.line('horns', 16, 'Ab3:1.5 C4:.5 Eb4:2 | G3:2 Bb3:1 Eb4:1 | C4:3 G3:1 | F3:2 Bb3:1 r:1',
           [.62, .72, .56, .71, .45])
    s.line('solo', 12, 'Eb3:3 C3:1 | D3:2 G3:2 | G3:2 Eb3:1 C3:1 | Bb2:2 Eb3:1 r:1 | '
           'F3:1.5 Ab3:.5 C4:2 | Bb3:2 G3:1 Eb3:1 | Ab3:2 C4:2 | D4:2 C4:1 Bb3:1',
           [.47, .61, .45, .65, .57, .72, .58])
    s.figure('cellos', 12, 16, '0> 2 . 1 2 . 3 2 | 0> . 2 3 . 1 2 .', dyn=[.53, .49, .58, .54, .62, .49, .34, .19], lo='C2')
    s.line('violas', 12, 'G3:4 | F3:2 Bb3:2 | C4:4 | G3:3 Bb3:1 | C4:4 | Bb3:4 | Eb4:3 C4:1 | D4:3 r:1',
           [.32, .44, .38, .54, .41, .23])
    s.line('choir', 12, 'C4:4 D4:4 Eb4:7 r:1 | F4:4 G4:3 Bb4:1 | C5:3 Eb5:1 D5:3 r:1',
           [.51, .68, .56, .73, .51, .66, .57, .77, .63, .39], art='solo')
    s.line('choir', 12, 'Eb3:4 F3:4 | G3:4 Bb3:3 r:1 | Ab3:4 Bb3:4 C4:4 D4:3 r:1',
           [.42, .63, .47, .71, .57, .73, .49])
    s.figure('guitar', 12, 8, 'b 2 1 3 . 1 2 . | b . 1 3 2 1 2 .', dyn=[.68, .76, .69, .79], lo='G2', art='ring')
    s.line('violins', 12, 'Eb5:4 D5:4 | C5:4 Bb4:4 | Ab4:4 G4:4 | Eb5:3 C5:1 D5:4', [.31, .56, .39, .67, .5])
    s.swell('swelllong', 20, dyn=.64, seconds=5.2)
    s.line('solo', 20, 'G3:2 F3:1 Eb3:1 | D3:2 G3:1 Bb3:1 | C4:3 G3:1 | Eb3:2 G3:1 r:1',
           [.57, .73, .54, .71, .4])
    s.line('horns', 20, 'Eb4:3 G3:1 | D4:2 Bb3:1 G3:1 | C4:3 Eb4:1 | Bb3:3 r:1 | C4:2 Ab3:2 | Bb3:2 D4:2 | Eb4:3 C4:1 | D4:3 r:1',
           [.72, .78, .64, .71, .57, .8, .54, .31])
    s.line('violins', 20, 'G5:3 Eb5:1 | D5:2 Bb4:2 | Eb5:3 C5:1 | Bb4:4 | Ab4:3 C5:1 | Bb4:3 D5:1 | Eb5:4 D5:4',
           [.66, .58, .61, .46, .55, .68, .44, .19])
    wave = ('G5:2 F5:1 Eb5:1 | D5:2 G4:1 Bb4:1 | C5:3 G4:1 | Eb4:2 G4:1 r:1 | '
            'Ab4:2 C5:2 | Bb4:3 D5:1 | Eb5:3 C5:1 | D5:2 r:2')
    s.line('choir', 20, wave, [.66, .58, .72, .61, .46, .69, .62, .74, .49, .19], shape=.035)
    s.line('choir', 20, wave, [.72, .63, .77, .66, .52, .74, .66, .76, .53, .22], up=-12)
    s.line('choir', 20, 'C3:4 | Bb2:4 | Eb3:4 | G3:3 r:1 | F3:4 | G3:4 | Ab3:4 | G3:3 r:1',
           [.47, .62, .49, .71, .58, .66, .42, .21])
    s.hit('guitar', 20, 'C3:.5 Eb3 G3 C4:1.5 G3:.5 Eb3:.5 | Bb2:.5 D3 Bb3 D4:1 Bb3:.5 G3:1 | '
          'Ab2:.5 Eb3 Ab3 C4:1.5 G4:.5 Eb4:.5 | G2:.5 Eb3 G3 Bb3:1 Eb4:.5 Bb3:1', .78)
    s.hit('harp', 24, 'F3:.5 Ab3 C4 Eb4 F4:2 | G3:.5 Bb3 D4 F4 G4:2 | Ab3:.5 C4 Eb4 G4 Ab4:2 | G4:4', .62)
    s.hit('guitar', 26, 'Ab2:1 Eb3:.5 Ab3 C4:1 G4:1 | r:2 G2:.25 D3 G3 C4 D4:1', .71)
    s.swell('gongroll', 28, dyn=.41, seconds=3.7)

    # Stone overhead. All the drums disappear except a single tap
    # bouncing down the gallery. Something outside repeats our signal.
    s.line('sub', 28, 'C1:16', [.42, .35, .28, .49])
    s.line('basses', 28, 'C2:8 Ab1:4 C2:4', [.31, .22, .33])
    s.hit('nylon', 28, 'r:1 G3:1 C4:2 | D4:1 G3:1 D3:2 | Eb3:2 C4:1 Ab3:1 | F3:1 C3:3', .48)
    s.line('choir', 29, 'r:1 C5:1 G4:2 | Ab4:3 Eb4:1 | F4:2 C4:2', [.21, .55, .46, .61, .22], art='solo')
    s.line('solo', 30, 'r:1 C3:1 Eb3:1 Ab3:1 | C4:2 Ab3:1 F3:1 | Db3:2 F3:.5 Ab3:.5 C4:1 | Eb4:2 C4:2 | '
           'Ab3:1.5 C4:.5 F3:2 | G3:2 D3:1 r:1', [.31, .54, .43, .66, .55, .62, .45])
    s.line('horn', 32, 'F3:1.5 Ab3:.5 Db4:2 | C4:2 G3:2 | F3:2 C4:2 | D4:3 r:1', [.27, .55, .44, .61, .36])
    s.bass('sub', 32, 20, [.49, .68, .76, .71, .82, .89, .53], lo='C1')
    s.bass('basses', 32, 20, [.38, .51, .62, .56, .67, .45], lo='F1')
    s.figure('guitar', 32, 12, 'b . 2 3 1 . 2 . | b 2 1 . 2 . 3 2', lo='G2', dyn=[.56, .74, .66, .83], art='ring')
    s.line('choir', 32, 'Ab3+F4:4 G3+Eb4:4 | Ab3+C4:4 C4+D4:4', [.2, .43, .31, .52], art='hum')
    s.beat('frametap', 29, 7, '.... ..5. .... .... | .... .... ..4. ..3.', dyn=[.6, .47, .74])
    s.beat('wood', 32, 3, '.... ..5. .... 6..4', dyn=[.53, .72, .83], rate=.86)
    s.roll('G2', 35, 2.8, [.23, .65])

    # The second wave. The high voices have taken the call. The solo
    # cello climbs underneath them and leads the last four bars alone.
    s.line('horns', 36, call, [.62, .79, .72, .85, .67])
    s.line('violins', 36, call, [.34, .54, .48, .63, .38], up=24)
    s.line('solo', 36, 'G3:2 F3:1 D3:1 | Eb3:2 G3:1 C4:1 | Bb3:3 F3:1 | G3:3 r:1', [.64, .72, .53, .66, .47])
    s.line('solo', 40, 'C4:1.5 Ab3:.5 F3:2 | Eb3:1.5 G3:.5 C4:2 | D4:3 Bb3:1 | G3:2 C4:1 D4:1',
           [.66, .58, .71, .75, .62])
    s.line('violins', 40, 'Ab4:2 C5:2 | Eb5:2 C5:2 | F5:3 D5:1 | G5:3 r:1', [.46, .62, .55, .73, .67, .49])
    s.line('horns', 40, 'Ab3:3 C4:1 | Eb4:2 C4:1 G3:1 | Bb3:3 F3:1 | G3:2 C4:1 r:1', [.62, .74, .57, .72, .54])
    s.figure('cellos', 36, 8, 'b> . 2 3 . 1 2 . | b> 2 . 1 2 . 1 2', lo='C2', dyn=[.49, .58, .53, .61, .54, .33])
    s.figure('violas', 40, 3, '0 . 2 1 3 2 . 1', lo='D3', dyn=[.36, .49, .32])
    s.line('violas', 36, 'Eb4:3 G3:1 | Ab3:4 | F3:3 Bb3:1 | G3:4', [.34, .49, .43, .55, .31])
    s.line('choir', 36, call, [.59, .72, .63, .78, .68, .42], up=12, shape=.034)
    s.line('choir', 36, 'C3:4 | Ab2:3 Eb3:1 | F3:3 Bb2:1 | C3:3 r:1', [.53, .63, .49, .68, .37])
    s.line('choir', 40, 'Ab4:2 C5:2 | Eb5:2 C5:2 | F5:3 D5:1 | G5:2 r:2',
           [.48, .69, .56, .76, .62, .40])
    s.line('choir', 40, 'C4:3 Ab3:1 | G3:2 C4:2 | Bb3:2 D4:2 | G4:2 r:2', [.53, .65, .54, .73, .38])
    s.beat('war', 36, 7, '9... ..7. .... 6..4 | 9... .6.. 7... ..6.', dyn=[.92, .81, .93, .85, .98], rate=.86)
    s.beat('wood', 36, 7, '.... 8..4 ..5. 7... | ..5. 8... .... 8.54', dyn=[.82, .89, .82, .94])
    s.beat('rattle', 36, 7, '7.5. 8.45 6.5. 7.54 | 6.45 8.54 7.5. 8.46', dyn=[.73, .85, .79, .92])
    s.beat('taikohi', 38, 5, '.... .... .... ..6. | .... ..5. ..6. 7.5.', dyn=[.67, .78, .82])
    s.swell('swelllong', 44, dyn=.49, seconds=5.4)
    s.roll('G2', 43, 2, [.48, .79])
    s.beat('flam', 44, 1, '9... .... .... ....', dyn=.97)
    s.beat('war', 44, 4, '.... ..6. .... 8... | 9... .... 7... ..6. | 9... ..7. .... 7.5. | 9... .... .... 8...',
           dyn=[.91, .97, .86, .94], rate=.93)
    s.beat('war', 48, 4, '9... .... 7... ..5. | 9... .... .... 6...', dyn=[.93, .83, .78, .48], rate=.83)
    s.beat('wood', 44, 6, '.... 8... ..5. ..6. | .... 8..4 .... 8.54', dyn=[.89, .81, .96, .83])
    s.beat('rattle', 44, 6, '7.45 8.54 7.5. 8.65', dyn=[.92, .82, .96, .81, .62])
    s.bass('cellos', 44, 8, [.55, .64, .49, .61, .34], lo='C2')
    s.line('violins2', 44, 'C5:4 | Bb4:2 F4:2 | G4:4 D4:4 | Eb4:4 Bb3:4 | Ab3:4 D4:4',
           [.39, .51, .48, .56, .43, .21])
    s.figure('nylon', 44, 8, 'b 1 2 3 . 1 2 . | b . 1 2 4 . 2 1', lo='G2', dyn=[.79, .83, .78, .69, .55], art='ring')
    s.line('horns', 44, 'Eb4:3 C4:1 | F4:2 D4:1 Bb3:1 | C4:3 G3:1 | Bb3:2 D4:1 r:1 | Eb4:2 C4:2 | Bb3:2 G3:2 | Ab3:2 F3:2 | G3:3 r:1',
           [.74, .83, .71, .62, .77, .54, .32])
    # Only here does the wave reach high A flat. A middle voice
    # climbs as the two high lines fall away.
    top = 'Ab5:2.5 G5:.5 Eb5:1 | F5:2 D5:1 Bb4:1 | Eb5:2 D5:.5 C5:1.5 | Bb4:2 D5:1 r:1'
    s.line('choir', 44, top, [.67, .76, .61, .76, .66, .78, .58, .33], shape=.024)
    s.line('choir', 44, top, [.7, .81, .66, .78, .69, .82, .63, .39], up=-12)
    s.line('choir', 44, 'C4:4 | D4:2 F4:2 | G4:3 C4:1 | D4:3 r:1', [.39, .59, .51, .61, .46, .23])
    s.line('choir', 44, 'Ab2:4 | Bb2:4 | C3:4 | Bb2:4 | Ab2:4 G2:4 | F3:4 G3:3 r:1',
           [.49, .67, .58, .72, .55, .64, .42, .18])
    s.line('choir', 48, 'C5:1 Ab4:1 Eb4:2 | G4:1 Bb4:1 Eb5:2 | C5:1.5 Ab4:.5 F4:2 | G4:2 D4:1 r:1',
           [.63, .72, .52, .61, .44, .24], art='solo')
    s.line('violins', 44, 'Ab5:3 G5:1 | F5:2 D5:2 | Eb5:2 G4:1 C5:1 | Bb4:2 D5:2 | C5:3 Ab4:1 | G4:4 F4:4 G4:4',
           [.68, .77, .63, .69, .58, .41, .19])
    s.line('solo', 44, 'Eb4:3 C4:1 | D4:2 Bb3:2 | G3:2 C4:2 | D4:3 r:1 | C4:1 Ab3:1 Eb3:2 | G3:1 Bb3:1 Eb4:2 | '
           'C4:1.5 Ab3:.5 F3:2 | G3:2 D3:1 r:1', [.73, .63, .75, .62, .7, .46])
    s.line('solo', 52, call, [.46, .61, .49, .53, .31, .18])
    s.line('sub', 52, 'C1:16', [.55, .4, .46, .17])
    s.line('cellos', 52, 'G2:4 Ab2:4 D3:4 G2:4', [.27, .39, .32, .17])
    s.hit('nylon', 52, 'C3:1 G3:1 Eb4:2 | C3:1 Ab3:1 Eb4:2 | C3:1 G3:1 Bb3:1 G3:1 | C3:4', .54)
    return s


def breaking():
    """Riven Earth. The cost of each step, in three, three and two."""
    s = Piece('Riven Earth', bpm=104, beats=4, bars=64, loop=False, hall=4.6,
              wet=1.18, tonic='G1', seed=509, level=-16.95, tail=4.2, boom=1.84)
    s.trim.update(basses=-2, cellos=-2.15, violas=-1.25, horns=-1.75, trombones=-2.65,
                  guitar=1.35, sub=1.1, nylon=.5)
    s.trim.update({'@rattle': 3.95, '@wood': 3.69, '@anvil': -2.35})
    s.tempo = [(0, 1), (8, .99), (18, 1.025), (25, .98), (30, .965), (40, 1.03),
               (47, 1.04), (49, .96), (56, 1.025), (61, 1), (64, .96)]
    crack = 'Cm Abmaj7 Fm6 Gsus4 | Cm Abmaj7 Dbmaj7 Gsus4'
    s.chords(0, 'Cm Abmaj7/C Dbmaj7/C Csus2 | ' + crack)
    s.chords(12, 'Fm7 Cm/Eb Dbmaj7 Gsus4 | Abmaj7 Bbadd9 Cm Gm7/Bb')
    s.chords(20, 'Fm7 Eb/G Abmaj7 Gsus4 | Cmadd9 Abmaj7/C Db/C Csus2')
    s.chords(28, 'Abmaj7 Eb/G Db/F Gsus4 | Cm Gm/Bb Abmaj7 Eb/G')
    s.chords(36, 'Fmadd9 Cm/Eb Dbmaj7 Gsus4 | ' + crack)
    s.chords(48, 'C5 Db/C C5 Gsus4 | Abmaj7 Bbadd9 Cm Gm7/Bb')
    s.chords(56, 'Fm7 Cm/Eb Dbmaj7 Gsus4 | Cm Ab/C Db/C Csus2')

    # The old bell warning, compressed into two bars, no longer ends
    # on a low C. The low drum keeps hitting the gap where it ought to be.
    warning = 'C4:1.5 Ab3:.5 D3:1 C3:1 | G3:1 Eb3:.5 D3:1 r:1.5'
    s.line('sub', 0, 'C1:16', [.77, .68, .74, .79])
    s.line('basses', 0, 'C2:8 Ab1:4 C2:4', [.53, .68, .49, .55], art='trem')
    s.line('solo', 0, 'G3:1.5 Eb3:.5 C3:2 | Eb3:1.5 C3:.5 Ab2:2 | F3:1.5 Db3:.5 Ab2:1 C3:1 | D3:2 G2:1 r:1',
           [.75, .6, .71, .56, .68, .47])
    s.line('horns', 0, 'C3:3 G3:1 | Ab3:3 G3:1 | F3:1.5 Db3:.5 Ab2:2 | C3:3 r:1', [.65, .76, .64, .74, .56])
    s.line('choir', 0, 'C3:1.5 G2:1.5 C3:1 | C3:1.5 Ab2:1.5 C3:1 | Db3:1.5 Ab2:1.5 C3:1 | G2:3 r:1',
           [.68, .61, .72, .64, .76, .67, .58, .35], legato=False)
    s.line('choir', 0, 'G4:2 Eb4:1 C4:1 | Ab4:2 G4:1 Eb4:1 | F4:2 Db4:1 Ab3:1 | D4:2 r:2',
           [.43, .65, .52, .71, .58, .66, .38], art='solo')
    s.beat('war', 0, 4, '9... ..8. .... 7... | 9... ..7. ...5 ..6.', dyn=[.90, .79, .93, .81], rate=.85)
    s.beat('wood', 0, 4, '.... 7... ..5. ..54 | ..6. .... 8... ....', dyn=[.72, .81, .77])
    s.beat('gong', 0, 1, '8... .... .... ....', dyn=.57, rate=.82)
    s.swell('drumrise', 4, dyn=.49, seconds=1.6)
    s.bass('sub', 4, 20, [.72, .66, .77, .84, .79, .83, .56], lo='C1')
    s.bass('basses', 4, 20, [.55, .48, .63, .58, .69, .42], lo='F1')
    s.line('solo', 4, 'C4:1.5 G3:.5 Eb3:1 C3:1 | G3:1 Eb3:.5 C3:1.5 r:1 | '
           'Ab3:1.5 F3:.5 D3:1 C3:1 | G3:1 D3:.5 C3:1.5 r:1', [.54, .71, .57, .47, .74, .58])
    s.line('solo', 8, 'C4:1.5 G3:.5 Eb3:1 C3:1 | C4:1 Eb4:.5 C4:1 Ab3:1.5 | '
           'Db4:2 F3:1 Ab3:1 | G3:2 D3:1 r:1', [.65, .75, .62, .8, .61, .43])
    s.figure('guitar', 4, 12, 'b> . 2 3 . 2 1 . | b . 2 3 . 2 1 2', lo='G2', dyn=[.68, .79, .72, .81], art='ring')
    s.figure('cellos', 4, 20, '0> . 0 2> . 1 0> . | 0> 2 . 1> . 2 0> 2', lo='C2', dyn=[.45, .52, .47, .59, .51, .42, .26], accent=.075)
    s.figure('violas', 8, 8, '. 2 . 1 . 2 0 . | . 1 2 . 3 . 2 1', lo='C3', dyn=[.4, .56, .46, .61])
    s.line('horn', 6, 'D3:3 F3:1 | G3:3 r:1 | C4:2 G3:2 | Ab3:3 Eb3:1 | F3:2 Ab3:2 | G3:3 r:1',
           [.43, .58, .37, .61, .53, .32])
    s.line('violins2', 8, 'G4:4 Ab4:4 | F4:4 G4:4', [.35, .56, .44, .57], art='trem')
    s.line('solo', 12, 'C4:2 Ab3:1 Eb3:1 | G3:1.5 C4:.5 Eb4:2 | F4:1.5 Db4:.5 Ab3:2 | D4:2 C4:1 G3:1',
           [.54, .68, .77, .61, .73])
    s.line('choir', 7, 'r:3 G3:1 | C4:1.5 G3:.5 Eb3:1 C3:1 | C4:1 Eb4:.5 C4:1 Ab3:1.5 | '
           'Db4:2 F3:1 Ab3:1 | G3:2 D3:1 r:1', [.29, .61, .51, .75, .57, .68, .42])
    s.line('choir', 10, 'Ab3:2 F3:2 | G3:3 r:1 | Ab3:4 G3:3 C4:1 | Ab3:4 G3:3 r:1',
           [.31, .49, .46, .63, .52, .68, .34], art='hum')
    s.line('choir', 12, 'C5:2 Ab4:1 Eb4:1 | G4:1.5 C5:.5 Eb5:2 | F5:1.5 Db5:.5 Ab4:2 | D5:2 r:2',
           [.43, .61, .48, .69, .59, .71, .31], art='solo')
    s.line('violins', 12, 'C5:3 Ab4:1 | G4:4 | F4:3 Ab4:1 | G4:4', [.37, .54, .41, .61])
    # A dry response between strokes. The big drum is absent for
    # three beats at the turn and the last rattle ends in the air.
    s.beat('war', 4, 8, '9... ..7. .... 8... | 9... .5.. ..7. 6.5.', dyn=[.85, .78, .84, .91, .83], rate=.91)
    s.beat('war', 12, 4, '9... ..8. .... 7... | 9... ..7. ...5 ..6. | 9... ..8. .... 7.6. | 9... .... .... ....',
           dyn=[.92, .84, .95, .81], rate=.83)
    s.hit('nylon', 4, 'r:1 G3:.5 C4 Eb4:1 G4:1 | Eb4:1 C4:.5 G3 Eb3:1 r:1 | '
          'F3:1 Ab3:.5 C4 D4:1 F4:1 | G4:1 D4:.5 C4 G3:1 r:1', .68)
    s.beat('wood', 4, 11, '.... 7... .6.. ..54 | .... 7.4. 8... .5.5', dyn=[.76, .84, .77, .91, .82])
    s.beat('rattle', 4, 11, '7.45 6.75 5.4. 7.54 | 7.5. 4.84 6.4. 8.45', dyn=[.67, .79, .71, .87, .81, .93])
    s.beat('tomlow', 8, 7, '..5. .... 7... ..5. | .... ..5. ..5. 6..4', dyn=[.67, .73, .79])
    s.roll('G2', 15, 2.75, [.21, .53, .73])

    # The high choir is a whole bar behind the horns.
    rise = 'Eb4:3 C4:1 | D4:1.5 Bb3:.5 F3:1 Bb3:1 | G3:1 C4:1 Eb4:2 | D4:2 Bb3:1 r:1'
    s.line('horns', 16, rise, [.72, .83, .67, .78, .62])
    echo = 'D4:3 Bb3:1 | C4:1.5 G3:.5 Eb3:1 G3:1 | Bb3:1 D4:1 F4:2 | Eb4:2 C4:1 r:1'
    s.line('choir', 17, echo, [.55, .73, .61, .76, .69, .55, .39])
    s.line('choir', 17, echo, [.48, .67, .55, .69, .62, .57, .31], up=12)
    s.line('solo', 16, 'Ab3:2 G3:1 Eb3:1 | F3:2 Bb3:2 | C4:3 G3:1 | Bb3:2 D4:1 r:1', [.64, .7, .58, .72, .51])
    s.line('horns', 20, 'C4:2 Ab3:2 | Bb3:1 Eb4:2 Bb3:1 | C4:2 G3:1 Eb3:1 | D3:2 G3:1 r:1',
           [.61, .8, .65, .74, .43])
    s.line('violins', 16, 'C5:2 Eb5:2 | F5:3 D5:1 | G5:2 Eb5:2 | D5:3 Bb4:1 | '
           'C5:1.5 Ab4:.5 F4:2 | G4:2 Bb4:2 | Ab4:3 G4:1 | D5:3 r:1', [.54, .69, .77, .57, .64, .51, .35])
    s.line('violas', 16, 'C4:4 | Bb3:2 D4:2 | C4:3 G3:1 | Bb3:3 D4:1 | Ab3:4 G3:4 | Eb3:4 G3:3 r:1',
           [.35, .47, .37, .56, .43, .23], art='trem')
    s.line('choir', 16, 'Ab2:3 Eb3:1 | Bb2:4 | C3:4 | G2:3 r:1 | F3:4 | G3:3 Eb3:1 | Ab2:4 G2:3 r:1',
           [.56, .65, .54, .71, .61, .73, .51, .27])
    s.line('choir', 21, 'G4:2 Bb4:1 Eb5:1 | C5:2 Ab4:1 G4:1 | D5:3 r:1', [.51, .72, .58, .77, .41, .18])
    s.line('choir', 21, 'Eb4:3 Bb3:1 | C4:3 Eb4:1 | D4:2 r:2', [.49, .67, .52, .69, .19])
    s.beat('flam', 16, 1, '9... .... .... ....', dyn=.96)
    s.beat('war', 16, 4, '.... ..8. .... 8... | 9... 6..5 ..7. ..6. | 9... ..8. .... 8... | 9... ..7. ...5 ..6.',
           dyn=[.94, .84, .92, .87])
    s.beat('war', 20, 4, '9... ..8. .... 8... | 9... ..6. .... 7... | 9... ..7. .... 7.5. | 9... .... .... ....',
           dyn=[.97, .82, .95, .75], rate=.86)
    s.beat('wood', 16, 7, '.... 8... ..5. ..65 | ..6. 8..4 7... 5.65', dyn=[.83, .94, .85, .91])
    s.beat('rattle', 16, 7, '8.45 6.84 5.5. 8.64 | 7.5. 4.85 6.4. 8.54', dyn=[.87, .81, .93, .79])
    s.beat('taikohi', 16, 7, '.... 6... 8... ..6. | ..6. ..5. 7... .6..', dyn=[.73, .84, .73])
    s.beat('anvil', 20, 3, '.... .... 6... .... | .... .... .... ....', dyn=[.46, .57])
    s.hit('guitar', 20, 'F2:.5 C3 Ab3 C4:1 Ab3:.5 Eb4:1 | G2:.5 Eb3 G3 Bb3:1 G3:.5 Eb4:1 | '
          'Ab2:.5 Eb3 G3 C4:1 G3:.5 Eb4:1 | G2:.5 D3 G3 C4:1 D4:.5 G3:1', .76)
    s.swell('gongroll', 24, dyn=.46, seconds=2.2)

    # We can hear individual steps again. The heartbeat has not slowed.
    s.line('sub', 24, 'C1:16', [.48, .56, .39, .54])
    s.line('solo', 24, warning, [.53, .64, .57, .32])
    s.hit('nylon', 24, 'C3:.5 G3 Eb4:1 C4:1 G3:1 | C3:1 Ab3:.5 Eb4 C4:1 r:1 | C3:1 Ab3:.5 Db4 F4:1 Db4:1 | C3:.5 G3 D4:1 G3:1 r:1', .63)
    s.line('horn', 26, 'F3:1.5 Db3:.5 Ab2:2 | G2:1.5 D3:.5 C3:1 r:1', [.38, .56, .49, .31])
    s.beat('framedrum', 24, 8, '7..5 .... .... 6... | 7..4 .... .... ..4.', dyn=[.61, .7, .62, .78], rate=.84)
    s.beat('deepdrum', 24, 4, '7... .... .... ....', dyn=[.6, .5, .62])
    s.bass('sub', 28, 20, [.53, .66, .77, .71, .84, .89, .69], lo='C1')
    s.bass('basses', 28, 12, [.37, .52, .6, .53, .72], lo='F1')
    s.line('solo', 28, 'C4:1.5 Ab3:.5 Eb3:1 C3:1 | G3:1 Eb3:.5 Bb2:1.5 r:1 | '
           'Ab3:2 F3:1 Db3:1 | G3:2 D3:1 C3:1', [.46, .61, .48, .72, .53])
    # The warning has no answer. Two voices try it in turn.
    s.line('choir', 26, 'r:1 Ab3:1 Db4:2 | D4:2 C4:1 r:1', [.24, .47, .57, .34, .13], art='solo')
    s.line('choir', 28, 'C5:1.5 Ab4:.5 Eb4:1 C4:1 | G4:1 Eb4:.5 Bb3:1.5 r:1 | Ab4:2 F4:1 Db4:1 | G4:2 D4:1 C4:1',
           [.35, .53, .41, .64, .48, .70, .43], art='solo')
    s.line('choir', 30, 'Ab3:4 G3:4', [.26, .49, .37, .52], art='hum')
    s.figure('guitar', 28, 12, 'b 1 2 3 . 1 2 . | b 2 1 3 1 . 2 .', dyn=[.55, .72, .61, .78], lo='G2', art='ring')
    s.swell('drumrise', 32, dyn=.58, seconds=2.5)

    # Each rise starts a semitone higher. The bows pass their uneven
    # rhythm up through three desks before the bottom drops out.
    s.line('solo', 32, 'G3:2 F3:1 Eb3:1 | D3:2 Bb2:1 D3:1 | Eb3:2 G3:1 C4:1 | Bb3:2 G3:1 Eb3:1 | '
           'Ab3:2 G3:1 F3:1 | Eb3:2 C3:1 Eb3:1 | F3:1.5 Ab3:.5 Db4:2 | D4:2 C4:1 G3:1',
           [.57, .72, .55, .66, .72, .59, .79, .61])
    s.line('horns', 32, 'C3:3 Eb3:1 | D3:2 G3:1 r:1 | Ab3:3 Eb3:1 | G3:3 r:1 | '
           'C4:3 F3:1 | G3:2 Eb4:2 | Db4:3 Ab3:1 | G3:2 D4:1 r:1', [.46, .6, .49, .66, .53, .79, .64])
    s.figure('cellos', 32, 8, 'b> . 2 1> . 2 0> .', dyn=[.54, .67, .57, .74], lo='C2')
    s.figure('violas', 34, 6, '. 2 1 . 3 1 . 2', dyn=[.39, .58, .51, .65], lo='C3')
    s.figure('violins2', 36, 4, '0> . 2 3 . 2 1> .', dyn=[.34, .52, .41, .55, .26], lo='G3')
    s.line('violins', 36, 'C5:3 Ab4:1 | G4:2 C5:2 | F5:3 Db5:1 | D5:2 G5:2', [.34, .51, .46, .66])
    s.line('choir', 32, 'C3:3 G2:1 | Bb2:2 D3:2 | Eb3:3 Ab2:1 | G2:4 | F3:3 C3:1 | Eb3:4 | Db3:4 G2:2 r:2',
           [.41, .64, .47, .68, .52, .74, .38])
    s.line('choir', 34, 'Eb4:2 G4:1 C5:1 | Bb4:2 G4:1 Eb4:1 | Ab4:2 G4:1 F4:1 | Eb4:2 C4:1 Eb4:1 | '
           'F4:1.5 Ab4:.5 Db5:2 | D5:2 r:2', [.49, .65, .54, .73, .61, .75, .38])
    s.beat('war', 32, 7, '9... ..7. .... 7... | 9... 5... ..6. ..7.', dyn=[.8, .89, .82, .95], rate=.82)
    s.beat('wood', 32, 7, '..6. .... ..6. 7... | .... 7... 8... .5.5', dyn=[.68, .82, .75, .9])
    s.beat('rattle', 32, 7, '7.4. 5.74 6.45 8.54', dyn=[.69, .82, .74, .94])
    s.beat('taikohi', 36, 3, '.... 5... .6.. ..5. | ...6 ..6. 7... 56.6', dyn=[.71, .85])
    # Three, three, two in iron. The last blow rings above the low G
    # until the orchestra lands on C.
    s.roll('G2', 39, 2.25, [.39, .62, .71])
    s.beat('anvil', 39, 1, '7... ..8. .... 9...', dyn=[.64, .77, .87], rate=.78)
    s.beat('tomlow', 39, 1, '7... ..8. .... ....', dyn=.81, rate=.74)

    # The rupture. Brass and voices take different notes of the warning.
    s.line('trombones', 40, 'C3:3 G2:1 | Ab2:3 Eb3:1 | F3:2 D3:2 | G2:3 r:1 | C3:2 Eb3:2 | Ab2:3 C3:1 | Db3:2 Ab2:2 | G2:3 r:1',
           [.58, .73, .61, .68, .74, .6])
    s.line('horns', 40, 'C4:1.5 G3:.5 Eb3:1 C3:1 | G3:1 Eb3:.5 C3:1.5 r:1 | Ab3:2 F3:1 D3:1 | G3:1 D3:.5 C3:1.5 r:1 | '
           'Eb4:2 C4:2 | Ab3:1 Eb4:2 C4:1 | Db4:3 Ab3:1 | G3:2 D4:1 r:1', [.74, .82, .7, .76, .65, .85, .68])
    split = ('C5:1.5 G4:.5 Eb4:1 G4:1 | Ab4:1 C5:.5 Eb5:1.5 r:1 | D5:2 Ab4:1 F4:1 | G4:1 D4:.5 C4:1.5 r:1 | '
             'Eb5:2 G5:2 | Ab5:1 Eb5:2 C5:1 | Db5:3 Ab4:1 | D5:2 G4:1 r:1')
    s.line('choir', 40, split, [.64, .72, .57, .78, .64, .74, .61, .75, .58, .28], shape=.02)
    s.line('choir', 40, split, [.73, .81, .64, .84, .71, .83, .71, .81, .63, .31], up=-12, shape=.029)
    s.line('choir', 40, 'C3:1.5 G2:2.5 | Ab2:1.5 Eb3:2.5 | F3:1.5 D3:2.5 | G2:3 r:1 | '
           'C3:1.5 Eb3:2.5 | Ab2:1.5 C3:2.5 | Db3:1.5 Ab2:2.5 | G2:2 r:2', [.63, .71, .59, .77, .63, .81, .61, .29])
    s.line('violins', 40, 'Eb5:2 G5:2 | Ab5:2 Eb5:2 | F5:3 D5:1 | G5:3 r:1 | '
           'G5:2 Eb5:2 | C5:2 Ab4:2 | Db5:3 F5:1 | D5:3 r:1', [.56, .74, .61, .68, .57, .7, .52])
    s.line('cellos', 40, 'G2:3 Eb3:1 | Ab2:2 Eb3:2 | F2:3 D3:1 | G2:3 r:1 | C3:4 Eb3:4 | Db3:3 Ab2:1 | G2:3 r:1',
           [.41, .59, .52, .61, .45, .28])
    s.figure('basses', 40, 8, 'b> . 2 b> . 2 b> .', dyn=[.52, .66, .61, .47], lo='C1')
    # The upper strings of the guitar catch the anvil on beat three.
    s.hit('guitar', 40, 'C3:.5 G3 C4:1 Eb4+G4:1 G3:1 | Ab2:.5 Eb3 C4:1 Ab3+Eb4:1 C4:1 | '
          'F2:.5 C3 Ab3:1 D4+F4:1 C4:1 | G2:.5 D3 G3:1 G3+D4:1 G3:1', .77)
    s.hit('guitar', 44, 'C3:.5 Eb3 G3:1 C4+G4:1 Eb4:1 | Ab2:.5 Eb3 Ab3:1 Eb4+Ab4:1 C4:1 | '
          'Db3:.5 Ab3 Db4:1 Ab3+F4:1 Db4:1 | G2:.5 D3 G3:1 D4:1 r:1', .79)
    s.beat('gong', 40, 1, '9... .... .... ....', dyn=.71, rate=.79)
    s.beat('war', 40, 4, '9... ..8. ..6. 8... | 9... .6.. 8... 6.7. | 9... ..8. ..6. 8... | 9... ..8. .... 8.6.',
           dyn=[.93, .86, .96, .89], rate=.91)
    s.beat('war', 44, 4, '9... ..8. .... 8... | 9... .6.. 8... 6.7. | 9... ..8. .... 8.6. | 9... .... .... ....',
           dyn=[.98, .9, .97, .85], rate=.83)
    s.beat('wood', 40, 7, '.... 9... 6... ..7. | ..5. 8... ..6. .7..', dyn=[.87, .95, .89, .97, .82])
    s.beat('rattle', 40, 7, '8.54 6.85 5.4. 8.64 | 7.54 6.84 6.5. 8.54', dyn=[.89, .82, .95, .91])
    s.beat('tomlow', 40, 7, '.... 7... 6... ..7. | ..5. 6... ..6. .7..', dyn=[.78, .87, .77])
    s.beat('anvil', 40, 7, '.... .... 7... .... | .... .... .... ....', dyn=[.54, .69, .61])
    s.beat('crash', 44, 1, '8... .... .... ....', dyn=.56)

    # Three steps in the gap. The last one gives way to the tune.
    s.bass('sub', 48, 16, [.62, .51, .71, .76, .67, .51, .32], lo='C1')
    s.line('solo', 48, 'G3:3 C3:1 | Ab3:3 Db3:1 | G3:2 C4:2 | D4:2 G3:1 r:1', [.42, .6, .47, .67, .53])
    s.hit('nylon', 48, 'C3:1 G3:1 C4:2 | C3:1 Ab3:1 Db4:2 | C3:1 G3:1 C4:2 | G2:1 D3:1 G3:2', .56)
    s.beat('framedrum', 48, 4, '9..5 .... .... ..5.', dyn=[.63, .76, .54])
    s.line('choir', 49, 'r:2 Db4:2 | C4:2 G4:2 | D4:2 r:2', [.23, .55, .43, .62, .29], art='solo')
    s.swell('drumroll', 52, dyn=.62, seconds=2.3)
    s.line('horns', 52, rise, [.66, .76, .58, .71, .55])
    s.line('violins', 52, rise, [.48, .63, .54, .65, .41], up=12)
    s.line('solo', 52, 'C4:2 G3:1 Eb3:1 | Bb3:2 F3:1 D3:1 | G3:1.5 C4:.5 Eb4:2 | D4:2 Bb3:1 r:1 | '
           'Ab3:1 C4:2 Eb4:1 | C4:2 G3:1 Eb3:1 | F3:2 Db3:1 Ab2:1 | G2:2 D3:1 r:1', [.62, .76, .63, .73, .8, .63, .54, .36])
    s.bass('basses', 52, 8, [.62, .66, .52, .38], lo='F1')
    s.line('choir', 52, rise, [.66, .75, .64, .79, .68, .52], up=12)
    s.line('choir', 52, 'C4:2 Eb4:2 | D4:2 F4:2 | Eb4:3 G4:1 | F4:3 r:1 | '
           'Ab4:1 C5:2 Eb5:1 | C5:2 G4:1 Eb4:1 | F4:2 Db4:1 Ab3:1 | G3:3 r:1',
           [.57, .69, .61, .74, .64, .71, .51, .64, .37, .21])
    s.line('choir', 52, 'Ab2:4 Bb2:4 C3:4 G3:2 r:2 | F3:4 Eb3:4 Db3:4 G2:3 r:1', [.46, .62, .53, .69, .57, .41, .23])
    s.line('violas', 52, 'C4:4 | Bb3:3 F3:1 | G3:3 Eb3:1 | Bb3:4 | Ab3:4 G3:4 F3:4 G3:3 r:1',
           [.31, .48, .41, .55, .32, .21], art='trem')
    s.figure('guitar', 52, 8, 'b 1 2 3 . 1 2 . | b 2 1 3 1 . 2 .', dyn=[.76, .81, .67, .76, .55], lo='G2', art='ring')
    s.beat('war', 52, 8, '9... ..8. .... 7... | 9... ..7. ...5 ..6.', dyn=[.95, .86, .93, .81, .53], rate=.85)
    s.beat('wood', 52, 6, '.... 8... ..6. ..74 | ..5. 8..5 6... ....', dyn=[.84, .92, .87, .71])
    s.beat('rattle', 52, 6, '7.5. 6.84 6.45 8.54', dyn=[.81, .89, .77, .59])
    s.hit('guitar', 60, 'C3:.5 G3 Eb4:1 C4:1 G3:1 | C3:.5 Ab3 Eb4:1 C4:1 Ab3:1 | C3:.5 Ab3 Db4:1 Ab3:2 | C3:1 G3:1 D4:2', .47)
    s.line('horn', 60, 'G3:2 Eb3:2 | Ab3:2 Eb3:2 | F3:2 Db3:2 | D3:2 G2:1 r:1', [.5, .57, .45, .38, .19])
    s.beat('deepdrum', 60, 4, '8... .... .... ....', dyn=[.64, .39])
    return s


def victory():
    """The Wrong Victory. A late-Wake reserve. The fanfare is played
    three times, each time with another note taken away.
    """
    s = Piece('The Wrong Victory', bpm=84, beats=6, bars=48, loop=False, hall=5.9,
              wet=1.61, tonic='G1', seed=515, level=-16.95, tail=4.2, boom=2.06)
    s.tempo = [(0, .9), (4, 1), (11, 1.03), (15, .96), (20, 1.02), (23, 1),
               (26, .89), (31, 1), (39, 1.04), (43, .97), (48, .84)]
    s.chords(0, 'C5 F/C Fm7/C C5 | Cmadd9 Bb/C Abmaj7/C Gsus4')
    s.chords(8, 'Abmaj7 Eb/G Fm7 Csus2 | Abmaj7 Eb/G Dbmaj7 Gsus4')
    s.chords(16, 'Cmadd9 Gm/Bb Abmaj7 Eb/G | Fm7 Eb Dbmaj7 Gsus4')
    s.chords(24, 'C5 Csus2 F/C Fm/C | Abmaj7 Eb/G Dbmaj7 Gsus4')
    s.chords(32, 'Cmadd9 Bb/C Abmaj7/C Gsus4 | Abmaj7 Bbadd9 Cm Gm/Bb')
    s.chords(40, 'Fm7 Eb/G Dbmaj7 Gsus4 | C5 F/C Fm/C Cm')
    s.trim.update(trombones=-3, bells=5.35, horn=-.5, horns=-.72, basses=-1.6, cellos=-1.35,
                  guitar=1.2, sub=1.3, violin=-1.5, solo=1.05, nylon=.36, violins=.5)
    s.trim.update({'@rattle': 3.6, '@wood': 3.3})

    # A false dawn. On the second call the horn's major sixth sinks.
    signal = 'G3:1 C4:2 G3:1 C4:1.5 r:.5 | A3:1 C4:2 F4:2 r:1 | Ab3:1 C4:2 F4:1 Eb4:1 C4:1 | G3:5 r:1'
    s.line('horns', 0, signal, [.64, .79, .66, .82, .74, .57, .36])
    s.line('sub', 0, 'C1:24', [.69, .77, .66, .73, .52])
    s.line('basses', 0, 'C2:12 C2:12', [.44, .56, .37, .49])
    s.line('choir', 0, 'C3:4 G2:2 | C3:5 r:1 | C3:4 Ab2:2 | C3:5 r:1', [.54, .69, .49, .74, .53, .26])
    s.line('choir', 1, 'A3:3 C4:3 | Ab3:3 C4:1 Eb4:2 | G3:4 r:2', [.36, .57, .49, .64, .37, .21])
    s.line('violins', 1, 'r:3 A4:3 | Ab4:5 F4:1 | G4:4 r:2', [.25, .47, .56, .43, .24])
    s.line('violas', 0, 'G4:6 F4:12 G4:5 r:1', [.10, .26, .15, .22, .11], art='trem')
    s.hit('bells', 0, 'C4:6 | r:6 | C4:6 | G4:6', .53)
    s.beat('war', 0, 4, '9.. ..6 | 8.. 7.. | 9.. .7. | 9.. ...', step=1, dyn=[.89, .78, .94, .82, .52], rate=.81)
    s.beat('wood', 0, 3, '....54 7...5. | ..5.54 ....74', step=.5, dyn=[.72, .85, .64], rate=.86)
    s.swell('gongroll', 4, dyn=.41, seconds=4.5)

    # The soldier hears the tune differently.
    lament = ('G3:1 C4:2 G3:1 Eb3:1 D3:1 | F3:1 D3:2 Bb2:2 r:1 | '
              'C3:1 Eb3:2 G3:1 Ab3:1 Eb3:1 | D3:3 G2:2 r:1')
    s.line('solo', 4, lament, [.58, .77, .58, .41, .71, .63, .35])
    s.bass('sub', 4, 20, [.48, .61, .69, .56, .73, .79, .84, .71, .42], lo='C1')
    s.hit('nylon', 4, 'C3:.5 G3 D4:1 Eb4:1 G3:.5 C4 D4:1 G3:1 | C3:.5 F3 D4:1 Bb3:1 F3:1 Bb3:1 D4:1', .64)
    s.hit('nylon', 6, 'C3:.5 Eb3 Ab3:1 C4:1 G3:.5 C4 Eb4:1 G3:1 | G2:.5 D3 G3:1 C4:1 D4:2 r:1', .61)
    s.line('cellos', 4, 'C2:6 F2:6 | Ab2:3 Eb3:3 | G2:6', [.22, .38, .3, .41, .23])
    s.line('violin', 6, 'r:2 C5:1 Eb5:3 | D5:3 G4:2 r:1', [.19, .51, .4, .23])
    s.beat('framedrum', 6, 10, '6....4 ...5.. | ....6. ..5.4.', step=.5, dyn=[.53, .69, .61, .75], rate=.85)
    s.bass('basses', 8, 16, [.45, .54, .37, .61, .65, .52, .37], lo='F1')
    s.line('solo', 8, 'Eb3:2 Ab3:1 C4:2 G3:1 | Bb3:2 G3:1 Eb3:2 Bb2:1 | F3:1 Ab3:2 C4:2 Ab3:1 | G3:3 D3:2 r:1',
           [.49, .71, .56, .41, .66, .54, .31])
    s.line('horn', 8, 'C4:3 Eb4:3 | Bb3:3 G3:2 r:1 | Ab3:3 C4:3 | G3:5 r:1', [.34, .53, .42, .61, .28])
    # Where the herald's call rose, the same first three syllables
    # now fall, and the two lines end a fifth apart.
    s.line('choir', 8, 'G4:1 C5:2 G4:1 Eb4:2 | Bb4:2 G4:1 Eb4:2 r:1 | Ab4:2 G4:1 F4:1 C4:2 | D4:4 r:2',
           [.32, .53, .43, .57, .49, .61, .38, .19], art='solo')
    s.line('choir', 10, 'Ab3:3 C4:2 Ab3:1 | G3:4 r:2', [.24, .47, .38, .18], art='hum')
    s.figure('guitar', 8, 8, 'b . 1 2 . 3 | b 1 2 . 3 2', step=1, lo='G2', art='ring', dyn=[.56, .69, .62, .78])
    s.figure('cellos', 8, 8, 'b . 2 b . . | b . 2 1 . 2', step=1, lo='C2', dyn=[.42, .56, .41, .62], art='pizz')
    s.line('violins', 12, 'Eb5:3 C5:2 Ab4:1 | G4:1 Bb4:2 Eb5:3 | F5:3 Db5:2 Ab4:1 | G4:5 r:1', [.31, .59, .51, .66, .49])
    s.line('violas', 12, 'Ab3:6 G3:6 | F3:3 Db4:3 | G3:3 r:3', [.23, .41, .34, .52, .31], art='trem')
    s.line('choir', 12, 'Eb3:3 C3:3 | G3:3 Eb3:3 | F3:3 Ab3:2 Db4:1 | D4:3 r:3', [.33, .59, .46, .69, .55, .21])
    s.line('solo', 12, 'C4:2 Eb4:1 Ab3:2 C4:1 | Bb3:2 G3:1 Eb3:3 | Ab3:2 Db4:1 F4:3 | D4:2 C4:1 G3:2 r:1',
           [.57, .72, .51, .59, .76, .53])
    s.beat('war', 10, 6, '8.. 6.. | 8.5 ..6 | 9.. 7.. | 8.. .65 | 9.. 7.6 | 9.. ...',
           step=1, dyn=[.67, .76, .71, .85, .93, .83], rate=.84)
    s.beat('wood', 12, 3, '..6.54 7...64 | ..6... 7.4.54', step=.5, dyn=[.68, .82, .77, .91])
    s.beat('rattle', 12, 3, '6.4.53 7.4.54 | 6.45.4 7.5.54', step=.5, dyn=[.64, .76, .69, .82])
    s.roll('G2', 15, 3.5, [.13, .46, .71])
    s.hit('bells', 15, 'r:3 G4:1 C5:2', .53)

    # The second fanfare. Where the repeated note should be, the mass
    # of the drum and the consonant of a short down-bow take its place.
    s.line('horns', 16, 'G3:1 C4:2 r:1 Eb4:2 | D4:1 Bb3:2 G3:2 r:1 | Ab3:1 C4:2 Eb4:1 C4:1 G3:1 | Bb3:5 r:1',
           [.71, .83, .62, .71, .77, .47])
    s.line('horns', 20, 'C4:3 Ab3:2 F3:1 | G3:2 Bb3:1 Eb4:2 r:1 | Db4:3 Ab3:2 F3:1 | G3:4 D3:1 r:1',
           [.64, .79, .67, .81, .61, .39])
    s.line('trombones', 16, 'C3:5 r:1 | G2:5 r:1 | Ab2:3 Eb3:3 | G2:5 r:1 | F2:5 r:1 | Eb3:5 r:1 | Db3:5 r:1 | G2:5 r:1',
           [.47, .6, .44, .63, .51, .29])
    s.line('violins', 16, 'G5:3 Eb5:2 D5:1 | Bb4:3 D5:3 | Eb5:3 C5:3 | Bb4:5 G4:1 | '
           'Ab4:1 C5:2 Eb5:3 | G5:3 Eb5:3 | F5:3 Db5:3 | D5:4 C5:2', [.52, .64, .49, .63, .56, .71, .56, .3])
    s.line('choir', 16, 'G4:1 C5:2 r:1 Eb5:1 D5:1 | D5:1 Bb4:2 G4:2 r:1 | Ab4:1 C5:2 Eb5:1 C5:1 G4:1 | Bb4:5 r:1',
           [.51, .67, .56, .66, .58, .69, .49, .29], shape=.036)
    s.line('choir', 16, 'Eb4:3 G3:2 r:1 | D4:3 Bb3:2 G3:1 | C4:3 Eb4:2 C4:1 | Bb3:3 G3:2 r:1',
           [.46, .59, .45, .66, .48, .23])
    s.line('choir', 16, 'C3:5 r:1 | G2:6 Ab2:6 G2:6 | F3:6 Eb3:6 Db3:6 G2:4 r:2',
           [.47, .65, .53, .66, .57, .74, .43, .21])
    hymn = 'C5:3 Ab4:2 F4:1 | G4:2 Bb4:1 Eb5:2 r:1 | Db5:3 Ab4:2 F4:1 | G4:4 D4:1 r:1'
    s.line('choir', 20, hymn, [.63, .72, .57, .75, .61, .76, .49, .21])
    s.line('choir', 20, hymn, [.67, .78, .66, .79, .67, .81, .52, .27], up=-12)
    s.line('violins2', 16, 'G4:3 Eb4:2 D4:1 | D4:3 Bb3:3 | Eb4:3 C4:3 | Bb3:5 G3:1 | '
           'C4:6 Eb4:6 Ab3:6 G3:4 r:2', [.31, .51, .37, .54, .43, .57, .41, .23])
    s.figure('guitar', 16, 8, 'b 1 2 3 . 1 | b . 2 3 2 1', step=1, lo='G2', art='ring', dyn=[.76, .71, .82, .53])
    s.figure('cellos', 16, 8, '0> . 2 0> . 1 | 0> 2 . 1> 2 .', step=1, lo='C2', dyn=[.63, .71, .57, .72, .41])
    s.beat('war', 16, 8, '9.. 8.5 | 9.6 ..7 | 9.. 7.6 | 9.. ..6', step=1, dyn=[.94, .82, .96, .84, .93, .72], rate=.83)
    s.beat('wood', 16, 7, '..7.54 8...64 | ..7... 8.5.65', step=.5, dyn=[.89, .81, .93, .86])
    s.beat('rattle', 16, 7, '7.5.64 8.5.54 | 7.54.5 8.5.65', step=.5, dyn=[.79, .88, .82, .94, .79])
    s.beat('taikohi', 16, 7, '..6 ..7 | ... 65.', step=1, dyn=[.65, .77, .68])
    s.beat('cymbal', 16, 1, '8.. ...', step=1, dyn=.62)
    s.hit('bells', 20, 'C4:6 Eb4:6 Db4:6 D4:6', .58)

    # In the ruins of the first four bars the singer lasts just
    # long enough to sound the change of a single semitone.
    s.line('solo', 24, 'G3:1 C4:2 G3:1 C4:2 | D4:2 G3:1 C3:2 r:1 | A3:1 C4:2 F4:2 C4:1 | Ab3:2 F3:1 C3:3',
           [.32, .56, .43, .24, .58, .62, .4, .26])
    s.line('sub', 24, 'C1:24', [.24, .36, .44, .53])
    s.hit('nylon', 24, 'C3:2 G3:1 C4:3 | C3:1 G3:1 D4:1 G3:1 r:2 | C3:1 F3:1 A3:1 C4:2 F3:1 | C3:1 F3:1 Ab3:1 C4:3', .54)
    s.line('choir', 26, 'r:1 C5:2 A4:3 | Ab4:4 F4:1 r:1', [.23, .48, .41, .59, .39, .14], art='solo')
    s.swell('gongroll', 28, dyn=.43, seconds=4.9)
    s.bass('sub', 28, 16, [.52, .65, .74, .67, .85, .78, .54], lo='C1')
    s.bass('basses', 28, 16, [.31, .45, .59, .49, .64, .62, .38], lo='F1')
    s.line('horn', 28, 'Ab3:3 C4:2 G3:1 | Bb3:3 G3:2 r:1 | Ab3:2 Db4:1 F4:2 Db4:1 | D4:3 G3:2 r:1',
           [.29, .53, .36, .52, .64, .41])
    s.line('solo', 28, 'C3:2 Eb3:1 Ab3:2 G3:1 | Bb3:3 G3:2 Eb3:1 | F3:3 Db3:2 Ab2:1 | G2:3 D3:2 r:1',
           [.41, .6, .49, .66, .53, .31])
    s.figure('nylon', 28, 8, 'b . 2 1 2 . | b 1 2 . 3 2', step=1, lo='G2', art='ring', dyn=[.54, .67, .62, .74])
    s.beat('framedrum', 28, 8, '6....4 ...5.. | ....6. ..5.4.', step=.5, dyn=[.57, .72, .68, .79])
    s.line('violas', 30, 'F3:3 Ab3:3 | G3:6', [.26, .46, .38], art='trem')
    s.swell('drumroll', 32, dyn=.62, seconds=4.3)

    # The lament and the signal agree at last. Both have lost their third.
    s.line('solo', 32, lament, [.59, .73, .64, .48, .76, .58, .39])
    s.line('violins', 32, lament, [.34, .56, .42, .57, .61, .42], up=24)
    s.line('horns', 32, 'G3:1 C4:2 r:1 G3:2 | Bb3:3 F3:2 r:1 | C4:1 Eb4:2 Ab3:2 C4:1 | G3:5 r:1',
           [.53, .71, .56, .75, .62, .48])
    s.line('choir', 32, lament, [.51, .69, .54, .43, .74, .66, .37], up=12, art='solo')
    s.line('choir', 32, 'C3:6 | Bb2:3 F3:3 | Ab2:3 Eb3:3 | G2:3 r:3',
           [.42, .63, .56, .71, .43, .23], art='hum')
    s.figure('cellos', 32, 12, '0> . 2 3 . 1 | 0> 2 . 1 2 .', step=1, lo='C2', dyn=[.48, .59, .53, .66, .54, .35])
    s.line('violas', 32, 'Eb4:6 | D4:3 Bb3:3 | C4:4 Eb4:2 | D4:4 r:2', [.32, .48, .42, .53, .23], art='trem')
    s.beat('war', 32, 4, '9.. 7.6 | 8.5 ..6 | 9.. 7.6 | 9.. ...', step=1, dyn=[.83, .76, .89, .94, .79], rate=.83)
    s.beat('wood', 32, 3, '..6.54 7...64 | ..6... 7.4.54', step=.5, dyn=[.73, .84, .76, .89])
    s.beat('rattle', 32, 3, '6.4.53 7.4.54 | 6.45.4 7.5.54', step=.5, dyn=[.67, .81, .76, .89])
    s.roll('G2', 35, 3.6, [.23, .54, .74])
    # The two bells sound in reverse order. With the horn silent
    # the unresolved C hangs over G until the orchestra arrives.
    s.hit('bells', 35, 'r:3 C5:1 G4:2', .6)
    s.beat('war', 36, 1, '9.. ...', step=1, dyn=.98, rate=.78)
    s.beat('gong', 36, 1, '8.. ...', step=1, dyn=.64, rate=.85)
    s.beat('war', 36, 4, '... 8.5 | 9.6 ..7 | 9.. 8.6 | 9.. ..6', step=1, dyn=[.86, .95, .87, .96], rate=.87)
    s.beat('war', 40, 4, '9.. 7.5 | 9.6 ..7 | 9.. 7.. | 9.. ...', step=1, dyn=[.96, .83, .92, .79], rate=.82)
    s.beat('wood', 36, 7, '..8.54 8...65 | ..7... 8.5.65', step=.5, dyn=[.89, .81, .94, .83, .95, .77])
    s.beat('rattle', 36, 7, '7.5.64 8.5.54 | 7.54.5 8.5.65', step=.5, dyn=[.87, .81, .92, .85, .95, .73])
    s.beat('taikohi', 36, 7, '..6 ..5 | .5. 6.5', step=1, dyn=[.68, .77, .83, .69])
    s.hit('guitar', 36, 'Ab2:1 Eb3 C4 Eb4:1.5 G4:.5 Eb4:1 | Bb2:1 F3 D4 F4:2 D4:1 | '
          'C3:1 G3 Eb4 G4:1.5 Eb4:.5 C4:1 | Bb2:1 G3 D4 G4:2 D4:1', .82)
    s.hit('guitar', 40, 'F2:1 C3 Ab3 C4:1.5 Eb4:.5 C4:1 | G2:1 Eb3 Bb3 Eb4:2 Bb3:1 | '
          'Db3:1 Ab3 Db4 F4:1.5 Db4:.5 Ab3:1 | G2:1 D3 G3 C4:2 D4:1', .78)
    s.line('horns', 36, 'Eb4:3 C4:2 G3:1 | F4:3 D4:2 Bb3:1 | C4:1 G3:2 Eb4:2 C4:1 | D4:3 Bb3:2 r:1 | '
           'Ab3:2 C4:1 Eb4:3 | Bb3:2 Eb4:1 G3:2 r:1 | Ab3:2 Db4:1 F4:2 Db4:1 | D4:4 C4:1 r:1',
           [.74, .83, .73, .8, .62, .75, .81, .58, .32])
    s.line('violins', 36, 'C5:1 Eb5:2 G5:3 | F5:3 D5:3 | G5:3 Eb5:2 C5:1 | Bb4:6 | '
           'C5:2 Eb5:1 F5:3 | G5:2 Eb5:1 Bb4:3 | Ab4:1 Db5:2 F5:3 | D5:4 G4:2',
           [.62, .75, .69, .57, .51, .72, .64, .53, .29])
    # One note drops out with every answer. The lower voices begin
    # falling a whole bar before the last descent of the bells.
    last = ('Eb5:3 C5:2 G4:1 | F5:3 D5:2 Bb4:1 | C5:1 G4:2 Eb5:2 C5:1 | D5:3 Bb4:2 r:1 | '
            'Ab4:2 C5:1 Eb5:3 | Bb4:2 Eb5:1 G5:2 r:1 | F5:3 Db5:2 Ab4:1 | D5:4 C5:1 r:1')
    s.line('choir', 36, last, [.58, .72, .64, .76, .63, .71, .59, .76, .54, .34], shape=.026)
    s.line('choir', 36, last, [.65, .79, .68, .82, .72, .76, .67, .81, .59, .39], up=-12, shape=.032)
    s.line('choir', 36, 'Ab2:3 Eb3:3 | Bb2:6 | C3:3 G3:3 | Bb2:5 r:1 | F3:6 | Eb3:6 Db3:6 | G2:5 r:1',
           [.52, .71, .57, .74, .61, .73, .47, .29])
    s.line('choir', 40, 'C4:3 F4:3 | G4:3 Bb4:2 r:1 | Ab4:1 Db5:2 F5:3 | D5:2 r:4',
           [.35, .49, .43, .56, .47, .57, .31], art='solo')
    s.line('violins2', 36, 'Eb4:6 F4:6 G4:6 Bb4:6 | Ab4:6 Bb4:6 Ab4:6 G4:4 r:2',
           [.32, .53, .41, .57, .46, .59, .39, .17])
    s.hit('bells', 36, 'Eb4:6 F4:6 C4:6 D4:6 | F4:6 Eb4:6 Db4:6 C4:6', .71)
    s.swell('swelllong', 40, dyn=.49, seconds=5.1)
    s.line('solo', 40, 'C4:3 Ab3:2 F3:1 | G3:3 Bb3:2 G3:1 | F3:1 Ab3:2 Db4:2 Ab3:1 | G3:3 D3:2 r:1',
           [.57, .73, .67, .58, .43])
    s.line('sub', 44, 'C1:24', [.51, .48, .39, .15])
    s.line('basses', 44, 'C2:12 C2:12', [.39, .43, .25, .11])
    s.line('solo', 44, 'G3:1 C4:2 G3:3 | A3:3 F3:3 | Ab3:3 F3:2 C3:1 | Eb3:3 C3:3', [.52, .64, .4, .58, .36, .17])
    s.line('horn', 44, 'G3:1 C4:2 r:3 | A3:3 r:3 | Ab3:3 r:3 | G3:4 r:2', [.38, .49, .36, .44, .26, .15])
    s.hit('guitar', 44, 'C3:1 G3:1 C4:4 | C3:1 F3:1 A3:4 | C3:1 F3:1 Ab3:4 | C3:1 G3:1 Eb4:4', .47)
    s.beat('deepdrum', 44, 3, '8.. ...', step=1, dyn=[.55, .36])
    return s
