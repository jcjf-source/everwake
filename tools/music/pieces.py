"""The music: seven pieces made of one theme and one motif.

**The theme** rises by a step and a fourth (D E A), looks further each time it tries, and comes
home. **The warden's motif** is the same shape with each step a semitone short (D Eb Ab): the
theme, frozen. In the last of the warden's pieces the motif is opened, one semitone at a time,
until it is the theme again, and `The Way Down` says so once more, quietly.

Everything is written in D minor, and moved by `step` for pieces (or parts of them) in other keys.
"""
from score import Piece

# The theme, in two halves; `RISE` is its second half when it ends high.
CALL = 'D4:1.5 E4:.5 A4:2 | G4:1.5 F4:.5 E4:1 C4:1 | D4:1.5 F4:.5 C5:2 | Bb4:1 A4:1 G4:1 A4:.5 C5:.5'
HOME = 'D5:3 C5:.5 Bb4:.5 | A4:1.5 Bb4:.5 C5:1 F4:1 | G4:1.5 A4:.5 Bb4:1 E4:1 | D4:4'
RISE = 'D5:3 E5:.5 F5:.5 | C5:1.5 Bb4:.5 A4:1 F4:1 | G4:1.5 A4:.5 Bb4:1 C5:1 | D5:4'
CALL_H = 'Dm:4 | C:4 | Bb:2 F:2 | Gm:2 C:2'
HOME_H = 'Bb:4 | F:4 | Gm:3 C:1 | Dm:4'
RISE_H = 'Bb:4 | F:4 | Gm:3 C:1 | Dm:4'
# What lies under `RISE`, for horns, where the tune is too high for them.
UNDER = 'F4:3 G4:.5 A4:.5 | F4:2 C4:2 | D4:1.5 F4:.5 G4:1 E4:1 | F4:4'
# At half pace there is room for another chord.
SLOW_H = 'Dm:8 C:8 Bb:4 F:4 Gm:2 F/A:2 C:4'
# The road: the theme's other side, which falls and gets up again.
ROAD = 'D5:1 C5:.5 Bb4:.5 F4:2 | A4:1 G4:.5 F4:.5 C4:2 | G4:.5 A4:.5 Bb4:1 D5:2 | C5:1.5 Bb4:.5 G4:2'
ROAD2 = 'D5:1 C5:.5 Bb4:.5 F5:2 | E5:.5 D5:.5 C5:1 A4:2 | Bb4:1 D5:1 C5:1 Bb4:1 | A4:4'
ROAD_H = 'Bb:4 | F:4 | Gm:4 | C:4'
ROAD2_H = 'Bb:4 | C:2 F:2 | Gm:4 | Asus4:2 A:2'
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
    s = Piece('Set Out', bpm=92, beats=4, bars=66, loop=False, hall=5.1, seed=3, level=-16.9, wet=1, tail=4.5)
    s.tempo = [(0, 0.95), (4, 0.97), (12, 1.0), (35, 1.0), (36, 0.97), (40, 0.97), (43, 0.97), (44, 1.0), (60, 1.0), (63, 0.95), (64, 0.84), (66, 0.74)]
    # Let the second note of the call hang as a ninth over the minor chords.
    walk = 'Dmadd9:4 | C:4 | Bb:2 F:2 | Gm9:2 C:2'
    s.chords(0, 'Dsus2 Bbmaj7/D Dsus2 C')
    for bar in (4, 12, 28):
        s.chords(s.chords(bar, walk), HOME_H)
    s.chords(s.chords(20, ROAD_H), 'Bb:4 | C:2 F:2 | Gm:2 Cm:1 Gm:1 | Asus4:2 A:2')
    s.chords(36, 'Bbmaj7 Cadd9 Am7 Dm Bb C D Bsus4:2 B:2')

    # Before dawn. The pattern of the thumb is what the war drums will
    # take up later. First the horn calls across the open strings.
    first = ('D3:.5> A3 E4 D4:1 A3:.5 D4:1 | D3:.5 F3 A3 D4:1 F4:.5 A3:1 | '
             'D3:.5 A3 D4 E4:1 A3:.5 E4:1 | C3:.5 G3 C4 E4:1 C4:.5 G3:1')
    s.hit('nylon', 0, first, .55)
    s.line('sub', 0, 'D1:12 | C1:4', [.41, .56, .49, .61, .51])
    s.line('basses', 0, 'D2:7 r:1 | D2:4 C2:3 r:1', [.22, .36, .27, .38, .26])
    s.line('cellos', 0, 'A2:6 r:2', [.19, .32, .17])
    s.line('horn', 0, 'r:1 D4:1 E4:.5 A4:1.5 | F4:2 D4:1 r:1', [.26, .52, .44, .23])
    s.line('solo', 1, 'r:2 F3:1 A3:1 | E3:2 D3:1 A2:1 | C3:1.5 E3:.5 G3:1 r:1',
           [.26, .48, .41, .52, .32])
    s.beat('taiko', 0, 4, '8... .... .... .... | .... ..4. .... 5...', dyn=[.48, .55, .46], rate=.91)

    # One voice sets out. The fingers keep the same strings under the
    # changing chords. There is only a hum in the distance to answer.
    fingers = ('D3:.5 A3 E4 F4:1 A3:.5 D4:1 | C3:.5 G3 C4 E4:1 C4:.5 G3:1 | '
               'Bb2:.5 F3 D4 F4 A2 C4 F4:1 | G2:.5 D3 A3 D4 C3 G3 E4:1')
    home = ('Bb2:.5 F3 Bb3 D4:1 F3:.5 D4:1 | F2:.5 C3 F3 A3:1 C4:.5 F4:1 | '
            'G2:.5 D3 G3 Bb3:1 D4:.5 C4:1 | D3:.5 A3 D4 F4:1 D4:.5 r:1')
    s.hit('nylon', 4, fingers, .53)
    s.hit('nylon', 8, home, .50)
    s.line('solo', 4, CALL, [.49, .64, .55, .67, .57], up=-12)
    s.line('solo', 8, HOME, [.65, .56, .63, .40], up=-12)
    s.line('choir', 6, 'F4:4 | D4:2 G4:2 | F4:6 C4:2 | D4:3 C4:1 | A3:3 r:1',
           [.19, .45, .39, .50, .23], art='hum')
    s.line('horn', 8, 'r:2 D4:2 | C4:2 F3:1 r:1 | G3:3 E3:1 | F3:2 r:2', [.22, .42, .30, .39, .19])
    s.bass('sub', 4, 8, [.51, .58, .49, .61, .45], lo='C1')
    s.bass('basses', 4, 8, [.28, .38, .31, .42, .23], lo='E1')
    s.figure('cellos', 6, 6, 'b> . . 2 b . . 1 | b . 2 . 0 . . .', dyn=[.26, .37, .28], lo='E2', art='pizz')
    s.beat('taiko', 4, 8, '8... ..4. .... 5... | .... .... 6... ..3.', dyn=[.51, .62, .56, .66, .48], rate=.91)

    # A second walker. The call passes to the horn. The first player is
    # already singing across it, staying high when the call comes home.
    s.line('horn', 12, CALL, [.38, .54, .48, .58], up=-12)
    s.line('horn', 16, HOME, [.59, .53, .58, .36], up=-12)
    s.line('solo', 12, 'A3:1.5 D4:.5 F4:1 E4:.5 D4:.5 | C4:2 G3:1 E3:1 | '
           'F3:1 Bb3:1 A3:1 F3:1 | D4:2 C4:1 r:1', [.43, .60, .55, .65, .35])
    s.line('solo', 16, 'r:1 F3:.5 Bb3:.5 F4:2 | C4:2 A3:1 F3:1 | '
           'D3:1 G3:1 D4:1 C4:1 | A3:2 F3:1 r:1', [.39, .61, .51, .64, .33])
    s.line('violas', 12, 'D4:4 | G3:4 | F3:4 | G3:2 C4:2 | Bb3:4 | C4:4 | D4:3 C4:1 | A3:3 r:1',
           [.17, .29, .24, .35, .21], art='trem')
    s.line('choir', 14, 'D4:2 F4:2 | G4:4 | Bb3+F4:4 | C4+F4:4 | G3+D4:3 G3+C4:1 | A3+D4:3 r:1',
           [.23, .42, .48, .41, .53, .27], art='hum')
    s.hit('guitar', 12, 'D3:.75 A3:.25 D4:.5 F4:1 A3:.5 E4:1 | C3:.75 G3:.25 C4:.5 E4:1 G3:.5 C4:1 | '
          'Bb2:.5 F3 D4:1 A2:.5 F3 C4:1 | G2:.5 D3 G3:1 C3:.5 G3 E4:1', .56)
    s.hit('guitar', 16, 'Bb2:.75 F3:.25 Bb3:.5 D4:1 Bb3:.5 F4:1 | F2:.75 C3:.25 F3:.5 C4:1 A3:.5 F3:1 | '
          'G2:.5 D3 G3 D4:1 G3:.5 C4:1 | D3:.75 A3:.25 D4:.5 F4:1.5 A3:1', .52)
    s.bass('sub', 12, 8, [.50, .59, .52, .64, .54], lo='C1')
    s.bass('basses', 12, 8, [.31, .43, .36, .47, .29], lo='E1')
    s.figure('cellos', 12, 8, 'b> . 0 2 b . 1 . | b> . . 2 b . . 1', dyn=[.32, .42, .35, .46], lo='E2', gate=.93)
    s.beat('taiko', 12, 8, '8... ..5. .... 6... | 7... ..4. .... ..4.', dyn=[.55, .67, .58, .69], rate=.91)
    s.beat('framedrum', 12, 8, '.... 4... .4.. ...3 | .... 4... .4.. 6..3', dyn=[.44, .64])
    s.swell('swellshort', 20, dyn=.37, seconds=2.6)

    # The road opens. The falling tune turns into a climb, the low strings
    # crossing over from the plucked beat to a single long bow.
    s.line('violins', 20, ROAD, [.42, .55, .50, .60, .47])
    s.line('violins', 24, ROAD2, [.52, .65, .57, .69, .50])
    s.line('solo', 20, 'r:2 F3:1 Bb3:1 | C4:2 A3:1 F3:1 | D3:1 G3:1 Bb3:2 | G3:3 r:1',
           [.32, .54, .44, .59, .34])
    s.line('horns', 24, 'F3:1 Bb3:1 D4:2 | G3:2 A3:1 C4:1 | D4:2 C4:1 D4:1 | E4:2 C#4:1 A3:1',
           [.36, .50, .43, .60, .47])
    s.line('violins2', 22, 'G4:2 D5:2 | E4:2 G4:2 | F4:2 D5:2 | C5:2 F4:2 | D4:2 Eb4:1 G4:1 | E4:4',
           [.21, .36, .29, .44, .33])
    s.pad('choir choir', 20, 8, [.31, .50, .46, .61, .38], lo='G3', hi='A4')
    s.bass('cellos', 20, 8, [.35, .48, .41, .52, .43], lo='E2')
    s.bass('basses', 20, 8, [.39, .48, .43, .54, .46], lo='E1')
    s.bass('sub', 20, 8, [.55, .62, .56, .66, .57], lo='C1')
    s.figure('violas', 20, 8, '0> . 2 3 . 2 0 . | 0 . 2 3 2 . 1 .', dyn=[.32, .43, .36, .47], lo='C3')
    s.figure('guitar', 20, 6, 'b 1 2 4 . 2 3 . | b 2 3 . b 1 3 .', dyn=[.49, .57, .51], lo='F2', art='ring')
    s.hit('guitar', 26, 'G2:.5 D3 G3 Bb3 Eb3 G3 Bb3 D4 | A2:.5 E3 A3 D4 C#4:1 E4:1', .50)
    s.beat('framedrum', 20, 8, '.... 5... .4.. 6..3 | .... 5..3 ..4. ..3.', dyn=[.58, .71])
    s.beat('taiko', 20, 8, '9... ..5. .... 6... | 7... .... ..5. ..4.', dyn=[.64, .73, .66, .77], rate=.91)
    s.beat('bassdrum', 20, 8, '8... .... .... .... | .... .... .... ....', dyn=[.53, .63])
    s.roll('A2', 27, 4, [.17, .59])
    s.swell('swellmid', 28, dyn=.50, seconds=3.8)

    # Everyone walks. One broad horn tune against a slower descent high
    # above. The drums leave a space at the end of every other bar.
    s.line('horns', 28, CALL, [.61, .72, .63, .74, .66], bite=True)
    s.line('horns', 32, HOME, [.76, .67, .71, .41])
    s.line('violins', 28, 'A5:3 F5:1 | G5:2 E5:2 | D5:2 F5:2 | D5:2 C5:2 | '
           'F5:3 D5:1 | C5:2 F5:2 | D5:3 C5:1 | A4:3 r:1', [.37, .53, .44, .59, .47, .23])
    voices = ('D4+A4:4 | G3+C4:2 C4+E4:2 | Bb3+D4:2 C4+F4:2 | G3+D4:2 C4+G4:2 | '
              'Bb3+F4:4 | C4+F4:4 | G3+D4:3 G3+C4:1 | F3+A3:3 r:1')
    s.line('choir', 28, voices, [.43, .61, .54, .67, .58, .29])
    s.line('violins2', 28, 'D5:4 | G4:4 | F4:4 | D4:2 E4:2 | Bb4:4 | F4:4 | G4:3 E4:1 | F4:3 r:1',
           [.27, .42, .37, .46, .35, .18])
    s.figure('violas', 28, 8, '0> 2 3 . 0 2 3 . | 0> . 2 3 0 . 2 3', dyn=[.39, .50, .44, .54, .30], lo='C3')
    s.bass('cellos', 28, 8, [.43, .54, .47, .57, .30], lo='E2')
    s.bass('basses', 28, 8, [.47, .56, .51, .59, .34], lo='E1')
    s.bass('sub', 28, 8, [.59, .67, .61, .70, .48], lo='C1')
    s.beat('taiko', 28, 8, '9... ..6. .... 7... | 8... ..5. ..4. ....', dyn=[.72, .79, .72, .81, .49], rate=.91)
    s.beat('taikohi', 28, 7, '.... .... 4... ..5. | .... 4... .... ..4.', dyn=[.58, .70, .54])
    s.beat('framedrum', 28, 7, '.... 5... .5.. ...4 | .... 5..3 ..5. ....', dyn=[.63, .75, .60])
    s.hit('timpani', 28, 'D3:3 A2:1 | C3:4 | Bb2:2 F2:2 | G2:2 C3:2 | Bb2:4 | F2:4 | G2:3 C3:1 | D3:4', .51)
    s.beat('bassdrum', 28, 8, '9... .... .... .... | .... .... 6... ....', dyn=[.62, .68, .43])

    # A hill, and the land from it. The first player tries those three
    # notes alone. Each answer starts a little nearer the sky.
    s.hit('nylon', 36, 'Bb2:.75 F3:.25 D4:.5 A4:1.5 D4:1 | C3:.5 G3 D4 E4:1 C4:.5 G3:1 | '
          'A2:.75 E3:.25 C4:.5 G4:1 E4:.5 C4:1 | D3:.5 A3 D4 F4:1.5 r:1', .49)
    s.line('solo', 36, 'r:1 F3:1 A3:.5 D4:1.5 | C4:2 G3:1 E3:1 | '
           'A3:1.5 G3:.5 E3:1 C3:1 | D3:2 A3:1 r:1', [.34, .61, .48, .56, .33])
    s.line('choir', 36, 'F4:4 E4:4 | C4:4 D4:3 r:1', [.27, .46, .34, .48, .28], art='hum')
    s.bass('basses', 36, 4, [.27, .34, .28, .37], lo='E1')
    s.bass('sub', 36, 4, [.46, .55, .47, .59], lo='C1')
    s.line('horns', 40, 'Bb3:1.5 C4:.5 F4:2 | C4:1.5 D4:.5 G4:2 | D4:1.5 E4:.5 A4:2 | B3:1.5 C#4:.5 F#4:2',
           [.37, .52, .47, .61, .71])
    s.line('solo', 40, 'r:2 D3:1 F3:1 | E3:1 G3:1 C4:2 | A3:1 D4:1 F#4:2 | E4:2 D#4:1 r:1',
           [.32, .49, .56, .43])
    s.line('violins', 40, 'D5:2 F5:2 | E5:2 G5:2 | F#5:2 A5:2 | E5:2 D#5:2', [.23, .39, .55])
    s.line('violas', 40, 'F3:4 | G3:4 | D4:4 | F#3:4', [.17, .31, .46], art='trem')
    s.bass('basses', 40, 4, [.34, .46, .55], lo='E1')
    s.bass('sub', 40, 4, [.52, .59, .65], lo='C1')
    s.hit('nylon', 40, 'Bb2:.5 F3 Bb3 D4:1 Bb3:.5 F4:1 | C3:.5 G3 C4 E4:1 G3:.5 G4:1 | '
          'D3:.5 A3 D4 F#4:1 A3:.5 D4:1 | B2:.5 F#3 B3 E4 D#4:1 F#4:1', .52)
    s.roll('D3', 42, 4, [.16, .37])
    s.roll('B2', 43, 4, [.34, .61])
    s.beat('taiko', 40, 4, '8... .... ..4. .... | 7... ..4. .... 5..3', dyn=[.48, .62, .74], rate=.91)
    s.swell('swelllong', 44, dyn=.55, seconds=4.8)

    # Full light. A tone higher, in a register the voice can follow.
    s.step = 2
    s.chords(s.chords(44, walk), RISE_H)
    s.chords(s.chords(52, ROAD_H), 'Bb:4 | C:2 F:2 | Gm7:4 | C:4')
    s.chords(60, 'Bb:4 | C:4 | Dm:4 | Csus4:3 C:1 | D:4 | D:4')
    s.line('horns', 44, CALL, [.67, .78, .71, .81, .72], bite=True)
    s.line('horns', 48, UNDER, [.72, .76, .67, .73])
    s.line('violins', 44, 'A4:2 D5:2 | C5:2 G5:2 | F5:2 C5:2 | G4:2 E5:2', [.43, .61, .52, .64])
    s.line('violins', 48, RISE, [.62, .73, .63, .76])
    s.line('violins2', 44, 'D4:4 | G4:4 | D4:2 A4:2 | G4:2 C5:2 | F4:4 | C4:4 | D4:3 E4:1 | A4:4',
           [.32, .47, .42, .51, .43])
    s.line('choir', 44, voices, [.51, .66, .58, .71, .66, .57])
    s.line('choir', 48, 'D5:4 | C5:2 A4:2 | G4:3 G4:1 | D5:4', [.40, .53, .48, .64])
    s.figure('violas', 44, 8, '0> . 2 3 0> 2 3 . | 0 2 3 . 0 . 2 3', dyn=[.43, .55, .48, .58], lo='C3')
    s.bass('cellos', 44, 8, [.48, .57, .50, .61], lo='E2')
    s.bass('basses', 44, 8, [.50, .59, .54, .62], lo='E1')
    s.bass('sub', 44, 8, [.60, .68, .62, .71], lo='C1')
    s.beat('taiko', 44, 8, '9... ..6. .... 7..4 | 9... ..5. 7... ..5.', dyn=[.76, .82, .75, .84], rate=.97)
    s.beat('framedrum', 44, 8, '.... 6..3 .4.. ..4. | .... 5... .4.. 6.3.', dyn=[.64, .75])
    s.beat('taikohi', 44, 8, '.... 4... ..5. .... | .... ...4 .... 5.4.', dyn=[.58, .71])
    s.beat('bassdrum', 44, 8, '9... .... .... .... | 7... .... ..6. ....', dyn=[.66, .72])
    s.hit('timpani', 44, 'D3:2 A2:2 | C3:3 G2:1 | Bb2:2 F2:2 | G2:2 C3:2 | Bb2:4 | F2:4 | G2:3 C3:1 | D3:4', .57)
    s.swell('swellshort', 48, dyn=.42, seconds=2.4)

    # The road a second time. Drop the drums out for one answering
    # phrase, so that the final call can be heard arriving.
    high = 'D5:1 C5:.5 Bb4:.5 F5:2 | E5:.5 D5:.5 C5:1 A4:2 | Bb4:1 D5:1 G5:1 F5:1 | E5:4'
    s.line('violins', 52, ROAD, [.53, .64, .58, .67])
    s.line('violins', 56, high, [.65, .73, .68, .75])
    s.line('solo', 52, ROAD, [.48, .61, .55, .67], up=-12)
    s.line('horns', 54, 'r:2 D4:2 | C4:1 G3:1 E4:2 | F4:2 D4:2 | G4:2 F4:2 | '
           'G4:2 Bb4:2 | C5:2 G4:2', [.37, .60, .54, .70, .74])
    s.line('violins2', 52, 'F4:4 | C4:4 | G4:4 | E4:2 C4:2 | D4:2 Bb4:2 | G4:2 F4:2 | D5:2 Bb4:2 | C5:4',
           [.28, .40, .35, .48, .54])
    s.line('choir', 52, 'D4+Bb4:4 | F4+C5:4 | D4+G4:4 | C4+G4:4 | '
           'D4+F4+Bb4:4 | C4+G4:2 C4+F4+A4:2 | D4+G4+Bb4:4 | E4+G4+C5:4', [.41, .57, .48, .68, .72])
    s.hit('guitar', 52, 'Bb2:.5 F3 D4 F4:1 D4:.5 F3:1 | F2:.5 C3 F3 C4:1 A3:.5 F3:1 | '
          'G2:.5 D3 G3 D4:1 G3:.5 Bb3:1 | C3:.5 G3 C4 E4:1 G3:.5 C4:1', .54)
    s.figure('violas', 54, 6, '0> . 2 3 0> 2 3 . | 0 2 3 . 0 . 2 3', dyn=[.31, .47, .55], lo='C3')
    s.bass('cellos', 52, 8, [.36, .48, .57, .61], lo='E2')
    s.bass('basses', 52, 8, [.39, .52, .48, .62], lo='E1')
    s.bass('sub', 52, 8, [.54, .65, .60, .70], lo='C1')
    s.beat('taiko', 54, 6, '9... ..6. .... 7..4 | 9... ..5. 7... ..5.', dyn=[.62, .77, .81], rate=.97)
    s.beat('bassdrum', 54, 6, '9... .... .... .... | .... .... 7... ....', dyn=[.53, .68, .73])
    s.beat('framedrum', 56, 4, '.... 6..3 .4.. ..4. | .... 5... .4.. 6.3.', dyn=[.65, .74])
    s.roll('C3', 59, 4, [.21, .62])
    s.swell('swellmid', 60, dyn=.51, seconds=3.8)

    # Three calls, then the same three notes alone. The major third
    # stays in the wood of the guitar as the last bow dies away.
    s.line('violins', 60, 'F4:1.5 G4:.5 D5:2 | G4:1.5 A4:.5 E5:2 | D5:1.5 E5:.5 A5:2 | '
           'G5:2 F5:1 E5:1 | D5:4 | F#5:3 r:1', [.61, .76, .79, .56, .29, .13])
    s.line('horns', 60, 'F4:1.5 G4:.5 D4:2 | G4:1.5 A4:.5 E4:2 | D4:1.5 E4:.5 A4:2 | '
           'G4:2 F4:1 E4:1 | F#4:3 r:1', [.64, .77, .81, .56, .20], bite=True)
    s.line('choir', 60, 'Bb3+D4+F4:4 | C4+E4+G4:4 | A3+D4+A4:4 | C4+G4:4 | '
           'D4+F#4+A4:4 | D4+A4:3 r:1', [.57, .69, .74, .51, .25, .11])
    s.line('violins2', 60, 'Bb4:4 C5:4 A4:4 C5:4 A4:4', [.38, .50, .54, .29, .14])
    s.bass('cellos', 60, 5, [.52, .64, .50, .22], lo='E2')
    s.bass('basses', 60, 6, [.56, .66, .54, .32, .11], lo='E1')
    s.bass('sub', 60, 6, [.63, .72, .61, .45, .15], lo='C1')
    s.beat('taiko', 60, 3, '9... ..6. 7... ..5.', dyn=[.79, .85, .73], rate=.97)
    s.beat('bassdrum', 60, 5, '9... .... .... ....', dyn=[.68, .76, .48])
    s.roll('C3', 63, 4, [.39, .60])
    s.roll('D3', 64, 6, [.55, .30, .09])
    s.swell('swellshort', 64, dyn=.43, seconds=2.7)
    s.hit('nylon', 64, 'D3:.5 A3 D4 F#4:1 A3:.5 D4:1 | D3:.5 A3 F#4:1 D4:2', .47)
    s.line('solo', 64, 'r:2 D3:1.5 E3:.5 | A3:4', [.33, .52, .43, .19])
    return s


def steel():
    s = Piece('Steel on the Hill', bpm=140, beats=4, bars=80, over=2, hall=4.1,
              seed=11, level=-16.9, wet=0, tonic='E1', boom=.85)
    s.step = 2
    # Keep the rehearsal numbers of the long score. In performance the
    # two calls are separated by just one advance and one held breath.
    s.chords(0, 'Dm Dm Dmadd9 C | Dm Dm Bb C')
    s.chords(8, 'Dm C Bb:2 F:2 Gmadd9:2 C:2 | Bb:4 C:4 Gmadd9:3 A:1 Dm:4')
    s.chords(24, 'Bb C Dm Dm/C | Bb C Gm A')
    s.chords(32, 'Dm Eb/D Dmadd9 Eb/D')
    s.chords(40, 'Bb C Asus4 A')
    # The ninth on the first chord and the suspension over C belong
    # to the original call, drawn out to twice its earlier length.
    s.chords(44, 'Dmadd9 Dm | C:3 Csus4:1 C:4 | Bb:4 F:4 | Gm:2 F/A:2 C6:4')
    s.chords(52, 'Bb:6 C/Bb:1 F/Bb:1 | F:3 Fsus4:1 F:4 | Gm:3 F/G:1 Gm:2 C:2 | Dm:8')
    s.chords(60, 'Dm Dm Dm Bb7/D')
    s.chords(76, 'Bb C Gm A')

    # Three, three, two. Leave the last accent to the other side of
    # the circle every second bar. One low drum carries the downbeat.
    stride = '9... ..6. .... 7... | 8... .... ..6. .5..'
    answer = '.... 5... .5.. .... | ..4. ..7. .... ..6.'
    bow = 'b> . . b . 2 3 . | b> . 0 2 . . b 2'
    run = 'b> . . b . . 2 . b . 0 0 2 . . . | b> . 0 0 . . 2 . b . . b 2 . 0 .'
    # Written in D, sounding in E. The opening six pitches are the
    # six strings of an E minor guitar chord. Stop the low strings early.
    open_hand = ("D2:.5>' A2:.5' D3:.5 F3:.5 A3:1 D4:.5 A3:.5 | "
                 "D2:.5' A2:.5 D3:.5 A3:1 D4:.5 A3:.5' F3:.5'")
    climb = ("Bb2:.5>' F3 Bb3 D4:1 F3:.5 Bb3:.5 D4:.5 | "
             "C3:.5>' G3 C4 E4:1 C4:.5' G3:.5 E4:.5'")

    # The charge begins close to the ground. The cello gets halfway
    # through the call before the horns answer it across the hill.
    s.line('sub', 0, 'D1:12 C1:4 | D1:8 Bb0:4 C1:4', [.57, .65, .58, .64, .69])
    s.line('basses', 0, 'D2:7 r:1 | D2:4 C2:4 | D2:7 r:1 | Bb1:4 C2:4', [.54, .47, .58, .48, .63])
    s.figure('cellos', 0, 8, bow, lo='C2', dyn=[.68, .57, .63, .71])
    s.hit('guitar', 0, open_hand, .77)
    s.hit('guitar', 2, "D2:.5' A2 D3 A3:1 E4:.5 D4:.5 A3:.5 | C3:.5' G3 C4 E4:1 C4:.5 G3:1", .67)
    s.hit('guitar', 4, open_hand, .70)
    s.hit('guitar', 6, climb, .73)
    s.line('solo', 2, 'D3:1.5 E3:.5 A3:2 | G3:1 F3:.5 E3:.5 C3:2 | D3:2 A2:1 D3:1 | F3:2 D3:1 r:1',
           [.54, .71, .63, .68, .42])
    s.line('violas', 4, 'A3:6 F3:2 | Bb3:4 C4:3 r:1', [.24, .39, .50, .38], art='trem')
    s.line('horns', 6, 'r:1 D4:2 F4:1 | E4:1.5 C4:.5 G3:1 r:1', [.37, .61, .53, .31])
    s.beat('taiko', 0, 6, stride, dyn=[.90, .76, .82, .84], rate=.92)
    s.beat('taiko', 6, 2, '9... ..6. .... 7... | 8... ..5. 7... ..65', dyn=[.82, .90], rate=.92)
    s.beat('framedrum', 0, 8, answer, dyn=[.57, .70, .79])
    s.beat('anvil', 0, 1, '6... .... .... ....', dyn=.63, rate=.86)
    s.beat('tomlow', 4, 4, '.... 6... ..5. .... | .... 6... .... 5..4', dyn=[.58, .76])
    s.swell('swellshort', 8, dyn=.57, seconds=1.8)

    # The quick, broken call. Hand its upper half to the bows.
    first = ('D4:.5> r:.5 D4:.5 E4:.5 A4:2 | G4:1 F4:.5 E4:.5 C4:2 | '
             'D4:.5> r:.5 D4:.5 F4:.5 C5:2 | Bb4:1 A4:1 G4:1 E4:1')
    second = ('D5:2 C5:.5 Bb4:.5 F4:1 | C5:2 Bb4:.5 A4:.5 G4:1 | '
              'Bb4:1 A4:1 G4:1 E4:1 | D4:3 r:1')
    s.line('horns', 8, first, [.68, .79, .65, .78, .62])
    s.line('violins', 12, second, [.66, .70, .64, .73, .44])
    s.line('horn', 12, 'F3:2 Bb3:2 | E3:2 G3:2 | D4:3 C#4:1 | A3:3 r:1', [.35, .50, .54, .29])
    s.line('violins2', 8, 'r:2 A4:2 | G4:3 E4:1 | F4:4 | D4:2 C4:2', [.22, .45, .39, .53, .38])
    s.line('choir', 11, 'r:2 C4:2 | D4+F4:4 | E4+G4:4 | D4:3 E4:1 | F4:3 r:1',
           [.26, .54, .61, .56, .33], art='hum')
    s.figure('cellos', 8, 8, run, step=.25, lo='C2', dyn=[.62, .69, .60, .71, .62])
    s.line('violas', 12, 'D4:2 Bb3:2 | C4:2 E4:2 | G3:3 A3:1 | F3:3 r:1', [.38, .52, .44, .32])
    s.bass('basses', 8, 8, [.52, .60, .55, .63, .51], lo='F1')
    s.bass('sub', 8, 8, [.62, .68, .60, .69, .59], lo='C1')
    s.beat('bassdrum', 8, 1, '9... .... .... ....', dyn=.76)
    s.beat('taiko', 8, 2, '.... ..6. .... 8... | 8... .... ..6. .5..', dyn=.85, rate=.92)
    s.beat('taiko', 10, 6, stride, dyn=[.90, .82, .91, .80], rate=.92)
    s.beat('taikohi', 8, 8, answer, dyn=[.68, .80, .73, .85])
    s.beat('frametap', 8, 8, '..3. .4.. .4.. ..45 | ..3. .4.. 5... .4.3', dyn=[.63, .80])
    s.hit('timpani', 14, 'r:2 G2:1 A2:1 | r:2 A2:1 D3:1', .59)

    # The advance. A new, falling answer in the solo cello, taken up
    # by the strings. Stop the last drum a beat before the breath.
    s.line('solo', 24, 'D4:2.5 C4:.5 Bb3:1 | G3:2 E3:1 C3:1 | D3:1.5 A3:.5 F3:2 | A3:2 C4:1 r:1',
           [.66, .74, .61, .70, .62, .45])
    s.hit('guitar', 24, climb, .73)
    s.hit('guitar', 26, "D2:.5' A2 D3 A3:1 F3:.5 D3 A2' | C3:.5' F3 A3 D4:1 C4:.5 A3' F3", .69)
    s.line('choir', 24, 'Bb3+D4:4 | C4+E4:4 | A3+F4:4 | C4+F4:3 r:1', [.44, .63, .56, .65, .41])
    s.line('violins', 28, 'D5:2.5 C5:.5 Bb4:1 | G4:2 E4:1 G4:1 | D5:2 Bb4:2 | C#5:3 r:1',
           [.59, .68, .62, .71, .37])
    s.line('horns', 28, 'F4:3 D4:1 | E4:2 C4:2 | G3:2 D4:2 | E4:3 r:1', [.48, .68, .59, .72, .34])
    s.line('violins2', 27, 'r:2 A4:2 | F4:4 G4:4 | Bb4:2 G4:2 | A4:3 r:1', [.26, .44, .53, .42, .21])
    s.figure('cellos', 24, 6, bow, lo='C2', dyn=[.62, .55, .63, .70])
    s.line('cellos', 30, 'G2:1.5^ D3:.5 Bb2:2 | A2:2^ E3:1 r:1', [.64, .73, .49])
    s.figure('violas', 28, 4, '0 . 2 3 . 2 1 . | 0 . 2 3 2 . . .', lo='C3', dyn=[.45, .59, .65, .51])
    s.bass('basses', 24, 8, [.48, .57, .51, .63, .53], lo='F1')
    s.bass('sub', 24, 8, [.60, .65, .59, .68, .57], lo='C1')
    s.beat('taiko', 24, 6, '9... .... 7... ..5. | 8... ..6. .... 7..4', dyn=[.80, .86, .75, .89], rate=.92)
    s.beat('taiko', 30, 2, '9... ..6. 8... ..7. | 9... 6... 7... ....', dyn=[.85, .93, .77], rate=.92)
    s.beat('framedrum', 24, 6, '.... 6..4 .... 5... | .... 6... ..5. ..4.', dyn=[.65, .78, .86])
    s.beat('tomlow', 28, 3, '.... 6... .5.. ..6. | .... 6... ..6. ....', dyn=[.62, .78])
    s.swell('swellmid', 28, dyn=.54, seconds=2.7)

    # Eyes on one another. The cello leans up a semitone from the
    # open string, and the other guitar answers from across the room.
    s.line('sub', 32, 'D1:16', [.52, .46, .49, .56])
    s.line('basses', 32, 'D2:4 Bb1:3 r:1 | D2:4 Bb1:3 r:1', [.31, .40, .25, .36, .27])
    s.line('solo', 32, 'r:.5 D3:1.5 A3:2 | Bb3:1.5 G3:.5 Eb3:1 D3:1 | '
           'F3:1.5 E3:.5 D3:1 A2:1 | Bb2:.5 Eb3:1.5 G3:2', [.41, .62, .67, .53, .58, .49, .63])
    s.line('solo', 40, 'F3:2 D3:1 Bb2:1 | C3:1.5 E3:.5 G3:2 | A3:1 E3:1 D3:2 | C#3:2 A2:1 r:1',
           [.60, .49, .64, .68, .56, .41])
    s.hit('nylon', 32, "D2:1' A2:.5' D3 F3:1 A3:1' | D2:1' Bb2:.5 Eb3' G3:1 Bb3:1'", .59)
    s.hit('nylon', 34, "D2:.5' A2' D3 E3' F3:1 A3:1 | D2:.5' Bb2 Eb3' G3 Bb3:1 G3:1", .61)
    s.line('violas', 33, 'r:2 G3:2 | A3:4 | G3:3 r:1', [.19, .32, .26, .15], art='trem')
    s.beat('framedrum', 33, 3, '.... ..5. .... 4... | 6... .... ..4. ....', dyn=[.44, .60])
    s.hit('guitar', 40, climb, .70)
    s.hit('guitar', 42, "A2:.5' E3 A3 D4 E4 D4' A3 E3 | A2:.5' E3 A3 C#4 E4' C#4' r:1", .74)
    s.bass('basses', 40, 4, [.35, .46, .58], lo='F1')
    s.bass('sub', 40, 4, [.55, .63, .68], lo='C1')
    s.figure('cellos', 40, 4, bow, lo='C2', dyn=[.38, .51, .64])
    s.line('horns', 41, 'r:2 C4:2 | E4:3 D4:1 | C#4:3 r:1', [.22, .41, .58, .49])
    s.line('choir', 42, 'A3+D4:4 | A3+C#4:4', [.24, .50, .64])
    s.beat('taiko', 40, 4, '7... .... .... 5... | 8... ..6. .... 6..5 | 8... ..6. 7... ..7. | 9... .... 7.65 ....',
           dyn=[.60, .68, .76, .88], rate=.92)
    s.roll('A2', 42, 7, [.20, .40, .70])
    s.swell('swellmid', 44, dyn=.62, seconds=3.2)

    # The entire call in broad strokes over the same running feet.
    # The higher strings wait for the second half to sing the rise.
    s.line('horns', 44, stretch(CALL, 2), [.70, .83, .72, .82, .73], shape=.04)
    s.line('horns', 52, stretch(UNDER, 2), [.75, .82, .72, .86, .70], shape=.04)
    s.line('violins', 44, 'r:2 D5:2 | F5:3 D5:1 | C5:4 G4:2 C5:2 | D5:4 | A4:2 F5:2 | D5:2 C5:4 G4:2',
           [.22, .54, .45, .58, .49, .62, .51])
    s.line('violins', 52, stretch(RISE, 2), [.65, .76, .66, .74, .79, .62], shape=.04)
    s.line('violins2', 48, 'F4:4 A4:4 | G4:2 F4:2 | E4:3 r:1', [.35, .49, .54, .38])
    s.line('violins2', 52, 'Bb4:4 | D4:2 E4:1 F4:1 | F4:4 C4:4 | D4:3 F4:1 | G4:2 E4:2 | A4:6 F4:2',
           [.47, .55, .46, .58, .63, .43])
    s.line('trombones', 44, 'D3:3^ r:1 | A2:4 | C3:3 r:1 | G2:3 r:1', [.53, .62, .49, .39])
    s.line('trombones', 52, 'Bb2:3^ r:1 | F3:2 G3:1 A3:1 | C3:4 | F2:3 r:1',
           [.54, .64, .51, .45])
    s.line('trombones', 57, 'G2:2 C3:2 | D3:4^ A2:2 r:2', [.43, .61, .68, .36])
    s.line('choir', 45, 'A3:4 | G3:8 | Bb3:4', [.32, .56, .51, .63], art='hum')
    s.line('choir', 49, 'A3+F4:4 | G3+D4:2 A3+F4:2 | C4+G4:3 r:1', [.48, .62, .68, .54])
    s.line('choir', 52, 'Bb3+D4+F4:4 | Bb3+D4+F4:2 G3+C4+G4:1 A3+C4+F4:1 | '
           'F3+C4+F4:4 | A3+C4+F4:4', [.57, .73, .65, .71, .60])
    s.line('choir', 56, 'G3+D4+Bb4:3 A3+C4+F4:1 | Bb3+D4+G4:2 C4+E4+G4:2 | '
           'A3+F4+A4+D5:6 r:2', [.63, .73, .80, .74, .42])
    s.figure('cellos', 44, 8, run, step=.25, lo='C2', dyn=[.67, .72, .63, .71])
    s.figure('cellos', 52, 6, bow, lo='C2', dyn=[.70, .64, .72, .75])
    s.line('cellos', 58, 'D2:1.5^ A2:.5 D3:2 | A2:1.5 F2:.5 D2:1 r:1', [.66, .75, .61, .49])
    s.figure('violas', 52, 6, '0 . 2 3 . 2 0 2 | 0 . . 2 0 2 . 3', lo='C3', dyn=[.50, .61, .52, .69])
    s.bass('sub', 44, 16, [.66, .69, .63, .70, .67, .73, .62], lo='C1')
    s.bass('basses', 44, 16, [.58, .64, .55, .65, .59, .69, .51], lo='F1')
    s.beat('taiko', 44, 8, stride, dyn=[.91, .83, .90, .85, .93], rate=.92)
    s.beat('taikohi', 44, 8, answer, dyn=[.73, .81, .74, .85])
    s.beat('anvil', 44, 8, '.... .... 6... .... | .... .... .... ....', dyn=[.67, .74], rate=.86)
    s.beat('bassdrum', 52, 1, '9... .... .... ....', dyn=.83)
    s.beat('taiko', 52, 2, '.... ..7. .... 8... | 9... ..6. 7... ..65', dyn=.88, rate=.92)
    s.beat('taiko', 54, 6, '9... ..7. .... 8... | 9... 5... ..7. ..5.', dyn=[.88, .94, .97, .79], rate=.92)
    s.beat('tomlow', 52, 8, '.... 6... .5.. ..6. | ..5. ..7. .... 5...', dyn=[.71, .82, .76])
    s.beat('framedrum', 52, 6, answer, dyn=[.72, .89, .83])
    s.swell('swellshort', 52, dyn=.59, seconds=2.1)
    s.swell('swellshort', 58, dyn=.65, seconds=1.9)

    # Steel alone. Put the low chromatic pickup on a higher course
    # for the player who has already reached the open sixth string.
    riff = 'D2:.5> D2:.5 r:.5 F2:.5 r:.5 D2:.5 Ab2:.5 G2:.5 | D2:.5> D2:.5 r:.5 F2:.5 r:.5 D2:.5 C2:.5 C#2:.5'
    s.line('cellos', 60, riff + ' | ' + riff, [.68, .73, .65, .77], up=12, art='short')
    s.hit('guitar', 60, "D2:.5>' D2' r F2' r D2' Ab2' G2' | D2:.5>' D2' r F2' r D2' C3' C#3'", .80)
    s.hit('guitar', 62, "D2:.5>' D2' r F2' r D2' Ab2' G2' | D2:.5>' D2' r F2' r D2' C3' C#3'", .82)
    s.line('sub', 60, 'D1:16', [.62, .66, .57, .67])
    s.line('basses', 60, 'D2:3 r:1 | D2:2 A1:1 r:1 | D2:3 r:1 | D2:3 r:1', [.56, .47, .59, .64])
    s.beat('taiko', 60, 4, '9.5. ..7. .... 8... | 9... ..6. ..5. ....', dyn=[.88, .80, .92], rate=.92)
    s.beat('anvil', 60, 4, '.... .... 8... .... | .... .... 7... ..5.', dyn=[.71, .83], rate=.86)

    # The turn. Pull the last beat out from under the horns so the
    # opening stroke lands cleanly, even on the second circuit.
    s.line('horns', 76, 'D4:1.5 F4:.5 Bb3:2 | E4:1.5 G4:.5 C4:2 | Bb3:1 D4:1 G4:2 | E4:2 C#4:1 r:1',
           [.57, .75, .67, .81, .64])
    s.line('violins', 77, 'r:2 G4:1 C5:1 | D5:1 Bb4:.5 G4:.5 D4:2 | E4:1 A4:1 C#5:1 r:1',
           [.24, .56, .64, .61, .41])
    s.figure('cellos', 76, 2, run, step=.25, lo='C2', dyn=[.62, .71])
    s.line('cellos', 78, 'G2:1^ Bb2:.5 D3:.5 G3:2 | A2:1^ C#3:1 E3:1 r:1', [.62, .74, .61])
    s.bass('sub', 76, 4, [.62, .68, .61], lo='C1')
    s.bass('basses', 76, 4, [.52, .62, .47], lo='F1')
    s.hit('guitar', 76, climb, .76)
    s.beat('taiko', 76, 2, stride, dyn=.88, rate=.92)
    s.beat('taiko', 78, 2, '9... ..7. 8... ..6. | 9... 7.65 8... ....', dyn=[.88, .95, .82], rate=.92)
    s.beat('tomlow', 76, 3, answer, dyn=[.65, .79])
    s.roll('A2', 79, 3, [.35, .73])
    s.swell('swellshort', 80, dyn=.50, seconds=1.7)
    s.keep((0, 8), (8, 16), (24, 32), (32, 36), (40, 44), (44, 60), (60, 64), (76, 80))
    return s


def keepers():
    s = Piece('Keepers of the Seals', bpm=76, beats=4, bars=40, over=2, hall=5.0, seed=21, level=-16.9, wet=1, tonic='C1', boom=1.45)
    s.step = -2
    for bar in (0, 4, 8, 28, 32):
        s.chords(bar, WARD_H)
    s.chords(12, 'Dm:4 | Eb/D:4 | Bb7/D:4 | Gm/D:2 A:2 | Dm:4 | Bb:4 | Gm:4 | A:4')
    s.chords(20, 'Dm:4 | Dm:2 Bb7/D:2 | Eb/D:4 | Dm:4 | Gm/D:4 | Ddim7:4 | Eb:4 | A:4')
    s.chords(36, 'Dm:4 | Bb:4 | Gm:4 | Eb:2 A:2')
    # The keepers' three strokes, a beat and a half apart. Leave the
    # second one to the fingers while the first skin is still ringing.
    stride = '9... ..5. .... 7... | 8... .... ..5. 7..4'
    stone = 'D3:1.5 Eb3:.5 Ab3:1 F3:.5 D3:.5 | G3:2 Bb3:1 G3:.5 Eb3:.5'
    s.line('sub', 0, 'D1:8 | D1:6 A1:2', [.55, .64, .51, .61, .54])
    s.line('trombones', 0, 'D3:1^ r:1 D3:1 Ab2:1 | G2:2 r:2', [.68, .53, .38])
    s.line('basses', 0, 'D2:1^ r:1 D2:2 | D2:2.5 r:1.5 | D2:1 r:1 D2:2 | D2:2 A1:2', [.56, .47, .44, .55])
    s.line('solo', 0, stone, [.52, .72, .60, .70, .55])
    s.line('solo', 2, 'D3:1.5 A3:.5 B3:1 Ab3:1 | G3:1 D4:1 C#4:1 A3:.5 r:.5', [.48, .7, .63, .72, .43])
    s.hit('nylon', 0, 'D3:.5> A3 F4 A3 Bb3:1 Ab4:.5 F4 | D3:.5 G3 Bb3 D4:1 G3:.5 Eb4:1', .67)
    s.hit('nylon', 2, 'D3:.5 A3 F4:1 Ab3:.5 D4 B3:1 | G3:.5 D4 Bb3:1 A3:.5 E4 C#4:1', .62)
    s.line('horn', 2, 'r:2 F4:1 D4:1 | Bb3:2 E4:1 C#4:.5 r:.5', [.26, .49, .42, .60, .33])
    s.line('choir', 2, 'F4:4 | D4:2 C#4:2', [.24, .55, .38], art='hum')
    s.beat('taiko', 0, 4, stride, dyn=[.88, .75, .83], rate=.93)
    s.beat('framedrum', 1, 3, '.... 5... .... ..6. | .... 5... .5.. ..4.', dyn=[.65, .8])
    s.beat('gong', 0, 1, '8... .... .... ....', dyn=.68, rate=.85)
    s.hit('bells', 2, 'D5:4', .51)

    # The stone stands. The trombones straighten the player's lament
    # back into the warden's exact intervals over a low, unmoving C.
    s.bass('sub', 8, 14, [.6, .55, .64, .58, .68, .58, .4], lo='C1')
    s.line('trombones', 8, WARD, [.62, .7, .58, .74, .65], bite=True)
    s.figure('cellos', 8, 4, 'b> . 2 . 0 . 2 . | b> . . 2 b . 2 .', lo='C2', dyn=[.48, .55, .49, .59])
    s.hit('nylon', 8, 'D3:.5 A3 F4:1 Bb3:.5 F4 Ab4:1 | D3:.5 G3 D4:1 G4:1 Eb4:.5 Bb3', .65)
    s.line('violas', 8, 'F3:2 Bb3:2 | D4:3 G3:1 | A3:2 Ab3:2 | Bb3:2 A3:2', [.32, .44, .4, .49], art='trem')
    s.line('horns', 9, 'r:2 D4:1 G4:1 | F4:2 D4:1 F4:1 | G4:2 E4:1 r:1', [.36, .58, .51, .67, .39])
    s.line('violins', 10, 'A4:2 B4:1 Ab4:1 | G4:2 A4:1 E5:1', [.2, .39, .45, .52])
    s.line('choir', 10, 'D4+F4:4 | D4+G4:2 C#4+E4:2', [.37, .55, .63], art='hum')
    s.beat('taiko', 8, 4, '9... ..6. .... 7.4. | 9... .... 7..5 ..6.', dyn=[.82, .78, .88], rate=.93)
    s.beat('taikohi', 8, 4, '.... 5... ..6. .... | .... 5... .... 5.34', dyn=[.65, .8])
    s.beat('anvil', 8, 3, '.... .... 7... .... | .... .... .... ....', dyn=.77, rate=.84)
    s.roll('A2', 11, 2, [.21, .67], at=2)
    s.swell('swellmid', 12, dyn=.49, seconds=3.5)

    # Thorn. The horns can still sing the travelling call. It comes
    # back a semitone short as each new shoot winds around the melody.
    s.line('horns', 12, 'D4:1.5 E4:.5 A4:2 | G4:3 F4:.5 Eb4:.5 | D4:1.5 F4:.5 Ab4:2 | G4:2 E4:1 C#4:.5 r:.5',
           [.64, .79, .63, .72, .76, .53])
    s.line('choir', 12, 'D4+A4:4 | G4+Bb4:3 r:1 | D4+Ab4:4 | Bb3+D4:2 A3+E4:2', [.54, .7, .49, .72, .62])
    s.line('violins', 12, 'r:2 D5:1.5 F5:.5 | Bb5:2 G5:2 | Ab5:1.5 F5:.5 D5:2 | Bb4:2 C#5:2',
           [.22, .48, .53, .41, .49])
    s.line('violins2', 12, 'A4:4 | Bb4:3 G4:1 | F4:2 Ab4:2 | G4:2 A4:2', [.31, .49, .38, .43], art='trem')
    s.line('basses', 12, 'D2:3 r:1 | D2:4 | D2:3 r:1 | D2:2 A1:2', [.51, .45, .55, .49])
    s.figure('cellos', 12, 4, 'b> . 2 3 . 2 b . | b> . 2 . b> . 1 2', lo='C2', dyn=[.52, .57, .49, .57])
    s.line('solo', 16, 'A3:1.5 Bb3:.5 D4:2 | F4:1.5 D4:.5 Bb3:1 D4:1 | '
           'Bb3:1.5 A3:.5 G3:1 D4:1 | E4:1.5 C#4:.5 A3:1 r:1', [.56, .78, .66, .71, .59, .41])
    s.line('horns', 16, 'r:2 D3:1 A3:1 | Bb3:2 F4:2 | G4:2 D4:2 | A4:2 C#4:1 r:1', [.36, .56, .48, .64, .71, .35])
    s.hit('nylon', 16, 'D3:.5 A3 F4:1 D4:.5 A3 F4:1 | Bb2:.5 F3 D4:1 Bb3:.5 F3 D4:1', .68)
    s.hit('nylon', 18, 'G2:.5 D3 D4:1 G4:.5 D4 Bb3:1 | A2:.5 E3 C#4:1 E4:1 A3:1', .63)
    s.bass('basses', 16, 4, [.44, .56, .51, .60], lo='C2')
    s.line('violas', 16, 'F3:2 A3:2 | F3:3 D4:1 | G3:2 D4:2 | C#4:3 r:1', [.31, .43, .37, .48, .25])
    s.line('violins', 17, 'r:2 D5:1 F5:1 | G5:2 Bb5:2 | A5:3 r:1', [.25, .49, .54, .41, .23])
    s.line('choir', 17, 'D4+F4:4 | D4+G4:4 | C#4+E4+A4:3 r:1', [.37, .58, .66, .71, .31])
    s.beat('taiko', 12, 8, stride, dyn=[.87, .8, .75, .84, .88], rate=.93)
    s.beat('tomlow', 12, 8, '.... 5... ..6. .... | .... ..5. .... 5.45', dyn=[.73, .61, .76])
    s.beat('anvil', 15, 5, '.... .... 7... .... | .... .... .... ....', dyn=[.7, .78], rate=.84)
    s.beat('bassdrum', 12, 6, '8... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... .... ....', dyn=.67)

    # Iron. The empty armour ticks. The second time the cello reaches
    # for the fifth it finds the diminished one, and the clock runs out.
    s.line('solo', 20, 'D3:1.5 E3:.5 A3:1 F3:.5 D3:.5 | D3:1.5 Eb3:.5 Ab3:2', [.58, .69, .47, .71, .62])
    s.hit('nylon', 20, 'D3:.5 A3:1 D4:.5 F4:1 A3:.5 F4 | D3:.5 A3:1 F4:.5 Ab3:.5 Bb3 D4:1', .63)
    s.line('choir', 20, 'D4+A4:4 | F4:4', [.27, .46, .29], art='hum')
    s.beat('frametap', 20, 2, '6... 4... 6... 4.5.', dyn=[.66, .81])
    s.beat('taiko', 20, 2, '8... .... .... .... | 7... .... .... 5...', dyn=[.65, .52], rate=.93)
    s.hit('bells', 20, 'D5:4', .55)
    s.bass('sub', 26, 10, [.48, .63, .56, .68, .54], lo='C1')
    s.line('solo', 26, 'G3:1.5 Bb3:.5 Eb4:1 D4:.5 Bb3:.5 | A3:1 C#4:1 E4:1 r:1', [.53, .72, .6, .69, .45])
    s.hit('nylon', 26, 'Eb3:.5 Bb3 G4:1 Eb4:.5 Bb3 G3:1 | A2:.5 E3 A3 C#4 E4:2', .65)
    s.line('horns', 26, 'r:1 G3:1 Bb3:2 | C#4:1 E4:2 r:1', [.29, .51, .46, .68, .41])
    s.line('violins2', 26, 'Bb4:2 G5:2 | E5:3 r:1', [.23, .35, .57], art='trem')
    s.beat('frametap', 26, 2, '6... 4... 6.4. 5.45', dyn=[.74, .82])
    s.beat('taiko', 26, 2, '9... .... ..5. .... | 7... ..6. 7.5. .567', dyn=[.59, .91], rate=.93)
    s.roll('A2', 27, 3, [.24, .74], at=1)
    s.swell('swelllong', 28, dyn=.61, seconds=4.9)

    # All three seals. The bells toll over the head of the tune. The
    # horns move from the half step of the ward to the minor third.
    s.line('trombones', 28, WARD, [.76, .81, .68, .82, .69], bite=True)
    s.line('horns', 28, 'D4:1.5 Eb4:.5 D4:2 | Bb3:2 D4:1 G4:1 | D4:1.5 F4:.5 Ab4:1 D4:1 | G4:2 E4:1 r:1',
           [.69, .76, .62, .8, .63])
    s.line('cellos', 32, WARD, [.71, .78, .64, .76, .54], bite=True)
    s.line('horns', 32, 'F4:1.5 A4:.5 Ab4:2 | G4:1.5 Bb4:.5 D5:1 Bb4:1 | A4:1.5 F4:.5 Ab4:1 D4:1 | Bb4:2 A4:1 r:1',
           [.66, .77, .81, .72, .78, .54])
    s.line('violins', 28, 'A5:2 Ab5:2 | G5:1.5 D5:.5 Bb4:1 Eb5:1 | F5:2 Ab5:1 B5:1 | Bb5:2 A5:2',
           [.47, .56, .43, .58, .52])
    s.line('violins', 32, 'D5:1.5 E5:.5 F5:2 | G5:3 Bb5:1 | A5:2 Ab5:2 | G5:2 E5:1 r:1',
           [.48, .57, .63, .58, .45, .2])
    s.line('violins2', 28, 'F4:4 | D4:3 Eb4:1 | A4:2 F4:2 | D4:2 E4:2', [.31, .5, .4, .54], art='trem')
    s.line('violas', 32, 'F3:2 Bb3:2 | G3:3 Bb3:1 | A3:2 Ab3:2 | G3:2 E3:1 r:1', [.43, .54, .51, .27])
    s.line('choir', 28, 'F4+A4:2 D4+Ab4:2 | D4+G4:3 Eb4+G4:1 | F4+A4:2 F4+B4:2 | D4+Bb4:2 C#4+A4:2',
           [.59, .74, .65, .78, .70])
    s.line('choir', 32, 'D4+F4+A4:2 D4+F4+Ab4:2 | Bb3+D4+G4:3 r:1 | F4+A4:2 F4+Ab4:2 | D4+G4:2 C#4+E4:1 r:1',
           [.67, .79, .71, .82, .42])
    s.figure('cellos', 28, 4, 'b> . 2 . 0 . 2 . | b> . . 2 b . 1 2', lo='C2', dyn=[.57, .52, .59])
    s.line('basses', 32, 'D2:1^ r:1 D2:2 | D2:2.5 r:1.5 | D2:1^ r:1 D2:2 | D2:2 A1:1 r:1', [.59, .52, .57, .32])
    s.beat('taiko', 28, 8, '9... ..6. .... 8.45 | 9... ..5. 7... ..6.', dyn=[.91, .83, .92, .88, .74], rate=.93)
    s.beat('taikohi', 28, 7, '.... 5... ..6. .... | .... 6... ..5. 6.45', dyn=[.7, .79, .68, .81])
    s.beat('anvil', 28, 7, '.... .... 8... .... | .... .... .... ..6.', dyn=[.76, .69, .82], rate=.84)
    s.hit('bells', 28, 'D5:4 | r:4 | D5:4 | r:4 | D5:4', .68)
    s.beat('gong', 28, 1, '8... .... .... ....', dyn=.76, rate=.85)
    s.beat('bassdrum', 28, 7, '8... .... .... .... | .... .... .... ....', dyn=[.68, .62, .71])

    # Drop back to the thumb just before the stone lands again.
    s.hit('nylon', 35, 'r:2 A3:.5 E4 C#4 A3', .69)
    s.keep((0, 4), (8, 12), (12, 20), (20, 22), (26, 28), (28, 36))
    return s


BOSS = dict(bpm=72, beats=4, hall=3.0, over=1)


def warden1():
    s = Piece('The Stair-warden I', bars=36, seed=31, level=-16.9, wet=1, boom=1.18, **{**BOSS, 'hall': 5.9})
    s.trim.update(choir=1.1, sub=-1.4)
    s.chords(8, 'Dm:3 Eb/D:1 | Bb7/D:4 | Gm/D:4 | Gm/D:2 Ebadd9/D:2')
    s.chords(12, 'Dm:3 Eb/D:1 | Ddim7:4 | Gm/D:4 | Asus4:2 A:2')
    s.chords(16, 'Dsus2:4 | Dsus4:2 Dsus2:2 | Bbmaj7:4 | Asus4:4')
    s.chords(20, WARD_H)
    s.chords(24, WARD_H)
    s.chords(28, 'Dmadd9 Cadd9 Ddim7 | Gm/D:3 Ebadd9/D:1 | Dm:4 Eb/D D5 D5')

    # The ward. Three worn steps, three strokes. The second lands a beat and a half
    # after the first throughout the rite, even when all that is left is a finger tap.
    s.line('sub', 8, 'D1:16 D1:12 A1:4', [.53, .61, .55, .64, .57, .39])
    s.line('basses', 8, 'D2:3 r:1 | F2:3 D2:1 | G2:2 D2:2 | Bb1:2 G2:2 | '
           'D2:3 r:1 | F2:2 Ab2:2 | G2:3 D2:1 | A1:3 r:1', [.41, .48, .34, .49, .44, .54, .33])
    s.beat('taiko', 8, 8, '9... ..6. .... 5... | 8... ..5. .... .... | 9... ..7. .... 5... | 7... ..5. .... ..43',
           dyn=[.78, .66, .72, .81, .54], rate=.82)
    s.beat('framedrum', 8, 8, '.... ..5. ...3 6..4 | ..3. ..4. .... 7...', dyn=[.58, .70, .63])
    s.beat('gong', 8, 1, '8... .... .... ....', dyn=.72)
    s.hit('bells', 8, 'D5:4', .62)
    s.hit('bells', 12, 'D4:4', .56)
    s.swell('gongroll', 12, dyn=.45, seconds=3.8)

    # The cellist gives the Warden its name, taking twice as long to say it.
    # Men at the foot of the stair, women high above it. Each new verse enters earlier.
    s.line('solo', 8, stretch(WARD, 2), [.62, .75, .65, .59, .77, .72, .81, .53], shape=.065)
    s.line('choir', 8, 'D3+A3:2.5 r:.5 Bb2+G3:1 | Bb2+F3:3 r:1 | G2+Bb3:4 | G2+G3:2 Bb2+Eb3:2',
           [.44, .59, .46, .64, .45], art='hum')
    s.line('choir', 9, 'r:1 F4:2 Ab4:1 | Bb4:2 D5:1 Bb4:1 | G4:2 F4:1 Eb4:1 | F4:2.5 r:1.5',
           [.31, .58, .67, .55, .35])
    s.line('horn', 9, 'r:2 D4:2 | Bb3:2 G3:1 D3:1 | G3:2 Eb3:1 r:1',
           [.32, .51, .41, .28])
    s.line('choir', 12, 'D3+A3:3 Eb3+G3:1 | F3+B3:3 r:1 | G3+D4:4 | A3+E4:3 r:1',
           [.46, .62, .57, .65, .32], art='hum')
    s.line('choir', 12, 'r:.5 A4:2.5 Bb4:1 | Ab4:2 F4:2 | G4:1.5 Bb4:.5 D5:2 | D5:2 C#5:1 r:1',
           [.39, .62, .49, .71, .58, .23])
    s.line('horns', 12, 'F3:3 G3:1 | D4:2 Ab3:1 r:1 | Bb3:2 G3:1 D4:1 | E4:2 A3:1 r:1',
           [.36, .55, .46, .61, .42, .26])
    s.line('violins', 11, 'r:2 G5:2 | A5:3 G5:1 | F5:2 Ab5:2 | G5:4 E5:3 r:1',
           [.14, .36, .48, .31, .12], art='trem')
    s.line('bowed', 8, 'A5:3 r:1 | Ab5:4 | G5:3 r:1', [.31, .52, .29])
    s.hit('nylon', 10, "G2:.5 D3 Bb3 D4 G4:1 D4:1 | G2:1 Bb2:.5 D3' Eb3:.5 Bb3 G4:1", .51)
    s.hit('nylon', 14, "G2:.5 D3 G3 Bb3 D4:1 G4:1 | A2:.5 E3 A3 D4' C#4:1 r:1", .54)

    # A human hand on the stone. Its step and fourth are both whole again.
    s.line('sub', 16, 'D1:8 Bb1:4 A1:3 r:1', [.33, .49, .41, .53, .32])
    s.line('solo', 16, 'r:.5 D3:1 E3:.5 A3:2 | G3:1.5 D3:.5 E3:1 A2:.5 r:.5 | '
           'Bb2:1.5 D3:.5 F3:1 A3:1 | E3:1.5 D3:.5 A2:1 r:1', [.39, .65, .52, .37, .67, .53, .24])
    s.hit('nylon', 16, 'A2:.5 D3 A3 E4 A4:.75 E4:.25 A3:1 | G2:.5 D3 A3 D4 E4:.5 A3 D3:1', .60)
    s.hit('nylon', 18, 'Bb2:.75 F3:.25 A3:.5 D4 F4:1 D4:.5 A3 | A2:.5 E3 A3 D4 E4:1 r:1', .55)
    s.line('violin', 17, 'r:2 A4:1 D5:1 | F5:1.5 D5:.5 A4:2 | D5:2 E5:1 r:1',
           [.21, .46, .35, .48, .18])
    s.line('choir', 17, 'D4:7 r:1 | A3+E4:3 r:1', [.19, .39, .27, .43, .21], art='hum')
    s.beat('frametap', 16, 4, '7... ..5. .... 6... | 7... ..5. .... ....', dyn=[.64, .73, .48])
    s.beat('taiko', 18, 2, '7... ..5. .... .... | 6... ..4. .... ...4', dyn=[.49, .67], rate=.82)
    s.swell('swellmid', 20, dyn=.50, seconds=3.2)

    # The ward hears. The same four bars pass from the bow to the brass.
    # The answering voices climb to the same high D first heard on the stair.
    s.line('sub', 20, 'D1:14 A1:2 | D1:14 A1:2', [.56, .61, .53, .64, .69, .56])
    s.line('solo', 20, WARD, [.63, .76, .68, .80, .69])
    s.line('horns', 20, 'r:2 F3:1 Bb3:1 | D4:2 Bb3:1 G3:1 | A3:1.5 G3:.5 F3:2 | G3:2 E3:1 r:1',
           [.37, .59, .41, .62, .39])
    s.line('choir', 20, 'F4:2 Bb4:1 Ab4:1 | G4:2 D4:1 Eb4:1 | F4:2 Ab4:2 | Bb4:2 A4:1 r:1',
           [.47, .65, .48, .71, .54])
    s.line('choir', 20, 'D3:1.5 r:.5 Bb2+F3:2 | G2+Bb3:3 Bb2+G3:1 | '
           'F3+A3:1.5 r:.5 D3+F3:2 | G3+D4:2 A3+C#4:2', [.49, .58, .39, .65, .46], art='hum')
    s.line('violas', 20, 'A3:1.5 r:.5 F4:2 | D4:3 Bb3:1 | F4:3 D4:1 | Bb3:2 A3:2',
           [.25, .41, .32, .47, .31], art='trem')
    s.line('trombones', 24, WARD, [.65, .72, .68, .79, .61], bite=True)
    s.line('horns', 24, 'F3:1.5 G3:.5 Bb3:2 | D4:2 Bb3:1 G3:1 | F3:1.5 G3:.5 B3:1 D4:1 | D4:2 C#4:1 r:1',
           [.51, .65, .54, .68, .46])
    s.line('choir', 24, 'A4:1.5 G4:.5 F4:1 Ab4:1 | Bb4:2 G4:1 Eb4:1 | '
           'A4:1.5 Bb4:.5 B4:1 D5:1 | Bb4:2 A4:1.5 r:.5', [.55, .73, .60, .74, .77, .54])
    s.line('choir', 24, 'D4:1.5 r:.5 D4:2 | D4:3 Bb3:1 | F4:4 | G4:2 E4:1.5 r:.5',
           [.46, .63, .57, .71, .53])
    s.line('choir', 24, 'A3:1.5 r:.5 F3:2 | G3:3 Eb3:1 | D3:1.5 r:.5 Ab3:2 | G3:2 A3:1 r:1',
           [.38, .57, .42, .62, .44], art='hum')
    s.line('violins', 24, 'F5:4 | G5:3 Bb5:1 | A5:1.5 G5:.5 F5:2 | D5:2 E5:1.5 r:.5',
           [.33, .48, .40, .55, .37], art='trem')
    s.line('violas', 24, 'D4:1.5 r:.5 Bb3:2 | D4:3 G3:1 | A3:1.5 r:.5 B3:2 | Bb3:2 A3:1 r:1',
           [.31, .48, .36, .53, .35])
    s.figure('cellos', 20, 8, 'b> . 2 . 0 . b . | b> . . b . 1 1 .',
             dyn=[.44, .49, .41, .56, .48], lo='D2')
    s.line('basses', 24, 'D2:1.5 r:.5 F2:2 | G2:3 Bb1:1 | D2:1.5 r:.5 F2:2 | G2:2 A1:1 r:1',
           [.44, .51, .42, .54, .36])
    s.beat('taiko', 20, 8, '9... ..6. .... 7... | 8... ..6. ..5. 6.4. | 9... ..7. .... 7... | 8... ..5. 6... ..43',
           dyn=[.74, .66, .79, .71, .83, .74], rate=.82)
    s.beat('taikohi', 20, 8, '.... .... 5..3 ..4. | .... 4... .... .3.4', dyn=[.52, .65, .54, .73])
    s.beat('framedrum', 20, 8, '.... ..6. ..4. 7..3 | ..4. ..5. ...4 6...', dyn=[.68, .74, .63, .81])
    s.beat('bassdrum', 23, 1, '.... .... .... 7...', dyn=.64)
    s.hit('bells', 20, 'D4:4 | r:4 | D5:4', .59)
    s.hit('bells', 24, 'F4:4 | r:4 | D5:4', .65)
    s.hit('timpani', 24, "D3:1' r:2 F2:1 | G2:3 Bb2:1 | D3:1' r:1 Ab2:1 B2:1 | G2:2 r:2", .58)
    s.roll('A2', 27, 2, [.35, .64], at=2)
    s.swell('swellshort', 28, dyn=.46, seconds=1.8)

    # A second attempt. Leave the very last beat empty before the hammer.
    s.line('solo', 28, 'r:.5 D3:1 E3:.5 A3:2 | G3:1.5 F3:.5 E3:1 r:1', [.40, .65, .49, .24])
    s.line('violin', 28, 'r:1 D5:1 E5:.5 A5:1.5 | G5:1.5 F5:.5 E5:1 r:1', [.39, .57, .34])
    s.hit('nylon', 28, "D3:.5 A3 E4' F4 A4:1 E4:1 | C3:.5 G3 C4 G4 E4:1 r:1", .54)
    s.line('sub', 28, 'D1:4 C1:3 r:1', [.44, .51, .31])
    s.line('horn', 28, 'A3:3 F3:1 | G3:2 C4:1 r:1', [.26, .44, .31, .16])
    s.beat('frametap', 28, 2, '7... ..5. .... 6... | 7... ..5. .... ....', dyn=[.72, .58])

    # The one metal blow. Its tritone rings through the voices on the stair.
    s.beat('bassdrum', 30, 1, '9... .... .... ....', dyn=.83)
    s.beat('anvil', 30, 1, '9... .... .... ....', dyn=.81)
    s.beat('gong', 30, 1, '8... .... .... ....', dyn=.77)
    s.line('sub', 30, 'D1:8 D1:16', [.48, .64, .52, .42, .56])
    s.line('trombones', 30, 'Ab3:3> r:1 | G3:3 F3:.5 Eb3:.5 | D3:3 r:1', [.75, .61, .55, .30], bite=True)
    s.line('horns', 30, 'D4:2 B3:1 r:1 | Bb3:2 D4:1 G3:1 | A3:2 F3:1 r:1', [.71, .58, .47, .29])
    s.line('choir', 30, 'F4+B4:3 r:1 | G4+Bb4:3 G4+Eb5:1 | F4+D5:3 r:1', [.68, .76, .57, .61, .31])
    s.line('choir', 30, 'D3+Ab3:3 r:1 | G3+D4:3 Bb3+Eb4:1 | A3+D4:3 r:1', [.61, .70, .54, .41, .30], art='hum')
    s.line('violins', 30, 'Ab5:3 r:1 | G5:4 F5:3 r:1', [.51, .45, .35, .17], art='trem')
    s.beat('taiko', 30, 6, '.... ..7. .... 6... | 8... ..6. .... ..4. | 8... ..5. .... 4... | 6... ..4. .... ....',
           dyn=[.77, .65, .53, .74], rate=.82)
    s.line('solo', 32, 'r:.5 A3:1.5 F3:1 D3:1 | Bb2:1.5 Eb3:.5 G3:1 Bb3:1 | A3:2 D3:1 A2:1 | D3:3 r:1',
           [.42, .60, .48, .67, .45, .27])
    s.hit('nylon', 32, 'D3:.5 A3 D4 F4 A4:1 D4:1 | Eb3:.5 G3 Bb3 G4 Eb4:1 r:1', .48)
    s.hit('nylon', 34, 'A2:.5 D3 A3 D4 A4:1 r:1 | D3:1 A3:.5 D4 r:2', .45)
    s.line('choir', 33, 'Eb4+Bb4:3 r:1 | D4+A4:3 r:1 | D3+A3:3 r:1', [.54, .43, .29, .47], art='hum')
    s.line('bowed', 32, 'A5:4 Bb5:4 A5:3 r:1', [.24, .53, .38, .18])
    s.swell('gongroll', 36, dyn=.44, seconds=2.5)
    # As played: from the choir of the stair on.
    s.keep((8, 16), (16, 20), (20, 28), (28, 36))
    return s


def warden2():
    """Stone, Thorn and Iron. Four bars each, two bars each twice, then together."""
    s = Piece('The Stair-warden II', bars=28, seed=41, level=-16.9, wet=.8, boom=1.18,
              **{**BOSS, 'hall': 4.8})
    s.chords(0, 'Dm Bb7/D Gm/D:2 Eb/D:2 Dm:4 | Gm Ddim7 Gm:2 Cm:2 A:4 | Dm Eb Dm Bb:2 A:2')
    for b in (12, 18):
        s.chords(b, 'Dm:2 Bb7/D:2 Bb7/D:2 Gm/D:2 | Gm:4 Ddim7 | Dm Eb')
    s.chords(24, WARD_H)
    s.bass('sub', 0, 28, [.66, .46, .6, .72, .51, .73, .6, .76, .71], lo='D1')
    s.beat('frametap', 0, 24, '5.2. 3.2. 4.2. 3.23', dyn=[.57, .69, .58, .74])

    def stone(bar, bars, strength):
        # Leave time for the stone to ring before the smaller stroke.
        s.beat('deepdrum', bar, bars, '9... .... 6... ....', dyn=strength)
        s.beat('taiko', bar, bars, '9... .... 7..5 ....', dyn=strength + .04, rate=.83)
        bass = 'D2:8 D2:2 Eb2:2 D2:4' if bars == 4 else 'D2:1.5 r:.5 D2:6'
        s.line('basses', bar, bass, [strength - .16, strength - .04, strength - .21], art='trem')
        s.pad('trombones horns', bar, bars, strength - .09, lo='E3', hi='Bb3', pulse=2, bite=True)
        s.pad('choir choir choir', bar, bars, [strength - .21, strength, strength - .13], lo='F3', hi='Bb4')
        s.hit('timpani', bar, ' | '.join(['D3:2 D3:.75 D3:1.25'] * bars), strength - .14)

    def thorn(bar, bars, strength):
        # A single thorny run winds around the soloist. When it returns
        # it has climbed to the second violins, leaving the viola's range free.
        vine = ['D4 Eb4 D4 F4 Eb4 D4 C#4 D4 G4 F4 Eb4 D4 Eb4 D4 C#4 Eb4',
                'D4 F4 Ab4 F4 B4 Ab4 F4 D4 Eb4 F4 Ab4 G4 F4 Eb4 D4 F4',
                'G4 F4 Eb4 D4 G4 A4 Bb4 G4 C5 Bb4 Ab4 G4 Eb4 G4 C5 Eb5',
                'E4 A4 C#5 A4 E5 C#5 A4 G4 E4 F4 E4 C#4 A3 C#4 E4 G4']
        turn = ' | '.join(' '.join(n + ':.25' for n in line.split()) for line in vine[:bars])
        s.line('violas' if bar == 4 else 'violins2', bar, turn, [strength - .21, strength - .06], art='short')
        s.figure('nylon', bar, bars, 'b 1 2 . 3 2 . 1 | b . 2 1 3 . 2 1', lo='G2', art='ring', dyn=strength)
        s.figure('cellos', bar, bars, '0 . 2 . 1 . 2 .', dyn=strength - .09, lo='G2', art='pizz')
        s.bass('basses', bar, bars, dyn=strength - .06, lo='G1', art='pizz')
        s.pad('violins', bar, bars, [strength - .32, strength - .16], lo='D5', hi='Bb5', art='trem')
        s.beat('framedrum', bar, bars, '7... .4.. ..5. .5..', dyn=strength)

    def iron(bar, bars, strength):
        # Let the two hammers answer one another across the hall.
        s.beat('anvil', bar, bars, '8... ..6. 7... ..5.', dyn=strength + .1)
        s.beat('anvilhi', bar, bars, '...6 .... ...7 ....', dyn=strength + .05)
        s.beat('taiko', bar, bars, '9... ..7. 8... ..65', dyn=strength + .04)
        s.beat('tomlow', bar, bars, '8..6 ..7. ..5. ..67', dyn=strength)
        s.figure('cellos', bar, bars, '0> 0 . 2 0 . 0 2 0> 0 . 1 0 . 1 2', step=.25, dyn=strength - .08, lo='D2')
        s.bass('basses', bar, bars, dyn=strength - .1, lo='D1', bite=True)
        s.pad('violas violins2', bar, bars, [strength - .21, strength - .07], lo='F3', hi='A4')
        s.bass('trombones', bar, bars, dyn=strength - .15, lo='D2', pulse=2)

    stone(0, 4, .72)
    s.line('solo', 0, 'D3:1.5 F3:.5 A3:2 | Ab3:2 F3:1 D3:1 | G3:1.5 Bb3:.5 G3:1 Eb3:1 | D3:3 r:1',
           [.64, .76, .58, .72, .48])
    s.line('violins', 0, 'A4:4 Ab4:4 | Bb4:2 G4:2 | A4:4', [.26, .51, .46, .54, .22])
    s.beat('gong', 0, 1, '7... .... .... ....', dyn=.7)
    s.swell('swellshort', 4, dyn=.47)
    thorn(4, 4, .59)
    s.line('solo', 4, 'G3:1.5 Bb3:.5 D4:1 G3:1 | Ab3:2 F3:1 B2:1 | Bb2:1 D3:1 Eb3:1 G3:1 | A3:2 E3:1 r:1',
           [.48, .72, .59, .47, .66, .5])
    s.line('choir', 4, 'Bb3:4 Ab3:4 | D4:2 C4:2 | C#4:4', [.22, .52, .35, .57], art='hum')
    s.swell('drumrise', 8, dyn=.67, seconds=2.2)
    iron(8, 4, .73)
    s.line('horns', 8, 'D4:1> r:1 D4:.5 F4:.5 A4:1 | Eb4:1> r:1 Eb4:.5 G4:.5 Bb4:1 | '
           'D4:1> r:1 F4:.5 A4:.5 D5:1 | Bb3:1 D4:1 A3:1 E4:1', [.61, .77, .67, .82, .51])
    s.line('violins', 8, 'F5:3 D5:1 | G5:2 Eb5:2 | F5:2 A5:2 | F5:2 E5:2', [.4, .61, .53, .67, .46])
    s.roll('A2', 11, 2, [.4, .75], at=2)

    # In the next turns the Warden has infected every seal.
    for bar, strength in ((12, .75), (18, .82)):
        stone(bar, 2, strength)
        thorn(bar + 2, 2, strength - .1)
        iron(bar + 4, 2, strength)
        s.line('solo', bar, 'D3:1.5 Eb3:.5 Ab3:2 | F3:1 D3:1 G3:1 r:1', [.64, strength, .52])
        s.line('solo', bar + 2, 'G3:1.5 Bb3:.5 G3:2 | Ab3:2 F3:1 D3:1', [.55, strength, .49])
        s.line('horn', bar + 2, 'r:1 D4:1.5 Eb4:.5 G4:1 | Ab4:3 r:1', [.41, strength - .13, .4])
        s.line('horns', bar + 4, 'D4:1.5 Eb4:.5 A4:2 | G4:2 Eb4:2', [.59, strength + .03, .58])
        s.line('choir', bar + 4, 'A3+F4:4 Eb4+G4:4', [.41, strength, .45])
        s.swell('swellmid', bar, dyn=.59, seconds=3.1)
        s.beat('crash', bar, 1, '7... .... .... ....', dyn=strength - .06)
    s.line('violins', 18, 'A4:2 Ab4:2 | D5:2 Bb4:2', [.36, .66, .42])
    s.line('violins', 22, 'D5:1.5 Eb5:.5 A5:2 | G5:2 Eb5:2', [.49, .72, .61])
    s.swell('swelllong', 24, dyn=.7, seconds=4.6)

    # One line from each seal, with the motif above the three.
    s.line('trombones', 24, WARD, [.76, .87, .78, .85, .65], bite=True)
    s.line('basses', 24, WARD, [.71, .8, .73, .8, .64], up=-12, bite=True)
    s.pad('choir choir choir', 24, 4, [.66, .82, .74, .54], lo='D3', hi='D5', top=69)
    s.figure('violas', 24, 4, '0> 1 2 1 3 2 1 2 0> 1 2 1 3 2 1 2', step=.25, dyn=[.57, .69, .5], lo='D4')
    s.line('violins', 24, 'D5:2 F5:2 | G5:3 G5:1 | A5:2 B5:2 | Bb5:2 A5:2', [.61, .76, .71, .44])
    s.line('horns', 24, 'F3:1.5 G3:.5 Bb3:2 | Bb3:3 Bb3:1 | A3:2 D4:2 | D4:2 C#4:2', [.71, .81, .78, .61])
    s.beat('anvil', 24, 4, '8... ..6. 8... ..6.', dyn=.84)
    s.beat('deepdrum', 24, 4, '9... .... 7... ....', dyn=[.83, .76])
    s.beat('taiko', 24, 4, '9..5 ..7. 9... 7.65', dyn=[.88, .92, .77])
    s.beat('crash', 24, 1, '9... .... .... ....', dyn=.73)
    s.roll('A2', 27, 2, [.33, .77], at=2)
    s.swell('swellshort', 28, dyn=.53)
    return s


def warden3():
    """A last watch. Eight quick beats to the same bar, so the three
    phases of the fight can still answer one another on any downbeat.
    """
    s = Piece('The Stair-warden III', bpm=144, beats=8, bars=28, over=1, hall=4.4,
              seed=51, level=-16.9, wet=.75, boom=.95)
    s.chords(0, flat(WARD_H, WARD_H, CALL_H, WARD_H))
    s.chords(8, 'Dmadd9 C Bb:4 F:4 Gm:2 Dm/F:2 C/E:2 A:2')
    s.chords(12, 'Dm:4 Bb7/D:4 Dm:4 F/Eb:4 Dmadd9:8 Asus4:4 A:4')
    s.chords(16, SLOW_H + ' ' + stretch(RISE_H, 2))
    s.chords(24, flat(WARD_H) + ' Gm:4 Eb:4 Bb7:4 A:4')
    s.bass('sub', 0, 8, [.71, .63, .73, .67, .55], lo='D1')
    s.bass('sub', 8, 8, [.35, .43, .57, .72], lo='D1')
    s.bass('sub', 16, 12, [.78, .71, .74, .79, .66, .74], lo='D1')

    def pursuit(bar, bars, arc):
        # The strings rush ahead in threes. Only one drum marks the
        # double time. The massive strokes are still in the old tempo.
        s.figure('cellos', bar, bars, 'b> . 2 b . 1 b> . 2 1 . 2 b> . 1 .', lo='C2', dyn=arc, gate=.74)
        s.figure('violas', bar, bars, '. 1 . 2 3 . 2 1 . 2 . 1 3 2 . 1', lo='C3', dyn=[v - .11 for v in arc])
        s.beat('taiko', bar, bars, '9... ..7. .... 8... 9... ..7. ..6. 7...', dyn=[v + .13 for v in arc])
        s.beat('taikohi', bar, bars, '.... 6... 7... ..5. .... 6... .5.. ..6.', dyn=arc)
        s.beat('bassdrum', bar, bars, '9... .... .... .... 8... .... .... ....', dyn=[v + .03 for v in arc])

    def warden(bar, force):
        s.line('trombones', bar, flat(WARD), [force, force + .08, force - .06], bite=True)
        s.line('basses', bar, flat(WARD), [force, force + .04, force - .11], up=-12, bite=True)
        s.line('horns', bar, flat('F3:1.5 G3:.5 Bb3:2 | Bb3:3 Bb3:1 | A3:2 D4:2 | D4:2 C#4:2'),
               [force - .06, force + .04, force], bite=True)
        s.pad('choir choir choir', bar, 2, [force - .12, force, force - .04], lo='D3', hi='F5', top=69)
        s.beat('anvil', bar, 2, '.... 8... .... 6... .... 8... .... ..5.', dyn=force)

    # The warden comes down. The first reply is from the one player,
    # the next from the whole section, then the cry is cut short.
    pursuit(0, 8, [.69, .76, .62, .75, .65])
    warden(0, .75)
    warden(2, .79)
    s.line('solo', 0, 'r:2 D4:2 Bb3:2 G3:1 Eb3:1 | A3:2 F3:1 D3:1 Bb2:2 A2:2', [.61, .75, .53, .71, .49])
    s.line('violins', 2, 'D5:2 F5:2 G5:3 Eb5:1 | F5:2 Ab5:2 G5:2 E5:2', [.56, .71, .63, .75])
    s.beat('gong', 0, 1, '8....... ........', step=.5, dyn=.68)
    s.beat('crash', 0, 8, '9....... ........ | ........ ........', step=.5, dyn=[.65, .73, .61])
    s.hit('timpani', 2, 'D3:3 D3:1 D3:2 D3:2 | D3:3 D3:1 D3:2 A2:2', .66)
    s.line('horns', 4, flat(CALL), [.73, .83, .71, .84, .67], bite=True)
    s.line('violins', 4, flat(CALL), [.57, .71, .59, .76, .66], up=12)
    s.bass('basses', 4, 2, [.66, .58, .72], lo='D1')
    s.figure('guitar', 4, 2, 'b 2 . 3 1 . 2 .', step=1, dyn=[.56, .68], lo='G2', art='ring')
    warden(6, .81)
    s.line('violins2', 6, 'A4:2 Ab4:2 Bb4:3 G4:1 | A4:2 B4:2 G4:2 E4:2', [.51, .63, .49, .41])
    s.swell('gongroll', 8, dyn=.64, seconds=3.7)

    # One breath. The unresolved call is the same length as the eight
    # fastest bars of the old march. Now the Warden can hear the road.
    s.beat('deepdrum', 8, 4, '8.....5. ........ ........ 7.......', dyn=[.66, .49, .64])
    s.line('solo', 8, stretch(CALL.rsplit('|', 1)[0], 2) + ' Bb4:2 A4:2 G4:2 E4:2',
           [.48, .71, .55, .73, .54, .42], up=-12)
    s.hit('nylon', 8, 'D3:1 A3 E4:2 F4:1 D4 A3:2 | C3:1 G3 E4:2 C4:1 G3 E3:2 | '
           'Bb2:1 F3 D4:2 F3:1 A3 C4:2 | G2:1 D3 F3:1 A3 E3:1 G3 A2:2', .57)
    s.line('horn', 10, 'D4:2 F4:2 C4:2 A3:2 | Bb3:2 A3:2 G3:2 C#4:2', [.36, .51, .42])
    s.pad('choir choir', 8, 4, [.29, .46, .33, .47], lo='A3', hi='G4', art='hum')
    s.bass('basses', 8, 4, [.41, .31, .45], lo='D1')
    s.swell('swellshort', 12, dyn=.53)

    # D Eb Ab opens to D Eb A and finally D E A. Keep the doubled
    # semitone audible, even as the drum roll grows behind it.
    turn = 'D4:3 Eb4:1 Ab4:4 | D4:3 Eb4:1 A4:4 | D4:3 E4:1 A4:4 | D4:2 E4:2 A4:2 C#5:2'
    s.line('horns', 12, turn, [.47, .64, .78, .88], bite=True)
    s.line('solo', 12, turn, [.56, .69, .72, .8], up=-12)
    s.line('violins', 12, 'F5:4 D5:4 | F5:4 Eb5:4 | A4:4 F5:4 | E5:4 C#5:2 E5:2',
           [.25, .43, .59, .74], art='trem')
    s.line('choir', 12, 'F4+A4:4 F4+Ab4:4 | F4+A4:4 Eb4+A4:4 | D4+F4+A4:8 | A3+D4+E4:4 A3+C#4+E4:4',
           [.32, .5, .63, .8])
    s.figure('cellos', 12, 4, '0> . 2 . 0 2 . 1 0> . 2 . 1 . 2 .', lo='C3', dyn=[.36, .55, .74])
    s.bass('basses', 12, 4, [.44, .67, .73], lo='D1')
    s.beat('taiko', 12, 4, '7... .... 5... .... 7... .... 6... ..5. | 8... 5... 8... 5... 8.5. 8.5. 8.8. 7678',
           dyn=[.6, .71, .86])
    s.roll('D3', 14, 8, [.34, .61])
    s.roll('A2', 15, 8, [.55, .84])
    s.swell('swelllong', 16, dyn=.77, seconds=5.4)
    s.swell('drumrise', 16, dyn=.7, seconds=3.6)

    # What it was keeping. A single, very broad line for the whole
    # orchestra, not a unison of every rank at the top of its range.
    pursuit(16, 8, [.75, .69, .78, .82, .76])
    s.bass('basses', 16, 8, [.71, .66, .79, .73], lo='D1')
    tall = stretch(CALL, 2) + ' ' + stretch(RISE, 2)
    s.line('horns', 16, stretch(CALL, 2) + ' ' + stretch(UNDER, 2), [.79, .86, .77, .88, .81], bite=True)
    s.line('violins', 16, tall, [.63, .77, .71, .81, .85, .75])
    s.line('solo', 16, stretch(CALL, 2), [.68, .77, .61, .72, .58], up=-12)
    s.line('choir', 20, stretch(RISE, 2), [.65, .78, .84, .63])
    s.line('choir', 16, 'A3+D4:8 G3+C4:8 | Bb3+D4:4 A3+C4:4 | G3+Bb3:2 A3+C4:2 G3+C4:4 | '
           'F3+Bb3+D4:8 F3+C4:8 | D3+G3+Bb3:6 E3+G3+C4:2 | F3+A3+D4:8', [.59, .73, .61, .72, .79])
    s.line('trombones', 16, 'D3+A3:8 C3+G3:8', [.56, .65, .53], bite=True)
    s.pad('trombones trombones', 18, 6, [.61, .58, .73, .64], lo='F2', hi='D4', bite=True)
    s.line('violins2', 20, stretch(UNDER, 2), [.52, .64, .74, .59], up=12)
    s.hit('bells', 16, 'D5:8 C5:8 Bb4:4 A4:4 Bb4:4 C5:4 D5:8 C5:8 D5:4 C5:4 D5:8', .64)
    s.beat('crash', 16, 8, '9....... ........ | ........ ........', step=.5, dyn=[.74, .63, .76])
    s.beat('tomlow', 20, 4, '..5. ..5. .5.. 5.5. ..5. ..5. .5.. 5.66', dyn=.73)
    s.swell('swellmid', 20, dyn=.66, seconds=3.5)

    # The lock has not opened. The last chord is still leaning on the
    # first one when the loop begins again.
    pursuit(24, 4, [.76, .69, .81, .64])
    warden(24, .83)
    s.line('violins', 24, 'F5:2 Ab5:2 G5:3 Eb5:1 | F5:2 B5:2 Bb5:2 A5:2', [.65, .74, .56, .72])
    s.beat('crash', 24, 1, '9....... ........', step=.5, dyn=.75)
    s.line('trombones horns', 26, 'G3:3 D4:1 Eb4:3 Bb3:1 | Ab3:3 D4:1 C#4:2 E4:2', [.8, .71, .82, .69], bite=True)
    s.line('violins', 26, 'Bb5:1 A5:1 G5:1 F5:1 Eb5:3 Bb4:1 | Ab5:1 F5:1 D5:1 Bb4:1 A4:2 C#5:2', [.64, .78, .62, .73, .5])
    s.bass('basses', 26, 2, [.67, .77, .6], lo='D1')
    s.pad('choir choir choir', 26, 2, [.78, .67, .74, .53], lo='D3', hi='F5', top=68)
    s.roll('A2', 27, 4, [.46, .82], at=4)
    s.swell('swellshort', 28, dyn=.58)
    return s


def way_down():
    s = Piece('The Way Down', bpm=60, beats=4, bars=15, loop=False, hall=5.8, seed=61, level=-16.9, wet=1, tail=5.0, boom=3.0)
    s.tempo = [(0, 1.0), (3, 1.02), (6, 1.06), (10, 1.04), (11, .96), (13, .9), (15, .78)]
    s.chords(0, 'D5:3.5 Eb/D:.5 | Bb7/D:4 | Dsus2:4')
    s.chords(3, 'Dmadd9:4 | C:4 | Bb:2 F:2 | Gm9:2 C:2')
    s.chords(7, 'Bb:4 | F/A:4 | Gm9:2 C:2 | Dm:4 | Bbmaj7:4 | Gm7/D:3 A7sus4/D:1 | D:4 | D:4')

    # The last blow travels down the stair. The low choir breaks off a
    # breath before the warden's half-step, leaving the player in the open.
    s.beat('gong', 0, 1, '6... .... .... ....', dyn=.74)
    s.beat('bassdrum', 0, 1, '9... .... .... ....', dyn=.65)
    s.beat('taiko', 0, 1, '9... .... .... ....', dyn=.62, rate=.79)
    s.hit('bells', 0, 'D5:4', .42)
    s.line('sub', 0, 'D1:12', [.66, .56, .47, .55])
    s.line('basses', 0, 'D2:3 r:1 | D2:4 D2:3 r:1', [.43, .33, .26, .35, .21])
    s.line('choir', 0, 'D3+A3+D4:3 r:1 | F3+Bb3+D4:4 | A3+D4:3 r:1',
           [.59, .45, .37, .48, .31, .17], art='hum')
    s.line('horn', 0, 'A3:3 r:1 | F3:2 D3:2 | A3:3 r:1', [.47, .34, .27, .39, .21])
    # First the frozen interval, then its two notes lifted clear.
    s.line('solo', 0, 'r:2 D3:1.5 Eb3:.5 | Ab3:4 | D3:1.5 E3:.5 A3:2',
           [.34, .54, .64, .47, .61, .39], shape=.07)
    s.hit('nylon', 2, 'r:1 D3:.5 E3 A3:1 D4:1', .42)

    # The same hand that set out on the road, with time now to let the
    # strings ring. The entire call is heard for the first time in a while.
    s.hit('nylon', 3, 'D3:.5 A3 E4 F4:1 A3:.5 D4:1 | C3:.5 G3 C4 E4:1 C4:.5 G3:1 | '
          'Bb2:.5 F3 D4:1 A2:.5 C4 F4:1 | G2:.5 D3 A3:1 C3:.5 G3 E4:1', .51)
    s.line('solo', 3, CALL, [.47, .61, .55, .66, .62], up=-12)
    s.line('violin', 4, 'r:2 G4:2 | F4:2 A4:2 | D5:2 C5:2', [.20, .36, .32, .45])
    s.line('violas', 3, 'D4:4 | C4:3 r:1 | Bb3:2 C4:2 | G3:2 C4:2',
           [.16, .28, .22, .35], art='trem')
    s.bass('sub', 3, 4, [.48, .57, .53, .64], lo='C1')
    s.bass('basses', 3, 4, [.26, .36, .31, .45], lo='E1')
    s.line('horn', 5, 'F3:2 A3:2 | G3:2 C4:2', [.24, .40, .47])
    s.line('choir', 5, 'F4:4 | D4:2 G4:2', [.23, .45, .54])
    s.roll('C3', 6, 2, [.13, .44], at=2)
    s.swell('swellmid', 7, dyn=.42, seconds=3.5)

    # One last vista. Leave the high tune to the first violins. Under it
    # the horn holds its breath while the bow traces the stairs back down.
    top = 'D5:3 E5:.5 F5:.5 | C5:1.5 Bb4:.5 A4:1 C5:1 | Bb4:1.5 A4:.5 G4:1 C5:1 | A4:4'
    s.line('violins', 7, top, [.54, .69, .62, .71, .38])
    s.line('horns', 7, 'F4:3 D4:1 | F4:2 C4:2 | D4:2 E4:2 | F4:3 r:1', [.45, .57, .50, .61, .28])
    s.line('solo', 7, 'D4:2 Bb3:1 F3:1 | C4:2 A3:1 F3:1 | '
           'G3:1 D3:1 E3:1 G3:1 | F3:1.75 E3:.25 D3:2', [.53, .66, .55, .62, .36])
    s.line('choir', 7, 'Bb3+D4+F4:4 | C4+F4+C5:4 | G3+D4+G4:2 G3+C4+G4:2 | A3+D4+F4:4',
           [.49, .66, .57, .68, .35])
    s.line('violins2', 7, 'Bb4:4 | F4:2 C5:2 | G4:4 | D4:4', [.28, .45, .36, .46, .22])
    s.bass('cellos', 7, 4, [.35, .47, .43, .24], lo='E2')
    s.bass('basses', 7, 4, [.45, .52, .48, .30], lo='E1')
    s.bass('sub', 7, 4, [.60, .66, .61, .49], lo='C1')
    s.hit('nylon', 7, 'Bb2:.75 F3:.25 D4:.5 F4:1 D4:.5 Bb3:1 | A2:.5 C3 F3 C4:1 F4:.5 C4:1 | '
          'G2:.5 D3 G3 D4 C3 G3 E4:1 | D3:.5 A3 D4 F4:1.5 A3:1', .52)
    s.beat('taiko', 7, 4, '8... .... ..4. .... | 7... .... .... ....', dyn=[.60, .65, .46], rate=.85)
    s.beat('bassdrum', 7, 1, '8... .... .... ....', dyn=.58)

    # In the major. One last answer from the horn, then a bare string
    # and the travelling player's three notes in the same register as WARD.
    s.line('horn', 11, 'r:1 D4:1.5 E4:.5 F4:1 | G4:2 F4:1 E4:1 | D4:3 r:1',
           [.28, .48, .51, .38, .15])
    s.line('choir', 11, 'Bb3+D4:4 | G3+D4:4 | A3+D4:3 r:1', [.33, .48, .35, .18], art='hum')
    s.line('basses', 11, 'Bb1:4 | D2:7 r:1', [.27, .34, .26, .13])
    s.line('sub', 11, 'Bb1:4 | D1:8', [.43, .51, .40, .14])
    s.hit('nylon', 11, 'Bb2:.75 F3:.25 A3:.5 D4:1 Bb3:.5 F3:1 | D3:.5 G3 Bb3 D4:1 G3:.5 A3:1 | '
          'D3:.5 A3 F#4:1 D4:2 | r:1 D3:.5 A3 D4:2', .43)
    s.line('solo', 13, 'r:1 D3:1.5 E3:.5 A3:4 r:1', [.29, .51, .43, .19], shape=.07)
    return s


PIECES = {
    'setOut': set_out, 'fight': steel, 'keeper': keepers,
    'boss1': warden1, 'boss2': warden2, 'boss3': warden3, 'wayDown': way_down,
}
