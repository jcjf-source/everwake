"""The Wake. One phrase, first heard at the ward, finally breaks apart.

Where the traveller goes D E A, the land answers A G E, F E D. The
downward turn survives a change of metre, a shift to the title's key,
and finally the loss of the last note. Bars here start at zero.
"""
from score import Piece


def stirring():
    """A string being tuned in an empty room. Something answers it."""
    s = Piece('The World Stirs', bpm=62, beats=4, bars=60, loop=False, hall=5.6,
              wet=1.2, tonic='D1', seed=513, level=-16.9, tail=4.2)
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

    # The hand on the soundboard is heard a little before the first pitch.
    s.beat('framedrum', 0, 4, '4... .... .... .... | .... .... ..3. ....', dyn=.55, rate=.8)
    s.line('sub', 0, 'D1:16', [.13, .38, .46, .39, .52])
    s.line('basses', 0, 'r:2 D2:6 | A1:4 D2:4', [.14, .31, .16, .34])
    s.hit('nylon', 0, 'r:1 D3:1 A3:2 | E4:2.5 r:1.5 | D3:.5 A3:1.5 F4:1 A3:1 | E4:3 r:1', .42)
    s.hit('guitar', 1, 'r:1.5 A2:.5 D3:2 | r:1.5 A2:.5 D3:1 F3:1', .29)
    s.line('bowed', 1, 'A4:5 r:3', [.14, .36, .08])
    s.line('solo', 2, 'r:2 D3:1 A3:.75 G3:.25 | E3:3 r:1', [.31, .49, .5, .26])
    s.swell('swellmid', 4, dyn=.33, seconds=3.8)

    # First answer. The fifth is left clear in the plucks so that the
    # falling second in the melody can decide whether the chord is minor.
    answer = 'A3:2 G3:1 E3:1 | F3:2 E3:.5 D3:1.5 | G3:1.5 D3:.5 Bb2:1 D3:1 | A2:3 r:1'
    s.line('solo', 4, answer, [.5, .65, .5, .6, .39, .29])
    s.line('solo', 8, 'F3:1.5 A3:.5 C4:1 Bb3:1 | A3:1.5 G3:.5 F3:1 C3:1 | E3:1 G3:.5 D3:2.5 | D3:3 r:1',
           [.46, .66, .49, .62, .4, .26])
    s.bass('sub', 4, 28, [.47, .52, .59, .46, .54, .6, .65, .6, .43], lo='C1')
    s.bass('basses', 4, 11, [.33, .38, .46, .28], lo='G1')
    s.line('cellos', 4, 'A2:8 | G2:4 A2:3 r:1 | D3:4 C3:4 | G2:4 A2:3 r:1', [.21, .35, .31, .39, .18])
    s.hit('nylon', 4, 'D3:.5 A3 E4:1 A3:.5 F4:1.5 | D3:.5 A3 C4:1 F4:1 C4:.5 A3:.5', .54)
    s.hit('nylon', 6, 'D3:.5 G3 D4:1 G3:.5 Bb3:1 D4:.5 | D3:1 A3:1 F4:.5 E4:1.5', .49)
    s.figure('nylon', 8, 4, 'b . 2 3 . 1 2 . | b 1 2 . 3 . 1 2', lo='A2', art='ring', dyn=[.5, .56, .38])
    s.line('horn', 7, 'r:1 A3:3 | Bb3:3 F3:1 | A3:3 r:1 | G3:1.5 D3:2.5 | A2:4', [.19, .45, .4, .3, .16])
    s.line('choir', 8, 'D4:4 C4:4 G3:4 A3:4', [.15, .4, .51, .2], art='hum')
    s.beat('taiko', 6, 6, '7... .... .... .... | .... .... .... 4...', dyn=[.41, .54, .37], rate=.83)

    # Over a borrowed flat second a second player tries the phrase in
    # reverse. The soloist comes in before she has quite let go.
    s.line('violin', 12, 'D4:1 G4:1 A4:2 | A4:2 F4:1 D4:1 | Eb4:2 D4:.5 Bb3:1.5 | A3:3 r:1', [.3, .59, .46, .53, .25])
    s.line('solo', 13, 'r:2 A2:1 D3:1 | G3:3 F3:.5 Eb3:.5 | D3:3 A2:1', [.26, .55, .6, .43, .25])
    s.pad('cellos violas violins2', 12, 4, [.17, .41, .28, .16], lo='F2', hi='A4')
    s.hit('guitar', 12, 'G2:1 D3:.5 A3:1.5 Bb3:1 | F2:1 A2:.5 D3:1.5 A3:1 | Eb3:1 Bb3:.5 D4:1.5 G3:1 | D3:4', .5)
    s.swell('gongroll', 16, dyn=.39, seconds=4.5)
    s.line('solo', 16, 'A3:1.5 A3:.5 G3:1 E3:1 | E3:1 C3:1 G3:2 | B3:1.5 A3:.5 G3:1 D3:1 | F3:2 A3:1 r:1',
           [.51, .68, .57, .62, .48])
    s.line('basses', 16, 'D2:8 D2:8', [.33, .45, .29, .53])
    s.figure('nylon', 16, 4, 'b . 2 1 3 . 2 1 | b 2 . 1 2 . . 3', dyn=[.45, .53, .62], lo='D3', art='ring')
    s.line('violas', 16, 'F3:3 A3:1 | G3:3 E3:1 | D4:2 B3:2 | A3:2 F3:2', [.23, .39, .46, .34])
    s.line('choir', 17, 'G4:4 D4:4 A3:4', [.25, .55, .37], art='hum')
    s.beat('framedrum', 15, 5, '.... .... 5... ..3. | 7... .... .... 4...', dyn=[.44, .65, .73])

    # First view of the road. The top voice walks up while the horn walks down.
    s.bass('basses', 20, 12, [.5, .53, .61, .48, .31], lo='F1')
    s.line('horns', 20, 'F4:2 D4:1 A3:1 | C4:2 A3:1 F3:1 | G3:1.75 A3:.25 Bb3:2 | A3:3 r:1',
           [.41, .6, .55, .63, .38])
    s.line('violins', 20, 'D4:4 F4:4 G4:2 Bb4:2 A4:4 | F4:2 A4:2 C5:3 A4:1 Bb4:3 G4:1 E4:4',
           [.26, .43, .49, .63, .49, .26])
    s.pad('cellos violas violins2', 20, 12, [.36, .49, .33, .53, .45, .22], lo='C3', hi='D5')
    s.line('solo', 23, 'r:2 D3:1 A3:1 | Bb3:1.5 A3:.5 F3:2 | C4:2 A3:1 F3:1 | G3:1.5 Bb3:.5 D4:2 | E4:2 D4:1 A3:1',
           [.45, .64, .59, .72, .61, .49])
    s.pad('choir choir', 24, 6, [.32, .59, .64, .43], lo='D3', hi='G4')
    s.hit('harp', 23, 'r:3 A3:1/3 D4:1/3 F4:1/3 | A4:2 D5:2', .44)
    s.figure('guitar', 20, 8, 'b 2 . 3 1 . 2 . | b . 2 1 3 . 1 .', lo='G2', art='ring', dyn=[.53, .44, .62, .41])
    s.beat('taiko', 20, 12, '9... ..5. .... 6... | 7... .... ..5. ....', dyn=[.62, .69, .83, .74, .42], rate=.92)
    s.beat('bassdrum', 20, 9, '9... .... .... .... | .... .... .... ....', dyn=[.57, .64, .71, .5])
    s.beat('frametap', 21, 7, '.... 5..4 ..4. 6... | .... ..4. .5.. ..5.', dyn=[.69, .77, .52])
    s.swell('swellmid', 28, dyn=.57, seconds=4.2)
    s.line('horn', 28, 'A3:2 G3:1 F3:1 | A3:3 C4:1 | D4:1.5 F4:.5 A3:2 | G3:2 D3:1 r:1', [.62, .68, .56, .43, .19])
    s.line('solo', 28, 'D3:4 C3:4 Bb2:4 C3:3 r:1', [.41, .49, .23])

    # The hand stops. A harmonic seems to keep singing after the string is muted.
    s.line('sub', 32, 'D1:8 D1:8', [.27, .32, .16, .33, .47])
    s.hit('nylon', 32, 'D3:2 A3:1 E4:1 | D4:2 r:2 | r:1 A3:1 E4:2 | F4:2 D4:1 A3:1', .37)
    s.line('bowed', 32, 'A4:8 E4:4 F4:4', [.14, .45, .11, .32, .16])
    s.line('solo', 34, 'r:1 E3:2 D3:1 | A2:3 r:1', [.28, .43, .2])
    s.line('clarinet', 35, 'r:2 F4:1 A4:1 | Bb4:1 G4:3 | A4:1 C5:2 A4:1 | F4:3 D4:1 | E4:3 r:1',
           [.18, .49, .36, .55, .33])
    s.bass('sub', 36, 20, [.43, .56, .62, .67, .71, .6, .52, .39], lo='C1')
    s.bass('basses', 36, 18, [.26, .43, .56, .62, .43, .22], lo='F1')
    s.figure('nylon', 36, 8, 'b . 2 . 3 1 . 2 | b 2 . 1 3 . 4 .', art='ring', lo='A2', dyn=[.39, .59, .46, .57])
    s.line('solo', 36, 'D3:2 G3:1 Bb3:1 | C4:2 A3:2 | D4:3 A3:1 | E3:2 A2:1 r:1',
           [.33, .6, .68, .47, .37])
    s.line('choir', 36, 'F4:4 G4:4 A4:4 E4:4', [.19, .47, .56, .35], art='hum')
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
    s.pad('cellos violas violins2', 40, 12, [.39, .5, .58, .59, .43, .25], lo='A2', hi='G4')
    s.line('violins', 40, 'F4:2 A4:2 | G4:3 E4:1 | F4:2 D5:2 | C5:3 A4:1 | Bb4:3 D5:1 | C5:2 F5:2 | Eb5:3 D5:1 | E5:3 D5:1',
           [.35, .51, .45, .6, .66, .43])
    s.pad('choir choir choir', 42, 8, [.35, .54, .72, .67, .37], lo='F3', hi='A4')
    s.line('violins', 48, 'F5:3 D5:1 | E5:2 G5:2 | F5:3 A4:1 | D5:4', [.57, .66, .43, .26])
    s.line('horn', 48, 'D4:2 A3:2 | G3:1 E3:1 G3:2 | F3:2.25 E3:.25 D3:1.5 | A2:3 r:1', [.51, .63, .45, .18])
    s.figure('cellos', 36, 4, '0 . 2 . . 1 . .', dyn=[.36, .54], lo='D2', art='pizz')
    s.figure('guitar', 44, 8, 'b 2 1 . 3 . 1 2 | b 1 2 . 1 2 3 .', dyn=[.51, .63, .58, .34], lo='G2', art='ring')
    s.beat('framedrum', 36, 12, '7... ...4 ..5. .4.. | .... ..5. 6... ..4.', dyn=[.64, .71, .82, .72])
    s.beat('taiko', 40, 12, '9... ..6. .... 7... | 9... .... ..6. ..5.', dyn=[.7, .84, .89, .69, .32], rate=.91)
    s.beat('taikohi', 43, 6, '.... .... ..6. ..5. | .... ..5. 7... .5..', dyn=[.64, .78, .63])
    s.beat('bassdrum', 40, 11, '9... .... .... .... | .... .... .... 5...', dyn=[.63, .72, .8, .7, .52])
    s.swell('swellmid', 48, dyn=.66, seconds=4.7)
    s.beat('cymbal', 48, 1, '7... .... .... ....', dyn=.6)

    # The tuning figure remains, but it has acquired a shadow.
    s.line('solo', 52, 'Bb3:3 A3:.5 G3:.5 | F3:2 C3:1 D3:1 | Eb3:2 G3:.5 Eb3:.5 Bb2:1 | D3:4', [.42, .56, .4, .48, .19])
    s.hit('nylon', 52, 'D3:.5 G3 Bb3:1 D4:1 G3:1 | D3:.5 A3 C4:1 F4:1 A3:1 | D3:.5 G3 Bb3:1 Eb4:1 G3:1 | D3:2 A3:2', .44)
    s.line('choir', 52, 'D4:8 Bb3:4 A3:4', [.33, .41, .35, .13], art='hum')
    s.line('sub', 56, 'D1:16', [.4, .31, .26, .07])
    s.line('basses', 56, 'D2:8 A1:4 D2:4', [.25, .32, .16, .04])
    s.hit('guitar', 56, 'D3:1 A3:1 E4:2 | G3:1 C4:1 E4:2 | A3:2 E4:2 | D4:4', .32)
    s.line('horn', 56, 'r:2 A3:2 | G3:2 E3:2 | D3:4 | r:4', [.28, .38, .21, .09])
    s.beat('framedrum', 56, 3, '4... .... .... .... | .... .... ..3. ....', dyn=[.53, .22], rate=.8)
    return s


def restless():
    """The World Stirs More. The two strides of a bar keep turning into three."""
    s = Piece('The World Stirs More', bpm=108, beats=6, bars=64, loop=False, hall=5.2,
              wet=1.1, tonic='D1', seed=514, level=-16.9, tail=4.2)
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
    s.bass('sub', 0, 32, [.41, .54, .66, .58, .67, .56, .71, .62, .46], lo='C1')
    s.bass('basses', 0, 16, [.31, .45, .37, .52, .48], lo='F1')

    # A clock inside the ward. Steel on the upbeats, gut answering on
    # the weaker second stride. The cello only sings after four bars.
    s.hit('guitar', 0, 'D3:1 A3 E4:2 F4:1 E4 | D3:1 G3 E4:2 G4:1 E4', .48)
    s.hit('guitar', 2, 'D3:1 G3 Bb3:2 D4:1 Bb3 | D3:1 A3 D4:2 r:2', .47)
    s.line('cellos', 0, 'A2:3 D3:2 r:1 | G2:3 D3:2 r:1 | Bb2:3 D3:2 r:1 | A2:5 r:1', [.35, .5, .42, .31])
    s.line('horn', 1, 'r:3 E3:3 | D3:6 A2:6', [.22, .4, .34, .18])
    s.line('violas', 2, 'G3:6 F3:6', [.21, .37, .22], art='trem')
    s.beat('framedrum', 0, 8, '7.. 4.. | 6.. ..4', step=1, dyn=[.58, .76, .52], rate=.9)
    s.beat('frametap', 2, 10, '..4 ..5 | .4. .54', step=1, dyn=[.51, .63, .56])
    s.figure('nylon', 4, 8, 'b . 2 1 . 3 | b 2 3 . 1 2', step=1, dyn=[.49, .62, .55], lo='A2', art='ring')
    s.line('solo', 4, 'F3:2 A3:1 D4:3 | C4:2 A3:.5 G3:.5 F3:2 C3:1 | D3:2 G3:1 A3:1 Bb3:1 G3:1 | E3:3 D3:2 r:1',
           [.41, .69, .52, .66, .48, .34])
    turning = 'A3:3 G3:2 E3:1 | G3:1 E3:1 D3:2 C3:1 D3:1 | B3:3 A3:1 G3:2 | Bb3:2.5 A3:.25 G3:2.25 D3:1'
    s.line('solo', 8, turning, [.5, .69, .45, .66, .58, .36])
    s.line('choir', 6, 'D4:6 E4:6 | F4:6 G4:6 | D4:6 Bb3:6', [.16, .49, .4, .55, .29], art='hum')
    s.swell('drumroll', 8, dyn=.51, seconds=3)
    s.beat('bassdrum', 8, 8, '8.. ... | ... ..5', step=1, dyn=[.55, .68, .52])
    s.beat('taiko', 7, 9, '... .56 | 9.. 6..', step=1, dyn=[.59, .75, .65], rate=.9)
    s.line('violas', 8, 'A3:4 E4:2 | C4:4 G3:2 | G3:4 B3:2 | Bb3:3 D4:3', [.27, .44, .34, .42])
    s.line('horns', 12, 'D4:3 A3:2 F3:1 | G3:2 E3:1 C3:2 r:1 | D3:1 G3:2 A3:1 Bb3:2 | A3:3 E3:2 r:1',
           [.45, .64, .46, .61, .52, .31])
    s.pad('cellos violas violins2', 12, 4, [.33, .46, .34], lo='A2', hi='A4')
    s.hit('guitar', 12, 'Bb2:1 F3 A3:2 F3:1 D4 | A2:1 E3 G3:2 E3:1 C4 | G2:1 D3 A3:2 D3:1 Bb3 | A2:1 D3 E3:4', .52)

    # Three steps underneath two. Higher voices walk out of the ward
    # while the low strings keep going around it.
    s.figure('basses', 16, 8, 'b> . b . b . | b . b . b 2', step=1, dyn=[.45, .55, .48, .62], lo='D1', gate=.76)
    s.figure('cellos', 16, 8, '0> 2 . 1 2 . | 0 . 2 3 . 1', step=1, dyn=[.42, .59, .47, .65], lo='G2', gate=.78)
    s.line('solo', 16, 'D3:1 G3:2 Bb3:2 G3:1 | A3:1 C4:2 F4:2 C4:1 | D4:3 A3:2 F3:1 | G3:2 E3:1 D3:2 r:1',
           [.54, .7, .58, .69, .51])
    s.line('solo', 20, 'G3:1 Bb3:2 D4:2 Bb3:1 | C4:1 F4:2 A4:2 F4:1 | G4:3 D4:1 Bb3:2 | A3:3 E3:2 r:1',
           [.59, .72, .7, .62, .49])
    s.line('violins', 16, 'Bb4:4 D5:2 | C5:6 D5:4 F5:2 | E5:3 D5:3 | F5:6 C5:6 Bb4:6 A4:6',
           [.26, .48, .42, .57, .35])
    s.pad('choir choir', 16, 8, [.31, .51, .47, .63, .36], lo='E3', hi='C5')
    s.beat('taiko', 16, 8, '9.6 .7. | 8.. 7.5', step=1, dyn=[.66, .74, .65, .84])
    s.beat('taikohi', 19, 5, '..4 ... | ..5 .65', step=1, dyn=[.66, .81])
    s.beat('framedrum', 16, 8, '.... .4.. 6... | ...5 ..4. ..4.', step=.5, dyn=[.62, .72])
    s.swell('swelllong', 24, dyn=.59, seconds=5.1)
    s.swell('drumrise', 24, dyn=.64, seconds=3)
    s.bass('basses', 24, 8, [.61, .55, .63, .37], lo='F1')
    s.pad('cellos violas violins2', 24, 8, [.48, .57, .49, .59, .26], lo='A2', hi='D5')
    s.line('horns', 24, 'A3:3 G3:2 F3:1 | G3:1 E3:1 D3:2 C3:1 D3:1 | F3:3 A3:2 Bb3:1 | C4:3 A3:2 r:1',
           [.66, .72, .56, .67, .49])
    s.line('horns', 28, 'D4:2 F4:1 Bb3:3 | C4:3 A3:2 F3:1 | G3:2 Bb3:1 D4:3 | A3:5 r:1', [.53, .74, .66, .54, .23])
    s.line('violins', 24, 'D5:5 A4:1 | E5:4 D5:2 | F5:4 D5:2 | C5:5 A4:1 | Bb4:3 D5:3 | A4:6 G4:6 F4:6',
           [.5, .61, .54, .48, .28])
    s.pad('choir choir choir', 24, 8, [.51, .65, .5, .68, .24], lo='G3', hi='D5')
    s.hit('harp', 24, 'D3:1 A3 D4 F4 A4 D5 | C5:3 G4:3 | F4:2 D4:2 A3:2 | C4:6', .53)
    s.beat('taiko', 24, 8, '9.. 7.6 | 9.5 ..7', step=1, dyn=[.82, .86, .76, .49])
    s.beat('bassdrum', 24, 8, '9.. ... | 7.. ..5', step=1, dyn=[.78, .67, .77, .46])
    s.beat('cymbal', 24, 8, '7.. ... | ... ... | ... ... | ... ...', step=1, dyn=[.67, .52])

    # At a standstill. The motif sounds from opposite sides of the path.
    s.line('sub', 32, 'D1:24', [.38, .28, .42, .48])
    s.hit('nylon', 32, 'r:2 A3:4 | G3:2 E3:4 | r:2 D3:1 G3:3 | E3:2 D3:4', .38)
    s.hit('guitar', 32, 'D3:6 | r:3 A2:3 | D3:5 D4:1 | A3:6', .34)
    s.line('violin', 33, 'r:3 A4:3 | G4:4 D4:2 | E4:3 A3:2 r:1', [.24, .48, .31, .16])
    s.line('choir', 32, 'D3+A3:6 E3+A3:6 | D3+Bb3:6 D3+A3:6', [.11, .4, .14, .35], art='hum')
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
    s.figure('cellos', 40, 8, 'b> . 2 . 1 . | b . 2 1 . 2', step=1, lo='D2', dyn=[.41, .59, .56, .71], gate=.82)
    s.figure('violins2', 44, 4, '0> . 1 2 . 3 | 0 1 . 2 1 .', step=1, lo='G3', dyn=[.39, .51, .62])
    s.line('violin', 44, 'D5:3 F5:1 D5:2 | E5:3 G5:1 E5:2 | F5:3 A5:1 F5:2 | E5:4 D5:2',
           [.4, .63, .49, .68, .59])
    s.line('solo', 44, 'D3:3 F3:1 D3:2 | E3:3 G3:1 E3:2 | F3:3 A3:1 F3:2 | E3:4 D3:2',
           [.49, .61, .52, .7, .6])
    s.pad('choir choir', 42, 6, [.31, .46, .54, .63], lo='D3', hi='D5')
    s.beat('taiko', 40, 8, '9.. 7.. | 9.6 .7.', step=1, dyn=[.65, .75, .7, .84])
    s.beat('framedrum', 40, 8, '...5 ..4. 5... | 6... ..5. .54.', step=.5, dyn=[.68, .84])
    s.beat('taikohi', 44, 4, '..6 ..5 | .5. .67', step=1, dyn=[.58, .83])
    s.roll('A2', 47, 5.75, [.32, .58, .73])
    s.swell('swelllong', 48, dyn=.69, seconds=5.5)
    s.swell('drumrise', 48, dyn=.74, seconds=2.4)

    # The altered third in bar 50 lifts the earth. The fall back to B flat
    # happens against an A in the distant choir.
    s.line('horns', 48, 'A3:3 G3:2 E3:1 | G3:1 E3:1 D3:2 C3:1 D3:1 | B3:3 A3:1 G3:2 | Bb3:3 D4:2 r:1',
           [.68, .76, .62, .8, .65])
    s.line('horns', 52, 'D4:4 F4:2 | A3:4 D4:2 | G3:2 Bb3:1 D4:3 | E4:4 D4:1 r:1',
           [.7, .81, .66, .79, .54])
    s.pad('violas violins2', 48, 12, [.55, .65, .6, .68, .49, .31], lo='C3', hi='C5')
    s.line('violins', 48, 'F5:4 E5:2 | G5:3 E5:2 D5:1 | D5:3 G5:3 | F5:4 D5:2 | Bb4:3 F5:3 | A4:4 F4:2 | G4:1 Bb4:2 D5:3 | E5:4 D5:2',
           [.55, .72, .6, .68, .51, .66, .56])
    s.line('choir', 48, 'D4+A4:6 E4+G4:6 | D4+G4:6 D4+A4:6 | F4+Bb4:6 D4+A4:6 | G4+Bb4:6 E4+A4:6',
           [.5, .71, .64, .77, .58])
    s.line('solo', 48, 'D3:3 A3:3 | E3:3 G3:3 | G3:2 B3:1 D4:3 | F4:2 D4:1 Bb3:2 F3:1 | '
           'G3:2 A3:1 Bb3:2 D4:1 | A3:3 F3:2 D3:1 | G3:3 Eb3:2 G3:1 | A3:4 E3:2',
           [.57, .66, .74, .58, .71, .64, .53])
    s.figure('cellos', 48, 8, 'b> . 2 1 . 2 | b> 2 . 1 2 .', step=1, lo='D2', dyn=[.72, .63, .73, .56])
    s.figure('guitar', 48, 12, 'b 2 1 3 . 2 | b 1 . 3 2 1', step=1, lo='A2', dyn=[.6, .56, .64, .51, .35], art='ring')
    s.beat('bassdrum', 48, 12, '9.. ... | 8.. ..6', step=1, dyn=[.77, .83, .76, .44])
    s.beat('taiko', 48, 12, '9.6 .7. | 9.. 7.6', step=1, dyn=[.89, .78, .92, .61, .32])
    s.beat('taikohi', 48, 8, '... 6.5 | .6. .56', step=1, dyn=[.7, .85, .66])
    s.beat('crash', 48, 8, '8.. ... | ... ... | ... ... | ... ...', step=1, dyn=[.64, .53])
    s.swell('swellmid', 56, dyn=.62, seconds=3.5)
    s.line('violins', 56, 'F5:6 C5:3 A4:3 | Bb4:4 G4:2 A4:6', [.65, .54, .45, .32])
    s.pad('choir choir', 56, 4, [.61, .56, .32], lo='G3', hi='D5')
    s.line('solo', 56, 'D4:3 A3:2 F3:1 | C4:3 A3:2 F3:1 | G3:1 D3:2 Bb2:2 G2:1 | A2:5 r:1', [.64, .53, .61, .34])

    s.line('horn', 60, 'G3:4 Eb3:2 | D3:4 Bb2:2 | A2:6 D3:5 r:1', [.38, .43, .31, .16])
    s.line('choir', 60, 'Bb3:12 A3:12', [.26, .38, .09], art='hum')
    s.hit('nylon', 60, 'D3:2 G3:1 Bb3:2 Eb4:1 | D3:2 G3:1 D4:3 | D3:2 A3:1 E4:3 | A3:3 D3:3', .38)
    s.beat('framedrum', 60, 3, '6.. ... | ... .4.', step=1, dyn=[.54, .3])
    return s


def surging():
    """The Tide Ascends. Twelve bars to find shelter. The second wave is higher."""
    s = Piece('The Tide Ascends', bpm=88, beats=4, bars=56, loop=False, hall=5.4,
              wet=1.3, tonic='C1', seed=508, level=-16.9, tail=4.2, boom=1.42)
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
    s.line('sub', 0, 'C1:16', [.46, .62, .48, .61])
    s.line('basses', 0, 'C2:8 G1:4 C2:4', [.34, .45, .29, .5])
    s.hit('guitar', 0, 'C3:.5 G3 C4:2 G3:1 | C3:.5 G3 D4:2 G3:1 | C3:.5 G3 Eb4:2 G3:1 | C3:.5 G3 Eb4:1 G4:1 r:1', .51)
    s.line('solo', 1, 'r:2 G3:1 D3:1 | Eb3:2 D3:1 C3:1 | G2:3 r:1', [.49, .63, .48, .33])
    s.line('violas', 0, 'G3:8 G3:4 Eb3:4', [.11, .37, .22, .49], art='trem')
    s.line('choir', 2, 'C4+G4:8', [.24, .48, .27], art='hum')
    s.beat('deepdrum', 0, 4, '8... .... .... .... | .... ..6. .... ....', dyn=[.61, .74])
    s.swell('gongroll', 4, dyn=.54, seconds=3.8)
    s.bass('sub', 4, 24, [.61, .56, .65, .69, .64, .71, .75, .57], lo='C1')
    s.bass('basses', 4, 24, [.44, .5, .54, .46, .61, .67, .42], lo='F1')
    s.line('solo', 4, call, [.54, .67, .6, .75, .57, .34])
    s.line('solo', 8, 'Ab3:1.5 C4:.5 F4:2 | Eb4:1 C4:.5 Bb3:.5 Ab3:1 G3:1 | F3:1.5 Bb3:.5 D4:1 C4:1 | G3:3 r:1',
           [.55, .75, .56, .63, .74, .41])
    s.figure('nylon', 4, 8, 'b 2 . 3 2 1 . 2 | b . 2 3 . 1 2 .', dyn=[.49, .59, .53, .62], lo='G2', art='ring')
    s.figure('cellos', 4, 8, 'b> . . 2 . . b . | b> . 2 . 0 . . 2', dyn=[.44, .54, .48, .59], lo='C2')
    s.pad('violas violins2', 5, 7, [.31, .49, .33, .57], lo='C3', hi='F4')
    s.line('horn', 6, 'r:1 F3:1 Bb3:2 | G3:3 r:1 | C4:2 Ab3:1 F3:1 | Eb3:3 r:1 | F3:2 D4:2 | C4:2 G3:2',
           [.38, .53, .41, .52, .34, .57, .47])
    s.line('choir', 8, 'C4+Eb4:4 Eb4+G4:4 | D4+F4:4 C4+D4:4', [.31, .57, .52, .63, .34])
    s.beat('taiko', 4, 8, '9... ..7. .... 5... | 9... .... ..6. ..5.', dyn=[.63, .72, .67, .82], rate=.93)
    s.beat('framedrum', 4, 8, '.... 4..5 6... ..5. | ...5 ..4. 7... .5..', dyn=[.62, .81])
    s.swell('swellmid', 12, dyn=.65, seconds=4.7)
    s.swell('drumrise', 12, dyn=.67, seconds=2.8)

    # One deep stroke per bar, one for each of the twelve turns.
    # The rising choir is in longer values than the falling counterline.
    s.beat('bassdrum', 12, 12, '9... .... .... ....', dyn=[.7, .79, .71, .85])
    s.beat('taiko', 12, 16, '8... ..7. ...5 6... | 9... .... 7... ..6.', dyn=[.81, .74, .84, .87, .52])
    s.beat('taikohi', 14, 12, '.... 5... ..6. ..5. | .... ..4. .6.. 7...', dyn=[.66, .72, .81, .66])
    s.beat('cymbal', 12, 16, '7... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... .... ....', dyn=[.66, .49, .71, .47])
    s.line('horns', 12, 'G3:1.5 C4:.5 Eb4:2 | D4:1.5 C4:.5 Bb3:1 G3:1 | C4:2.5 G3:.5 Eb3:1 | G3:3 r:1',
           [.59, .74, .63, .75, .47])
    s.line('horns', 16, 'Ab3:1.5 C4:.5 Eb4:2 | G3:2 Bb3:1 Eb4:1 | C4:3 G3:1 | F3:2 Bb3:1 r:1',
           [.62, .72, .56, .71, .45])
    s.line('solo', 12, 'Eb3:3 C3:1 | D3:2 G3:2 | G3:2 Eb3:1 C3:1 | Bb2:2 Eb3:1 r:1 | '
           'F3:1.5 Ab3:.5 C4:2 | Bb3:2 G3:1 Eb3:1 | Ab3:2 C4:2 | D4:2 C4:1 Bb3:1',
           [.47, .61, .45, .65, .57, .72, .58])
    s.figure('cellos', 12, 16, '0> 2 . 1 2 . 3 2 | 0> . 2 3 . 1 2 .', dyn=[.6, .54, .66, .69, .48], lo='C2')
    s.pad('violas violins2', 12, 16, [.52, .42, .55, .51, .6, .37], lo='Eb3', hi='D5')
    s.line('choir', 12, 'C4:4 D4:4 Eb4:8 | F4:4 G4:8 F4:4', [.36, .58, .66, .52, .67, .57])
    s.line('choir', 14, 'G3:8 Ab3:4 Bb3:4 C4:4 D4:4', [.43, .61, .46, .68])
    s.line('violins', 12, 'Eb5:4 D5:4 | C5:4 Bb4:4 | Ab4:4 G4:4 | Eb5:3 C5:1 D5:4', [.31, .56, .39, .67, .5])
    s.swell('swelllong', 20, dyn=.64, seconds=5.2)
    s.line('solo', 20, 'G3:2 F3:1 Eb3:1 | D3:2 G3:1 Bb3:1 | C4:3 G3:1 | Eb3:2 G3:1 r:1',
           [.57, .73, .54, .71, .4])
    s.line('horns', 20, 'Eb4:3 G3:1 | D4:2 Bb3:1 G3:1 | C4:3 Eb4:1 | Bb3:3 r:1 | C4:2 Ab3:2 | Bb3:2 D4:2 | Eb4:3 C4:1 | D4:3 r:1',
           [.72, .78, .64, .71, .57, .8, .54, .31])
    s.line('violins', 20, 'G5:3 Eb5:1 | D5:2 Bb4:2 | Eb5:3 C5:1 | Bb4:4 | Ab4:3 C5:1 | Bb4:3 D5:1 | Eb5:4 D5:4',
           [.66, .58, .61, .46, .55, .68, .44, .19])
    s.pad('choir choir choir', 20, 8, [.64, .73, .53, .69, .32], lo='F3', hi='G4')
    s.hit('harp', 24, 'F3:.5 Ab3 C4 Eb4 F4:2 | G3:.5 Bb3 D4 F4 G4:2 | Ab3:.5 C4 Eb4 G4 Ab4:2 | G4:4', .62)
    s.swell('gongroll', 28, dyn=.55, seconds=4)

    # Stone overhead. All the drums disappear except a single tap
    # bouncing down the gallery. Something outside repeats our signal.
    s.line('sub', 28, 'C1:16', [.42, .35, .28, .49])
    s.line('basses', 28, 'C2:8 Ab1:4 C2:4', [.31, .22, .33])
    s.hit('nylon', 28, 'r:1 G3:1 C4:2 | D4:1 G3:1 D3:2 | Eb3:2 C4:1 Ab3:1 | F3:1 C3:3', .48)
    s.line('violin', 29, 'r:1 C5:1 G4:2 | Ab4:3 Eb4:1 | F4:2 C4:2', [.25, .46, .38, .31])
    s.line('solo', 30, 'r:1 C3:1 Eb3:1 Ab3:1 | C4:2 Ab3:1 F3:1 | Db3:2 F3:.5 Ab3:.5 C4:1 | Eb4:2 C4:2 | '
           'Ab3:1.5 C4:.5 F3:2 | G3:2 D3:1 r:1', [.31, .54, .43, .66, .55, .62, .45])
    s.line('horn', 32, 'F3:1.5 Ab3:.5 Db4:2 | C4:2 G3:2 | F3:2 C4:2 | D4:3 r:1', [.27, .55, .44, .61, .36])
    s.bass('sub', 32, 20, [.46, .57, .65, .62, .7, .76, .58], lo='C1')
    s.bass('basses', 32, 20, [.38, .51, .62, .56, .67, .45], lo='F1')
    s.figure('guitar', 32, 12, 'b . 2 3 1 . 2 . | b 2 1 . 2 . 3 2', lo='G2', dyn=[.42, .6, .53, .65], art='ring')
    s.line('choir', 32, 'Ab3+F4:4 G3+Eb4:4 | Ab3+C4:4 C4+D4:4', [.2, .43, .31, .52], art='hum')
    s.beat('frametap', 29, 7, '.... ..5. .... .... | .... .... ..4. ..3.', dyn=[.6, .47, .74])
    s.swell('drumroll', 36, dyn=.62, seconds=3.9)
    s.roll('G2', 35, 3.8, [.29, .62])

    # The second wave. The high voices have taken the call. The solo
    # cello climbs underneath them and leads the last four bars alone.
    s.line('horns', 36, call, [.59, .77, .71, .82, .63], bite=True)
    s.line('violins', 36, call, [.34, .54, .48, .63, .38], up=24)
    s.line('solo', 36, 'G3:2 F3:1 D3:1 | Eb3:2 G3:1 C4:1 | Bb3:3 F3:1 | G3:3 r:1', [.64, .72, .53, .66, .47])
    s.line('solo', 40, 'C4:1.5 Ab3:.5 F3:2 | Eb3:1.5 G3:.5 C4:2 | D4:3 Bb3:1 | G3:2 C4:1 D4:1',
           [.66, .58, .71, .75, .62])
    s.line('violins', 40, 'Ab4:2 C5:2 | Eb5:2 C5:2 | F5:3 D5:1 | G5:4', [.46, .62, .55, .73])
    s.line('horns', 40, 'Ab3:3 C4:1 | Eb4:2 C4:1 G3:1 | Bb3:3 F3:1 | G3:2 C4:1 r:1', [.62, .74, .57, .72, .54])
    s.figure('cellos', 36, 8, 'b> . 2 3 . 1 2 . | b> 2 . 1 2 . 1 2', lo='C2', dyn=[.56, .64, .57, .72])
    s.figure('violas', 40, 4, '0 . 2 1 3 2 . 1', lo='D3', dyn=[.41, .58])
    s.pad('violas violins2', 36, 4, [.44, .58, .51], lo='Eb3', hi='C5')
    s.pad('choir choir choir', 36, 8, [.42, .67, .51, .74], lo='Eb3', hi='Bb4')
    s.beat('bassdrum', 36, 16, '9... .... .... .... | 8... .... .... ..5.', dyn=[.71, .77, .84, .82, .56])
    s.beat('taiko', 36, 16, '9... ..6. ..5. 7... | 8... .6.. 7... ..6.', dyn=[.79, .72, .88, .93, .76, .5])
    s.beat('taikohi', 36, 16, '.... 7... .... ..6. | .... ..5. ..6. 7.5.', dyn=[.67, .78, .82, .72, .42])
    s.beat('framedrum', 36, 12, '..5. .... .6.. ..5. | ...4 6..5 .... .6..', dyn=[.64, .78, .81])
    s.beat('crash', 44, 5, '8... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... .... ....', dyn=[.63, .52])
    s.swell('swelllong', 44, dyn=.72, seconds=5.9)
    s.pad('cellos violas violins2', 44, 8, [.52, .64, .5, .61, .32], lo='C3', hi='D5')
    s.line('horns', 44, 'Eb4:3 C4:1 | F4:2 D4:1 Bb3:1 | C4:3 G3:1 | Bb3:2 D4:1 r:1 | Eb4:2 C4:2 | Bb3:2 G3:2 | Ab3:2 F3:2 | G3:3 r:1',
           [.74, .83, .71, .62, .77, .54, .32])
    s.line('choir', 44, 'C4+Ab4:4 D4+Bb4:4 | Eb4+C5:4 D4+Bb4:4 | C4+Ab4:4 Bb3+G4:4 | C4+F4:4 D4+G4:4',
           [.61, .78, .73, .63, .74, .48, .22])
    s.line('violins', 44, 'Ab5:3 G5:1 | F5:2 D5:2 | Eb5:3 C5:1 | Bb4:2 D5:2 | C5:3 Ab4:1 | G4:4 F4:4 G4:4',
           [.68, .77, .63, .69, .58, .41, .19])
    s.line('solo', 44, 'Eb4:3 C4:1 | D4:2 Bb3:2 | G3:2 C4:2 | D4:3 r:1 | C4:1 Ab3:1 Eb3:2 | G3:1 Bb3:1 Eb4:2 | '
           'C4:1.5 Ab3:.5 F3:2 | G3:2 D3:1 r:1', [.73, .63, .75, .62, .7, .46])
    s.line('solo', 52, call, [.46, .61, .49, .53, .31, .18])
    s.line('sub', 52, 'C1:16', [.55, .4, .46, .17])
    s.line('cellos', 52, 'G2:4 Ab2:4 D3:4 G2:4', [.27, .39, .32, .17])
    s.hit('nylon', 52, 'C3:1 G3:1 Eb4:2 | C3:1 Ab3:1 Eb4:2 | C3:1 G3:1 Bb3:1 G3:1 | C3:4', .41)
    return s


def breaking():
    """Riven Earth. The cost of each step, in three, three and two."""
    s = Piece('Riven Earth', bpm=104, beats=4, bars=64, loop=False, hall=4.6,
              wet=.7, tonic='C1', seed=509, level=-16.9, tail=4.2, boom=1.12)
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
    s.line('sub', 0, 'C1:16', [.67, .58, .64, .7])
    s.line('basses', 0, 'C2:8 Ab1:4 C2:4', [.53, .68, .49, .55], art='trem')
    s.line('solo', 0, 'G3:1.5 Eb3:.5 C3:2 | Eb3:1.5 C3:.5 Ab2:2 | F3:1.5 Db3:.5 Ab2:1 C3:1 | D3:2 G2:1 r:1',
           [.75, .6, .71, .56, .68, .47])
    s.line('horns', 0, 'C3:3 G3:1 | Ab3:3 G3:1 | F3:1.5 Db3:.5 Ab2:2 | C3:3 r:1', [.65, .76, .64, .74, .56])
    s.line('choir', 0, 'C4+G4:4 C4+Ab4:4 | Db4+F4:4 C4+G4:4', [.48, .68, .41, .57, .38], art='hum')
    s.beat('bassdrum', 0, 4, '9... .... .... 7... | 8... .... .... ....', dyn=.78)
    s.beat('taiko', 0, 4, '9... ..8. .... 7... | 9... ..7. ...5 ..6.', dyn=[.86, .71, .85])
    s.beat('gong', 0, 1, '8... .... .... ....', dyn=.63, rate=.85)
    s.swell('swellmid', 4, dyn=.61, seconds=3.8)
    s.bass('sub', 4, 20, [.63, .59, .68, .74, .69, .78, .56], lo='C1')
    s.bass('basses', 4, 20, [.55, .48, .63, .58, .69, .42], lo='F1')
    s.line('solo', 4, 'C4:1.5 G3:.5 Eb3:1 C3:1 | G3:1 Eb3:.5 C3:1.5 r:1 | '
           'Ab3:1.5 F3:.5 D3:1 C3:1 | G3:1 D3:.5 C3:1.5 r:1', [.54, .71, .57, .47, .74, .58])
    s.line('solo', 8, 'C4:1.5 G3:.5 Eb3:1 C3:1 | C4:1 Eb4:.5 C4:1 Ab3:1.5 | '
           'Db4:2 F3:1 Ab3:1 | G3:2 D3:1 r:1', [.65, .75, .62, .8, .61, .43])
    s.figure('guitar', 4, 12, 'b> . 2 3 . 2 1 . | b . 2 3 . 2 1 2', lo='G2', dyn=[.55, .66, .6, .65], art='ring')
    s.figure('cellos', 4, 20, '0> . 0 2> . 1 0> . | 0> 2 . 1> . 2 0> 2', lo='C2', dyn=[.52, .63, .56, .7, .73, .48], accent=.09)
    s.figure('violas', 8, 8, '. 2 . 1 . 2 0 . | . 1 2 . 3 . 2 1', lo='C3', dyn=[.4, .56, .46, .61])
    s.line('horn', 6, 'D3:3 F3:1 | G3:3 r:1 | C4:2 G3:2 | Ab3:3 Eb3:1 | F3:2 Ab3:2 | G3:3 r:1',
           [.43, .58, .37, .61, .53, .32])
    s.line('violins2', 8, 'G4:4 Ab4:4 | F4:4 G4:4', [.35, .56, .44, .57], art='trem')
    s.line('solo', 12, 'C4:2 Ab3:1 Eb3:1 | G3:1.5 C4:.5 Eb4:2 | F4:1.5 Db4:.5 Ab3:2 | D4:2 C4:1 G3:1',
           [.54, .68, .77, .61, .73])
    s.line('choir', 12, 'Ab3+C4:4 G3+Eb4:4 | Ab3+F4:4 C4+D4:4', [.34, .56, .41, .7])
    s.line('violins', 12, 'C5:3 Ab4:1 | G4:4 | F4:3 Ab4:1 | G4:4', [.37, .54, .41, .61])
    s.beat('taiko', 4, 12, '9... ..8. .... 7... | 9... .5.. ..7. 6.5.', dyn=[.73, .81, .72, .86, .9], rate=.9)
    s.beat('taikohi', 6, 10, '.... 5... .6.. ..5. | .... ..6. 7... .5.5', dyn=[.66, .78, .71, .84])
    s.beat('bassdrum', 4, 12, '8... .... .... .... | 9... .... .... 6...', dyn=[.69, .74, .67, .8])
    s.beat('framedrum', 4, 12, '..6. 4... 7... ..5. | ..5. ..4. ..5. 6..5', dyn=[.68, .8, .73, .83])
    s.roll('G2', 15, 3.75, [.28, .61, .77])
    s.swell('swelllong', 16, dyn=.75, seconds=4.9)

    # The high choir is a whole bar behind the horns.
    rise = 'Eb4:3 C4:1 | D4:1.5 Bb3:.5 F3:1 Bb3:1 | G3:1 C4:1 Eb4:2 | D4:2 Bb3:1 r:1'
    s.line('horns', 16, rise, [.72, .83, .67, .78, .62])
    s.line('choir', 17, 'D4:3 Bb3:1 | C4:1.5 G3:.5 Eb3:1 G3:1 | Bb3:1 D4:1 F4:2 | Eb4:2 C4:1 r:1', [.51, .73, .56, .74, .55])
    s.line('solo', 16, 'Ab3:2 G3:1 Eb3:1 | F3:2 Bb3:2 | C4:3 G3:1 | Bb3:2 D4:1 r:1', [.64, .7, .58, .72, .51])
    s.line('horns', 20, 'C4:2 Ab3:2 | Bb3:1 Eb4:2 Bb3:1 | C4:2 G3:1 Eb3:1 | D3:2 G3:1 r:1',
           [.61, .8, .65, .74, .43])
    s.line('violins', 16, 'C5:2 Eb5:2 | F5:3 D5:1 | G5:2 Eb5:2 | D5:3 Bb4:1 | '
           'C5:1.5 Ab4:.5 F4:2 | G4:2 Bb4:2 | Ab4:3 G4:1 | D5:3 r:1', [.54, .69, .77, .57, .64, .51, .35])
    s.pad('violas violins2', 16, 8, [.56, .64, .49, .65, .39], lo='C3', hi='C5')
    s.pad('choir choir', 20, 4, [.61, .74, .58, .3], lo='F3', hi='D5')
    s.beat('bassdrum', 16, 8, '9... .... .... 6... | 8... .... .... ....', dyn=[.83, .78, .85, .59])
    s.beat('taiko', 16, 8, '9... ..7. ..6. 8... | 9... 6..5 ..7. ..6.', dyn=[.89, .84, .92, .7])
    s.beat('taikohi', 16, 8, '.... 6... 8... ..6. | ..6. ..5. 7... .6..', dyn=[.73, .84, .73])
    s.beat('crash', 16, 5, '8... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... .... ....', dyn=.7)
    s.swell('gongroll', 24, dyn=.55, seconds=3.1)

    # We can hear individual steps again. The heartbeat has not slowed.
    s.line('sub', 24, 'C1:16', [.48, .56, .39, .54])
    s.line('solo', 24, warning, [.53, .64, .57, .32])
    s.hit('nylon', 24, 'C3:.5 G3 Eb4:1 C4:1 G3:1 | C3:1 Ab3:.5 Eb4 C4:1 r:1 | C3:1 Ab3:.5 Db4 F4:1 Db4:1 | C3:.5 G3 D4:1 G3:1 r:1', .5)
    s.line('horn', 26, 'F3:1.5 Db3:.5 Ab2:2 | G2:1.5 D3:.5 C3:1 r:1', [.38, .56, .49, .31])
    s.beat('framedrum', 24, 8, '7..5 .... .... 6... | 7..4 .... .... ..4.', dyn=[.61, .7, .62, .78], rate=.84)
    s.beat('deepdrum', 24, 4, '7... .... .... ....', dyn=[.6, .5, .62])
    s.bass('sub', 28, 20, [.51, .6, .68, .62, .7, .76, .65], lo='C1')
    s.bass('basses', 28, 12, [.37, .52, .6, .53, .72], lo='F1')
    s.line('solo', 28, 'C4:1.5 Ab3:.5 Eb3:1 C3:1 | G3:1 Eb3:.5 Bb2:1.5 r:1 | '
           'Ab3:2 F3:1 Db3:1 | G3:2 D3:1 C3:1', [.46, .61, .48, .72, .53])
    s.line('choir', 28, 'Eb4:4 Bb3:4 | Ab3:4 G3:4', [.29, .52, .47, .64], art='hum')
    s.figure('guitar', 28, 12, 'b 1 2 3 . 1 2 . | b 2 1 3 1 . 2 .', dyn=[.45, .65, .53, .67], lo='G2', art='ring')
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
    s.figure('violins2', 36, 4, '0> . 2 3 . 2 1> .', dyn=[.45, .63], lo='G3')
    s.line('violins', 36, 'C5:3 Ab4:1 | G4:2 C5:2 | F5:3 Db5:1 | D5:2 G5:2', [.34, .51, .46, .66])
    s.pad('choir choir', 32, 8, [.28, .47, .41, .6, .67], lo='F3', hi='F4')
    s.beat('bassdrum', 32, 8, '8... .... .... .... | 9... .... .... 6...', dyn=[.63, .73, .82])
    s.beat('taiko', 32, 8, '9... ..7. .... 6... | 9... 5... ..6. ..7.', dyn=[.69, .82, .72, .88])
    s.beat('taikohi', 36, 4, '.... 5... .6.. ..5. | ...6 ..6. 7... 56.6', dyn=[.71, .85])
    s.swell('swelllong', 40, dyn=.73, seconds=5.9)
    s.roll('G2', 39, 3.75, [.39, .6, .77])

    # The rupture. Brass and voices take different notes of the warning.
    s.line('trombones', 40, 'C3:3 G2:1 | Ab2:3 Eb3:1 | F3:2 D3:2 | G2:3 r:1 | C3:2 Eb3:2 | Ab2:3 C3:1 | Db3:2 Ab2:2 | G2:3 r:1',
           [.58, .73, .61, .68, .74, .6])
    s.line('horns', 40, 'C4:1.5 G3:.5 Eb3:1 C3:1 | G3:1 Eb3:.5 C3:1.5 r:1 | Ab3:2 F3:1 D3:1 | G3:1 D3:.5 C3:1.5 r:1 | '
           'Eb4:2 C4:2 | Ab3:1 Eb4:2 C4:1 | Db4:3 Ab3:1 | G3:2 D4:1 r:1', [.74, .82, .7, .76, .65, .85, .68])
    s.line('choir', 40, 'G4+C5:4 G4+Eb5:4 | F4+D5:4 G4+C5:4 | Eb4+G4:4 Eb4+Ab4:4 | F4+Db5:4 G4+D5:4',
           [.58, .73, .67, .78, .61, .82, .54])
    s.line('violins', 40, 'Eb5:2 G5:2 | Ab5:2 Eb5:2 | F5:3 D5:1 | G5:3 r:1 | '
           'G5:2 Eb5:2 | C5:2 Ab4:2 | Db5:3 F5:1 | D5:3 r:1', [.56, .74, .61, .68, .57, .7, .52])
    s.pad('cellos violas violins2', 40, 8, [.57, .68, .5, .64, .42], lo='Bb2', hi='G4')
    s.figure('basses', 40, 8, 'b> . 2 b> . 2 b> .', dyn=[.63, .77, .71, .56], lo='C1')
    s.beat('taiko', 40, 8, '9... ..8. ..6. 8... | 9... .6.. 8... 6.7.', dyn=[.89, .94, .83, .95, .66], rate=.9)
    s.beat('bassdrum', 40, 8, '9... .... .... 7... | 9... .... 8... ....', dyn=[.82, .9, .7])
    s.beat('taikohi', 40, 8, '.... 7... 6... ..7. | ..5. 6... ..6. .7..', dyn=[.78, .87, .77])
    s.beat('crash', 40, 5, '8... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... .... ....', dyn=.72)
    s.beat('anvil', 40, 8, '.... .... 7... .... | .... .... .... ....', dyn=[.61, .71, .63])

    # Three steps in the gap. The last one gives way to the tune.
    s.bass('sub', 48, 16, [.62, .51, .71, .76, .67, .51, .32], lo='C1')
    s.line('solo', 48, 'G3:3 C3:1 | Ab3:3 Db3:1 | G3:2 C4:2 | D4:2 G3:1 r:1', [.42, .6, .47, .67, .53])
    s.hit('nylon', 48, 'C3:1 G3:1 C4:2 | C3:1 Ab3:1 Db4:2 | C3:1 G3:1 C4:2 | G2:1 D3:1 G3:2', .46)
    s.beat('framedrum', 48, 4, '9..5 .... .... ..5.', dyn=[.63, .76, .54])
    s.swell('drumroll', 52, dyn=.7, seconds=4.1)
    s.swell('swellmid', 52, dyn=.64, seconds=3.4)
    s.line('horns', 52, rise, [.66, .76, .58, .71, .55])
    s.line('violins', 52, rise, [.48, .63, .54, .65, .41], up=12)
    s.line('solo', 52, 'C4:2 G3:1 Eb3:1 | Bb3:2 F3:1 D3:1 | G3:1.5 C4:.5 Eb4:2 | D4:2 Bb3:1 r:1 | '
           'Ab3:1 C4:2 Eb4:1 | C4:2 G3:1 Eb3:1 | F3:2 Db3:1 Ab2:1 | G2:2 D3:1 r:1', [.62, .76, .63, .73, .8, .63, .54, .36])
    s.bass('basses', 52, 8, [.62, .66, .52, .38], lo='F1')
    s.pad('cellos violas violins2', 52, 8, [.54, .61, .49, .37], lo='C3', hi='G4')
    s.pad('choir choir choir', 52, 8, [.49, .72, .66, .54, .21], lo='G3', hi='C5')
    s.beat('taiko', 52, 8, '9... ..8. .... 7... | 9... ..7. ...5 ..6.', dyn=[.86, .8, .85, .52])
    s.beat('bassdrum', 52, 8, '9... .... .... 6... | 8... .... .... ....', dyn=[.8, .74, .62])
    s.hit('guitar', 60, 'C3:.5 G3 Eb4:1 C4:1 G3:1 | C3:.5 Ab3 Eb4:1 C4:1 Ab3:1 | C3:.5 Ab3 Db4:1 Ab3:2 | C3:1 G3:1 D4:2', .47)
    s.line('horn', 60, 'G3:2 Eb3:2 | Ab3:2 Eb3:2 | F3:2 Db3:2 | D3:2 G2:1 r:1', [.5, .57, .45, .38, .19])
    s.beat('deepdrum', 60, 4, '8... .... .... ....', dyn=[.64, .39])
    return s


def victory():
    """The Wrong Victory. A late-Wake reserve. The fanfare is played
    three times, each time with another note taken away.
    """
    s = Piece('The Wrong Victory', bpm=84, beats=6, bars=48, loop=False, hall=5.9,
              wet=1.3, tonic='C1', seed=515, level=-16.9, tail=4.2, boom=1.65)
    s.tempo = [(0, .9), (4, 1), (11, 1.03), (15, .96), (20, 1.02), (23, 1),
               (26, .89), (31, 1), (39, 1.04), (43, .97), (48, .84)]
    s.chords(0, 'C5 F/C Fm7/C C5 | Cmadd9 Bb/C Abmaj7/C Gsus4')
    s.chords(8, 'Abmaj7 Eb/G Fm7 Csus2 | Abmaj7 Eb/G Dbmaj7 Gsus4')
    s.chords(16, 'Cmadd9 Gm/Bb Abmaj7 Eb/G | Fm7 Eb Dbmaj7 Gsus4')
    s.chords(24, 'C5 Csus2 F/C Fm/C | Abmaj7 Eb/G Dbmaj7 Gsus4')
    s.chords(32, 'Cmadd9 Bb/C Abmaj7/C Gsus4 | Abmaj7 Bbadd9 Cm Gm/Bb')
    s.chords(40, 'Fm7 Eb/G Dbmaj7 Gsus4 | C5 F/C Fm/C Cm')
    s.trim.update(trombones=-1.5, bells=2)

    # A false dawn. On the second call the horn's major sixth sinks.
    signal = 'G3:1 C4:2 G3:1 C4:1.5 r:.5 | A3:1 C4:2 F4:2 r:1 | Ab3:1 C4:2 F4:1 Eb4:1 C4:1 | G3:5 r:1'
    s.line('horns', 0, signal, [.53, .72, .58, .76, .68, .52, .34])
    s.line('sub', 0, 'C1:24', [.54, .68, .57, .64, .41])
    s.line('basses', 0, 'C2:12 C2:12', [.44, .56, .37, .49])
    s.line('choir', 0, 'C3+G3:6 C3+A3:6 | C3+Ab3:6 C3+G3:6', [.32, .57, .42, .6, .25], art='hum')
    s.line('violas', 0, 'G4:6 F4:12 G4:6', [.1, .4, .23, .38, .13], art='trem')
    s.hit('bells', 0, 'C4:6 | r:6 | C4:6 | G4:6', .53)
    s.beat('bassdrum', 0, 4, '9.. ... | 7.. ..5', step=1, dyn=[.68, .76, .49])
    s.beat('taiko', 0, 4, '9.. ..6 | 8.. 7..', step=1, dyn=[.73, .69, .78, .41], rate=.84)
    s.swell('gongroll', 4, dyn=.55, seconds=5.2)

    # The soldier hears the tune differently.
    lament = ('G3:1 C4:2 G3:1 Eb3:1 D3:1 | F3:1 D3:2 Bb2:2 r:1 | '
              'C3:1 Eb3:2 G3:1 Ab3:1 Eb3:1 | D3:3 G2:2 r:1')
    s.line('solo', 4, lament, [.5, .71, .48, .35, .67, .58, .29])
    s.bass('sub', 4, 20, [.39, .54, .62, .49, .61, .68, .73, .65, .38], lo='C1')
    s.hit('nylon', 4, 'C3:.5 G3 D4:1 Eb4:1 G3:.5 C4 D4:1 G3:1 | C3:.5 F3 D4:1 Bb3:1 F3:1 Bb3:1 D4:1', .54)
    s.hit('nylon', 6, 'C3:.5 Eb3 Ab3:1 C4:1 G3:.5 C4 Eb4:1 G3:1 | G2:.5 D3 G3:1 C4:1 D4:2 r:1', .49)
    s.line('cellos', 4, 'C2:6 F2:6 | Ab2:3 Eb3:3 | G2:6', [.22, .38, .3, .41, .23])
    s.line('violin', 6, 'r:2 C5:1 Eb5:3 | D5:3 G4:2 r:1', [.19, .51, .4, .23])
    s.beat('framedrum', 6, 10, '6....4 ...5.. | ....6. ..5.4.', step=.5, dyn=[.53, .69, .61, .75], rate=.85)
    s.bass('basses', 8, 16, [.45, .54, .37, .61, .65, .52, .37], lo='F1')
    s.line('solo', 8, 'Eb3:2 Ab3:1 C4:2 G3:1 | Bb3:2 G3:1 Eb3:2 Bb2:1 | F3:1 Ab3:2 C4:2 Ab3:1 | G3:3 D3:2 r:1',
           [.49, .71, .56, .41, .66, .54, .31])
    s.line('horn', 8, 'C4:3 Eb4:3 | Bb3:3 G3:2 r:1 | Ab3:3 C4:3 | G3:5 r:1', [.34, .53, .42, .61, .28])
    s.line('choir', 8, 'G4:6 Eb4:6 | C4:6 D4:6', [.25, .45, .53, .29])
    s.figure('guitar', 8, 8, 'b . 1 2 . 3 | b 1 2 . 3 2', step=1, lo='G2', art='ring', dyn=[.45, .58, .51, .62])
    s.figure('cellos', 8, 8, 'b . 2 b . . | b . 2 1 . 2', step=1, lo='C2', dyn=[.42, .56, .41, .62], art='pizz')
    s.line('violins', 12, 'Eb5:3 C5:2 Ab4:1 | G4:1 Bb4:2 Eb5:3 | F5:3 Db5:2 Ab4:1 | G4:5 r:1', [.31, .59, .51, .66, .49])
    s.pad('violas violins2', 12, 12, [.31, .48, .57, .51, .68, .46, .27], lo='Eb3', hi='G4')
    s.line('solo', 12, 'C4:2 Eb4:1 Ab3:2 C4:1 | Bb3:2 G3:1 Eb3:3 | Ab3:2 Db4:1 F4:3 | D4:2 C4:1 G3:2 r:1',
           [.57, .72, .51, .59, .76, .53])
    s.beat('taiko', 10, 6, '8.. 6.. | 8.5 ..6', step=1, dyn=[.65, .72, .67, .83], rate=.89)
    s.swell('drumrise', 16, dyn=.73, seconds=3.5)
    s.swell('swelllong', 16, dyn=.68, seconds=4.6)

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
    s.pad('choir choir choir', 16, 8, [.49, .67, .54, .75, .48, .22], lo='Ab3', hi='D5')
    s.figure('cellos', 16, 8, '0> . 2 0> . 1 | 0> 2 . 1> 2 .', step=1, lo='C2', dyn=[.63, .71, .57, .72, .41])
    s.beat('bassdrum', 16, 8, '9.. 6.. | 8.. ..6', step=1, dyn=[.73, .8, .76, .56])
    s.beat('taiko', 16, 8, '9.. 7.5 | 9.6 ..7', step=1, dyn=[.86, .77, .9, .64], rate=.88)
    s.beat('taikohi', 16, 8, '..6 ..7 | ... 65.', step=1, dyn=[.65, .77, .68])
    s.beat('crash', 16, 5, '8.. ... | ... ... | ... ... | ... ...', step=1, dyn=[.66, .55])
    s.hit('bells', 20, 'C4:6 Eb4:6 Db4:6 D4:6', .58)

    # A single player in the ruins of the first four bars. The choir
    # takes one breath across each empty bar, with no brass underneath.
    s.line('solo', 24, 'G3:1 C4:2 G3:1 C4:2 | D4:2 G3:1 C3:2 r:1 | A3:1 C4:2 F4:2 C4:1 | Ab3:2 F3:1 C3:3',
           [.32, .56, .43, .24, .58, .62, .4, .26])
    s.line('sub', 24, 'C1:24', [.24, .36, .44, .53])
    s.hit('nylon', 24, 'C3:2 G3:1 C4:3 | C3:1 G3:1 D4:1 G3:1 r:2 | C3:1 F3:1 A3:1 C4:2 F3:1 | C3:1 F3:1 Ab3:1 C4:3', .41)
    s.line('choir', 24, 'r:2 G4:4 | r:1 D4:5 | r:2 A4:4 | r:1 Ab4:5', [.15, .4, .22, .52, .32], art='hum')
    s.swell('gongroll', 28, dyn=.43, seconds=4.9)
    s.bass('sub', 28, 16, [.48, .54, .64, .58, .75, .71, .49], lo='C1')
    s.bass('basses', 28, 16, [.31, .45, .59, .49, .64, .62, .38], lo='F1')
    s.line('horn', 28, 'Ab3:3 C4:2 G3:1 | Bb3:3 G3:2 r:1 | Ab3:2 Db4:1 F4:2 Db4:1 | D4:3 G3:2 r:1',
           [.29, .53, .36, .52, .64, .41])
    s.line('solo', 28, 'C3:2 Eb3:1 Ab3:2 G3:1 | Bb3:3 G3:2 Eb3:1 | F3:3 Db3:2 Ab2:1 | G2:3 D3:2 r:1',
           [.41, .6, .49, .66, .53, .31])
    s.figure('nylon', 28, 8, 'b . 2 1 2 . | b 1 2 . 3 2', step=1, lo='G2', art='ring', dyn=[.43, .54, .5, .61])
    s.beat('framedrum', 28, 8, '6....4 ...5.. | ....6. ..5.4.', step=.5, dyn=[.57, .72, .68, .79])
    s.line('violas', 30, 'F3:3 Ab3:3 | G3:6', [.26, .46, .38], art='trem')
    s.swell('drumroll', 32, dyn=.62, seconds=4.3)

    # The lament and the signal agree at last. Both have lost their third.
    s.line('solo', 32, lament, [.59, .73, .64, .48, .76, .58, .39])
    s.line('violins', 32, lament, [.34, .56, .42, .57, .61, .42], up=24)
    s.line('horns', 32, 'G3:1 C4:2 r:1 G3:2 | Bb3:3 F3:2 r:1 | C4:1 Eb4:2 Ab3:2 C4:1 | G3:5 r:1',
           [.53, .71, .56, .75, .62, .48])
    s.pad('choir choir', 32, 4, [.35, .54, .49, .66], lo='F3', hi='G4')
    s.figure('cellos', 32, 12, '0> . 2 3 . 1 | 0> 2 . 1 2 .', step=1, lo='C2', dyn=[.48, .65, .61, .71, .56, .35])
    s.pad('violas violins2', 32, 12, [.39, .59, .52, .67, .56, .41, .23], lo='F3', hi='Bb4')
    s.beat('taiko', 32, 12, '9.. 7.6 | 8.5 ..6', step=1, dyn=[.71, .82, .9, .78, .88, .61], rate=.88)
    s.beat('bassdrum', 32, 12, '9.. ... | 8.. ..6', step=1, dyn=[.64, .75, .84, .72, .6])
    s.beat('taikohi', 34, 10, '..6 ..5 | .5. 6.5', step=1, dyn=[.59, .78, .83, .6])
    s.roll('G2', 35, 5.6, [.28, .54, .68])
    s.swell('swelllong', 36, dyn=.69, seconds=5.7)
    s.beat('crash', 36, 5, '9.. ... | ... ... | ... ... | ... ...', step=1, dyn=[.66, .58])
    s.line('horns', 36, 'Eb4:3 C4:2 G3:1 | F4:3 D4:2 Bb3:1 | C4:1 G3:2 Eb4:2 C4:1 | D4:3 Bb3:2 r:1 | '
           'Ab3:2 C4:1 Eb4:3 | Bb3:2 Eb4:1 G3:2 r:1 | Ab3:2 Db4:1 F4:2 Db4:1 | D4:4 C4:1 r:1',
           [.74, .83, .73, .8, .62, .75, .81, .58, .32])
    s.line('violins', 36, 'C5:1 Eb5:2 G5:3 | F5:3 D5:3 | G5:3 Eb5:2 C5:1 | Bb4:6 | '
           'C5:2 Eb5:1 F5:3 | G5:2 Eb5:1 Bb4:3 | Ab4:1 Db5:2 F5:3 | D5:4 G4:2',
           [.62, .75, .69, .57, .51, .72, .64, .53, .29])
    s.line('choir', 36, 'Ab3+C4+Eb4:6 Bb3+D4+F4:6 | G3+C4+G4:6 Bb3+D4+G4:6 | '
           'Ab3+C4+F4:6 G3+Bb3+Eb4:6 | Ab3+Db4+F4:6 G3+C4+D4:6',
           [.58, .73, .67, .76, .55, .79, .5, .27])
    s.hit('bells', 36, 'Eb4:6 F4:6 C4:6 D4:6 | F4:6 Eb4:6 Db4:6 C4:6', .63)
    s.swell('swellmid', 40, dyn=.63, seconds=3.4)
    s.line('solo', 40, 'C4:3 Ab3:2 F3:1 | G3:3 Bb3:2 G3:1 | F3:1 Ab3:2 Db4:2 Ab3:1 | G3:3 D3:2 r:1',
           [.57, .73, .67, .58, .43])
    s.line('sub', 44, 'C1:24', [.51, .48, .39, .15])
    s.line('basses', 44, 'C2:12 C2:12', [.39, .43, .25, .11])
    s.line('solo', 44, 'G3:1 C4:2 G3:3 | A3:3 F3:3 | Ab3:3 F3:2 C3:1 | Eb3:3 C3:3', [.52, .64, .4, .58, .36, .17])
    s.line('horn', 44, 'G3:1 C4:2 r:3 | A3:3 r:3 | Ab3:3 r:3 | G3:4 r:2', [.38, .49, .36, .44, .26, .15])
    s.hit('guitar', 44, 'C3:1 G3:1 C4:4 | C3:1 F3:1 A3:4 | C3:1 F3:1 Ab3:4 | C3:1 G3:1 Eb4:4', .39)
    s.beat('deepdrum', 44, 3, '8.. ...', step=1, dyn=[.55, .36])
    return s
