"""The music: seven pieces made of one theme and one motif.

**The theme** rises by a step and a fourth (D E A), looks further each time it tries, and comes
home. **The warden's motif** lowers the second and third notes by a semitone (D Eb Ab).
In the last of the warden's pieces, first the A and then the E rise back into place.
`The Way Down` says it once more, quietly.

Everything is written in D minor, and moved by `step` for pieces (or parts of them) in other keys.
"""
from score import Piece

# The theme, in two halves; `RISE` is its second half when it ends high.
CALL = 'D4:1.5 E4:.5 A4:2 | G4:1.5 F4:.5 E4:1 C4:1 | D4:1.5 F4:.5 C5:2 | Bb4:1 A4:1 G4:1 A4:.5 C5:.5'
HOME = 'D5:3 C5:.5 Bb4:.5 | A4:1.5 Bb4:.5 C5:1 F4:1 | G4:1.5 A4:.5 Bb4:1 E4:1 | D4:4'
RISE = 'D5:3 E5:.5 F5:.5 | C5:1.5 Bb4:.5 A4:1 F4:1 | G4:1.5 A4:.5 Bb4:1 C5:1 | D5:4'
HOME_H = 'Bb:4 | F:4 | Gm:3 C:1 | Dm:4'
RISE_H = 'Bb:4 | F:4 | Gm:3 C:1 | Dm:4'
# What lies under `RISE`, for horns, where the tune is too high for them.
UNDER = 'F4:3 G4:.5 A4:.5 | F4:2 C4:2 | D4:1.5 F4:.5 G4:1 E4:1 | F4:4'
# The road: the theme's other side, which falls and gets up again.
ROAD = 'D5:1 C5:.5 Bb4:.5 F4:2 | A4:1 G4:.5 F4:.5 C4:2 | G4:.5 A4:.5 Bb4:1 D5:2 | C5:1.5 Bb4:.5 G4:2'
ROAD2 = 'D5:1 C5:.5 Bb4:.5 F5:2 | E5:.5 D5:.5 C5:1 A4:2 | Bb4:1 D5:1 C5:1 Bb4:1 | A4:4'
ROAD_H = 'Bb:4 | F:4 | Gm:4 | C:4'
# The warden's motif.
WARD = 'D3:1.5 Eb3:.5 Ab3:2 | G3:3 F3:.5 Eb3:.5 | D3:1.5 Eb3:.5 Ab3:1 B3:1 | Bb3:2 A3:2'
WARD_H = 'Dm:2 Bb7/D:2 | Gm/D:3 Eb/D:1 | Dm:2 Ddim7:2 | Gm/D:2 A:2'


def stretch(text, k):
    """The same notes or chords, `k` times as long (without their bar lines)."""
    out = []
    for token in text.split():
        if token == '|':
            continue
        name, _, d = token.partition(':')
        marks = ''.join(c for c in d if c in ">'^_")
        out.append(f"{name}:{float(d.rstrip('>^_' + chr(39))) * k:g}{marks}")
    return ' '.join(out)


def flat(*texts):
    """Rows joined, without bar lines: for a piece whose bars are longer."""
    return ' '.join(t for text in texts for t in text.split() if t != '|')


def set_out():
    s = Piece('Set Out', bpm=92, beats=4, bars=66, loop=False, hall=5.55, tonic='A1', seed=3, level=-16.95, wet=1.6, tail=4.5)
    s.tempo = [(0, .95), (4, .97), (12, 1), (35, 1), (36, .97), (40, .97), (43, .97), (44, 1), (60, 1), (63, .95), (64, .84), (66, .74)]
    # The large drum answers on A, the open fifth under the rising call.
    s.trim.update(solo=-.6, horn=-1.2, horns=-2, choir=.25, basses=-.8, violins=-1.3, nylon=-.8)
    s.trim.update({'@wood': 1.7, '@rattle': 2.3, '@war': .7})
    # The second note of the call hangs as a ninth over D minor. At the
    # change of key the first note comes back as the ninth it once leaned on.
    walk = 'Dmadd9:4 | C:4 | Bb:2 F:2 | Gm9:2 C:2'
    s.chords(0, 'Dsus2 Bbmaj7/D Dsus2 C')
    for bar in (4, 12, 28):
        s.chords(s.chords(bar, walk), HOME_H)
    s.chords(s.chords(20, ROAD_H), 'Bb:4 | C:2 F:2 | Gm:2 Cm:1 Gm:1 | Asus4:2 A:2')
    s.chords(36, 'Bbmaj7 Cadd9 Am7 Dm Bb C D Bsus4:2 B:2')
    _first_light(s)
    _on_the_road(s)
    _the_hill(s)
    s.step = 2
    s.chords(s.chords(44, walk), RISE_H)
    s.chords(s.chords(52, ROAD_H), 'Bb:4 | C:2 F:2 | Gm7:4 | C:4')
    s.chords(60, 'Bb:4 | C:4 | Dm:4 | Csus4:3 C:1 | D:4 | D:4')
    _over_the_ridge(s)
    return s


def _first_light(s):
    # The fifth sounds over an open D. A lone singer, then a thumb on
    # the same two strings. Save the first step of the march for the cello.
    s.line('sub', 0, 'D1:12 C1:3 r:1', [.30, .57, .44, .61, .35])
    s.line('basses', 0, 'D2:8 D2:4 C2:3 r:1', [.18, .33, .24, .42, .20])
    s.line('cellos', 0, 'A2:7 r:1', [.19, .34, .15])
    s.line('choir', 0, 'r:1 D4:1.5 E4:.5 A4:4 r:1 | r:1 A4:2 D5:1 | C5:2 G4:1 r:1',
           [.12, .42, .57, .37, .21, .43, .54, .29, .13], art='solo', shape=.024)
    s.line('violas', 1, 'F3:2 D3:2 | E3:2 D3:2 | C3:2 r:2', [.16, .32, .27, .10])
    s.hit('nylon', 0, 'r:2 D3:.5 A3 E4:1 | D3:.5 F3 A3 D4:1 F4:.5 A3:1', .46)
    s.hit('nylon', 2, 'D3:.5 A3 D4 E4:1 A3:.5 E4:1 | C3:.5 G3 C4 E4:1 C4:.5 G3:1', .55)
    s.beat('wood', 2, 2, '.... 5... .... 6... | .... 6... 5... ....', dyn=.54)

    # The answer at walking pace. At the last note the high bows carry
    # on through the change of chord and the cello lets them go.
    s.hit('nylon', 4, 'D3:.5 A3 E4 F4:1 A3:.5 D4:1 | C3:.5 G3 C4 E4:1 C4:.5 G3:1 | '
          'Bb2:.5 F3 D4 F4 A2 C4 F4:1 | G2:.5 D3 A3 D4 C3 G3 E4:1', .57)
    s.hit('nylon', 8, 'Bb2:.5 F3 Bb3 D4:1 F3:.5 D4:1 | F2:.5 C3 F3 A3:1 C4:.5 F4:1 | '
          'G2:.5 D3 G3 Bb3:1 D4:.5 C4:1 | D3:.5 A3 D4 F4:1 D4:.5 r:1', .51)
    s.line('solo', 4, CALL, [.41, .62, .51, .67, .53], up=-12)
    s.line('solo', 8, HOME, [.63, .48, .61, .27], up=-12)
    s.line('violins2', 5, 'r:2 G4:2 | F4:4 | D4:2 G4:2 | F4:6 C4:2 | D4:3 C4:1 | A4:4',
           [.15, .34, .31, .51, .48, .24, .40])
    s.line('choir', 7, 'r:2 G3:2 | Bb3:3 F3:1 | C4:4 | G3:3 E3:1 | F3:2 r:2',
           [.14, .39, .47, .31, .21], art='hum')
    s.bass('sub', 4, 8, [.58, .62, .50, .67, .53], lo='C1')
    s.bass('basses', 4, 8, [.32, .42, .34, .47, .26], lo='E1')
    s.beat('war', 4, 4, '9... .... .... .... | .... .... 7... ..3.', dyn=[.78, .59, .72], rate=.91)
    s.beat('wood', 5, 6, '.... 6... .... 6... | .... 7... .4.. 6..3', dyn=[.51, .64, .70])
    s.beat('taiko', 8, 4, '9... ..6. .... 5... | 8... .... .... ..4.', dyn=[.63, .72, .55], rate=.91)

    # A second traveller. Lower bows pick up the thumb rhythm. The horn
    # comes from behind them. A single long-held vowel turns into an answer.
    s.line('horn', 12, CALL, [.43, .66, .56, .69], up=-12)
    s.line('horn', 16, HOME, [.68, .58, .63, .33], up=-12)
    s.line('violins', 12, 'A4:4 | G4:3 E4:1 | F4:2 A4:2 | Bb4:2 C5:2 | D5:5 C5:1 A4:2 | G4:3 E4:1 | F4:2 r:2',
           [.31, .58, .52, .67, .71, .58, .49, .21])
    s.line('choir', 12, 'D4:6 C4:2 | D4:2 F4:2 | G4:4', [.22, .46, .39, .59], art='hum')
    s.line('choir', 16, 'D5:3 C5:.5 Bb4:.5 | A4:2 C5:1 F4:1 | G4:1.5 A4:.5 Bb4:1 E4:1 | D4:2 r:2',
           [.45, .65, .56, .71, .58, .35, .14])
    s.hit('guitar', 12, 'D3:.75 A3:.25 D4:.5 F4:1 A3:.5 E4:1 | C3:.75 G3:.25 C4:.5 E4:1 G3:.5 C4:1 | '
          'Bb2:.5 F3 D4:1 A2:.5 F3 C4:1 | G2:.5 D3 G3:1 C3:.5 G3 E4:1', .54)
    s.hit('nylon', 16, 'Bb2:.75 F3:.25 Bb3:.5 D4:1 Bb3:.5 F4:1 | F2:.75 C3:.25 F3:.5 C4:1 A3:.5 F3:1 | '
          'G2:.5 D3 G3 D4:1 G3:.5 C4:1 | D3:.75 A3:.25 D4:.5 F4:1.5 r:1', .60)
    s.bass('sub', 12, 8, [.67, .61, .57, .72, .37], lo='C1')
    s.bass('basses', 12, 8, [.38, .48, .41, .51, .28], lo='E1')
    s.figure('cellos', 12, 7, 'b> . . 2 . 0 1 . | b> . 2 . . . 1 .', dyn=[.32, .49, .43, .55], lo='E2', gate=.93)
    s.beat('flam', 12, 1, '9... .... .... ....', dyn=.86)
    s.beat('war', 12, 4, '.... .... 7... .... | 8... ..4. .... ..4. | 9... .... 8... .... | 8... ..6. .... 7...', dyn=[.73, .82])
    s.beat('wood', 12, 7, '.... 8... .5.. ...4 | .... 7..4 .4.. 7..3', dyn=[.54, .74, .72])
    s.beat('rattle', 14, 5, '..4. 6.4. ..4. 7.34', dyn=[.62, .79, .67])
    s.beat('war', 16, 3, '9... ..6. .... 7... | 8... .... 6... ..4.', dyn=[.82, .73, .87])
    s.swell('swellshort', 20, dyn=.37, seconds=2.6)


def _on_the_road(s):
    # The first voice falls and climbs again. The choir takes just the
    # last part of each line, in a lower octave across the valley.
    s.line('violins', 20, ROAD, [.42, .61, .51, .65, .54])
    s.line('violins', 24, ROAD2, [.59, .68, .56, .72, .39])
    s.line('solo', 20, 'r:2 F3:1 Bb3:1 | C4:2 A3:1 F3:1 | D3:1 G3:1 Bb3:2 | G3:3 r:1',
           [.32, .54, .44, .59, .34])
    s.line('horns', 24, 'F3:1 Bb3:1 D4:2 | G3:2 A3:1 C4:1 | D4:2 C4:1 D4:1 | E4:2 C#4:1 r:1',
           [.38, .55, .43, .67, .30])
    s.line('choir', 20, 'r:2 F3:2 | r:2 C4:2 | r:2 D4:2 | C4:2 G3:2',
           [.19, .45, .34, .56, .43], art='hum')
    s.line('choir', 24, 'D4:1 C4:.5 Bb3:.5 F4:2 | E4:.5 D4:.5 C4:1 A3:2 | Bb3:1 D4:1 C4:1 Bb3:1 | A3:2 r:2',
           [.38, .62, .57, .68, .35])
    s.line('choir', 26, 'G4:4 | A4:2.5 r:1.5', [.21, .63, .55, .19], art='solo')
    s.bass('cellos', 20, 7, [.38, .51, .43, .56], lo='E2')
    s.bass('basses', 20, 7, [.39, .48, .43, .56], lo='E1')
    s.bass('sub', 20, 7, [.60, .73, .64, .76], lo='C1')
    s.line('sub', 27, 'A1:2.5 r:1.5', [.68, .58, .31])
    s.figure('violas', 20, 7, '0> . 2 3 . 2 0 . | 0 . 2 3 2 . 1 .', dyn=[.32, .43, .36, .53], lo='C3')
    s.figure('guitar', 20, 6, 'b 1 2 4 . 2 3 . | b 2 3 . b 1 3 .', dyn=[.53, .61, .55], lo='F2', art='ring')
    s.hit('guitar', 26, 'G2:.5 D3 G3 Bb3 Eb3 G3 Bb3 D4 | A2:.5 E3 A3 D4 C#4:.5 r:1.5', .52)
    s.beat('wood', 20, 7, '.... 7... .5.. 8..5 | .... 7..3 ..5. ..4.', dyn=[.68, .85])
    s.beat('rattle', 20, 7, '5.4. 6..5 4.5. 7... | ..4. 7.34 5.4. 6.5.', dyn=[.74, .82, .71, .88])
    s.beat('war', 20, 7, '9... ..6. .... 7... | 8... .... ..5. ..4.', dyn=[.84, .77, .89, .83], rate=.91)
    s.roll('A2', 27, 2.5, [.21, .61])
    s.swell('swellmid', 28, dyn=.53, seconds=1.14)

    # The march comes into view. The quartet takes the actual call.
    # Now the high voices sing the long line the horn used to play.
    s.line('horns', 28, CALL, [.63, .74, .65, .76, .67])
    s.line('horns', 32, HOME, [.77, .69, .73, .44])
    march = ('A4:2 D5:2 | G5:2 E5:2 | D5:2 F5:2 | D5:2 C5:2 | '
             'F5:3 D5:1 | C5:2 F5:2 | D5:3 C5:1 | A4:3 r:1')
    s.line('violins', 28, march, [.37, .56, .50, .68, .55, .26])
    s.line('choir', 28, march, [.38, .60, .54, .66, .67, .57, .24], shape=.029)
    s.line('choir', 28, march, [.55, .68, .63, .73, .67, .37], up=-12, shape=.029)
    s.line('choir', 28, 'D3:6 G3:2 | F3:4 | G3:3 r:1', [.32, .57, .49, .41], art='hum')
    s.hit('nylon', 30, 'Bb2:.5 F3 D4 F4 A2 C4 F4:1 | G2:.5 D3 A3 D4 C3 G3 E4:1', .67)
    s.hit('nylon', 32, 'Bb2:.5 F3 Bb3 D4:1 F3:.5 D4:1 | F2:.5 C3 F3 A3:1 C4:.5 F4:1', .65)
    s.figure('violas', 28, 7, '0> 2 3 . 0 2 3 . | 0> . 2 3 0 . 2 3', dyn=[.39, .50, .44, .54, .33], lo='C3')
    s.bass('cellos', 28, 8, [.43, .54, .47, .57, .30], lo='E2')
    s.bass('basses', 28, 8, [.47, .56, .51, .59, .34], lo='E1')
    s.bass('sub', 28, 8, [.69, .78, .72, .76, .48], lo='C1')
    s.beat('flam', 28, 1, '9... .... .... ....', dyn=.91)
    s.beat('war', 28, 2, '.... .... 8... .... | 8... ..5. 7... ....', dyn=[.86, .77])
    s.beat('war', 30, 6, '9... .... 8... ..5. | 8... ..6. .... 7..4 | 9... .... 7... .... | '
           '8... .... ..6. .... | 9... ..5. .... 6... | 9... .... .... ....', dyn=[.86, .92, .79, .88, .71])
    s.beat('wood', 28, 7, '.... 8..3 .... 7..4 | ..3. 8... .5.. 7...', dyn=[.78, .87, .70])
    s.beat('rattle', 28, 7, '6.4. 7.5. 6.45 8.5. | 6.4. 8.35 6.4. 7.4.', dyn=[.76, .87, .82, .63])
    s.hit('timpani', 28, 'D3:3 A2:1 | C3:4 | Bb2:2 F2:2 | G2:2 C3:2 | Bb2:4 | F2:4 | G2:3 C3:1 | D3:4', .46)


def _the_hill(s):
    # Take away the beat. The two open strings return. The same three
    # notes now start higher each time, until D major opens onto E minor.
    s.hit('nylon', 36, 'Bb2:.75 F3:.25 D4:.5 A4:1.5 D4:1 | C3:.5 G3 D4 E4:1 C4:.5 G3:1 | '
          'A2:.75 E3:.25 C4:.5 G4:1 E4:.5 C4:1 | D3:.5 A3 D4 F4:1.5 r:1', .50)
    s.line('solo', 36, 'r:1 F3:1 A3:.5 D4:1.5 | C4:2 G3:1 E3:1 | '
           'A3:1.5 G3:.5 E3:1 C3:1 | D3:2 A3:1 r:1', [.32, .57, .43, .53, .27])
    s.line('choir', 37, 'E4:4 | C4:4 D4:3 r:1', [.21, .41, .28, .42, .23], art='solo')
    s.bass('basses', 36, 4, [.25, .32, .25, .37], lo='E1')
    s.bass('sub', 36, 4, [.41, .55, .43, .59], lo='C1')
    s.line('horns', 40, 'Bb3:1.5 C4:.5 F4:2 | C4:1.5 D4:.5 G4:2 | D4:1.5 E4:.5 A4:2 | B3:1.5 C#4:.5 F#4:1 r:1',
           [.37, .54, .49, .66, .72, .38])
    s.line('choir', 40, 'r:2 D4:2 | E4:1 G4:3 | A4:2 F#4:2 | E4:2 D#4:1 r:1', [.25, .53, .69, .76, .43])
    s.line('violins', 40, 'D5:2 F5:2 | E5:2 G5:2 | F#5:2 A5:2 | E5:2 D#5:1 r:1', [.21, .46, .65, .33])
    s.line('violas', 40, 'F3:4 G3:4 D4:4 F#3:3 r:1', [.17, .31, .46, .30], art='trem')
    s.bass('basses', 40, 3, [.34, .46, .55], lo='E1')
    s.bass('sub', 40, 3, [.52, .59, .65], lo='C1')
    s.line('sub', 43, 'B1:3 r:1', [.68, .59, .37])
    s.hit('nylon', 40, 'Bb2:.5 F3 Bb3 D4:1 Bb3:.5 F4:1 | C3:.5 G3 C4 E4:1 G3:.5 G4:1 | '
          'D3:.5 A3 D4 F#4:1 A3:.5 D4:1 | B2:.5 F#3 B3 E4 D#4:.5 F#4:.5 r:1', .56)
    s.roll('D3', 42, 4, [.16, .41])
    s.roll('B2', 43, 3, [.37, .67])
    s.beat('war', 40, 3, '8... .... ..4. .... | 7... ..4. .... 5..3', dyn=[.56, .65, .78], rate=.91)
    s.swell('drumrise', 43, at=3, dyn=.62, seconds=2)
    s.swell('swelllong', 44, dyn=.48, seconds=4.2)


def _over_the_ridge(s):
    # Full light. This time the singer is the one who calls. A second
    # voice joins below on the third note, then leads on the way up.
    s.line('choir', 44, CALL, [.69, .79, .70, .83, .74, .81], shape=.028)
    s.line('choir', 44, 'r:2 A3:2 | G3:1.5 F3:.5 E3:1 C3:1 | D3:1.5 F3:.5 C4:2 | Bb3:1 A3:1 G3:1 A3:.5 C4:.5',
           [.44, .63, .54, .73, .62], shape=.033)
    s.line('choir', 44, 'r:2 D5:1 E5:1 | G5:2 E5:1 r:1 | F5:3 C5:1 | D5:2 C5:2', [.39, .62, .58, .67, .61])
    s.line('horns', 44, 'D4:2 A4:2 | G4:2 E4:2 | F4:3 C4:1 | G4:2 E4:2', [.56, .74, .62, .77, .65])
    s.line('violins', 44, 'A4:2 D5:2 | C5:2 G5:2 | F5:2 C5:2 | G4:2 E5:2', [.43, .63, .52, .69])
    s.line('horns', 48, UNDER, [.69, .77, .67, .76])
    s.line('violins', 48, RISE, [.64, .77, .68, .76])
    s.line('choir', 48, RISE, [.73, .63, .79, .71, .62], shape=.025)
    s.line('choir', 48, RISE, [.65, .76, .66, .81, .62], up=-12, shape=.025)
    s.line('choir', 49, 'r:2 A4:1 F4:1 | G4:1.5 A4:.5 Bb4:1 C5:1 | D5:3 r:1',
           [.31, .59, .53, .64, .34], art='solo')
    s.figure('violas', 44, 8, '0> . 2 3 0> 2 3 . | 0 2 3 . 0 . 2 3', dyn=[.43, .55, .48, .58], lo='C3')
    s.bass('cellos', 44, 8, [.48, .57, .50, .61], lo='E2')
    s.bass('basses', 44, 8, [.50, .59, .54, .62], lo='E1')
    s.bass('sub', 44, 8, [.74, .83, .75, .81, .67], lo='C1')
    s.beat('flam', 44, 1, '9... .... .... ....', dyn=.99, rate=.92)
    s.beat('war', 44, 4, '.... ..6. .... 8... | 9... .... 7... ..5. | 9... ..6. .... 8..4 | 9... ..5. 7... ..6.',
           dyn=[.92, .84, .94], rate=.97)
    s.beat('war', 48, 4, '9... .... 8... ..5. | 9... ..5. 7... ..4. | 9... ..6. .... 8..5 | 9... .... .... ....',
           dyn=[.96, .81, .97, .83])
    s.beat('wood', 44, 7, '.... 8..4 .5.. ..5. | .... 8... ..4. 8.4.', dyn=[.71, .84, .92, .82])
    s.beat('rattle', 44, 7, '6.4. 8.54 6.5. 8.4. | 6.45 7.5. 6.44 8.5.', dyn=[.78, .88, .81, .94])
    s.hit('timpani', 44, 'D3:2 A2:2 | C3:3 G2:1 | Bb2:2 F2:2 | G2:2 C3:2 | Bb2:4 | F2:4 | G2:3 C3:1 | D3:4', .51)
    s.swell('swellshort', 48, dyn=.48, seconds=2.4)

    # The step of the march goes on in the guitar alone. The first
    # singer is suddenly quite close, until the players overtake her.
    high = 'D5:1 C5:.5 Bb4:.5 F5:2 | E5:.5 D5:.5 C5:1 A4:2 | Bb4:1 D5:1 G5:1 F5:1 | E5:4'
    s.line('choir', 52, ROAD, [.53, .68, .48, .62, .54], art='solo')
    s.line('solo', 52, ROAD, [.35, .50, .42, .59], up=-12)
    s.line('horns', 54, 'r:2 D4:2 | C4:1 G3:1 E4:2 | F4:2 D4:2 | G4:2 F4:2 | '
           'G4:2 Bb4:2 | C5:2 G4:2', [.29, .56, .54, .67, .74])
    s.line('violins', 54, 'G4:3 D5:1 | C5:2 Bb4:1 G4:1', [.22, .52, .61])
    s.line('violins', 56, high, [.62, .71, .68, .75])
    s.line('choir', 56, high, [.63, .68, .74, .71, .79])
    s.line('choir', 56, high, [.61, .71, .79, .66, .84], up=-12)
    s.hit('guitar', 52, 'Bb2:.5 F3 D4 F4:1 D4:.5 F3:1 | F2:.5 C3 F3 C4:1 A3:.5 F3:1 | '
          'G2:.5 D3 G3 D4:1 G3:.5 Bb3:1 | C3:.5 G3 C4 E4:1 G3:.5 C4:1', .57)
    s.figure('violas', 54, 6, '0> . 2 3 0> 2 3 . | 0 2 3 . 0 . 2 3', dyn=[.31, .47, .55], lo='C3')
    s.bass('cellos', 54, 6, [.36, .51, .57, .61], lo='E2')
    s.bass('basses', 52, 8, [.27, .42, .51, .64], lo='E1')
    s.bass('sub', 52, 8, [.47, .58, .64, .76, .79], lo='C1')
    s.beat('taiko', 54, 2, '9... ..6. .... 7... | 8... .... 6... ..5.', dyn=[.61, .78], rate=.97)
    s.beat('rattle', 54, 6, '..4. 6.5. ..5. 7.34', dyn=[.56, .68, .83, .94])
    s.beat('war', 56, 4, '9... ..6. .... 8..5 | 9... ..5. 7... ..5.', dyn=[.82, .88, .91], rate=.97)
    s.beat('wood', 56, 4, '.... 7..4 .5.. ..5. | .... 8... .5.. 8.3.', dyn=[.75, .89])
    s.roll('C3', 59, 4, [.21, .62])
    s.swell('swellmid', 60, dyn=.51, seconds=3.8)

    # Three calls, each one a little higher. Leave the raised third
    # of the final chord to the horn, guitar and a single high string.
    calls = 'F4:1.5 G4:.5 D5:2 | G4:1.5 A4:.5 E5:2 | D5:1.5 E5:.5 A5:2 | G5:2 F5:1 E5:1'
    s.line('violins', 60, calls + ' | D5:4 | F#5:3 r:1', [.61, .76, .79, .56, .29, .13])
    s.line('horns', 60, 'F4:1.5 G4:.5 D4:2 | G4:1.5 A4:.5 E4:2 | D4:1.5 E4:.5 A4:2 | '
           'G4:2 F4:1 E4:1 | F#4:3 r:1', [.64, .77, .81, .56, .20])
    s.line('choir', 60, calls + ' | D5:3 r:1', [.72, .79, .85, .92, .76, .51, .22], up=-12)
    s.line('choir', 60, 'D5:4 | E5:4 | D5:2 F5:2 | G5:2 F5:1 E5:1 | D5:3 r:1',
           [.69, .72, .68, .75, .62, .43, .12])
    s.line('choir', 60, 'Bb3:4 | C4:4 | A3:4 | G3:3 r:1', [.44, .64, .68, .37], art='hum')
    s.bass('cellos', 60, 5, [.52, .64, .50, .22], lo='E2')
    s.bass('basses', 60, 6, [.56, .66, .54, .32, .11], lo='E1')
    s.bass('sub', 60, 6, [.76, .84, .68, .45, .15], lo='C1')
    s.beat('war', 60, 3, '9... ..6. 8... .... | 9... .... 8... ..56 | 9... .... .... ....', dyn=[.93, .87, .98], rate=.97)
    s.beat('wood', 60, 2, '.... 8... .... 7..4', dyn=.91)
    s.hit('guitar', 60, 'Bb2:.5 F3 D4 F4:1 D4:.5 F3:1 | C3:.5 G3 C4 E4:1 G3:.5 C4:1', .71)
    s.beat('rattle', 60, 2, '6.45 8.4. 7.5. 8.4.', dyn=[.89, .95])
    s.roll('C3', 63, 4, [.30, .58])
    s.beat('taiko', 64, 1, '9... .... .... ....', dyn=.75, rate=.87)
    s.hit('nylon', 64, 'D3:.5 A3 D4 F#4:1 A3:.5 D4:1 | D3:.5 A3 F#4:1 D4:2', .48)
    s.line('solo', 64, 'r:2 D3:1.5 E3:.5 | A3:4', [.33, .52, .43, .19])


def steel():
    s = Piece('Steel on the Hill', bpm=140, beats=4, bars=56, over=2, hall=4.9,
              seed=11, level=-16.9, wet=.35, tonic='E1', boom=1.06)
    s.step = 2
    s.trim.update(horns=-1.8, cellos=-1.6, basses=-1.2)
    s.chords(0, 'Dm Dm Dmadd9 C | Dm Dm Bb C')
    s.chords(8, 'Dm C Bb:2 F:2 Gmadd9:2 C:2 | Bb:4 C:4 Gmadd9:3 A:1 Dm:4')
    s.chords(16, 'Bb C Dm Dm/C | Bb C Gm A')
    s.chords(24, 'Dm Eb/D Dmadd9 Eb/D | Bb C Asus4 A')
    s.chords(32, 'Dmadd9 Dm | C:3 Csus4:1 C:4 | Bb:4 F:4 | Gm:2 F/A:2 C6:4')
    s.chords(40, 'Bb:6 C/Bb:1 F/Bb:1 | F:3 Fsus4:1 F:4 | Gm:3 F/G:1 Gm:2 C:2 | Dm:8')
    s.chords(48, 'Dm Dm Dm Bb7/D | Bb C Gm A')

    # Written in D, sounding in E. The six courses ring together.
    # Two bars of running feet against one stride of the giant drum.
    open_hand = ("D2:.5>' A2:.5' D3:.5 F3:.5 A3:1 D4:.5 A3:.5 | "
                 "D2:.5' A2:.5 D3:.5 A3:1 D4:.5 A3:.5' F3:.5'")
    climb = ("Bb2:.5>' F3 Bb3 D4:1 F3:.5 Bb3:.5 D4:.5 | "
             "C3:.5>' G3 C4 E4:1 C4:.5' G3:.5 E4:.5'")
    bow = 'b> . . b . 2 3 . | b> . 0 2 . . b 2'
    run = 'b> . . b . . 2 . b . 0 0 2 . . . | b> . 0 0 . . 2 . b . . b 2 . 0 .'
    s.line('sub', 0, 'D1:12 C1:4 | D1:8 Bb0:4 C1:3 r:1', [.58, .67, .54, .66, .49])
    s.line('basses', 0, 'D2:7 r:1 | D2:4 C2:4 | D2:6 r:2 | Bb1:4 C2:3 r:1', [.51, .39, .55, .44, .52])
    s.figure('cellos', 0, 4, bow, lo='C2', dyn=[.59, .45, .50, .56], gate=.85)
    s.line('cellos', 4, 'D2:1.5^ A2:.5 D3:2 | A2:2 F2:1 D2:1', [.46, .52, .41, .26])
    s.hit('guitar', 0, open_hand, .69)
    s.hit('guitar', 4, open_hand, .59)
    s.hit('guitar', 6, climb, .66)
    s.line('solo', 2, 'D3:1.5 E3:.5 A3:2 | G3:1 F3:.5 E3:.5 C3:2 | D3:2 A2:1 D3:1 | F3:2 D3:1 r:1',
           [.45, .65, .54, .62, .27])
    s.line('choir', 3, 'G3:4 A3:6 F3:2 | Bb3:4 C4:2 r:2', [.19, .49, .41, .52, .25], art='hum')
    s.line('violins', 2, 'r:2 A4:2 | G4:3 r:1 | A4:6 r:2', [.15, .30, .19, .35, .18])
    s.line('horns', 6, 'r:1 D4:2 F4:1 | E4:1.5 C4:.5 G3:1 r:1', [.34, .59, .56, .19])
    s.beat('war', 0, 4, '9... .... .... 5... | .... .... 7... ....', dyn=[.91, .69, .76])
    s.beat('wood', 0, 6, '.... ..7. .... .... | 8... ..6. .... ..5.', dyn=[.72, .60, .78])
    s.beat('anvil', 0, 1, '6... .... .... ....', dyn=.65, rate=.86)
    s.beat('war', 4, 4, '9... .... .... .... | 8... .... 6... .... | 9... .... .... 7... | ..6. .... .... ....',
           dyn=[.82, .76, .87])
    s.beat('rattle', 4, 3, '..4. 6... ..5. 7..3', dyn=[.62, .81])

    # Break the first call on its opening note. The singers join the
    # second leap an octave below, then take the answer above the brass.
    first = ('D4:.5> r:.5 D4:.5 E4:.5 A4:2 | G4:1 F4:.5 E4:.5 C4:2 | '
             'D4:.5> r:.5 D4:.5 F4:.5 C5:2 | Bb4:1 A4:1 G4:1 E4:1')
    second = ('D5:2 C5:.5 Bb4:.5 F4:1 | C5:2 Bb4:.5 A4:.5 G4:1 | '
              'Bb4:1 A4:1 G4:1 E4:1 | D4:2 r:2')
    s.line('horns', 8, first, [.63, .76, .59, .74, .55])
    s.line('violins', 8, 'r:2 A4:2 | G4:3 E4:1 | F4:4 | D4:2 C4:2', [.18, .46, .38, .55, .33])
    s.line('choir', 10, 'r:2 C4:2 | D4:2 G4:2', [.28, .53, .66])
    s.line('choir', 12, second, [.69, .81, .68, .76, .30], shape=.03)
    s.line('violins', 12, second, [.47, .56, .50, .53, .22])
    s.line('horn', 12, 'F3:2 Bb3:2 | E3:2 G3:2 | D4:3 C#4:1 | A3:2 r:2', [.29, .46, .49, .18])
    s.figure('cellos', 8, 4, run, step=.25, lo='C2', dyn=[.50, .59, .53, .62])
    s.figure('cellos', 12, 3, bow, lo='C2', dyn=[.57, .63, .51])
    s.bass('basses', 8, 7, [.48, .54, .50, .59, .44], lo='F1')
    s.bass('sub', 8, 7, [.59, .65, .55, .69, .56], lo='C1')
    s.line('sub', 15, 'D1:2 r:2', [.54, .26])
    s.beat('flam', 8, 1, '9... .... .... ....', dyn=.91)
    s.beat('war', 8, 4, '.... .... .... 7... | .... .... 7... .... | 9... .... .... 7... | .... .... 8... ....',
           dyn=[.79, .91])
    s.beat('wood', 8, 6, '.... ..7. .... .... | 8... ..6. .... ..6.', dyn=[.73, .89, .79])
    s.beat('war', 12, 4, '9... .... .... .... | 8... .... .... .... | 9... .... .... 7... | 8... .... .... ....',
           dyn=[.90, .84, .87, .62])
    s.beat('rattle', 8, 7, '7... 5.3. 8... 5.4. | 7... 5.4. 8.3. 5...', dyn=[.71, .84, .76])
    s.hit('timpani', 14, 'r:2 G2:1 A2:1', .61)

    # A falling answer, first at arm's length and then from across
    # the hill. The march carries on at the edge of hearing.
    s.line('solo', 16, 'D4:2.5 C4:.5 Bb3:1 | G3:2 E3:1 C3:1 | D3:1.5 A3:.5 F3:2 | A3:2 C4:1 r:1',
           [.52, .62, .45, .63, .56, .29])
    s.hit('guitar', 16, climb, .59)
    s.line('choir', 18, 'A3:4 F4:3 r:1', [.25, .51, .23], art='hum')
    s.line('violins', 20, 'D5:2.5 C5:.5 Bb4:1 | G4:2 E4:1 G4:1 | D5:2 Bb4:2 | C#5:3 r:1',
           [.43, .62, .54, .68, .27])
    s.line('horns', 20, 'F4:3 D4:1 | E4:2 C4:2 | G3:2 D4:2 | E4:3 r:1', [.33, .59, .48, .65, .22])
    s.figure('cellos', 18, 4, bow, lo='C2', dyn=[.32, .48, .60])
    s.line('cellos', 22, 'G2:1.5^ D3:.5 Bb2:2 | A2:2^ E3:1 r:1', [.54, .68, .30])
    s.bass('basses', 18, 6, [.36, .43, .56, .35], lo='F1')
    s.bass('sub', 16, 8, [.42, .53, .56, .63, .39], lo='C1')
    s.beat('frametap', 16, 4, '.... ..6. .... 5... | 7... .... ..4. ..5.', dyn=[.50, .69])
    s.beat('wood', 18, 5, '7... .... 6... ..4. | .... 6... .... ..4.', dyn=[.52, .68, .82])
    s.beat('war', 20, 4, '9... .... .... 6... | .... .... 7... .... | 9... .... .... .... | 8... .... .... ....',
           dyn=[.85, .77, .88, .68])

    # Eyes on one another. The cello leans up a semitone from the
    # open string. One singer leads a semitone back into the call.
    s.line('sub', 24, 'D1:16', [.40, .47, .38, .51])
    s.line('solo', 24, 'r:.5 D3:1.5 A3:2 | Bb3:1.5 G3:.5 Eb3:1 D3:1 | '
           'F3:1.5 E3:.5 D3:1 A2:1 | Bb2:.5 Eb3:1.5 G3:2', [.36, .59, .55, .40, .49, .42, .53])
    s.hit('nylon', 24, "D2:1' A2:.5' D3 F3:1 A3:1' | D2:1' Bb2:.5 Eb3' G3:1 Bb3:1'", .52)
    s.hit('nylon', 26, "D2:.5' A2' D3 E3' F3:1 A3:1 | D2:.5' Bb2 Eb3' G3 Bb3:1 G3:1", .55)
    s.line('choir', 27, 'r:2 G4:2 | F4:2 D4:1 Bb3:1 | C4:1.5 E4:.5 G4:2', [.17, .48, .36, .55, .44], art='solo')
    s.line('choir', 30, 'A4:1 E4:1 D4:2 | C#4:2 r:2', [.42, .58, .66, .29])
    s.line('choir', 28, 'Bb2:4 C3:4 | A2:6 r:2', [.23, .41, .57, .26])
    s.bass('sub', 28, 3, [.48, .56, .60], lo='C1')
    s.figure('cellos', 28, 3, bow, lo='C2', dyn=[.31, .49, .57])
    s.beat('wood', 27, 4, '.... ..5. .... 4... | 6... .... ..5. ....', dyn=[.38, .68, .81])
    s.roll('A2', 30, 6, [.19, .41, .64])
    s.swell('swellmid', 32, dyn=.47, seconds=1.3)

    # The theme at half pace. Only the second phrase of the call has
    # voices above it. Then two octaves of singers give the entire rise.
    s.line('horns', 32, stretch(CALL, 2), [.61, .78, .68, .75, .61], shape=.04)
    s.line('violins', 32, 'r:2 D5:2 | F5:3 D5:1 | C5:4 G4:2 C5:2 | D5:4 | A4:2 F5:2 | D5:2 C5:4 G4:2',
           [.19, .49, .38, .55, .43, .62, .47])
    s.line('choir', 36, 'D4:3 F4:1 | A4:4 | G4:2 F4:2 | E4:2 G4:1 C5:1', [.31, .56, .64, .55, .70])
    s.line('horns', 40, stretch(UNDER, 2), [.63, .72, .57, .76, .56], shape=.04)
    rise = stretch(RISE, 2)
    s.line('choir', 40, rise, [.71, .84, .71, .80, .74, .88, .81, .51], shape=.027)
    s.line('choir', 40, rise, [.60, .74, .69, .71, .81, .70, .43], up=-12, shape=.03)
    s.line('violins', 40, rise, [.54, .68, .59, .65, .73, .42], shape=.04)
    s.line('choir', 44, 'D5:3 F5:1 | G5:2 E5:2 | F5:4 D5:2 r:2', [.36, .57, .63, .56, .21], art='solo')
    s.line('violins2', 43, 'F4:4 | D4:3 F4:1 | G4:2 E4:2 | A4:6 F4:2', [.22, .49, .53, .61, .32])
    s.line('trombones', 45, 'G2:2 C3:2 | D3:4^ A2:2 r:2', [.36, .52, .61, .24])
    s.figure('cellos', 32, 8, bow, lo='C2', dyn=[.58, .64, .57, .67])
    s.figure('cellos', 40, 6, run, step=.25, lo='C2', dyn=[.56, .60, .53, .64])
    s.line('cellos', 46, 'D2:1.5^ A2:.5 D3:2 | A2:1.5 F2:.5 D2:1 r:1', [.61, .72, .55, .37])
    s.bass('sub', 32, 16, [.60, .67, .59, .69, .63, .72, .49], lo='C1')
    s.bass('basses', 32, 16, [.50, .57, .49, .58, .54, .62, .37], lo='F1')
    s.beat('flam', 32, 1, '9... .... .... ....', dyn=.94)
    s.beat('war', 32, 2, '.... .... .... .... | 8... .... .... ....', dyn=.82)
    s.beat('war', 34, 6, '9... .... .... 7... | .... .... 8... ....', dyn=[.86, .80, .90])
    s.beat('wood', 32, 8, '.... .... 8... .... | .... 6... .... ..5.', dyn=[.82, .73, .89])
    s.beat('rattle', 34, 6, '6... 4.3. 8... 5.4.', dyn=[.69, .84])
    s.beat('anvil', 35, 5, '.... .... 6... .... | .... .... .... ....', dyn=[.51, .65], rate=.86)
    s.beat('flam', 40, 1, '9... .... .... ....', dyn=.97)
    s.beat('war', 40, 2, '.... .... .... .... | 9... .... .... ....', dyn=.90)
    s.beat('war', 42, 6, '9... .... .... .... | 9... .... .... ..5.', dyn=[.87, .93, .96, .73])
    s.beat('wood', 40, 7, '.... .... 8... ..4. | .... ..4. 8... ..5.', dyn=[.90, .83, .97])
    s.beat('rattle', 40, 7, '7.4. 6... 8.5. 6.4. | 7... 6.3. 8... 5..4', dyn=[.84, .92, .85])
    s.swell('swellshort', 46, dyn=.52, seconds=1.8)

    # The hands are bare again. Leave a hole after the low chromatic
    # pickup so the very first steel stroke can come round cleanly.
    riff = 'D2:.5> D2:.5 r:.5 F2:.5 r:.5 D2:.5 Ab2:.5 G2:.5 | D2:.5> D2:.5 r:.5 F2:.5 r:.5 D2:.5 C2:.5 C#2:.5'
    s.line('cellos', 48, 'D2:5 r:3', [.46, .34, .19])
    s.line('cellos', 50, riff, [.42, .53, .48, .55], up=12, art='short')
    for bar in (48, 50):
        s.hit('guitar', bar, "D2:.5>' D2' r F2' r D2' Ab2' G2' | D2:.5>' D2' r F2' r D2' C3' C#3'", .77)
    s.line('sub', 48, 'D1:16', [.54, .57, .49, .61])
    s.beat('wood', 48, 4, '8.5. ..7. .... 8... | 9... ..6. ..5. ....', dyn=[.69, .58, .81])
    s.beat('war', 50, 2, '8... .... .... .... | 8... .... .... ....', dyn=[.68, .81])
    s.beat('anvil', 48, 4, '.... .... 8... .... | .... .... 7... ..5.', dyn=[.63, .76], rate=.86)
    s.line('horns', 52, 'D4:1.5 F4:.5 Bb3:2 | E4:1.5 G4:.5 C4:2 | Bb3:1 D4:1 G4:2 | E4:2 C#4:1 r:1',
           [.50, .68, .57, .74, .49])
    s.line('violins', 53, 'r:2 G4:1 C5:1 | D5:1 Bb4:.5 G4:.5 D4:2 | E4:1 A4:1 C#5:1 r:1',
           [.18, .51, .59, .57, .32])
    s.figure('cellos', 52, 3, bow, lo='C2', dyn=[.51, .64])
    s.bass('sub', 52, 4, [.56, .65, .51], lo='C1')
    s.hit('guitar', 52, climb, .68)
    s.beat('war', 52, 4, '9... .... .... 7... | .... .... 8... ....', dyn=[.88, .76, .91])
    s.roll('A2', 55, 3, [.27, .68])
    return s


def keepers():
    s = Piece('Keepers of the Seals', bpm=76, beats=4, bars=28, over=2, hall=5.7,
              seed=21, level=-16.9, wet=.8, tonic='C1', boom=1.55)
    s.step = -2
    s.trim.update(trombones=-2.3, horns=-1.7, basses=-1.2, cellos=-1.5)
    for bar in (0, 4, 20, 24):
        s.chords(bar, WARD_H)
    s.chords(8, 'Dm:4 | Eb/D:4 | Bb7/D:4 | Gm/D:2 A:2 | Dm:4 | Bb:4 | Gm:4 | A:4')
    s.chords(16, 'Dm:4 | Dm:2 Bb7/D:2 | Eb:4 | A:4')

    # Three steps in a circle. Two long steps and a short one.
    # The cello turns that rhythm into a lament, taking the
    # warden's intervals one at a time.
    stone = 'D3:1.5 Eb3:.5 Ab3:1 F3:.5 D3:.5 | G3:2 Bb3:1 G3:.5 Eb3:.5'
    stride = '9... .... .... 7... | 8... .... .... ....'
    off = '.... ..8. .... .... | .... 6... ..7. ..4.'
    s.line('sub', 0, 'D1:8 | D1:6 A1:2', [.61, .53, .44, .59, .48])
    s.line('trombones', 0, 'D3:1^ r:1 D3:1 Ab2:1 | G2:2 r:2', [.62, .47, .27])
    s.line('basses', 0, 'D2:1^ r:1 D2:2 | D2:2.5 r:1.5 | D2:1 r:1 D2:2 | D2:2 A1:2',
           [.52, .42, .37, .54])
    s.line('solo', 0, stone, [.41, .64, .53, .62, .39])
    s.line('solo', 2, 'D3:1.5 A3:.5 B3:1 Ab3:1 | G3:1 D4:1 C#4:1 A3:.5 r:.5', [.41, .63, .56, .60, .29])
    s.hit('nylon', 1, 'r:1 G3:.5 Bb3 D4:1 G3:.5 Eb4:.5 | D3:.5 A3 F4:1 Ab3:.5 D4 B3:1', .56)
    s.line('violas', 1, 'r:2 Bb3:1 G3:1 | F3:4 | G3:2 E3:1 r:1', [.15, .28, .35, .17], art='trem')
    s.line('choir', 2, 'F4:4 | D4:2 C#4:1.5 r:.5', [.24, .55, .38], art='hum')
    s.beat('war', 0, 2, stride, dyn=[.90, .78, .71])
    s.beat('wood', 0, 4, off, dyn=[.74, .66, .84])
    s.beat('gong', 0, 1, '8... .... .... ....', dyn=.54, rate=.85)
    s.hit('bells', 2, 'D5:4', .51)

    # Stone stands. The low singers and brass straighten the lament
    # back into the warden's exact intervals over a single deep C.
    s.line('sub', 4, 'D1:8 | D1:6 A1:1 r:1', [.56, .62, .54, .68, .30])
    s.line('trombones', 4, WARD, [.54, .63, .51, .71, .48])
    s.line('choir', 4, WARD, [.46, .61, .50, .68, .38], shape=.03)
    s.figure('cellos', 4, 3, 'b> . 2 . 0 . 2 . | b> . . 2 b . 2 .', lo='C2', dyn=[.44, .54, .43, .56])
    s.line('horns', 5, 'r:2 D4:1 G4:1 | F4:2 D4:1 F4:1 | G4:2 E4:1 r:1', [.21, .49, .48, .65, .22])
    s.line('violins', 6, 'A4:2 B4:1 Ab4:1 | G4:2 A4:1 r:1', [.21, .37, .53, .27])
    s.beat('flam', 4, 1, '9... .... .... ....', dyn=.88, rate=.90)
    s.beat('war', 4, 4, '.... .... .... 7... | 8... .... .... .... | 9... .... .... 8... | 9... .... .... ....',
           dyn=[.78, .82, .88, .77], rate=.90)
    s.beat('wood', 4, 3, off, dyn=[.74, .88])
    s.beat('anvil', 4, 3, '.... .... 7... .... | .... .... .... ....', dyn=.64, rate=.84)
    s.roll('A2', 7, 1.25, [.16, .61], at=1.75)

    # Thorn. Hear the first fifth whole, then lowered by a semitone.
    # A single voice finds its way back out of the thicket.
    s.line('horns', 8, 'D4:1.5 E4:.5 A4:2 | G4:3 F4:.5 Eb4:.5 | D4:1.5 F4:.5 Ab4:2 | G4:2 E4:1 C#4:.5 r:.5',
           [.58, .73, .54, .66, .73, .39])
    s.line('choir', 8, 'A4:4 | G4:2 Bb4:1 G4:1 | F4:2 Ab4:2 | D4:2 C#4:1 r:1',
           [.46, .63, .70, .54, .71, .34])
    s.line('violins', 8, 'r:2 D5:1.5 F5:.5 | Bb5:2 G5:2 | Ab5:1.5 F5:.5 D5:2 | Bb4:2 C#5:1 r:1',
           [.16, .47, .53, .38, .45, .19])
    s.line('sub', 8, 'D1:8 | D1:6 A1:2', [.63, .67, .56, .64, .42])
    s.line('basses', 8, 'D2:3 r:1 | D2:4 | D2:3 r:1 | D2:2 A1:2', [.48, .41, .55, .37])
    s.figure('cellos', 8, 4, 'b> . 2 3 . 2 b . | b> . 2 . b> . 1 2', lo='C2', dyn=[.46, .57, .41, .55, .31])
    s.beat('war', 8, 4, stride, dyn=[.92, .79, .87, .68])
    s.beat('wood', 8, 4, off, dyn=[.89, .71, .83, .62])
    s.beat('rattle', 8, 4, '6.3. 5.4. 7... 6.34 | 6... 8.3. 6.4. 7...', dyn=[.70, .83, .61])
    s.line('choir', 12, 'A4:1.5 Bb4:.5 D5:2 | F5:1.5 D5:.5 Bb4:1 D5:1', [.27, .52, .46, .51, .33], art='solo')
    s.line('violin', 12, 'r:2 D5:2 | F5:1.5 D5:.5 Bb4:1 D5:1', [.14, .28, .36, .17])
    s.line('solo', 14, 'Bb3:1.5 A3:.5 G3:1 D4:1 | E4:1.5 C#4:.5 A3:1 r:1', [.40, .58, .49, .27])
    s.hit('nylon', 12, 'D3:.5 A3 F4:1 D4:.5 A3 F4:1 | Bb2:.5 F3 D4:1 Bb3:.5 F3 D4:1', .56)
    s.hit('nylon', 14, 'G2:.5 D3 D4:1 G4:.5 D4 Bb3:1 | A2:.5 E3 C#4:1 E4:1 A3:1', .54)
    s.bass('sub', 12, 4, [.43, .52, .43, .59, .33], lo='C1')
    s.line('choir', 14, 'D4:4 | C#4:3 r:1', [.19, .48, .34], art='hum')
    s.beat('wood', 13, 3, '.... .... ..6. .... | .... ..5. .... 4...', dyn=[.54, .67])

    # Iron. An empty suit ticks. The second attempt at the fifth
    # comes up short again. Let the clock wind down into silence.
    s.line('solo', 16, 'D3:1.5 E3:.5 A3:1 F3:.5 D3:.5 | D3:1.5 Eb3:.5 Ab3:2', [.43, .63, .41, .65, .47])
    s.line('sub', 16, 'D1:8 Eb1:4 A1:2.5 r:1.5', [.48, .37, .46, .62, .27])
    s.hit('nylon', 16, 'D3:.5 A3:1 F4:.5 D4:1 r:1 | D3:.5 F3:.5 r:1 Bb3:1 r:1', .44)
    s.hit('bells', 16, 'D5:4', .55)
    s.beat('frametap', 16, 4, '6... 4... 6... 4.5. | 6... 4... 6.4. ....', dyn=[.61, .77, .85])
    s.line('choir', 18, 'G3:1.5 Bb3:.5 Eb4:1 D4:.5 Bb3:.5 | A3:1 C#4:1 E4:.5 r:1.5', [.32, .53, .65, .69, .33])
    s.line('choir', 18, 'Eb3:4 | A2:2.5 r:1.5', [.25, .46, .61, .19])
    s.line('violins2', 18, 'Bb4:2 G5:2 | E5:2.5 r:1.5', [.19, .34, .55, .21], art='trem')
    s.roll('A2', 19, 2.5, [.23, .68])
    s.swell('swellshort', 20, dyn=.49, seconds=.94)

    # All three seals. The upper singers lower the fifth a semitone.
    # Its answering phrase climbs as high as a sounding A.
    s.line('sub', 20, 'D1:8 D1:6 A1:2 | D1:8 D1:6 A1:1 r:1', [.64, .72, .59, .69, .73, .63, .43])
    s.line('trombones', 20, WARD, [.59, .68, .55, .69, .44])
    s.line('choir', 20, WARD, [.66, .75, .64, .81, .57], up=12, shape=.028)
    fifth = 'A5:2 Ab5:2 | G5:1.5 D5:.5 Bb4:1 Eb5:1 | F5:2 Ab5:1 B5:1 | Bb5:2 A5:2'
    s.line('choir', 20, fifth, [.61, .75, .65, .73, .79, .57], shape=.025)
    s.line('violins', 20, fifth, [.38, .52, .36, .56, .46])
    s.figure('cellos', 20, 4, 'b> . 2 . 0 . 2 . | b> . . 2 b . 1 2', lo='C2', dyn=[.50, .45, .57])
    s.line('cellos', 24, WARD, [.56, .69, .55, .64, .44], bite=True)
    s.line('horns', 24, 'F4:1.5 A4:.5 Ab4:2 | G4:1.5 Bb4:.5 D5:1 Bb4:1 | A4:1.5 F4:.5 Ab4:1 D4:1 | Bb4:2 A4:1 r:1',
           [.58, .70, .75, .64, .73, .39])
    crown = 'D5:1.5 Eb5:.5 F5:2 | G5:3 Bb5:1 | A5:2 Ab5:2 | G5:2 E5:1 r:1'
    s.line('choir', 24, crown, [.58, .73, .69, .83, .76, .53, .27], shape=.03)
    s.line('choir', 24, crown, [.53, .66, .69, .76, .48, .19], up=-12, shape=.03)
    s.line('violins', 24, crown, [.45, .56, .60, .56, .43, .17])
    s.line('basses', 24, 'D2:1^ r:1 D2:2 | D2:2.5 r:1.5 | D2:1^ r:1 D2:2 | D2:2 A1:1 r:1', [.57, .48, .56, .27])
    s.beat('flam', 20, 1, '9... .... .... ....', dyn=.95, rate=.92)
    s.beat('war', 20, 2, '.... .... .... 8... | 9... .... 7... ....', dyn=[.92, .84])
    s.beat('war', 22, 6, '9... .... .... 8... | 9... .... 7... ....', dyn=[.87, .93, .89, .96, .74])
    s.beat('wood', 20, 8, '.... ..8. .... ..4. | .... 8... ..5. ....', dyn=[.94, .88, 1., .95])
    s.beat('anvil', 20, 7, '.... .... 8... .... | .... .... .... ..6.', dyn=[.71, .63, .78], rate=.84)
    s.beat('rattle', 20, 7, '7.4. 6.54 7.4. 8.6. | 6.44 8.4. 6.43 7.4.', dyn=[.79, .87, .94])
    s.hit('bells', 20, 'D5:4 | r:4 | D5:4 | r:4 | D5:4', .59)
    s.beat('gong', 24, 1, '8... .... .... ....', dyn=.62, rate=.85)
    s.hit('nylon', 27, 'r:2 A3:.5 E4 C#4 A3', .62)
    return s


BOSS = dict(bpm=72, beats=4, bars=28, over=1)


def warden1():
    s = Piece('The Stair-warden I', seed=31, level=-16.9, wet=1.35, boom=1.62, hall=6.15, **BOSS)
    s.trim.update(sub=-.9, trombones=-2.4, horns=-2.1, cellos=-1.2, violin=-1.9)
    s.chords(0, 'Dm:3 Eb/D:1 | Bb7/D:4 | Gm/D:4 | Gm/D:2 Ebadd9/D:2')
    s.chords(4, 'Dm:3 Eb/D:1 | Ddim7:4 | Gm/D:4 | Asus4:2 A:2')
    s.chords(8, 'Dsus2:4 | Dsus4:2 Dsus2:2 | Bbmaj7:4 | Asus4:4')
    s.chords(12, WARD_H)
    s.chords(16, WARD_H)
    s.chords(20, 'Dmadd9 Cadd9 Ddim7 | Gm/D:3 Ebadd9/D:1 | Dm:4 Eb/D D5 D5')

    # The ward. Low voices on the stair. The cello gives the name
    # at half speed, with one singer answering from above.
    s.line('sub', 0, 'D1:16 D1:12 A1:4', [.56, .63, .52, .66, .54, .34])
    s.line('solo', 0, stretch(WARD, 2), [.48, .65, .52, .37, .62, .53, .64, .31], shape=.055)
    s.line('choir', 0, 'D3:3 Eb3:1 | F3:3 r:1 | G2:4 | G2:2 Bb2:2',
           [.36, .55, .42, .58, .35], art='hum')
    s.line('choir', 1, 'r:1 F4:2 Ab4:1 | Bb4:2 D5:1 Bb4:1 | G4:2 F4:1 Eb4:1',
           [.25, .53, .62, .44, .19], art='solo', shape=.03)
    s.line('basses', 0, 'D2:3 r:1 | F2:3 D2:1 | G2:2 D2:2 | Bb1:2 G2:1 r:1', [.43, .31, .47, .21])
    s.line('bowed', 0, 'A5:3 r:1 | Ab5:4 | G5:3 r:1', [.27, .49, .22])
    s.hit('bells', 0, 'D5:4', .61)
    s.beat('gong', 0, 1, '8... .... .... ....', dyn=.51, rate=.87)
    s.beat('war', 0, 4, '9... .... .... .... | .... .... .... .... | 8... .... .... 5... | 7... .... .... ....',
           dyn=[.84, .64, .72], rate=.81)
    s.beat('wood', 1, 3, '.... ..6. .... .... | .... ..7. .... ....', dyn=[.49, .66], rate=.84)

    # The choir now enters on the downbeat. Hear the high D pulled
    # back toward the leading note as the low D gives way to A.
    s.hit('bells', 4, 'D4:4', .54)
    s.line('choir', 4, 'D3:3 Eb3:1 | F3:3 r:1 | G3:4 | A3:3 r:1', [.38, .56, .49, .65, .31])
    s.line('choir', 4, 'A4:3 Bb4:1 | Ab4:2 F4:2 | G4:1.5 Bb4:.5 D5:2 | D5:2 C#5:1 r:1',
           [.42, .66, .52, .74, .68, .26], shape=.032)
    s.line('horns', 4, 'F3:3 G3:1 | D4:2 Ab3:1 r:1 | Bb3:2 G3:1 D4:1 | E4:2 A3:1 r:1',
           [.34, .55, .46, .60, .42, .25])
    s.line('violins', 5, 'r:2 F5:2 | G5:4 E5:3 r:1', [.15, .40, .47, .13])
    s.line('basses', 4, 'D2:3 r:1 | F2:2 Ab2:2 | G2:3 D2:1 | A1:3 r:1', [.41, .52, .29])
    s.beat('flam', 4, 1, '9... .... .... ....', dyn=.84, rate=.81)
    s.beat('war', 4, 4, '.... .... .... 6... | 8... .... .... .... | 9... .... .... 7... | 8... .... .... ....',
           dyn=[.72, .83, .67], rate=.84)
    s.beat('wood', 4, 4, '.... ..7. .... .... | .... ..6. ..4. ....', dyn=[.77, .87, .66], rate=.86)
    s.swell('gongroll', 6, dyn=.40, seconds=2.3)

    # A human hand on the stone. Its step and fourth are whole again.
    s.line('sub', 8, 'D1:8 Bb1:4 A1:2.5 r:1.5', [.30, .45, .38, .49, .23])
    s.line('solo', 8, 'r:.5 D3:1 E3:.5 A3:2 | G3:1.5 D3:.5 E3:1 A2:.5 r:.5 | '
           'Bb2:1.5 D3:.5 F3:1 A3:1 | E3:1.5 D3:.5 A2:.5 r:1.5', [.34, .56, .42, .31, .58, .41, .19])
    s.hit('nylon', 8, 'A2:.5 D3 A3 E4 A4:.75 E4:.25 A3:1 | G2:.5 D3 A3 D4 E4:.5 A3 D3:1', .54)
    s.hit('nylon', 10, 'Bb2:.75 F3:.25 A3:.5 D4 F4:1 D4:.5 A3 | A2:.5 E3 A3 D4 E4:.5 r:1.5', .51)
    s.line('violin', 9, 'r:2 A4:1 D5:1 | F5:1.5 D5:.5 A4:2 | D5:2 E5:.5 r:1.5',
           [.18, .41, .29, .45, .15])
    s.line('choir', 9, 'r:2 D4:6 | A3:2 r:2', [.13, .28, .33, .14], art='hum')
    s.beat('frametap', 8, 3, '7... ..5. .... 6... | 7... ..5. .... ....', dyn=[.58, .69, .66])
    s.swell('swellshort', 12, dyn=.43, seconds=1.17)

    # The ward hears. The bow takes the tritone at walking pace
    # and two bells trade it across the octaves.
    s.line('sub', 12, 'D1:14 A1:2 | D1:14 A1:2', [.61, .67, .55, .68, .73, .48])
    s.line('solo', 12, WARD, [.52, .65, .56, .67, .42])
    s.line('horns', 12, 'r:2 F3:1 Bb3:1 | D4:2 Bb3:1 G3:1 | A3:1.5 G3:.5 F3:2 | G3:2 E3:1 r:1',
           [.31, .55, .38, .58, .33])
    s.line('choir', 12, 'F4:2 Bb4:1 Ab4:1 | G4:2 D4:1 Eb4:1 | F4:2 Ab4:2 | Bb4:2 A4:1 r:1',
           [.49, .71, .53, .75, .56], shape=.03)
    s.line('choir', 14, 'F3:4 | G3:2 A3:1 r:1', [.26, .50, .57, .29], art='hum')
    s.figure('cellos', 12, 4, 'b> . 2 . 0 . b . | b> . . b . 1 1 .',
             dyn=[.38, .47, .36, .54, .44], lo='D2')
    s.beat('war', 12, 4, '9... .... .... 7... | 8... .... .... ....', dyn=[.86, .74, .89, .76], rate=.84)
    s.beat('wood', 12, 4, '.... ..8. .... .... | .... ..6. ..5. ....', dyn=[.76, .91, .72])
    s.beat('rattle', 13, 3, '.... 6.4. ..5. 7.4. | 6... 4.3. 7... 5...', dyn=[.49, .66, .59])
    s.hit('bells', 12, 'D4:4 | r:4 | D5:4', .54)
    s.roll('A2', 15, 1.5, [.18, .64], at=2)

    # The procession broadens. Three huge steps against the four
    # beats of the name, with the entire choir an octave apart.
    s.line('trombones', 16, WARD, [.55, .66, .58, .73, .46])
    s.line('horns', 16, 'F3:1.5 G3:.5 Bb3:2 | D4:2 Bb3:1 G3:1 | F3:1.5 G3:.5 B3:1 D4:1 | D4:2 C#4:1 r:1',
           [.46, .64, .49, .67, .34])
    arch = 'A4:1.5 G4:.5 F4:1 Ab4:1 | Bb4:2 G4:1 Eb4:1 | A4:1.5 Bb4:.5 B4:1 D5:1 | Bb4:2 A4:1 r:1'
    s.line('choir', 16, arch, [.65, .81, .68, .79, .87, .66, .34], shape=.03)
    s.line('choir', 16, arch, [.52, .71, .54, .65, .75, .52, .24], up=-12, shape=.03)
    s.line('violins', 16, 'F5:4 | G5:3 Bb5:1 | A5:1.5 G5:.5 F5:2 | D5:2 E5:1 r:1',
           [.43, .61, .53, .68, .37])
    s.line('basses', 16, 'D2:1.5 r:.5 F2:2 | G2:3 Bb1:1 | D2:1.5 r:.5 F2:2 | G2:2 A1:1 r:1',
           [.45, .56, .42, .59, .32])
    s.beat('flam', 16, 1, '9... .... .... ....', dyn=.94, rate=.85)
    s.beat('war', 16, 4, '.... 7... 8... | 9... 7... 8... | 9... 8... 9... | 9... 7... ....',
           step=1/3, dyn=[.87, .90, .96, .73], rate=.87)
    s.beat('wood', 16, 4, '..6. ..7. ..6. | ..6. ..7. ....', step=1/3, dyn=[.77, .88, .79])
    s.beat('rattle', 16, 4, '74.5 735. 746. | 73.4 7.54 6...', step=1/3, dyn=[.83, .93, .79])
    s.hit('bells', 16, 'F4:4 | r:4 | D5:4', .60)

    # A second attempt. Let the unaltered fourth hang alone
    # before the metal strikes through the diminished chord.
    s.line('solo', 20, 'r:.5 D3:1 E3:.5 A3:2 | G3:1.5 F3:.5 E3:1 r:1', [.32, .55, .37, .15])
    s.line('violin', 20, 'r:1 D5:1 E5:.5 A5:1.5 | G5:1.5 F5:.5 E5:1 r:1', [.29, .52, .22])
    s.hit('nylon', 20, "D3:.5 A3 E4' F4 A4:1 E4:1 | C3:.5 G3 C4 G4 E4:1 r:1", .49)
    s.line('sub', 20, 'D1:4 C1:3 r:1', [.38, .47, .22])
    s.beat('frametap', 20, 2, '7... ..5. .... 6... | 7... ..5. .... ....', dyn=[.68, .52])
    s.beat('flam', 22, 1, '9... .... .... ....', dyn=.98, rate=.81)
    s.beat('anvil', 22, 1, '9... .... .... ....', dyn=.93, rate=.78)
    s.beat('gong', 22, 1, '8... .... .... ....', dyn=.61)
    s.line('sub', 22, 'D1:8 D1:16', [.68, .63, .54, .43, .55])
    s.line('trombones', 22, 'Ab3:3> r:1 | G3:3 F3:.5 Eb3:.5 | D3:3 r:1', [.67, .55, .44, .22], bite=True)
    s.line('horns', 22, 'D4:2 B3:1 r:1 | Bb3:2 D4:1 G3:1 | A3:2 F3:1 r:1', [.63, .51, .36, .21])
    s.line('choir', 22, 'B4:3 r:1 | Bb4:3 Eb5:1 | D5:3 r:1', [.75, .82, .68, .60, .29])
    s.line('choir', 22, 'F4:3 r:1 | G4:4 | F4:3 r:1', [.64, .74, .54, .43, .19])
    s.line('violins', 22, 'Ab5:3 r:1 | G5:4 F5:3 r:1', [.46, .42, .31, .13], art='trem')
    s.beat('war', 23, 4, '8... .... .... .... | .... .... .... ....', dyn=[.81, .53, .43], rate=.81)
    s.beat('wood', 22, 6, '.... ..7. .... 5... | .... ..6. .... ....', dyn=[.82, .66, .45, .69], rate=.84)
    s.line('solo', 24, 'r:.5 A3:1.5 F3:1 D3:1 | Bb2:1.5 Eb3:.5 G3:1 Bb3:1 | A3:2 D3:1 A2:1 | D3:3 r:1',
           [.32, .51, .33, .57, .39, .20])
    s.hit('nylon', 24, 'D3:.5 A3 D4 F4 A4:1 D4:1 | Eb3:.5 G3 Bb3 G4 Eb4:1 r:1', .47)
    s.hit('nylon', 26, 'A2:.5 D3 A3 D4 A4:1 r:1 | D3:1 A3:.5 D4 r:2', .43)
    s.line('choir', 25, 'Eb4:3 r:1 | D4:3 r:1 | D3:3 r:1', [.40, .32, .23, .45], art='hum')
    s.line('bowed', 24, 'A5:4 Bb5:4 A5:3 r:1', [.21, .48, .31, .17])
    s.swell('gongroll', 28, dyn=.38, seconds=2.5)
    return s


def warden2():
    """Stone, Thorn and Iron. Four bars each, two bars each twice, then together."""
    s = Piece('The Stair-warden II', seed=41, level=-16.9, wet=.58, boom=1.33, hall=5.3, **BOSS)
    s.trim.update(horns=-1.8, trombones=-2.4, cellos=-1.3, violas=-1.4)
    s.chords(0, 'Dm Bb7/D Gm/D:2 Eb/D:2 Dm:4 | Gm Ddim7 Gm:2 Cm:2 A:4 | Dm Eb Dm Bb:2 A:2')
    for b in (12, 18):
        s.chords(b, 'Dm:2 Bb7/D:2 Bb7/D:2 Gm/D:2 | Gm:4 Ddim7 | Dm Eb')
    s.chords(24, WARD_H)

    # Stone takes a half-bar for each step. Choir and cello lower
    # the fifth together, one octave apart.
    first = 'D3:1.5 F3:.5 A3:2 | Ab3:2 F3:1 D3:1 | G3:1.5 Bb3:.5 G3:1 Eb3:1 | D3:3 r:1'
    s.line('sub', 0, 'D1:8 D1:8', [.63, .71, .54, .64, .39])
    s.line('solo', 0, first, [.52, .64, .49, .62, .31])
    s.line('choir', 0, 'A4:4 Ab4:4 | Bb4:2 G4:2 | A4:3 r:1', [.39, .64, .56, .67, .24])
    s.line('choir', 0, 'D3:3 r:1 | F3:3 r:1 | G3:2 Eb3:2 | D3:3 r:1', [.43, .61, .51, .34], art='hum')
    s.line('basses', 0, 'D2:8 D2:2 Eb2:2 D2:3 r:1', [.40, .51, .37, .43, .21], art='trem')
    s.line('trombones', 0, 'D3:2^ r:2 | D3:2 Bb2:2 | G2:2 r:2 | D3:1^ r:3', [.54, .46, .61, .28])
    # The previous drum rings across the change. Strike the higher
    # head first and bring the low skin back after the timpani.
    s.beat('war', 0, 1, '9... .... .... ....', dyn=.70)
    s.beat('war', 0, 4, '.... .... 7... .... | 9... .... 7... .... | 9... .... 8... .... | 9... .... .... ....',
           dyn=[.72, .82, .87, .67], rate=.82)
    s.beat('wood', 0, 3, '.... .... ...6 .... | .... 6... ...6 ....', dyn=[.74, .87, .68], rate=.86)
    s.hit('timpani', 0, 'r:1 D3:1 r:2', .48)
    s.hit('timpani', 1, 'r:2 D3:.75 D3:1.25 | r:2 G2:.75 G2:1.25', .53)
    s.beat('gong', 0, 1, '7... .... .... ....', dyn=.61)

    # Thorn winds in short runs around the answering voice. The
    # plucked notes come through the gaps in the running bow.
    vine = ('D4:.25 Eb4 D4 F4 Eb4 D4 r:.5 G4:.25 F4 Eb4 D4 r:1 | '
            'r:.5 Ab4:.25 F4 B4 Ab4 F4 D4 r:.5 Ab4:.25 G4 F4 Eb4 D4 F4')
    s.line('violas', 4, vine, [.29, .48, .35, .54], art='short')
    s.line('violas', 6, 'G4:.25 F4 Eb4 D4 G4 A4 Bb4 G4 r:1 Eb4:.25 G4 C5 Eb5 | '
           'E4:.25 A4 C#5 A4 E5 C#5 A4 G4 E4 F4 E4 C#4 r:1', [.41, .54, .48, .34], art='short')
    s.line('solo', 4, 'G3:1.5 Bb3:.5 D4:1 G3:1 | Ab3:2 F3:1 B2:1 | Bb2:1 D3:1 Eb3:1 G3:1 | A3:2 E3:1 r:1',
           [.37, .63, .47, .34, .59, .31])
    s.line('choir', 5, 'r:1 Ab4:2 F4:1 | D4:2 C4:2 | C#4:3 r:1', [.21, .42, .35, .53, .20], art='solo')
    s.figure('nylon', 4, 3, 'b 1 2 . 3 2 . 1 | b . 2 1 3 . 2 1', lo='G2', art='ring', dyn=[.49, .61, .51])
    s.figure('cellos', 4, 3, '0 . 2 . 1 . 2 .', dyn=[.40, .51], lo='G2', art='pizz')
    s.bass('sub', 4, 3, [.45, .38, .53, .47], lo='D1')
    s.line('sub', 7, 'A1:3 r:1', [.56, .41, .25])
    s.beat('framedrum', 4, 4, '7... .4.. ..5. .5.. | 7... .4.. ..6. ....', dyn=[.52, .64, .73])
    s.beat('rattle', 5, 2, '5..3 6.4. 5..3 6.34', dyn=[.58, .72])
    s.swell('drumrise', 7, at=3, dyn=.48, seconds=1.62)

    # Iron. Each horn call makes room for the high hammer across
    # the hall. The second blow answers the low one late.
    iron_bow = '0> 0 . 2 0 . 0 2 0> . . 1 0 . 1 2 | 0> . . 2 0 . 0 2 0> . 2 . . . 1 2'
    s.line('horns', 8, 'D4:1> r:1 D4:.5 F4:.5 A4:1 | Eb4:1> r:1 Eb4:.5 G4:.5 Bb4:1 | '
           'D4:1> r:1 F4:.5 A4:.5 D5:1 | Bb3:1 D4:1 A3:1 r:1', [.56, .70, .61, .78, .43])
    s.line('violins', 8, 'F5:3 D5:1 | G5:2 Eb5:2 | F5:2 A5:2 | F5:2 E5:1 r:1', [.36, .57, .49, .64, .28])
    s.line('choir', 9, 'G4:2 Eb4:2 | F4:2 A4:2 | Bb4:2 A4:1 r:1', [.25, .51, .66, .58, .26])
    s.figure('cellos', 8, 3, iron_bow, step=.25, dyn=[.43, .58, .49, .60], lo='D2')
    s.bass('basses', 8, 3, [.54, .42, .58], lo='D1', bite=True)
    s.bass('sub', 8, 3, [.63, .54, .68], lo='D1')
    s.line('sub', 11, 'Bb1:2 A1:1 r:1', [.60, .49, .22])
    s.beat('flam', 8, 1, '9... .... .... ....', dyn=.96)
    s.beat('war', 8, 4, '.... .... 8... ..5. | 9... .... 8... ..65 | 9... .... 8... ..5. | 9... .... 8... ....',
           dyn=[.84, .89, .94, .74])
    s.beat('wood', 8, 3, '.... ..7. ..5. ..6. | .... ..7. ..5. ....', dyn=[.78, .91])
    s.beat('anvil', 8, 4, '8... ..6. .... .... | 8... .... 7... ....', dyn=[.79, .86, .73], rate=.87)
    s.beat('anvilhi', 8, 3, '...6 .... ...7 ....', dyn=[.78, .90])
    s.beat('rattle', 8, 3, '7.43 6.4. 8.5. 7.64', dyn=[.76, .87])
    s.roll('A2', 11, 1.25, [.27, .65], at=1.75)

    # The seals pass twice as fast. For one turn the human melody
    # stands alone against them. The second time it is swallowed up.
    stone = 'D3:1.5 Eb3:.5 Ab3:2 | F3:1 D3:1 G3:1 r:1'
    thorn = 'G3:1.5 Bb3:.5 G3:2 | Ab3:2 F3:1 D3:1'
    iron = 'D4:1.5 Eb4:.5 A4:2 | G4:2 Eb4:2'
    s.line('choir', 12, stone, [.32, .56, .47, .62, .21], up=12, art='solo')
    s.line('sub', 12, 'D1:8 G1:4 D1:4', [.39, .49, .41, .52, .46])
    s.line('basses', 12, 'D2:1.5 r:.5 D2:5 r:1', [.30, .42, .25], art='trem')
    s.beat('wood', 12, 2, '8... .... 6... ....', dyn=[.62, .51], rate=.83)
    s.line('solo', 14, thorn, [.36, .57, .45, .60, .37])
    s.line('violas', 14, vine, [.23, .38, .31, .43], art='short')
    s.line('choir', 14, 'Bb3:4 | Ab3:2 F3:1 r:1', [.14, .31, .39, .17], art='hum')
    s.figure('nylon', 14, 2, 'b 1 2 . 3 2 . 1 | b . 2 1 3 . 2 1', lo='G2', art='ring', dyn=.57)
    s.beat('framedrum', 14, 2, '7... .4.. ..5. .5..', dyn=[.55, .68])
    s.line('horns', 16, iron, [.41, .65, .52, .69, .38])
    s.line('choir', 16, 'A3:4 | Eb4:2 G4:1 r:1', [.29, .49, .67, .27])
    s.line('sub', 16, 'D1:4 Eb1:3 r:1', [.52, .62, .29])
    s.beat('anvil', 16, 2, '8... ..6. 7... ....', dyn=[.60, .78], rate=.87)
    s.beat('tomlow', 16, 2, '8..6 ..7. ..5. ..67 | 8..6 ..7. ..5. ....', dyn=[.51, .72])

    s.line('sub', 18, 'D1:8 G1:4 D1:4 | D1:4 Eb1:2.5 r:1.5', [.65, .72, .58, .65, .69, .32])
    s.line('trombones', 18, stone, [.57, .69, .52])
    s.line('choir', 18, stone, [.52, .73, .61, .71, .42], up=12)
    s.line('violins', 18, 'A4:2 Ab4:2 | D5:2 Bb4:2', [.31, .61, .43])
    s.beat('flam', 18, 1, '9... .... .... ....', dyn=.91, rate=.82)
    s.beat('war', 18, 2, '.... .... 7... .... | 9... .... 8... ....', dyn=.85, rate=.82)
    s.hit('timpani', 18, 'D3:2 D3:.75 D3:1.25 | D3:2 D3:.75 D3:1.25', .55)
    s.line('horn', 20, 'r:1 D4:1.5 Eb4:.5 G4:1 | Ab4:3 r:1', [.30, .58, .36])
    s.line('choir', 20, thorn, [.51, .69, .54, .75, .49], up=12)
    s.line('violins2', 20, vine, [.29, .44, .31, .45], art='short')
    s.figure('cellos', 20, 2, '0 . 2 . 1 . 2 .', dyn=.59, lo='G2', art='pizz')
    s.beat('wood', 20, 2, '8... .5.. ..7. .5..', dyn=[.74, .86])
    s.line('horns', 22, 'D4:1.5 Eb4:.5 A4:2 | G4:1.5 Eb4:1 r:1.5', [.58, .72, .69, .31])
    s.line('violins', 22, 'D5:1.5 Eb5:.5 A5:2 | G5:1.5 Eb5:1 r:1.5', [.47, .68, .56, .26])
    s.line('choir', 22, 'A3:2 D4:1 F4:1 | G4:1.5 Bb4:1 r:1.5', [.36, .59, .73, .67, .23])
    s.beat('anvil', 22, 2, '8... ..6. 7... ..5. | 8... ..6. .... ....', dyn=.83, rate=.87)
    s.beat('war', 22, 2, '9... .... 8... ..65 | 9... ..7. .... ....', dyn=[.87, .94, .81])
    s.swell('swellmid', 24, dyn=.57, seconds=1.24)

    # One line from each seal underneath the choir. The low brass
    # sings the name and the violins reach for its last B.
    s.line('sub', 24, 'D1:14 A1:1 r:1', [.64, .72, .65, .75, .43])
    s.line('trombones', 24, WARD, [.63, .72, .60, .76, .52], bite=True)
    s.line('basses', 24, WARD, [.48, .58, .49, .60, .40], up=-12)
    s.figure('violas', 24, 3, '0> 1 2 1 3 2 . . 0> 1 2 1 3 2 1 2', step=.25, dyn=[.45, .58, .47], lo='D4')
    fire = 'D5:2 F5:2 | G5:3 Eb5:1 | A5:2 Ab5:1 F5:1 | G5:2 E5:1 r:1'
    s.line('choir', 24, fire, [.64, .78, .73, .84, .75, .80, .46], shape=.028)
    s.line('choir', 24, fire, [.59, .72, .67, .80, .75, .43], up=-12, shape=.028)
    s.line('violins', 24, 'D5:2 F5:2 | G5:4 | A5:2 B5:2 | Bb5:2 A5:1 r:1', [.51, .65, .60, .43])
    s.line('horns', 24, 'F3:1.5 G3:.5 Bb3:2 | Bb3:4 | A3:2 D4:2 | D4:2 C#4:1 r:1', [.54, .70, .66, .45])
    s.beat('anvil', 24, 3, '8... ..6. 8... ..6.', dyn=.79, rate=.87)
    s.beat('flam', 24, 1, '9... .... .... ....', dyn=.96)
    s.beat('war', 24, 4, '.... .... 9... ..5. | 9... .... 9... .... | 9... .... 9... ..6. | 9... .... 8... ....',
           dyn=[.88, .94, .89, .95, .72])
    s.beat('wood', 24, 4, '.... 8... ..5. 8... | .... 8... ..5. ....', dyn=[.84, .96, .78])
    s.beat('rattle', 24, 3, '6.4. 7.34 7.5. 8.45', dyn=[.81, .93, .88])
    s.line('choir', 27, 'D4:2 C#4:1 r:1', [.38, .46, .16], art='hum')
    s.roll('A2', 27, 1.5, [.27, .68], at=2)
    return s


def warden3():
    """The last watch. Eight quick beats to the same bar, so the three
    phases of the fight can still answer one another on any downbeat.
    """
    s = Piece('The Stair-warden III', bpm=144, beats=8, bars=28, over=1, hall=5.2,
              seed=51, level=-16.9, wet=.47, boom=1.12)
    s.trim.update(trombones=-2.4, horns=-1.6, cellos=-1.5, violas=-1.5)
    s.chords(0, flat(WARD_H, WARD_H, 'Dm:4 C:4 Bb:2 F:2 Gmadd9:2 C:2', WARD_H))
    s.chords(8, 'Dmadd9:8 | C:3 Csus4:1 C:4 | Bb:4 F:4 | Gm:2 Dm/F:2 C/E:2 A:2')
    s.chords(12, 'Dm:3 Eb/D:1 Bb7/D:4 | Dm:3 Eb/D:1 F/Eb:4 | Dmadd9:8 | Asus4:4 A:4')
    s.chords(16, 'Dmadd9:8 | C:3 Csus4:1 C:4 | Bb:4 F:4 | Gm:2 F/A:2 C6:4')
    s.chords(20, 'Bb:6 C/Bb:1 F/Bb:1 | F:3 Fsus4:1 F:4 | Gm:3 F/G:1 Gm:2 C:2 | Dm:8')
    s.chords(24, flat(WARD_H) + ' Gmadd9:3 Gm7:1 Eb:4 Bb7:4 A:4')

    # The three steps of the first two phases are running now. Keep
    # the low head at the old speed and let the bows pass it on either side.
    run = 'b> . 2 b . 1 b> . 2 1 . 2 b> . 1 .'
    chase = '. 1 . 2 3 . 2 1 . 2 . 1 3 2 . 1'
    feet = '9.....8. ....8... | 9.....7. ..8...6.'
    rims = '....7... 8.....6. | ....7... 8...6...'
    name = flat(WARD)
    s.bass('sub', 0, 8, [.63, .57, .67, .56, .64, .51], lo='D1')
    s.figure('cellos', 0, 7, run, lo='C2', dyn=[.59, .52, .63, .56, .61], gate=.78)
    s.figure('violas', 2, 3, chase, lo='C3', dyn=[.37, .51, .40])
    s.line('trombones', 0, name, [.52, .70, .49], bite=True)
    s.line('basses', 0, name, [.48, .63, .43], up=-12)
    s.line('choir', 0, 'A3:2 Ab3:2 G3:3 Eb3:1 | F3:2 Ab3:2 G3:2 E3:2', [.43, .62, .46, .59, .37])
    s.line('solo', 0, 'r:2 D4:2 Bb3:2 G3:1 Eb3:1 | A3:2 F3:1 D3:1 Bb2:2 A2:2', [.43, .58, .41, .60, .34])
    s.beat('gong', 0, 1, '8....... ........', step=.5, dyn=.50)
    # On a change of phase the old head still rings for 400 ms.
    # Let its last beat stand out, then answer at full strength.
    s.beat('war', 0, 4, feet, step=.5, dyn=[.66, .87, .76, .86, .92], rate=1.01)
    s.beat('wood', 0, 4, rims, step=.5, dyn=[.73, .84, .89])
    s.beat('rattle', 1, 5, '7.44 6.43 7.54 8.43 | 7.46 6.34 8.53 7...', step=.5, dyn=[.63, .79, .84, .70])

    # The answer comes first from a single player, then from the
    # whole section. The travelling call gets two bars before the lock falls.
    s.line('horns', 2, name, [.50, .67, .55], up=12)
    s.line('choir', 2, 'D4:1.5 Eb4:.5 F4:2 G4:3 Eb4:1 | F4:2 Ab4:2 G4:2 E4:2', [.51, .68, .60, .75])
    s.line('violins', 2, 'D5:2 F5:2 G5:3 Eb5:1 | F5:2 Ab5:2 G5:2 E5:2', [.43, .62, .53, .68])
    s.hit('timpani', 3, 'D3:3 D3:1 D3:2 A2:2', .53)
    s.line('horns', 4, flat(CALL), [.63, .76, .59, .73, .54])
    s.line('violins', 4, flat(CALL), [.43, .58, .45, .61, .47], up=12)
    s.bass('basses', 4, 2, [.53, .46, .57], lo='D1')
    s.figure('guitar', 4, 2, 'b 2 . 3 1 . 2 .', step=1, dyn=[.51, .62], lo='G2', art='ring')
    s.beat('war', 4, 2, '9....... 8....... | 9.....7. 8.......', step=.5, dyn=[.91, .79, .86])
    s.beat('wood', 4, 2, '....8... ....8..5', step=.5, dyn=[.84, .79])
    s.beat('flam', 6, 1, '9....... ........', step=.5, dyn=.94, rate=.90)
    s.beat('anvil', 6, 2, '....7... ....7...', step=.5, dyn=[.68, .56])
    s.beat('war', 6, 2, '......8. ....8... | 9....... 7.......', step=.5, dyn=[.84, .78, .65])
    s.line('trombones', 6, name, [.65, .71, .44])
    s.line('choir', 6, name, [.59, .74, .61, .45], up=12)
    s.line('violins2', 6, 'A4:2 Ab4:2 Bb4:3 G4:1 | A4:2 B4:2 G4:2 E4:2', [.48, .59, .46, .29])

    # The road in the distance. Stay on the bare strings for a
    # measure and a half. The voice shadows the last turn of the call.
    s.line('sub', 8, 'D1:8 C1:8 | Bb1:4 F1:4 | G1:2 F1:2 E1:2 A1:2', [.29, .44, .36, .49, .31])
    s.line('solo', 8, stretch(CALL.rsplit('|', 1)[0], 2) + ' Bb4:2 A4:2 G4:2 E4:2',
           [.39, .59, .43, .62, .46, .26], up=-12)
    s.hit('nylon', 8, 'D3:1 A3 E4:2 F4:1 D4 A3:2 | C3:1 G3 E4:2 C4:1 G3 E3:2 | '
           'Bb2:1 F3 D4:2 F3:1 A3 C4:2 | G2:1 D3 F3:1 A3 E3:1 G3 A2:2', .53)
    s.line('choir', 9, 'r:4 E4:2 C4:2 | D4:3 F4:1 C5:4 | Bb4:2 A4:2 G4:2 E4:1 r:1',
           [.16, .38, .51, .44, .26], art='solo')
    s.beat('wood', 10, 2, '7.....4. ....6... | 7.....5. ........', step=.5, dyn=[.46, .62])

    # D Eb Ab opens to D Eb A and finally D E A. As the notes free
    # themselves, the horns hand the call to the voices. Lose two beats
    # of the roll before the full statement.
    turn = 'D4:3 Eb4:1 Ab4:4 | D4:3 Eb4:1 A4:4 | D4:3 E4:1 A4:4 | D4:2 E4:2 A4:2 r:2'
    s.line('horns', 12, turn, [.42, .62, .73, .63, .39])
    s.line('solo', 12, turn, [.43, .58, .46, .35, .21], up=-12)
    s.line('choir', 13, 'D4:3 Eb4:1 A4:4 | D4:3 E4:1 A4:4 | D4:2 E4:2 A4:2 r:2',
           [.29, .49, .59, .73, .81, .43], shape=.032)
    s.line('choir', 14, 'D3:8 | A2:6 r:2', [.23, .51, .65, .39])
    s.line('sub', 12, 'D1:8 | D1:4 Eb1:4 | D1:8 | A1:6 r:2', [.49, .56, .60, .69, .41])
    s.line('violins', 13, 'F5:3 G5:1 Eb5:4 | A4:4 F5:4 | E5:4 C#5:2 r:2',
           [.17, .36, .51, .62, .29], art='trem')
    s.line('cellos', 12, 'D2:3 r:1 F2:4', [.32, .39, .25])
    s.figure('cellos', 13, 2, '0> . 2 . 0 2 . 1 0> . 2 . 1 . 2 .', lo='D2', dyn=[.29, .42, .53])
    s.beat('war', 12, 4, '8....... ........ | 8....... 7....... | 9....... 8....... | 9...7... 8.......',
           step=.5, dyn=[.58, .71, .84, .90])
    s.beat('wood', 13, 3, '....6... ....6... | ....7.5. ....7.5. | ..5...6. .567....', step=.5, dyn=[.67, .87])
    s.roll('D3', 14, 8, [.27, .53])
    s.roll('A2', 15, 6, [.45, .72])
    s.swell('swellshort', 16, dyn=.54, seconds=.94)

    # The lock opens just far enough to hear the full theme. The
    # singers carry the step and fourth, with running bows beneath.
    call = stretch(CALL, 2)
    rise = stretch(RISE, 2)
    s.bass('sub', 16, 8, [.66, .72, .61, .69, .75, .64], lo='D1')
    s.bass('basses', 16, 8, [.57, .49, .61, .54], lo='D1')
    s.line('horns', 16, call + ' ' + stretch(UNDER, 2), [.60, .68, .56, .71, .63, .49])
    s.line('choir', 16, call, [.61, .73, .57, .71, .68, .76], shape=.03)
    s.line('choir', 16, 'A3:8 G3:8 | Bb3:4 A3:4 | G3:2 A3:2 G3:3 r:1', [.40, .56, .49, .65, .34])
    s.line('violins', 16, 'D5:4 F5:4 | G5:3 F5:1 E5:2 C5:2 | D5:4 F5:4 | G5:2 F5:2 E5:3 G5:1',
           [.42, .61, .54, .65, .56, .69])
    s.line('choir', 20, rise, [.70, .83, .68, .80, .76, .88, .81, .57], shape=.028)
    s.line('choir', 20, rise, [.59, .73, .65, .77, .64, .74, .48], up=-12, shape=.028)
    s.line('violins', 20, rise, [.52, .65, .58, .69, .63, .45])
    s.line('violins2', 20, stretch(UNDER, 2), [.38, .57, .61, .43], up=12)
    s.line('trombones', 22, 'G2:4 G2:2 C3:2 | D3:6 r:2', [.34, .54, .61, .22])
    s.figure('cellos', 16, 7, run, lo='C2', dyn=[.53, .64, .48, .61, .67], gate=.78)
    s.figure('violas', 20, 3, chase, lo='C3', dyn=[.42, .54, .48])
    s.hit('bells', 16, 'D5:8 C5:8 Bb4:4 A4:4 Bb4:4 C5:4 D5:8 C5:8 D5:4 C5:4 D5:8', .53)
    s.beat('flam', 16, 1, '9....... ........', step=.5, dyn=.96)
    s.beat('war', 16, 2, '........ 8....... | 9....... 8.....5.', step=.5, dyn=[.88, .83, .91])
    s.beat('war', 18, 2, feet, step=.5, dyn=[.88, .94])
    s.beat('wood', 16, 4, '....8... ....7..5 | ....8... ....7.55', step=.5, dyn=[.83, .92, .77, .91])
    s.beat('rattle', 16, 7, '7.54 6.43 8.54 7.65 | 7.44 6.53 8.54 7.45', step=.5, dyn=[.81, .88, .79, .95, .91])
    s.swell('swellmid', 20, dyn=.52, seconds=2.4)
    s.beat('flam', 20, 1, '9....... ........', step=.5, dyn=.97)
    s.beat('war', 20, 4, '.... 8... 9... | 9... 8... 9... | 9... 8... 9... | 9... .... ....',
           step=2/3, dyn=[.87, .92, .96, .86])
    s.beat('wood', 20, 3, '..7. ..7. ..8. | ..7. ..8. ..76', step=2/3, dyn=[.91, .99, .95])
    s.beat('anvil', 21, 2, '....8... ....7...', step=.5, dyn=[.64, .77], rate=.81)
    s.beat('crash', 23, 1, '8....... ........', step=.5, dyn=.56)

    # Still locked. The descending tritone snaps back into place.
    s.line('sub', 24, 'D1:8 D1:6 A1:2 | G1:4 Eb1:4 Bb1:4 A1:3 r:1', [.59, .69, .57, .66, .49])
    s.line('trombones', 24, name, [.61, .71, .56], bite=True)
    s.line('choir', 24, name, [.57, .71, .63, .76, .51], up=12)
    s.line('violins', 24, 'F5:2 Ab5:2 G5:3 Eb5:1 | F5:2 B5:2 Bb5:2 A5:2', [.54, .68, .46, .61])
    s.line('horns', 26, 'G3:3 D4:1 Eb4:3 Bb3:1 | Ab3:3 D4:1 C#4:2 E4:1 r:1', [.59, .53, .71, .48])
    s.line('violins', 26, 'Bb5:1 A5:1 G5:1 F5:1 Eb5:3 Bb4:1 | Ab5:1 F5:1 D5:1 Bb4:1 A4:2 C#5:1 r:1',
           [.49, .67, .51, .63, .37])
    s.line('choir', 26, 'G4:4 Eb4:4 | F4:4 E4:3 r:1', [.49, .62, .57, .29])
    s.figure('cellos', 24, 3, run, lo='C2', dyn=[.55, .62, .57], gate=.78)
    s.beat('anvil', 24, 2, '....8... ....7..4', step=.5, dyn=.73)
    s.beat('war', 24, 4, feet, step=.5, dyn=[.88, .79, .89, .69])
    s.beat('wood', 24, 3, rims, step=.5, dyn=[.81, .90, .73])
    s.roll('A2', 27, 3, [.37, .72], at=4)
    return s


def way_down():
    s = Piece('The Way Down', bpm=60, beats=4, bars=15, loop=False, hall=6.25, seed=61, level=-16.95,
              wet=1.55, tail=5.0, boom=2.1, tonic='A1')
    s.tempo = [(0, 1.0), (3, 1.02), (6, 1.06), (10, 1.04), (11, .96), (13, .9), (15, .78)]
    s.trim.update(choir=-.8, horns=-2.35, violins=1, solo=1.9, nylon=.45, bells=3.4)
    s.trim.update({'@wood': 3.7, '@rattle': 4.1})
    s.chords(0, 'D5:3.5 Eb/D:.5 | Bb7/D:4 | Dsus2:4')
    s.chords(3, 'Dmadd9:4 | C:4 | Bb:2 F:2 | Gm9:2 C:2')
    s.chords(7, 'Bb:4 | F/A:4 | Gm9:2 C:2 | Dm:4 | Bbmaj7:4 | Gm7/D:3 A7sus4/D:1 | D:4 | D:4')

    # The last blow travels down the stair. Three men stop singing in
    # turn. We can hear the frozen interval for the last time.
    s.beat('gong', 0, 1, '7... .... .... ....', dyn=.77, rate=.84)
    s.beat('war', 0, 1, '9... .... .... ....', dyn=.91, rate=.85)
    s.hit('bells', 0, 'D5:4', .51)
    s.line('sub', 0, 'D1:12', [.72, .56, .43, .51, .40])
    s.line('basses', 0, 'D2:3 r:1 | D2:4 D2:3 r:1', [.41, .29, .23, .32, .19])
    s.line('choir', 0, 'D3:3.5 r:.5 | F3:3 r:1', [.56, .41, .23, .43, .13])
    s.line('choir', 0, 'A3:3 r:1 | Bb3:2.5 r:1.5', [.51, .37, .23, .35, .14], art='hum')
    s.line('choir', 0, 'D4:2 r:2', [.39, .48, .13], art='hum')
    # First the frozen interval, then the whole shape on the same bow.
    s.line('solo', 0, 'r:2 D3:1.5 Eb3:.5 | Ab3:3.75 r:.25 | D3:1.5 E3:.5 A3:2',
           [.31, .52, .59, .43, .68, .47], shape=.067)
    s.line('horn', 1, 'F3:2 D3:2 | A2:3 r:1', [.18, .41, .31, .16])
    s.hit('nylon', 2, 'r:1 D3:.5 E3 A3:1 D4:1', .57)

    # Set Out at half light. The third of the minor chord hangs in
    # the open strings. A violin takes the last step into the light.
    s.hit('nylon', 3, 'D3:.5 A3 E4 F4:1 A3:.5 D4:1 | C3:.5 G3 C4 E4:1 C4:.5 G3:1 | '
          'Bb2:.5 F3 D4:1 A2:.5 C4 F4:1 | G2:.5 D3 A3:1 C3:.5 G3 r:1', .60)
    s.line('solo', 3, CALL, [.49, .63, .56, .69, .57], up=-12)
    s.line('violin', 4, 'r:2 G4:2 | F4:2 A4:2 | D5:2 C5:1 G4:.5 C5:.5', [.19, .39, .33, .51, .44])
    s.line('violas', 3, 'D4:4 | C4:3 r:1 | Bb3:2 C4:2 | G3:2 C4:1 r:1', [.16, .28, .22, .35], art='trem')
    s.bass('sub', 3, 3, [.53, .61, .56, .68], lo='C1')
    s.bass('basses', 3, 3, [.26, .36, .31, .45], lo='E1')
    s.line('sub', 6, 'G1:2 C1:2', [.63, .72, .51])
    s.line('horn', 5, 'F3:2 A3:2 | G3:2 C4:1 r:1', [.24, .41, .54, .25])
    s.line('choir', 5, 'F4:3 C4:1 | D4:2 G4:1 r:1', [.21, .44, .35, .52, .31], art='hum')
    s.hit('harp', 6, 'r:3 C4:1/3 E4:1/3 G4:1/3', .54)

    # Finish the long bow rather than breaking for the downbeat. The
    # choir arrives late, as the solo cello traces the stair back down.
    top = 'D5:3 E5:.5 F5:.5 | C5:1.5 G4:.5 A4:1 C5:1 | Bb4:1.5 A4:.5 G4:1 C5:1 | D5:3 A4:1'
    s.line('violins', 7, top, [.62, .76, .65, .78, .71, .57, .31], shape=.039)
    s.line('solo', 7, 'D4:2 Bb3:1 F3:1 | C4:2 A3:1 F3:1 | '
           'G3:1 D3:1 E3:1 G3:1 | F3:1.75 E3:.25 D3:2', [.59, .71, .57, .74, .64, .41])
    s.line('choir', 7, 'r:1 D4:2 Bb3:1 | C4:2 A3:2 | G3:2 C4:2 | D4:3 r:1',
           [.28, .57, .51, .65, .53, .69, .41, .23])
    s.line('choir', 7, 'Bb2:3 D3:1 | A2:2 F3:2 | G3:2 C3:2 | D3:4', [.38, .63, .51, .68, .29])
    s.line('choir', 8, 'A4:3 C5:1 | D5:2 C5:2 | A4:3 r:1', [.37, .54, .47, .66, .55, .21], shape=.027)
    s.line('horns', 7, 'F4:3 D4:1 | F4:2 C4:2 | D4:2 E4:2 | F4:3 r:1', [.51, .63, .57, .68, .34])
    s.line('violins2', 7, 'Bb4:3 D4:1 | F4:2 C5:2 | G4:4 | A4:4', [.24, .43, .35, .52, .21])
    s.bass('cellos', 7, 4, [.41, .53, .49, .28], lo='E2')
    s.bass('basses', 7, 4, [.51, .61, .53, .36], lo='E1')
    s.bass('sub', 7, 4, [.73, .82, .74, .55], lo='C1')
    s.hit('nylon', 7, 'Bb2:.75 F3:.25 D4:.5 F4:1 D4:.5 Bb3:1 | A2:.5 C3 F3 C4:1 F4:.5 C4:1 | '
          'G2:.5 D3 G3 D4 C3 G3 E4:1 | D3:.5 A3 D4 F4:1.5 A3:1', .72)
    s.hit('guitar', 7, 'r:2 F4:.5 D4 Bb3:1 | A3:1 C4:.5 F4 A4:1 C4:1 | '
          'G3:1 D4:.5 Bb4 G4:1 E4:1 | F4:1 D4:.5 A3 D3:2', .62)
    s.beat('war', 7, 4, '9... .... .... 5... | 8... .... ..6. .... | 9... .... 7... .... | 8... .... .... ....',
           dyn=[.82, .72, .87, .76], rate=.79)
    s.beat('wood', 8, 2, '.... 6... .... 7.4. | .... 7... .... 6...', dyn=[.65, .76, .66], rate=.93)
    s.beat('rattle', 8, 2, '5.3. 6.34 5.3. 7.4.', dyn=[.61, .79, .58])
    s.hit('bells', 9, 'r:2 C5:2 | D5:4', .40)

    # The singer returns to the road. A horn sounds the first major
    # third, which lingers in the guitar after the voices stop.
    s.line('horn', 11, 'r:2 Bb3:2 | D4:3 A3:1 | F#3:3 r:1', [.23, .42, .44, .32, .14])
    s.line('choir', 11, 'F4:2 D4:2 | G4:2 F4:1 E4:1 | D4:3 r:1', [.43, .54, .34, .17], art='solo')
    s.line('basses', 11, 'Bb1:4 | D2:7 r:1', [.27, .34, .26, .13])
    s.line('sub', 11, 'Bb1:4 | D1:8', [.47, .57, .40, .14])
    s.hit('nylon', 11, 'Bb2:.75 F3:.25 A3:.5 D4:1 Bb3:.5 F3:1 | D3:.5 G3 Bb3 D4:1 G3:.5 A3:1 | '
          'D3:.5 A3 F#4:1 D4:2 | r:1 D3:.5 A3 D4:2', .57)
    s.line('solo', 13, 'r:1 D3:1.5 E3:.5 A3:4 r:1', [.29, .51, .43, .19], shape=.07)
    return s


PIECES = {
    'setOut': set_out, 'fight': steel, 'keeper': keepers,
    'boss1': warden1, 'boss2': warden2, 'boss3': warden3, 'wayDown': way_down,
}
