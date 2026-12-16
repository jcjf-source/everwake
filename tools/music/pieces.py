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
    s = Piece('Set Out', bpm=92, beats=4, bars=66, loop=False, hall=2.3, seed=3, level=-14.6, tail=4.5)
    s.tempo = [(0, 0.95), (4, 0.97), (12, 1.0), (35, 1.0), (36, 0.97), (40, 0.97), (43, 0.97), (44, 1.0), (60, 1.0), (63, 0.95), (64, 0.84), (66, 0.74)]
    s.chords(0, 'Dsus2:4 | Bbmaj7:4 | Dsus2:4 | C:4')
    for bar in (4, 12, 28):
        s.chords(s.chords(bar, CALL_H), HOME_H)
    s.chords(s.chords(20, ROAD_H), ROAD2_H)
    s.chords(36, 'Bbmaj7:4 | C:4 | Am:4 | Dm:4 | Bb:4 | C:4 | D:4 | Bsus4:2 B:2')

    # Before dawn: a harp, a far horn.
    s.figure('harp', 0, 4, '0 1 2 3 4 3 2 1', dyn=[.42, .5], lo='D3', art='ring')
    s.bass('cellos', 0, 4, dyn=[.18, .30], lo='D2')
    s.bass('basses', 0, 4, dyn=[.18, .28], lo='D1')
    s.line('horn', 2, 'D4:1.5 E4:.5 A4:2 | G4:4', dyn=[.36, .42, .28])
    s.hit('harp', 0, 'D2:4 | Bb1:4 | D2:4 | C2:4', dyn=.5)

    # One voice sets out.
    s.figure('harp', 4, 8, '0 2 3 4 5 4 3 2', dyn=[.44, .5], lo='C3', art='ring')
    s.line('recorder', 4, CALL, dyn=[.55, .62], up=12)
    s.line('recorder', 8, HOME, dyn=[.68, .62, .5], up=12)
    s.pad('cellos violas violins2', 4, 8, dyn=[.2, .3, .26], lo='C3', hi='D4')
    s.bass('basses', 4, 8, dyn=[.24, .3], lo='D1')
    s.line('clarinet', 8, 'F4:2 G4:2 | F4:2 A4:2 | Bb4:2 G4:1 G4:1 | F4:4', dyn=[.4, .45, .3])

    # Others fall in beside it.
    s.line('cellos', 12, CALL, dyn=[.55, .62], up=-12)
    s.line('cellos', 16, HOME, dyn=[.7, .62, .52], up=-12)
    s.line('horn', 12, CALL, dyn=[.34, .4], up=-12)
    s.line('horn', 16, HOME, dyn=[.46, .42, .34], up=-12)
    s.pad('violas violins2 violins', 12, 8, dyn=[.3, .36, .4, .34], lo='A3', hi='D5')
    s.line('flute', 14, 'r:2 A5:1 G5:1 | F5:1 D5:1 E5:2 | r:1 F5:1 G5:1 F5:1 | C5:2 r:2 | r:1 D5:1 F5:1 G5:1 | A5:4', dyn=[.5, .6, .5])
    s.figure('harp', 12, 8, '0 2 3 5 4 3 2 3', dyn=.46, lo='C3', art='ring')
    s.bass('basses', 12, 8, dyn=.5, lo='D1', pulse=2, art='pizz')
    s.beat('framedrum', 12, 8, '6...3.4.5...3.43', dyn=[.42, .6])
    s.beat('frametap', 12, 8, '..3...4...3...45', dyn=[.5, .7])

    # The road opens.
    s.line('violins', 20, ROAD, dyn=[.6, .66])
    s.line('violins', 24, ROAD2, dyn=[.7, .76, .72])
    s.line('violins2', 20, ROAD, dyn=[.5, .55], up=-12 + 12)
    s.line('violins2', 24, 'Bb4:2 D5:2 | G4:2 F4:2 | G4:2 A4:1 G4:1 | E4:2 C#4:2', dyn=[.6, .66, .6])
    s.pad('trombones horns horns violas', 20, 8, dyn=[.3, .42, .46, .5], lo='F2', hi='C4')
    s.line('oboe flute', 21, 'r:2 F5:1 G5:1 | A5:1 r:3 | r:2 E5:1 F5:.5 G5:.5', dyn=[.5, .6])
    s.line('horns', 25, 'r:2 C4:.5 D4:.5 F4:1 | D4:2 r:2 | E4:2 C#4:1 A3:1', dyn=[.5, .62])
    s.bass('cellos', 20, 8, dyn=[.5, .62], lo='C2')
    s.bass('basses', 20, 8, dyn=[.46, .6], lo='D1')
    s.figure('violas', 20, 8, '0> 2 3 2 0 2 3 2', dyn=[.36, .5], lo='C3')
    s.figure('harp', 20, 8, '0 1 2 3 4 5 4 3', dyn=.46, lo='F3', art='ring')
    s.beat('framedrum', 20, 8, '7..35.4.6..35.45', dyn=[.6, .8])
    s.beat('taiko', 20, 8, '5.......3.....3.', dyn=[.4, .65])
    s.beat('snare', 24, 4, '3.1121113.112122', dyn=[.2, .55])
    s.roll('A2', 27, 4, [.2, .7])
    s.swell('swellmid', 28, dyn=.62)

    # Everyone walks.
    s.line('horns', 28, CALL, dyn=[.78, .84], bite=True)
    s.line('horns', 32, HOME, dyn=[.88, .8, .74], bite=True)
    s.line('trumpets', 32, HOME, dyn=[.66, .62, .55])
    s.line('violins', 28, 'A5:2 F5:1 E5:1 | E5:2 G5:2 | F5:2 A5:2 | D5:1 F5:1 E5:2 | F5:3 E5:.5 D5:.5 | C5:2 F5:2 | D5:2 D5:1 C5:1 | A4:4', dyn=[.66, .74, .76, .62])
    s.figure('violins2', 28, 8, '3 2 4 2 3 2 4 2', dyn=[.5, .58], lo='G3')
    s.figure('violas cellos', 28, 8, '0> 2 3 0 2> 0 3 2', dyn=[.56, .62], lo='C3')
    s.pad('trombones trombones trombones', 28, 8, dyn=[.46, .56, .5], lo='F2', hi='D4')
    s.bass('tuba basses', 28, 8, dyn=[.58, .68, .6], lo='D1')
    s.bass('cellos', 28, 8, dyn=[.55, .62], lo='C2')
    s.beat('taiko', 28, 8, '8...4.5.7...4.55', dyn=[.72, .8])
    s.beat('snare', 28, 8, '5.2242225.224244', dyn=[.5, .56])
    s.hit('timpani', 28, 'D3:2 A2:1 A2:1 | C3:3 G2:1 | Bb2:2 F2:2 | G2:2 C3:1 C3:1 | Bb2:3 Bb2:1 | F2:3 F2:1 | G2:3 C3:1 | D3:4', dyn=.62)
    s.beat('crash', 28, 1, '7...............', dyn=.8)
    s.beat('crash', 32, 1, '7...............', dyn=.8)
    s.beat('bassdrum', 28, 8, '8.......5.......', dyn=.75)
    s.bass('sub', 28, 8, dyn=.62, lo='D1')

    # A hill, and the land from it.
    s.line('flute', 36, 'r:1 F5:1 G5:.5 D6:1.5 | C6:3 r:1', dyn=[.5, .6, .45])
    s.line('oboe', 37, 'r:1 G4:1 A4:.5 E5:1.5 | D5:2 C5:2', dyn=[.5, .6, .4])
    s.line('clarinet', 38, 'r:1 A4:1 B4:.5 E5:1.5 | D5:1 A4:3', dyn=[.5, .6, .4])
    s.line('recorder', 39, 'r:1 D5:1 E5:.5 A5:1.5 | F5:4', dyn=[.5, .62, .4])
    s.figure('harp', 36, 8, '0 1 2 3 4 5 6 5', dyn=[.5, .56], lo='D3', art='ring')
    s.pad('cellos violas violins2 violins', 36, 4, dyn=[.3, .26, .3], lo='F3', hi='A4')
    s.bass('basses', 36, 4, dyn=[.36, .3], lo='D1')
    s.line('horns', 40, 'Bb3:1.5 C4:.5 F4:2 | C4:1.5 D4:.5 G4:2 | D4:1.5 E4:.5 A4:2 | B3:1.5 C#4:.5 F#4:2', dyn=[.45, .6, .85])
    s.line('violins', 40, 'D5:2 F5:2 | E5:2 G5:2 | F#5:2 A5:2 | E5:2 D#5:2', dyn=[.4, .6, .84])
    s.pad('cellos violas violins2', 40, 4, dyn=[.36, .55, .8], lo='F3', hi='F#4', art='trem')
    s.bass('basses cellos', 40, 4, dyn=[.4, .6, .8], lo='D2')
    s.pad('trombones trombones trumpets', 42, 2, dyn=[.3, .75], lo='F3', hi='F#4')
    s.roll('D3', 42, 4, [.2, .5])
    s.roll('B2', 43, 4, [.5, .88])
    s.beat('snare', 42, 2, '1111222233334456', dyn=[.35, .7])
    s.beat('taiko', 42, 2, '3...3...4.4.5555', dyn=[.4, .9])
    s.swell('swelllong', 44, dyn=.74)

    # Full light. From here everything is a tone higher.
    s.step = 2
    s.chords(s.chords(44, CALL_H), RISE_H)
    s.chords(s.chords(52, ROAD_H), 'Bb:4 | C:2 F:2 | Gm:4 | C:4')
    s.chords(60, 'Bb:4 | C:4 | Dm:4 | C:4 | D:4 | D:4')
    s.line('violins', 44, CALL, dyn=[.84, .9], up=12)
    s.line('violins', 48, RISE, dyn=[.95, .88, .92], up=12)
    s.line('violins2', 44, CALL, dyn=[.8, .86])
    s.line('violins2', 48, RISE, dyn=[.92, .84, .88])
    s.line('horns', 44, CALL, dyn=[.84, .9], bite=True)
    s.line('horns', 48, UNDER, dyn=[.88, .84], bite=True)
    s.line('trumpets', 44, 'r:4 | r:2 G4:.5^ A4:.5 C5:1 | r:4 | r:2 E4:.5^ G4:.5 C5:1', dyn=[.7, .8])
    s.line('trumpets', 48, RISE, dyn=[.86, .78, .84], bite=True)
    s.pad('choir choir choir choir', 44, 8, dyn=[.62, .74, .7], lo='D3', hi='F5', top=69)
    s.pad('trombones trombones trombones', 44, 8, dyn=[.6, .7], lo='F2', hi='D4', bite=True)
    s.bass('tuba basses', 44, 8, dyn=[.72, .8], lo='D1')
    s.bass('cellos', 44, 8, dyn=[.7, .76], lo='C2')
    s.figure('violas', 44, 8, '0> 2 3 2 4> 3 2 3', dyn=[.62, .68], lo='C3')
    s.figure('cellos', 44, 8, '0> . 0 . 2> . 0 2', dyn=[.6, .66], lo='C3')
    s.beat('taiko', 44, 16, '9...5.5.8...5.75', dyn=[.82, .9])
    s.beat('bassdrum', 44, 16, '8.......6.......', dyn=.85)
    s.beat('snare', 44, 16, '6.2252226.225255', dyn=[.58, .68])
    s.hit('timpani', 44, 'D3:2 A2:1 A2:1 | C3:3 G2:1 | Bb2:2 F2:2 | G2:2 C3:1 C3:1 | Bb2:3 Bb2:1 | F2:3 F2:1 | G2:2 C3:2 | D3:2 A2:1 D3:1', dyn=.74)
    for bar in (44, 48, 52, 56):
        s.beat('crash', bar, 1, '8...............', dyn=.86)

    s.line('violins', 52, ROAD, dyn=[.82, .88], up=12)
    s.line('violins', 56, 'D5:1 C5:.5 Bb4:.5 F5:2 | E5:.5 D5:.5 C5:1 A4:2 | Bb4:1 D5:1 G5:1 F5:1 | E5:4', dyn=[.9, .95], up=12)
    s.line('violins2', 52, ROAD, dyn=[.78, .84])
    s.line('violins2', 56, 'D5:1 C5:.5 Bb4:.5 F5:2 | E5:.5 D5:.5 C5:1 A4:2 | Bb4:1 D5:1 G5:1 F5:1 | E5:4', dyn=[.86, .9])
    s.line('horns', 52, 'r:2 D4:.5 E4:.5 A4:1 | F4:2 F4:.5 G4:.5 C5:1 | Bb4:2 G4:.5 A4:.5 D5:1 | C5:1 G4:1 E4:2 | F4:2 D4:.5 E4:.5 Bb4:1 | G4:2 F4:2 | G4:2 Bb4:2 | C5:2 G4:2', dyn=[.76, .86, .82, .9], bite=True)
    s.line('trumpets', 54, 'r:2 D5:1^ Bb4:1 | C5:2 G4:2 | r:4 | r:2 C5:.5^ C5:.5 A4:1 | Bb4:2 D5:2 | C5:2 E5:2', dyn=[.74, .9], bite=True)
    s.pad('choir choir choir choir', 52, 8, dyn=[.68, .72, .82], lo='D3', hi='F5', top=70)
    s.pad('trombones trombones trombones', 52, 8, dyn=[.62, .78], lo='F2', hi='D4', bite=True)
    s.bass('tuba basses', 52, 8, dyn=[.74, .84], lo='D1')
    s.bass('cellos', 52, 8, dyn=[.72, .8], lo='C2')
    s.figure('violas', 52, 8, '0> 2 3 2 4> 3 2 3', dyn=[.62, .72], lo='C3')
    s.hit('timpani', 52, 'Bb2:3 Bb2:1 | F2:3 F2:1 | G2:2 D3:2 | C3:3 C3:1 | Bb2:3 Bb2:1 | C3:2 F2:2 | G2:2 G2:1 G2:1 | C3:2 C3:1 C3:1', dyn=.74)

    # The theme's three notes, higher each time, and the same three alone.
    s.bass('sub', 44, 21, dyn=[.68, .74, .74, .5], lo='D1')
    s.line('violins', 60, 'F4:1.5 G4:.5 D5:2 | G4:1.5 A4:.5 E5:2 | D5:1.5 E5:.5 A5:2 | G5:2 F5:1 E5:1 | D5:4 | F#5:4', dyn=[.88, .96, .98, .8, .4], up=12 - 12)
    s.line('violins2', 60, 'F4:1.5 G4:.5 D5:2 | G4:1.5 A4:.5 E5:2 | D5:1.5 E5:.5 A5:2 | G5:2 F5:1 E5:1 | A4:4 | A4:4', dyn=[.84, .92, .94, .74, .36])
    s.line('horns', 60, 'F4:1.5 G4:.5 D4:2 | G4:1.5 A4:.5 E4:2 | D4:1.5 E4:.5 A4:2 | G4:2 F4:1 E4:1 | F#4:4 | F#4:4', dyn=[.86, .94, .96, .74, .3], bite=True)
    s.line('trumpets', 60, 'r:2 D5:2 | r:2 E5:2 | D5:1.5^ E5:.5 A5:2 | G5:2 F5:1 E5:1 | D5:4 | r:4', dyn=[.8, .92, .9, .6], bite=True)
    s.pad('choir choir choir choir', 60, 6, dyn=[.78, .86, .88, .7, .3], lo='D3', hi='F5', top=70)
    s.pad('trombones trombones trombones', 60, 5, dyn=[.72, .84, .84, .5], lo='F2', hi='D4')
    s.bass('tuba', 60, 5, dyn=[.78, .86, .5], lo='D1')
    s.bass('basses cellos', 60, 6, dyn=[.78, .86, .84, .6, .3], lo='D2')
    s.pad('cellos violas', 64, 2, dyn=[.6, .25], lo='D3', hi='A3')
    s.beat('taiko', 60, 3, '9...5.5.8.5.5.77', dyn=.95)
    s.beat('bassdrum', 60, 5, '9...............', dyn=[.9, .8])
    s.beat('crash', 60, 3, '8...............', dyn=.88)
    s.roll('C3', 63, 4, [.6, .8])
    s.roll('D3', 64, 6, [.78, .3, .1])
    s.swell('swellshort', 64, dyn=.7)
    s.figure('harp', 64, 1, '0 1 2 3 4 5 6 7', dyn=.6, lo='D3', art='ring')
    s.line('recorder', 64, 'r:2 D5:1.5 E5:.5 | A5:4', dyn=[.6, .6, .4])
    return s


def steel():
    s = Piece('Steel on the Hill', bpm=140, beats=4, bars=80, over=2, hall=1.9, seed=11, level=-14.3, wet=-1.0, tonic='E1', boom=0.8)
    s.step = 2
    s.chords(0, 'Dm:4 | Dm:4 | Dm:4 | C:4 | Dm:4 | Dm:4 | Bb:4 | C:4')
    tune = 'Dm:4 | C:4 | Bb:2 F:2 | Gm:2 C:2 | Bb:4 | C:4 | Gm:3 A:1 | Dm:4'
    for bar in (8, 16, 68):
        s.chords(bar, tune)
    s.chords(24, 'Bb:4 | C:4 | Dm:4 | Dm/C:4 | Bb:4 | C:4 | Gm:4 | A:4')
    s.chords(32, 'Dm:4 | Eb/D:4 | Dm:4 | Eb/D:4 | Gm/D:4 | Eb:4 | Dm:4 | A:4 | Bb:4 | C:4 | Asus4:4 | A:4')
    s.chords(44, SLOW_H + ' Bb:8 F:8 Gm:6 C:2 Dm:8')
    s.chords(60, 'Dm:4 | Dm:4 | Dm:4 | Bb7/D:4 | Dm:4 | Dm:4 | Bb:4 | A:4')
    s.chords(76, 'Bb:4 | C:4 | Gm:4 | A:4')

    chug = '0> . 0 0 2 . 0 . 3> . 0 0 2 . 1 .'
    low = '0> . . . 0 . 0 . 0> . . . 0 . 0 0'
    taiko = '9..5..7.9..5.77.'
    taiko2 = '9..5..7.9.7.8888'

    # The charge begins.
    s.figure('cellos', 0, 8, chug, step=.25, dyn=[.62, .58, .72], lo='C3')
    s.figure('basses', 0, 8, low, step=.25, dyn=[.66, .62, .74], lo='D1')
    s.figure('violas', 2, 6, chug, step=.25, dyn=[.4, .62], lo='C3')
    s.figure('violins2', 4, 4, '3> 2 3 4 3 2 1 2', step=.5, dyn=[.42, .66], lo='D4')
    s.line('trombones tuba', 0, 'D3:1> r:3 | r:4 | r:4 | C3:1^ r:2 C3:.5 C3:.5 | D3:1> r:3 | r:4 | Bb2:3 Bb2:.5 Bb2:.5 | C3:3 C3:.5 C3:.5', dyn=[.82, .6, .84], up=-12 + 12, bite=True)
    s.line('horns', 4, 'A3:4 | A3:2 Bb3:1 A3:1 | F3:2 Bb3:2 | E3:2 C4:2', dyn=[.3, .5, .8])
    s.beat('taiko', 0, 8, taiko * 3 + taiko2, dyn=[.8, .76, .9])
    s.beat('bassdrum', 0, 8, '9...............', dyn=.8)
    s.beat('tomlow', 4, 4, '..5...5..5..5.5.', dyn=[.5, .9])
    s.beat('snare', 4, 4, '2111211131113122', dyn=[.2, .6])
    s.beat('crash', 0, 1, '8...............', dyn=.8)
    s.roll('C3', 7, 4, [.3, .8])
    s.swell('swellshort', 8, dyn=.66)

    # The brass call it, then the violins take it up.
    first = 'D4:.5> r:.5 D4:.5 E4:.5 A4:2> | G4:1 F4:.5 E4:.5 C4:2 | D4:.5> r:.5 D4:.5 F4:.5 C5:2> | Bb4:1 A4:1 G4:1 E4:1'
    second = 'D5:2> C5:.5 Bb4:.5 F4:1 | C5:2> Bb4:.5 A4:.5 G4:1 | Bb4:1 A4:1 G4:1 E4:1 | D4:3 r:1'
    s.line('horns', 8, first, dyn=.82, bite=True)
    s.line('horns', 12, second, dyn=[.88, .8], bite=True)
    s.line('trombones', 8, first, dyn=.72, up=-12)
    s.line('trombones', 12, second, dyn=[.78, .72], up=-12)
    s.figure('cellos violas', 8, 16, chug, step=.25, dyn=.62, lo='C3')
    s.figure('basses', 8, 16, low, step=.25, dyn=.68, lo='D1')
    s.figure('violins2', 8, 8, '3> 2 3 4 3 2 1 2', step=.5, dyn=.56, lo='D4')
    s.line('violins', 8, 'r:4 | r:2 C5:.25 D5:.25 E5:.25 F5:.25 G5:1> | r:4 | r:2 G5:.25 F5:.25 E5:.25 D5:.25 C5:1> | r:4 | r:2 G5:.25 A5:.25 Bb5:.25 A5:.25 G5:1> | r:4 | A5:.5> r:.5 D5:.25 E5:.25 F5:.25 G5:.25 A5:2>', dyn=.66, bite=True)
    s.bass('tuba', 8, 16, dyn=.6, lo='D1')
    s.beat('taiko', 8, 16, taiko * 3 + taiko2, dyn=.84)
    s.beat('bassdrum', 8, 16, '9.........6.....', dyn=.8)
    s.beat('snare', 8, 16, '2.1161112.116121', dyn=[.5, .66])
    s.beat('tomlow', 16, 8, '..5...5..5..5.5.', dyn=.75)
    s.beat('crash', 8, 16, ('8' + '.' * 15) + '.' * 48, dyn=.8)
    s.hit('timpani', 8, 'D3:2 D3:1 A2:1 | C3:4 | Bb2:2 F2:2 | G2:2 C3:2 | Bb2:3 Bb2:1 | C3:3 C3:1 | G2:3 A2:1 | D3:2 A2:1 D3:1', dyn=.68)

    s.line('violins', 16, first, dyn=.84, up=12, bite=True)
    s.line('violins', 20, second, dyn=[.9, .82], up=12, bite=True)
    s.line('violins2', 16, first, dyn=.76, bite=True)
    s.line('violins2', 20, second, dyn=[.82, .76], bite=True)
    s.line('trumpets', 16, "r:4 | r:2 E4:.5' G4:.5' C5:1> | r:4 | r:2 G4:.5' G4:.5' C5:1> | r:2 D4:.5' F4:.5' Bb4:1> | r:2 E4:.5' G4:.5' C5:1> | r:4 | A4:.5' A4:.5' D5:2> r:1", dyn=.8, bite=True)
    s.line('horns', 16, "F4:2 D4:2 | r:2 C4:.5' E4:.5' G4:1> | F4:2 A4:2 | r:2 E4:.5' E4:.5' G4:1> | F4:2 Bb3:.5' D4:.5' F4:1> | E4:2 C4:.5' E4:.5' G4:1> | D4:3 C#4:1 | F4:.5' F4:.5' A4:2> r:1", dyn=.72, bite=True)
    s.pad('trombones trombones', 16, 8, dyn=.6, lo='F2', hi='D4', bite=True)
    s.hit('timpani', 16, 'D3:2 D3:1 A2:1 | C3:4 | Bb2:2 F2:2 | G2:2 C3:2 | Bb2:3 Bb2:1 | C3:3 C3:1 | G2:3 A2:1 | D3:2 D3:.5 D3:.5 D3:1', dyn=.7)

    # The line holds.
    s.line('trumpets', 24, 'D5:3> C5:.5 Bb4:.5 | C5:2 G4:2 | A4:3 F4:.5 G4:.5 | A4:2 r:2 | D5:3> E5:.5 F5:.5 | E5:2 C5:2 | D5:2 Bb4:2 | C#5:4', dyn=[.84, .8, .88, .92], bite=True)
    s.line('horns', 24, 'F4:3> E4:.5 D4:.5 | E4:2 C4:2 | D4:3 D4:.5 E4:.5 | F4:1 E4:1 D4:1 C4:1 | F4:3> G4:.5 A4:.5 | G4:2 E4:2 | G4:2 D4:2 | E4:4', dyn=[.84, .8, .88, .9], bite=True)
    s.pad('trombones trombones trombones', 24, 8, dyn=[.66, .78], lo='F2', hi='D4', bite=True)
    s.bass('tuba', 24, 8, dyn=.74, lo='D1')
    s.figure('violins', 24, 8, '3 4 5 4 3 4 5 4 6 5 4 5 3 4 5 4', step=.25, dyn=[.56, .62, .7], lo='D4')
    s.figure('violins2', 24, 8, '3 2 1 2 3 2 1 2 4 3 2 3 3 2 1 2', step=.25, dyn=[.54, .6, .68], lo='D4')
    s.figure('violas cellos', 24, 8, chug, step=.25, dyn=.64, lo='C3')
    s.figure('basses', 24, 8, low, step=.25, dyn=.72, lo='D1')
    s.beat('taiko', 24, 8, '9.5.7.5.9.5.7.77', dyn=.88)
    s.beat('bassdrum', 24, 8, '9.......7.......', dyn=.82)
    s.beat('snare', 24, 8, '3.1181123.118133', dyn=.72)
    s.beat('tomhigh', 24, 8, '............5.67', dyn=.8)
    s.beat('crash', 24, 8, ('8' + '.' * 15) + '.' * 48, dyn=.86)
    s.hit('timpani', 24, 'Bb2:3 Bb2:1 | C3:3 C3:1 | D3:3 D3:1 | C3:4 | Bb2:3 Bb2:1 | C3:3 C3:1 | G2:3 G2:1 | A2:2 A2:1 A2:1', dyn=.72)

    # Between two rushes: breath, and eyes on one another.
    s.beat('deepdrum', 32, 8, '7.......4.......', dyn=.62)
    s.beat('bassdrum', 32, 1, '8...............', dyn=.7)
    s.beat('frametap', 32, 8, '5..3..4.5..3..44', dyn=[.8, .6, .8])
    s.beat('tomlow', 34, 6, '3.....3.....3.3.', dyn=[.4, .6])
    s.figure('cellos', 32, 8, '0> . . 0 . . 2 . 0 . . 0 . . 1 .', step=.25, dyn=[.5, .42, .52], lo='C3')
    s.figure('basses', 32, 8, '0> . . . . . . . 0 . . . . . . .', step=.25, dyn=[.6, .5, .6], lo='D1', art='pizz')
    s.pad('violins2 violins', 32, 8, dyn=[.34, .28, .4], lo='A4', hi='A5', art='trem')
    s.line('horn', 33, 'r:1 D4:1 Eb4:.5 Bb4:1.5 | A4:4 | r:1 D4:1 Eb4:.5 G4:1.5 | G4:4', dyn=[.5, .62, .5])
    s.line('bassoon clarinet', 37, 'r:1 Eb3:1 F3:.5 Bb3:1.5 | A3:2 F3:2 | E3:4', dyn=[.6, .68, .6])
    s.line('violas', 36, 'Bb3:2 D4:2 | Bb3:2 Eb4:2 | D4:2 F4:2 | E4:2 C#4:2', dyn=[.4, .55])
    # ... and up again.
    s.figure('cellos violas', 40, 4, chug, step=.25, dyn=[.5, .74], lo='C3')
    s.figure('basses', 40, 4, low, step=.25, dyn=[.55, .78], lo='D1')
    s.line('violins', 40, 'F5:2 D5:2 | G5:2 E5:2 | A5:1 G5:1 D5:1 E5:1 | C#5:1 E5:1 A5:2', dyn=[.5, .9])
    s.line('violins2', 40, 'D5:2 Bb4:2 | E5:2 C5:2 | D5:1 E5:1 A4:1 D5:1 | A4:1 C#5:1 E5:2', dyn=[.48, .86])
    s.line('horns', 40, 'D4:2 F4:2 | E4:2 G4:2 | E4:4 | E4:4', dyn=[.4, .86])
    s.pad('trombones trombones', 42, 2, dyn=[.4, .84], lo='E3', hi='E4')
    s.beat('snare', 40, 4, '2111211122113122' + '3222322243224433', dyn=[.3, .62, .8])
    s.beat('taiko', 40, 4, '7.....5.7.....55' + '8.5.8.5.8.8.8888', dyn=[.6, .95])
    s.roll('A2', 42, 8, [.25, .5, .9])
    s.swell('swellmid', 44, dyn=.78)

    # The whole theme, at half its pace, over the charge.
    s.line('horns', 44, stretch(CALL, 2), dyn=[.86, .9], bite=True)
    s.line('horns', 52, stretch(UNDER, 2), dyn=[.92, .86, .92], bite=True)
    s.line('trombones', 44, stretch(CALL, 2), dyn=[.74, .78], up=-12)
    s.line('trombones', 52, stretch(RISE, 2), dyn=[.84, .76, .82], up=-12)
    s.line('trumpets', 52, stretch(RISE, 2), dyn=[.82, .76, .86], bite=True)
    s.line('trumpets', 46, "r:2 G4:.5' G4:.5' C5:1> | r:4 | r:4 | r:2 F4:.5' A4:.5' C5:1> | r:4 | r:2 G4:.5' G4:.5' E5:1>", dyn=.76, bite=True)
    s.pad('choir choir choir', 44, 16, dyn=[.4, .56, .66, .6], lo='A3', hi='F5', top=70)
    s.figure('violins', 44, 16, '6 5 4 5 3 4 5 4 6 5 4 5 3 4 5 4', step=.25, dyn=[.58, .66, .7], lo='A3')
    s.figure('violins2', 44, 16, '3 2 1 2 3 2 1 2 4 3 2 3 3 2 1 2', step=.25, dyn=[.56, .62, .68], lo='D4')
    s.figure('violas cellos', 44, 16, chug, step=.25, dyn=[.64, .7], lo='C3')
    s.figure('basses', 44, 16, low, step=.25, dyn=.72, lo='D1')
    s.bass('tuba', 44, 16, dyn=.74, lo='D1')
    s.beat('taiko', 44, 16, taiko * 3 + taiko2, dyn=[.88, .95])
    s.beat('bassdrum', 44, 16, '9.......7.......', dyn=.85)
    s.beat('snare', 44, 16, '3.1181123.118133', dyn=[.66, .78])
    s.beat('tomlow', 52, 8, '..5...5..5..5.5.', dyn=.85)
    s.beat('crash', 44, 16, ('8' + '.' * 15) + '.' * 48, dyn=.88)
    s.hit('timpani', 44, 'D3:3 D3:1 | D3:2 A2:2 | C3:3 C3:1 | C3:2 G2:2 | Bb2:4 | F2:4 | G2:4 | C3:2 C3:1 C3:1 | Bb2:3 Bb2:1 | Bb2:2 D3:2 | F2:3 F2:1 | F2:2 C3:2 | G2:4 | C3:2 C3:2 | D3:3 D3:1 | D3:1 A2:1 D3:1 D3:1', dyn=.74)

    # Steel only.
    riff = "D2:.5> D2:.5' r:.5 F2:.5' r:.5 D2:.5' Ab2:.5> G2:.5' | D2:.5> D2:.5' r:.5 F2:.5' r:.5 D2:.5' C2:.5> C#2:.5'"
    s.line('cellos', 60, ' | '.join([riff] * 3), dyn=[.7, .74, .8], up=12, art='short')
    s.line('basses', 60, ' | '.join([riff] * 3), dyn=[.74, .78, .84], art='short')
    s.line('tuba', 60, ' | '.join([riff] * 3), dyn=[.6, .64, .74], up=0, art='short')
    s.line('trombones', 62, ' | '.join([riff] * 2), dyn=[.6, .76], up=12, art='short')
    s.beat('taiko', 60, 6, '9.5...7.5.5.8.7.', dyn=[.85, .95])
    s.beat('bassdrum', 60, 6, '9...............', dyn=.85)
    s.beat('anvil', 60, 6, '....7.......7.4.', dyn=[.7, .85])
    s.beat('tomhigh', 60, 6, '..5..5....55..6.', dyn=.8)
    s.beat('snare', 62, 4, '1.1121111.112122', dyn=[.3, .6])
    s.line('horns trumpets', 62, "r:1.5 A4:.5' r:2 | r:1.5 Ab4:.5' r:1 Ab4:.5' G4:.5' | r:1.5 A4:.5' r:2 | r:1.5 A4:.5' r:1 A4:.5' Bb4:.5'", dyn=[.7, .8], art='short')
    s.line('violins violins2', 64, 'r:4 | r:2 D5:.25 E5:.25 F5:.25 G5:.25 A5:1>', dyn=.72, bite=True)
    s.figure('cellos violas', 66, 2, chug, step=.25, dyn=[.66, .78], lo='C3')
    s.figure('basses', 66, 2, low, step=.25, dyn=[.7, .8], lo='D1')
    s.line('horns', 66, 'D4:2 F4:2 | E4:2 A4:2', dyn=[.5, .9], bite=True)
    s.line('trumpets', 66, 'F4:2 Bb4:2 | A4:2 C#5:2', dyn=[.5, .88], bite=True)
    s.bass('trombones tuba', 66, 2, dyn=[.6, .84], lo='D2')
    s.beat('taiko', 66, 2, '9.5.7.5.9.7.8888', dyn=[.85, 1])
    s.beat('snare', 66, 2, '4223422344334455', dyn=[.5, .8])
    s.swell('swellshort', 68, dyn=.76)

    # All of it together.
    s.line('horns', 68, first, dyn=.9, bite=True)
    s.line('horns', 72, second, dyn=[.94, .86], bite=True)
    s.line('trumpets', 68, first, dyn=.82, bite=True)
    s.line('trumpets', 72, second, dyn=[.88, .8], bite=True)
    s.line('violins', 68, first, dyn=.88, up=12, bite=True)
    s.line('violins', 72, second, dyn=[.92, .84], up=12, bite=True)
    s.figure('violins2', 68, 8, '3 2 1 2 3 2 1 2 4 3 2 3 3 2 1 2', step=.25, dyn=.64, lo='D4')
    s.pad('trombones trombones trombones', 68, 8, dyn=.74, lo='F2', hi='D4', bite=True)
    s.bass('tuba', 68, 8, dyn=.76, lo='D1')
    s.figure('violas cellos', 68, 8, chug, step=.25, dyn=.68, lo='C3')
    s.figure('basses', 68, 8, low, step=.25, dyn=.74, lo='D1')
    s.beat('taiko', 68, 8, taiko * 3 + taiko2, dyn=.95)
    s.beat('bassdrum', 68, 8, '9.......7.......', dyn=.86)
    s.beat('snare', 68, 8, '3.1181123.118133', dyn=.78)
    s.beat('tomlow', 68, 8, '..5...5..5..5.5.', dyn=.85)
    s.beat('crash', 68, 8, ('8' + '.' * 15) + '.' * 48, dyn=.88)
    s.hit('timpani', 68, 'D3:2 D3:1 A2:1 | C3:4 | Bb2:2 F2:2 | G2:2 C3:2 | Bb2:3 Bb2:1 | C3:3 C3:1 | G2:3 A2:1 | D3:2 A2:1 D3:1', dyn=.76)
    # The turn, back to the charge.
    s.bass('sub', 0, 32, dyn=[.6, .68], lo='D1')
    s.bass('sub', 42, 38, dyn=[.5, .72, .72, .72, .66], lo='D1')
    s.line('horns trombones', 76, "Bb3:.5> r:1 Bb3:.5' D4:.5> r:1.5 | C4:.5> r:1 C4:.5' E4:.5> r:1.5 | G3:.5> r:1 Bb3:.5' D4:1> D4:1 | C#4:3 r:1", dyn=[.84, .8, .86], bite=True)
    s.line('trumpets', 76, "F4:.5> r:1 F4:.5' Bb4:.5> r:1.5 | G4:.5> r:1 G4:.5' C5:.5> r:1.5 | D4:.5> r:1 G4:.5' Bb4:1> Bb4:1 | A4:3 r:1", dyn=[.8, .76, .84], bite=True)
    s.figure('cellos violas', 76, 4, chug, step=.25, dyn=[.6, .72], lo='C3')
    s.figure('basses', 76, 4, low, step=.25, dyn=[.68, .76], lo='D1')
    s.line('violins', 78, 'Bb5:.5 A5:.5 G5:.5 F5:.5 D5:.5 C5:.5 Bb4:.5 G4:.5 | A4:.5 C#5:.5 E5:.5 G5:.5 A5:2', dyn=[.6, .74, .84])
    s.line('violins2', 78, 'G5:.5 F5:.5 D5:.5 C5:.5 Bb4:.5 A4:.5 G4:.5 D4:.5 | E4:.5 A4:.5 C#5:.5 E5:.5 G5:2', dyn=[.56, .7, .8])
    s.beat('taiko', 76, 4, '9..5....9..5..5.' * 2 + '9..5..7.9..5..7.' + '9.7.8.7.88889999', dyn=.9)
    s.beat('bassdrum', 76, 4, '9...............', dyn=.82)
    s.beat('tomlow', 78, 2, '..5...5..5..5.5.', dyn=.85)
    s.beat('snare', 78, 2, '2111311131114233', dyn=[.5, .8])
    s.roll('A2', 79, 4, [.4, .85])
    s.swell('swellshort', 80, dyn=.6)
    # As played: without the violins' turn at the tune, half the breath, and the second time round.
    s.keep((0, 8), (8, 16), (24, 32), (32, 36), (40, 44), (44, 60), (60, 64), (76, 80))
    return s


def keepers():
    s = Piece('Keepers of the Seals', bpm=76, beats=4, bars=40, over=2, hall=2.8, seed=21, level=-14.0, wet=0.5, tonic='C1', boom=1.8)
    s.step = -2
    for bar in (0, 4, 8, 28, 32):
        s.chords(bar, WARD_H)
    s.chords(12, 'Dm:4 | Eb/D:4 | Bb7/D:4 | Gm/D:2 A:2 | Dm:4 | Bb:4 | Gm:4 | A:4')
    s.chords(20, 'Dm:4 | Dm:2 Bb7/D:2 | Eb/D:4 | Dm:4 | Gm/D:4 | Ddim7:4 | Eb:4 | A:4')
    s.chords(36, 'Dm:4 | Bb:4 | Gm:4 | Eb:2 A:2')
    tread = '0> . 0 0 1 . 0 .'

    # It stands up.
    s.line('tuba basses', 0, WARD, dyn=[.78, .8], up=-12, bite=True)
    s.line('cellos trombones', 0, WARD, dyn=[.78, .8], bite=True)
    s.figure('violas', 0, 4, tread, dyn=.6, lo='C3')
    s.beat('taiko', 0, 4, '8...........6.44', dyn=.8)
    s.beat('anvil', 0, 4, '........7.......', dyn=.7)
    s.hit('bells', 0, 'D5:4 | r:4 | D5:4 | r:4', dyn=.62)
    s.beat('deepdrum', 0, 4, '8.......5.......', dyn=.85)
    s.beat('gong', 0, 1, '8...............', dyn=.75)
    s.beat('bassdrum', 0, 1, '9...............', dyn=.8)
    s.pad('choir choir choir', 2, 2, dyn=[.2, .5], lo='D3', hi='D4', art='hum')
    s.bass('sub', 0, 4, dyn=.55, lo='D1')

    # It walks.
    s.bass('sub', 4, 16, dyn=[.64, .72], lo='D1')
    s.bass('sub', 28, 12, dyn=[.78, .78, .6], lo='D1')
    s.figure('cellos', 4, 8, tread, dyn=[.62, .72], lo='C3')
    s.figure('violas', 8, 4, tread, dyn=[.56, .66], lo='C3')
    s.figure('basses', 4, 8, 'b> . b b b . b .', dyn=[.68, .76], lo='D1')
    s.line('tuba', 4, WARD, dyn=[.74, .8], up=-12, bite=True)
    s.line('trombones', 4, WARD, dyn=[.76, .82], bite=True)
    s.line('tuba', 8, WARD, dyn=[.78, .84], up=-12, bite=True)
    s.line('trombones', 8, WARD, dyn=[.8, .86], bite=True)
    s.line('horns', 8, 'F3:1.5 G3:.5 Bb3:2 | Bb3:3 Bb3:.5 Bb3:.5 | F3:1.5 G3:.5 B3:1 D4:1 | D4:2 C#4:2', dyn=[.74, .84], bite=True)
    s.line('violins violins2', 8, 'D5:2 Bb4:2 | Bb4:3 Bb4:1 | A4:2 Ab4:1 F4:1 | G4:2 E4:2', dyn=[.5, .6, .66], art='trem')
    s.beat('deepdrum', 4, 8, '9.......6.....5.', dyn=.9)
    s.beat('taiko', 4, 8, '....7.......7.44', dyn=[.75, .88])
    s.beat('anvil', 4, 8, '........8.......', dyn=[.72, .82])
    s.hit('timpani', 4, 'D3:3 D3:1 | D3:2 D3:2 | D3:3 D3:1 | D3:2 A2:2 | D3:3 D3:1 | D3:2 D3:2 | D3:3 D3:1 | D3:2 A2:1 A2:1', dyn=.68)
    s.roll('A2', 11, 2, [.4, .8], at=2)
    s.hit('bells', 8, 'D5:4 | r:4 | D5:4 | r:4', dyn=.6)
    s.swell('swellmid', 12, dyn=.66)

    # The seal's own song. The horns try the theme; it is pulled down each time.
    s.pad('choir choir choir choir', 12, 8, dyn=[.74, .7, .82, .86], lo='D3', hi='F5', top=69)
    s.pad('organ organ organ', 12, 8, dyn=[.5, .6], lo='D3', hi='D5')
    s.line('horns', 12, 'D4:1.5 E4:.5 A4:2 | G4:3 F4:.5 Eb4:.5 | D4:1.5 F4:.5 Ab4:2 | G4:2 E4:1 C#4:1 | A3:1.5 Bb3:.5 D4:2 | F4:2 D4:2 | Bb4:1.5 A4:.5 G4:2 | A4:2 C#4:2', dyn=[.8, .76, .84, .9], bite=True)
    s.line('trumpets', 16, 'r:2 D4:1 F4:1 | Bb4:3 A4:1 | G4:2 D5:2 | C#5:3 r:1', dyn=[.6, .84], bite=True)
    s.pad('trombones trombones', 12, 8, dyn=[.6, .72], lo='F2', hi='D4', bite=True)
    s.bass('tuba basses', 12, 8, dyn=[.7, .8], lo='D1')
    s.figure('cellos violas', 12, 8, '0> 2 3 2 0> 2 3 2', dyn=[.58, .68], lo='C3')
    s.line('violins', 12, 'A5:4 | Bb5:4 | Ab5:4 | G5:2 E5:2 | F5:4 | D5:2 F5:2 | G5:2 Bb5:2 | A5:4', dyn=[.56, .6, .72], art='trem')
    s.line('violins2', 12, 'F5:4 | G5:4 | F5:4 | D5:2 C#5:2 | D5:4 | Bb4:2 D5:2 | D5:2 G5:2 | E5:4', dyn=[.54, .58, .7], art='trem')
    s.beat('deepdrum', 12, 8, '9.......6.......', dyn=.9)
    s.beat('taiko', 12, 8, '....6...5...7.55', dyn=[.75, .9])
    s.beat('crash', 12, 8, ('7' + '.' * 15) + '.' * 48, dyn=.8)
    s.beat('anvil', 16, 4, '....6.......8...', dyn=.8)
    s.hit('timpani', 12, 'D3:3 D3:1 | D3:3 D3:1 | D3:3 D3:1 | D3:2 A2:2 | D3:3 D3:1 | Bb2:3 Bb2:1 | G2:3 G2:1 | A2:2 A2:1 A2:1', dyn=.7)

    # It waits. Something ticks.
    s.beat('gong', 20, 1, '7...............', dyn=.72)
    s.beat('deepdrum', 20, 8, '8...............', dyn=[.8, .6, .8])
    s.beat('frametap', 20, 8, '4...2...4...2.3.', dyn=[.6, .8])
    s.hit('bells', 20, 'D5:4 | r:4 | D5:4 | r:4 | D5:4 | r:4 | Eb5:4 | r:4', dyn=.52)
    s.line('bassoon', 20, 'r:4 | D3:1.5 Eb3:.5 Ab3:2 | G3:3 F3:.5 Eb3:.5 | D3:4 | r:4', dyn=[.5, .66, .5])
    s.line('cello', 24, 'D3:1.5 Eb3:.5 Bb3:2 | Ab3:3 G3:.5 F3:.5 | Eb3:2 G3:2 | A3:4', dyn=[.55, .72, .7])
    s.bass('basses', 20, 8, dyn=[.4, .34, .5, .66], lo='D1', art='trem')
    s.bass('sub', 20, 8, dyn=[.5, .4, .55], lo='D1')
    s.pad('choir choir choir', 20, 8, dyn=[.46, .34, .4, .62], lo='D3', hi='D4', art='hum')
    s.pad('violins2 violins', 22, 6, dyn=[.14, .3, .6], lo='A4', hi='Bb5', art='trem')
    s.hit('harp', 20, 'D2:4 | D2:4 | Eb2:4 | D2:4 | D2:4 | D2:4 | Eb2:4 | A1:4', dyn=.6)
    s.line('horns', 26, 'G3:2 Bb3:2 | A3:2 C#4:2', dyn=[.3, .8])
    s.pad('trombones trombones', 26, 2, dyn=[.3, .78], lo='G2', hi='C4')
    s.roll('A2', 27, 4, [.2, .85])
    s.beat('taiko', 27, 1, '4...5...6.6.7777', dyn=[.6, 1])
    s.swell('swelllong', 28, dyn=.74)
    s.swell('drumrise', 28, dyn=.62, seconds=3)

    # The weight of it.
    for bar in (28, 32):
        s.line('trombones', bar, WARD, dyn=[.95, 1], bite=True)
        s.line('tuba', bar, WARD, dyn=[.84, .9], up=-12, bite=True)
        s.line('cellos', bar, WARD, dyn=[.8, .86], bite=True)
        s.hit('bells', bar, 'D5:4 | r:4 | D5:4 | r:4', dyn=.72)
    s.line('horns', 28, 'D4:1.5 E4:.5 D4:2 | Bb3:3 C4:.5 Bb3:.5 | D4:1.5 E4:.5 F4:1 Ab4:1 | G4:2 E4:2', dyn=[.84, .9], bite=True)
    s.line('horns', 32, 'F4:1.5 G4:.5 F4:2 | D4:3 D4:.5 Bb3:.5 | A4:1.5 A4:.5 Ab4:1 D4:1 | Bb4:2 A4:2', dyn=[.88, .94], bite=True)
    s.line('trumpets', 32, 'D5:1.5 E5:.5 D5:2 | Bb4:3 C5:.5 Bb4:.5 | D5:1.5 E5:.5 F5:1 D5:1 | D5:2 C#5:2', dyn=[.8, .88], bite=True)
    s.line('violins', 28, 'A5:2 Ab5:2 | G5:3 G5:1 | F5:2 B5:2 | Bb5:2 A5:2 | A5:2 Bb5:2 | G5:3 G5:1 | F5:2 Ab5:2 | G5:2 E5:2', dyn=[.74, .86], bite=True)
    s.line('violins2', 28, 'F5:2 F5:2 | D5:3 Eb5:1 | D5:2 Ab5:2 | G5:2 E5:2 | F5:2 F5:2 | D5:3 Eb5:1 | D5:2 F5:2 | D5:2 C#5:2', dyn=[.72, .84], bite=True)
    s.pad('choir choir choir choir', 28, 8, dyn=[.84, .94], lo='D3', hi='F5', top=70)
    s.pad('organ organ organ', 28, 8, dyn=[.66, .76], lo='D3', hi='D5')
    s.bass('pedal', 28, 8, dyn=.7, lo='D1')
    s.figure('violas', 28, 8, '0> 0 2 0 3> 0 2 1', dyn=[.68, .76], lo='C3')
    s.figure('basses', 28, 8, 'b> . b b b . b b', dyn=[.8, .86], lo='D1')
    s.beat('deepdrum', 28, 8, '9.......7.....6.', dyn=.95)
    s.beat('taiko', 28, 8, '6...8...6.5.8.77', dyn=[.88, .98])
    s.beat('anvil', 28, 8, '........9.......', dyn=.88)
    s.beat('crash', 28, 8, ('8' + '.' * 15) + '.' * 16, dyn=.86)
    s.beat('gong', 28, 1, '8...............', dyn=.75)
    s.hit('timpani', 28, 'D3:3 D3:1 | D3:2 D3:1 D3:1 | D3:3 D3:1 | D3:2 A2:1 A2:1 | D3:3 D3:1 | D3:2 D3:1 D3:1 | D3:3 D3:1 | D3:2 A2:1 A2:1', dyn=.78)

    # Down again, step by step, to where it began.
    s.line('horns trombones', 36, 'A3:2 F3:2 | F3:2 D3:2 | D3:2 Bb2:2 | G3:2 E3:2', dyn=[.84, .66, .5], bite=True)
    s.line('tuba basses', 36, 'D2:4 | Bb1:4 | G1:4 | Eb1:2 A1:2', dyn=[.82, .7, .58], bite=True, up=0)
    s.figure('cellos violas', 36, 4, tread, dyn=[.7, .46], lo='C3')
    s.pad('choir choir choir', 36, 4, dyn=[.78, .5, .36], lo='D3', hi='A4')
    s.line('violins violins2', 36, 'D5:2 F5:2 | D5:4 | Bb4:4 | G4:2 C#5:2', dyn=[.66, .5, .4], art='trem')
    s.beat('deepdrum', 36, 4, '9.......6.......', dyn=[.9, .7])
    s.beat('taiko', 36, 4, '....7.......6.4.', dyn=[.85, .6])
    s.beat('anvil', 36, 4, '........7.......', dyn=[.75, .5])
    s.roll('A2', 39, 2, [.3, .6], at=2)
    # As played: less of the walk and of the wait, and from its height straight back to the start.
    s.keep((0, 4), (8, 12), (12, 20), (20, 22), (26, 28), (28, 36))
    return s


BOSS = dict(bpm=72, beats=4, hall=3.0, over=1)


def warden1():
    s = Piece('The Stair-warden I', bars=36, seed=31, level=-15.0, wet=1.5, **BOSS)
    s.chords(0, 'D5:4 | Bb7/D:4 | Gm/D:4 | Gm/D:4 | Dm:4 | Ddim7:4 | Gm/D:4 | A:4')
    s.chords(8, 'Dm:4 | Bb7/D:4 | Gm/D:4 | Gm/D:2 Eb/D:2 | Dm:4 | Ddim7:4 | Gm/D:4 | A:4')
    s.chords(16, 'D5:4 | D5:4 | Bbmaj7:4 | Asus4:4')
    s.chords(20, WARD_H)
    s.chords(24, WARD_H)
    s.chords(28, 'Dm:4 | C:4 | Ddim7:4 | Gm/D:4 | Dm:4 | Eb/D:4 | D5:4 | D5:4')

    # It has always stood here. Its pulse never changes.
    s.beat('deepdrum', 0, 36, '8.....5.........', dyn=[.66, .62, .78, .66, .84, .7, .64])
    s.bass('sub', 0, 36, dyn=.5, lo='D1')
    s.bass('pedal', 0, 8, dyn=[.46, .52], lo='D1')
    s.bass('pedal', 8, 12, dyn=[.5, .6, .44], lo='D1')
    s.bass('pedal', 20, 16, dyn=[.6, .72, .5, .46], lo='D1')
    s.beat('gong', 0, 1, '5...............', dyn=.75)
    s.hit('bells', 0, 'D5:4 | r:4 | r:4 | r:4 | D5:4 | r:4 | r:4 | r:4', dyn=.5)
    s.line('basses', 0, stretch(WARD, 2), dyn=[.5, .6, .55], up=-12)
    s.line('cellos', 0, stretch(WARD, 2), dyn=[.44, .56, .5])
    s.line('tuba', 4, 'D2:3 Eb2:1 | Ab2:4 | G2:4 | A2:4', dyn=[.36, .5])
    s.pad('choir choir', 2, 6, dyn=[.16, .36, .42], lo='D3', hi='A3', art='hum')
    s.line('bowed', 2, 'A5:4 | r:4 | Ab5:4 | r:4 | Bb5:4 | A5:4', dyn=[.5, .6])

    # The choir of the stair.
    s.beat('gong', 8, 1, '7...............', dyn=.75)
    s.beat('bassdrum', 8, 1, '9...............', dyn=.78)
    s.beat('taiko', 8, 8, '7...............', dyn=.62)
    s.line('trombones', 8, stretch(WARD, 2), dyn=[.72, .74, .66])
    s.line('tuba', 8, stretch(WARD, 2), dyn=[.68, .66], up=-12)
    s.pad('choir choir choir choir', 8, 8, dyn=[.66, .7, .74, .56], lo='D3', hi='D5', top=65)
    s.pad('organ organ', 8, 8, dyn=[.36, .5], lo='D3', hi='A4')
    s.line('violins', 8, 'A5:4 | Ab5:4 | G5:4 | G5:2 Eb5:2 | F5:4 | Ab5:4 | G5:4 | E5:4', dyn=[.3, .42, .46, .3], art='trem')
    s.line('violins2', 8, 'D5:4 | D5:4 | D5:4 | D5:2 Bb4:2 | D5:4 | B4:4 | D5:4 | C#5:4', dyn=[.28, .4, .44, .28], art='trem')
    s.bass('basses cellos', 8, 8, dyn=[.5, .6, .5], lo='D2')
    s.hit('bells', 8, 'D5:4 | r:4 | r:4 | r:4 | D5:4 | r:4 | r:4 | r:4', dyn=.56)
    s.hit('timpani', 8, 'D3:4 | r:4 | D3:4 | r:2 D3:2 | D3:4 | r:4 | D3:4 | A2:4', dyn=.5)
    s.swell('gongroll', 12, dyn=.5)

    # Someone climbs. Nothing answers.
    s.line('violin', 16, 'r:1 D5:1 E5:.5 A5:1.5 | G5:2 E5:2 | D5:1 F5:.5 A5:2.5 | D5:2 E5:2', dyn=[.55, .62, .5])
    s.pad('violas violins2', 16, 4, dyn=[.16, .24, .18], lo='A3', hi='A4')
    s.bass('cellos', 16, 4, dyn=[.26, .3], lo='D2')
    s.hit('harp', 16, 'D3:4 | A2:4 | Bb2:4 | A2:4', dyn=.44)
    s.beat('gong', 19, 1, '........4.......', dyn=.7)

    # It notices.
    s.line('trombones', 20, WARD, dyn=[.66, .74], bite=True)
    s.line('trombones', 24, WARD, dyn=[.78, .86], bite=True)
    s.line('tuba', 20, WARD, dyn=[.62, .7], up=-12, bite=True)
    s.line('tuba', 24, WARD, dyn=[.74, .82], up=-12, bite=True)
    s.line('horns', 24, 'F3:1.5 G3:.5 Bb3:2 | Bb3:3 Bb3:.5 G3:.5 | F3:1.5 G3:.5 B3:1 D4:1 | D4:2 C#4:2', dyn=[.7, .84], bite=True)
    s.pad('choir choir choir choir', 20, 8, dyn=[.54, .7, .84], lo='D3', hi='F5', top=68)
    s.pad('organ organ organ', 20, 8, dyn=[.4, .62], lo='D3', hi='D5')
    s.pad('violas violins2 violins', 20, 8, dyn=[.4, .62, .78], lo='A4', hi='Bb5', art='trem')
    s.figure('cellos', 20, 8, '0> . . . 0 . 0 .', dyn=[.46, .66], lo='D2')
    s.figure('basses', 20, 8, 'b> . . . b . b .', dyn=[.52, .7], lo='D1')
    s.hit('bells', 20, 'D5:4 | r:4 | D5:4 | r:4 | D5:4 | r:4 | D5:4 | r:4', dyn=.6)
    s.hit('timpani', 20, 'D3:3 D3:1 | D3:4 | D3:3 D3:1 | D3:2 A2:2 | D3:3 D3:1 | D3:2 D3:2 | D3:3 D3:1 | D3:2 A2:2', dyn=.64)
    s.beat('taiko', 24, 4, '7...........5.5.', dyn=[.7, .85])
    s.roll('A2', 27, 2, [.4, .8], at=2)
    s.swell('swellmid', 28, dyn=.6)

    # They climb again; the hammer falls.
    s.line('violin', 28, 'r:1 D5:1 E5:.5 A5:1.5 | G5:1.5 F5:.5 E5:1 r:1', dyn=[.6, .7, .6])
    s.line('horn', 28, 'A3:4 | G3:2 C4:2', dyn=[.4, .5])
    s.pad('violas violins2', 28, 2, dyn=[.3, .4], lo='A3', hi='A4')
    s.bass('cellos', 28, 2, dyn=[.36, .42], lo='C2')
    s.beat('bassdrum', 30, 1, '9...............', dyn=.95)
    s.beat('anvil', 30, 1, '9...............', dyn=.85)
    s.beat('crash', 30, 1, '7...............', dyn=.7)
    s.beat('gong', 30, 1, '8...............', dyn=.8)
    s.line('trombones', 30, 'Ab3:3> r:1 | G3:3 F3:.5 Eb3:.5 | D3:4 | r:4', dyn=[.84, .6, .4], bite=True)
    s.line('tuba', 30, 'D2:3> r:1 | D2:4 | D2:4 | r:4', dyn=[.8, .56, .4], bite=True)
    s.pad('choir choir choir choir', 30, 4, dyn=[.78, .6, .4, .3], lo='D3', hi='D5', top=65)
    s.pad('choir choir', 34, 2, dyn=[.26, .2], lo='D3', hi='A3', art='hum')
    s.line('basses cellos', 30, 'D2:4 | D2:4 | D2:4 | D2:4 | D2:4 | D2:4', dyn=[.7, .5, .4, .4])
    s.line('bowed', 32, 'A5:4 | Bb5:4 | A5:4', dyn=[.5, .56, .4])
    # As played: from the choir of the stair on.
    s.keep((8, 16), (16, 20), (20, 28), (28, 36))
    return s


def warden2():
    s = Piece('The Stair-warden II', bars=36, seed=41, level=-14.2, wet=0.0, **{**BOSS, 'hall': 2.6})
    stone_h = 'Dm:4 | Bb7/D:4 | Gm/D:2 Eb/D:2 | Dm:4'
    thorn_h = 'Gm:4 | Ddim7:4 | Gm:2 Cm:2 | A:4'
    iron_h = 'Dm:4 | Eb:4 | Dm:4 | Bb:2 A:2'
    s.chords(s.chords(s.chords(0, stone_h), thorn_h), iron_h)
    s.chords(s.chords(s.chords(12, 'Dm:2 Bb7/D:2 | Bb7/D:4 | Gm/D:2 Eb/D:2 | Dm:4'), thorn_h), iron_h)
    s.chords(24, 'Dm:4 | Bb7/D:2 Gm/D:2 | Gm:4 | Ddim7:4 | Dm:4 | Eb:4')
    s.chords(30, WARD_H)
    s.chords(34, 'Dm:2 Bb7/D:2 | Eb:2 A:2')
    # What never stops: a clock in sixteenths, under all three.
    s.beat('frametap', 0, 30, '5.2.3.2.4.2.3.23', dyn=[.7, .76, .84])

    def stone(bar, bars, f):
        # Slabs: everything low, all at once, and room between.
        s.beat('deepdrum', bar, bars, '9.......6..5....', dyn=f + .12)
        s.beat('taiko', bar, bars, '9.......7..6....', dyn=f + .05)
        s.hit('timpani', bar, ' | '.join(['D3:2 D3:.75 D3:1.25'] * bars), dyn=f - .04)
        s.pad('trombones trombones horns', bar, bars, dyn=f, lo='F2', hi='D4', pulse=2, bite=True)
        s.bass('tuba', bar, bars, dyn=f, lo='D1', pulse=2, bite=True)
        s.bass('basses cellos', bar, bars, dyn=f, lo='D2', pulse=2, bite=True)
        s.pad('organ organ organ', bar, bars, dyn=f - .12, lo='D3', hi='C5')
        s.bass('pedal', bar, bars, dyn=f - .1, lo='D1')

    creep = ['D4 Eb4 D4 F4 Eb4 D4 C#4 D4 G4 F4 Eb4 D4 Eb4 D4 C#4 Eb4', 'D4 F4 Ab4 F4 B4 Ab4 F4 D4 Eb4 F4 Ab4 G4 F4 Eb4 D4 F4',
             'G4 F4 Eb4 D4 G4 A4 Bb4 G4 C5 Bb4 Ab4 G4 Eb4 G4 C5 Eb5', 'E4 A4 C#5 A4 E5 C#5 A4 G4 E4 F4 E4 C#4 A3 C#4 E4 G4']
    creep = [' '.join(n + ':.25' for n in bar.split()) for bar in creep]

    def thorn(bar, bars, f, more=False):
        # Creepers: one thin line that never leaves go, and others winding round it.
        text = ' | '.join(creep[i % 4] for i in range(bars))
        s.line('violas', bar, text, dyn=[f - .06, f + .08], art='short')
        s.line('violins2', bar, text, dyn=[f - .1, f + .06], art='short', up=12 if more else 0)
        long = 'G4:1.5 Bb4:.5 A4:.5 F#4:.5 G4:1 | Ab4:3 F4:1 | G4:1 Bb4:1 C5:1 Eb5:1 | C#5:2 A4:2'.split(' | ')
        s.line('oboe', bar, ' | '.join(long[i % 4] for i in range(bars)), dyn=[f + .06, f + .14])
        under = 'D3:2 Eb3:1 D3:1 | F3:2 Ab3:1 B3:1 | Bb3:1 G3:1 Eb3:1 C3:1 | E3:2 C#3:2'.split(' | ')
        s.line('bassoon', bar, ' | '.join(under[i % 4] for i in range(bars)), dyn=[f, f + .1])
        s.line('clarinet', bar, ' | '.join(under[i % 4] for i in range(bars)), dyn=[f - .06, f + .06], up=12)
        s.figure('cellos', bar, bars, '0 . 1 . 2 . 1 .', dyn=f - .04, lo='G2', art='pizz')
        s.bass('basses', bar, bars, dyn=f, lo='G1', pulse=2, art='pizz')
        s.figure('harp', bar, bars, '0 1 2 3 4 3 2 1', dyn=f - .04, lo='G3', art='ring')
        s.pad('violins', bar, bars, dyn=[f - .26, f - .1], lo='D5', hi='Bb5', art='trem')

    def iron(bar, bars, f):
        # The forge: hammers in sixteenths, short brass.
        s.beat('anvil', bar, bars, '8..5..6.8..5.66.', dyn=f + .1)
        s.beat('anvilhi', bar, bars, '..3..3....3..3..', dyn=f + .05)
        s.beat('snare', bar, bars, '6.2262226.226266', dyn=f - .04)
        s.beat('tomlow', bar, bars, '8..6..7.8..6..77', dyn=f + .08)
        s.figure('cellos violas', bar, bars, '0> 0 0 0 0> 0 0 0 0> 0 0 0 0> 0 1 2', step=.25, dyn=f - .04, lo='C3')
        s.figure('basses', bar, bars, '0> . 0 . 0> . 0 . 0> . 0 . 0> . 0 0', step=.25, dyn=f, lo='D1')
        call = "r:.5 A4:.25' A4:.25' D5:.5' A4:.5' r:.5 F4:.25' A4:.25' D5:1> | r:.5 G4:.25' G4:.25' Bb4:.5' G4:.5' r:.5 Eb4:.25' G4:.25' Bb4:1>" \
               " | r:.5 A4:.25' A4:.25' D5:.5' A4:.5' r:.5 A4:.25' D5:.25' F5:1> | D5:.5' D5:.5' Bb4:1> C#5:.5' C#5:.5' E5:1>"
        answer = "D4:1> r:1 D4:.5' F4:.5' A4:1> | Eb4:1> r:1 Eb4:.5' G4:.5' Bb4:1> | D4:1> r:1 F4:.5' A4:.5' D5:1> | Bb3:1 D4:1 A3:1 E4:1"
        s.line('trumpets', bar, ' | '.join(call.split(' | ')[:bars]), dyn=f, bite=True)
        s.line('horns', bar, ' | '.join(answer.split(' | ')[:bars]), dyn=f, bite=True)
        s.bass('trombones tuba', bar, bars, dyn=f, lo='D2', pulse=2, bite=True)

    # First time round: each by itself.
    stone(0, 4, .68)
    s.line('choir choir', 0, 'D3:4 | D3:4 | D3:2 Eb3:2 | D3:4', dyn=[.5, .6])
    thorn(4, 4, .5)
    iron(8, 4, .66)
    s.beat('gong', 0, 1, '6...............', dyn=.7)
    s.swell('swellshort', 4, dyn=.4)
    s.swell('swellshort', 8, dyn=.55)
    s.roll('A2', 11, 2, [.4, .8], at=2)
    # Again, and worse: the motif is in all of them now.
    stone(12, 4, .78)
    s.line('trombones', 12, 'D3:1.5 Eb3:.5 Ab3:2 | Ab3:2 F3:2 | G3:2 G3:1 Eb3:1 | D3:4', dyn=[.8, .86], bite=True)
    s.pad('choir choir choir choir', 12, 4, dyn=[.7, .78], lo='D3', hi='D5', top=66)
    s.line('violins violins2', 12, 'A4:2 D5:2 | Ab4:2 D5:2 | Bb4:2 G4:2 | A4:4', dyn=[.6, .74], bite=True)
    thorn(16, 4, .6, more=True)
    s.line('horn', 16, 'r:1 D4:1.5 Eb4:.5 G4:1 | Ab4:4 | G4:2 Eb4:2 | E4:4', dyn=[.5, .66])
    s.pad('choir choir', 16, 4, dyn=[.3, .5], lo='G3', hi='D4', art='hum')
    iron(20, 4, .76)
    s.line('violins', 20, 'D5:1.5 Eb5:.5 Ab5:1 A5:1 | G5:2 Eb5:2 | D5:1.5 Eb5:.5 A5:2 | Bb5:1 F5:1 E5:1 C#5:1', dyn=[.74, .86], bite=True)
    s.beat('taiko', 20, 4, '9..5..7.9..5..77', dyn=.85)
    s.beat('crash', 12, 1, '8...............', dyn=.8)
    s.beat('crash', 20, 1, '8...............', dyn=.8)
    s.roll('A2', 23, 2, [.4, .88], at=2)
    s.swell('swellshort', 12, dyn=.6)
    s.swell('swellshort', 20, dyn=.6)
    # Then two bars each, then all at once.
    stone(24, 2, .82)
    thorn(26, 2, .68, more=True)
    iron(28, 2, .82)
    s.beat('crash', 24, 1, '8...............', dyn=.82)
    s.beat('crash', 28, 1, '8...............', dyn=.82)
    s.line('trombones tuba', 30, WARD, dyn=[.88, .94], up=0, bite=True)
    s.line('basses', 30, WARD, dyn=[.84, .9], up=-12, bite=True)
    s.pad('choir choir choir choir', 30, 4, dyn=[.82, .92], lo='D3', hi='F5', top=69)
    s.pad('organ organ organ', 30, 4, dyn=[.66, .74], lo='D3', hi='D5')
    s.figure('violas violins2', 30, 4, '0> 1 2 1 3 2 1 2 0> 1 2 1 3 2 1 2', step=.25, dyn=[.7, .78], lo='D4')
    s.line('violins', 30, 'D5:2 F5:2 | G5:3 G5:1 | A5:2 B5:2 | Bb5:2 A5:2', dyn=[.8, .9], bite=True)
    s.line('horns', 30, 'F3:1.5 G3:.5 Bb3:2 | Bb3:3 Bb3:1 | A3:2 D4:2 | D4:2 C#4:2', dyn=[.84, .92], bite=True)
    s.line('trumpets', 30, "r:2 F4:.5' Ab4:.5' D5:1> | r:2 D5:.5' Bb4:.5' G4:1> | r:2 F4:.5' Ab4:.5' D5:1> | D5:2 C#5:2", dyn=[.78, .88], bite=True)
    s.beat('anvil', 30, 4, '8..5..6.8..5.66.', dyn=.88)
    s.beat('deepdrum', 30, 4, '9.......7..6....', dyn=.95)
    s.beat('taiko', 30, 4, '9..5..7.9..5..77', dyn=.94)
    s.beat('snare', 30, 4, '5.2252225.225255', dyn=.74)
    s.beat('crash', 30, 1, '9...............', dyn=.85)
    s.hit('timpani', 30, 'D3:2 D3:1 D3:1 | D3:3 D3:1 | D3:2 D3:1 D3:1 | D3:2 A2:1 A2:1', dyn=.76)
    # It sets one down and reaches for the next.
    for bar, bars, f in ((0, 4, .66), (8, 4, .6), (12, 4, .72), (20, 4, .68), (24, 2, .72), (28, 6, .74), (34, 2, .6)):
        s.bass('sub', bar, bars, dyn=f, lo='D1')
    s.beat('deepdrum', 34, 2, '9.......6.......', dyn=.8)
    s.beat('frametap', 34, 2, '5.2.3.2.4.2.3.23', dyn=.8)
    s.line('violas', 34, creep[0] + ' | ' + 'Eb4:.25 G4:.25 Bb4:.25 G4:.25 Eb4:.25 G4:.25 Bb4:.25 G4:.25 E4:.25 A4:.25 C#5:.25 A4:.25 E4:.25 C#4:.25 A3:.25 C#4:.25', dyn=[.6, .5, .62], art='short')
    s.line('basses cellos', 34, 'D2:4 | Eb2:2 A2:2', dyn=[.66, .5, .66])
    s.pad('choir choir choir', 34, 2, dyn=[.6, .36, .5], lo='D3', hi='A4', art='hum')
    s.line('horn', 34, 'r:1 D4:1.5 Eb4:.5 Ab3:1 | G3:2 A3:2', dyn=[.6, .5])
    s.beat('anvil', 34, 2, '7...............', dyn=.6)
    s.roll('A2', 35, 2, [.3, .78], at=2)
    s.swell('swellshort', 36, dyn=.5)
    # As played: four bars of each, then two, then two, then all.
    s.keep((0, 12), (12, 14), (16, 18), (20, 22), (24, 30), (30, 34))
    return s


def warden3():
    # The same bar as the others, counted in eight.
    s = Piece('The Stair-warden III', bpm=144, beats=8, bars=40, over=1, hall=2.5, seed=51, level=-13.9, wet=0.0, boom=0.8)
    ward_h = flat(WARD_H)
    s.chords(0, ward_h + ' ' + ward_h)
    s.chords(4, flat(CALL_H) + ' ' + ward_h + ' ' + flat(RISE_H) + ' ' + ward_h)
    slow_h = SLOW_H + ' ' + stretch(HOME_H, 2)
    s.chords(12, slow_h)
    s.chords(20, 'Dm:8 C:8 Bb:4 F:4 Gm:2 Dm/F:2 C/E:2 A:2')
    s.chords(24, 'Dm:4 Bb7/D:4 Dm:4 F/Eb:4 Dm:8 Asus4:4 A:4')
    s.chords(28, SLOW_H + ' ' + stretch(RISE_H, 2))
    s.chords(36, ward_h + ' ' + 'Gm:4 Eb:4 Bb7:4 A:4')
    run = '0> 1 2 1 3 2 1 2 0> 1 2 1 3 2 1 2 0> 1 2 1 3 2 1 2 0> 1 2 3 4 3 2 1'
    chug = '0> . 0 0 0 . 0 . 0> . 0 0 0 . 0 0 0> . 0 0 0 . 0 . 0> . 0 0 2 . 1 .'
    low = 'b> . b . b . b . b> . b . b . b b b> . b . b . b . b> . b . b . b b'
    taiko = '9..5..7.9..5..7.9..5..7.9.7.8877'
    snare = '3.1171113.1171123.1171113.117133'

    def charge(bar, bars, f, g=None):
        g = f if g is None else g
        s.figure('violas', bar, bars, run, step=.25, dyn=[f - .12, g - .12], lo='G3')
        s.figure('cellos', bar, bars, chug, step=.25, dyn=[f - .1, g - .1], lo='C3')
        s.figure('basses', bar, bars, low, step=.25, dyn=[f - .06, g - .06], lo='D1')
        s.beat('taiko', bar, bars, taiko, dyn=[f + .1, g + .1])
        s.beat('bassdrum', bar, bars, '9.......6.......8.......6.......', dyn=[f + .02, g + .02])
        s.beat('snare', bar, bars, snare, dyn=[f - .08, g - .08])

    def ward(bar, f, high=True):
        # Two bars of the warden: low brass, choir, organ, anvil.
        s.line('trombones', bar, flat(WARD), dyn=[f, f + .06], bite=True)
        s.line('tuba', bar, flat(WARD), dyn=[f, f + .06], up=-12, bite=True)
        s.line('horns', bar, flat('F3:1.5 G3:.5 Bb3:2 | Bb3:3 Bb3:1 | A3:2 D4:2 | D4:2 C#4:2'), dyn=[f - .04, f + .04], bite=True)
        s.pad('choir choir choir choir', bar, 2, dyn=[f - .04, f + .04], lo='D3', hi='F5', top=68)
        s.pad('organ organ organ', bar, 2, dyn=f - .16, lo='D3', hi='D5')
        s.bass('pedal', bar, 2, dyn=f - .12, lo='D1')
        s.beat('anvil', bar, 2, '....8.......8.......8.......8.5.', dyn=f)
        s.hit('timpani', bar, 'D3:3 D3:1 D3:2 D3:2 D3:3 D3:1 D3:2 A2:1 A2:1', dyn=f - .12)
        if high:
            s.line('violins violins2', bar, flat("D5:1 r:1 D5:.5 F5:.5 Ab5:1> | G5:2 G5:1 Eb5:1 | D5:1 r:1 D5:.5 F5:.5 B5:1> | Bb5:2 A5:2"), dyn=[f - .08, f], bite=True)

    # It comes down the stair.
    s.bass('sub', 0, 20, dyn=.72, lo='D1')
    s.bass('sub', 24, 16, dyn=[.5, .78, .78, .74], lo='D1')
    charge(0, 12, .84)
    ward(0, .88)
    ward(2, .92)
    s.line('trumpets', 2, flat("r:2 F4:.5' Ab4:.5' D5:1> | r:2 D5:.5' Bb4:.5' G4:1> | r:2 F4:.5' Ab4:.5' D5:1> | D5:2 C#5:2"), dyn=.84, bite=True)
    s.beat('gong', 0, 1, '8' + '.' * 31, dyn=.8)
    s.beat('crash', 0, 12, ('9' + '.' * 63), dyn=.86)

    # The wanderer's theme and the warden's motif, blow for blow.
    for bar, text, hold in ((4, CALL, False), (8, RISE, True)):
        s.line('horns', bar, flat(text), dyn=[.9, .94], bite=True)
        s.line('trumpets', bar, flat(text), dyn=[.82, .88], bite=True)
        s.line('violins', bar, flat(text), dyn=[.86, .92], up=12, bite=True)
        s.line('violins2', bar, flat(text), dyn=[.8, .86], bite=True)
        s.pad('trombones trombones trombones', bar, 2, dyn=.74, lo='F2', hi='D4', bite=True)
        s.bass('tuba', bar, 2, dyn=.8, lo='D1')
    s.hit('timpani', 4, 'D3:3 D3:1 C3:3 C3:1 Bb2:2 F2:2 G2:2 C3:2', dyn=.74)
    s.hit('timpani', 8, 'Bb2:3 Bb2:1 F2:3 F2:1 G2:2 C3:2 D3:2 D3:1 D3:1', dyn=.76)
    ward(6, .9)
    ward(10, .94)
    s.swell('swellshort', 12, dyn=.7)

    # The theme at its full height; under it the basses still say the warden's name, bent to fit.
    charge(12, 8, .86)
    s.line('horns', 12, stretch(CALL, 2) + ' ' + stretch(HOME, 2), dyn=[.9, .94, .97, .88], bite=True)
    s.line('trumpets', 16, stretch(HOME, 2), dyn=[.88, .8], bite=True)
    s.line('violins2', 12, stretch(CALL, 2) + ' ' + stretch(HOME, 2), dyn=[.8, .86, .9, .82])
    s.figure('violins', 12, 8, '6 5 4 5 3 4 5 4 6 5 4 5 3 4 5 4 6 5 4 5 3 4 5 4 6 5 4 5 7 6 5 4', step=.25, dyn=[.66, .74], lo='A3')
    s.pad('choir choir choir choir', 12, 8, dyn=[.7, .8, .84, .76], lo='D3', hi='F5', top=69)
    under = 'D2:1.5 Eb2:.5 A2:2 D2:2 A2:1 D2:1 C2:1.5 Db2:.5 G2:2 C2:2 G2:1 C2:1 Bb1:1.5 C2:.5 F2:2 F2:2 C2:2 G2:2 A2:2 C2:2 E2:2' \
            ' Bb1:1.5 C2:.5 F2:2 Bb1:2 F2:1 Bb1:1 F2:1.5 Gb2:.5 C3:2 F2:2 C3:1 F2:1 G2:1.5 Ab2:.5 D3:2 G2:2 C2:2 D2:1.5 Eb2:.5 A2:2 D2:4'
    s.line('trombones', 12, under, dyn=[.8, .86], up=12, bite=True)
    s.line('tuba', 12, under, dyn=[.78, .84], up=0, bite=True)
    s.hit('timpani', 12, 'D3:3 D3:1 D3:2 A2:2 C3:3 C3:1 C3:2 G2:2 Bb2:4 F2:4 G2:4 C3:2 C3:2 Bb2:3 Bb2:1 Bb2:4 F2:3 F2:1 F2:4 G2:4 G2:2 C3:2 D3:3 D3:1 D3:2 A2:2', dyn=.76)
    s.beat('crash', 12, 8, ('9' + '.' * 63), dyn=.86)
    s.beat('tomlow', 16, 4, '..5...5..5..5.5...5...5..5..5.66', dyn=.85)

    # One breath. One voice.
    s.beat('deepdrum', 20, 4, '8.....5.................7.......', dyn=[.8, .66, .76])
    s.beat('gong', 20, 1, '6' + '.' * 31, dyn=.7)
    s.line('violin', 20, stretch(CALL.rsplit('|', 1)[0], 2) + ' Bb4:2 A4:2 G4:2 E4:2', dyn=[.6, .7, .74, .6], up=12)
    s.pad('choir choir choir', 20, 4, dyn=[.36, .42, .4], lo='A3', hi='A4', art='hum')
    s.figure('cellos', 20, 4, '0> . . 0 . . 2 . 0 . . 0 . . 1 . 0> . . 0 . . 2 . 0 . . 0 . . 1 .', step=.25, dyn=[.42, .4, .48], lo='C3')
    s.bass('basses', 20, 4, dyn=[.36, .42], lo='D1')
    s.hit('harp', 20, 'D3:2 A3:2 D4:2 A3:2 C3:2 G3:2 C4:2 G3:2 Bb2:2 F3:2 F2:2 C3:2 G2:2 F2:2 E2:2 A2:2', dyn=.5)
    s.line('horn', 22, 'D4:2 F4:2 C4:2 A3:2 Bb3:2 A3:2 G3:2 C#4:2', dyn=[.4, .5, .4])

    # The motif, opened a semitone at a time, until it is the theme.
    s.line('horns', 24, 'D4:3 Eb4:1 Ab4:4 D4:3 Eb4:1 A4:4 D4:3 E4:1 A4:4 D4:2 E4:2 A4:2 C#5:2', dyn=[.5, .7, .86, .97], bite=True)
    s.line('trombones', 25, 'D3:3 Eb3:1 A3:4 D3:3 E3:1 A3:4 D3:2 E3:2 A3:2 E3:2', dyn=[.5, .78, .94], bite=True)
    s.line('violins violins2', 24, 'D5:8 D5:4 Eb5:4 D5:4 F5:4 E5:4 C#5:2 E5:2', dyn=[.4, .6, .78, .92], art='trem')
    s.pad('choir choir choir', 24, 4, dyn=[.4, .56, .74, .92], lo='A3', hi='E5', top=68)
    s.figure('violas cellos', 24, 4, chug, step=.25, dyn=[.46, .78], lo='C3')
    s.figure('basses', 24, 4, low, step=.25, dyn=[.5, .82], lo='D1')
    s.line('trumpets', 26, 'r:4 A4:4 A4:2 D5:2 E5:4', dyn=[.5, .7, .92], bite=True)
    s.beat('taiko', 24, 4, '7.......5.......7.......5.5.5.5.' + '8...5...8...5...8.5.8.5.8.8.8888', dyn=[.6, .8, 1])
    s.beat('snare', 25, 3, '2111211121112111221122113222' + '3344', dyn=[.3, .85])
    s.roll('D3', 26, 8, [.3, .6])
    s.roll('A2', 27, 8, [.6, .95])
    s.swell('swelllong', 28, dyn=.84)
    s.swell('drumrise', 28, dyn=.7, seconds=4)

    # What the warden was keeping.
    charge(28, 8, .9)
    tall = stretch(CALL, 2) + ' ' + stretch(RISE, 2)
    s.line('horns', 28, stretch(CALL, 2) + ' ' + stretch(UNDER, 2), dyn=[.94, .97, .98, .97], bite=True)
    s.line('trumpets', 28, tall, dyn=[.86, .9, .95, .95], bite=True)
    s.line('violins', 28, tall, dyn=[.92, .95, .97, .97], up=12, bite=True)
    s.line('violins2', 28, tall, dyn=[.86, .9, .93, .92], bite=True)
    s.line('choir', 28, tall, dyn=[.84, .88, .92, .92])
    s.pad('choir choir choir', 28, 8, dyn=[.78, .86], lo='D3', hi='A4')
    s.pad('organ organ organ', 28, 8, dyn=[.7, .78], lo='D3', hi='D5')
    s.bass('pedal', 28, 8, dyn=.78, lo='D1')
    s.pad('trombones trombones trombones', 28, 8, dyn=[.7, .76], lo='F2', hi='D4', bite=True)
    s.bass('tuba', 28, 8, dyn=.84, lo='D1')
    s.hit('timpani', 28, 'D3:3 D3:1 D3:2 A2:2 C3:3 C3:1 C3:2 G2:2 Bb2:4 F2:4 G2:4 C3:2 C3:2 Bb2:3 Bb2:1 Bb2:4 F2:3 F2:1 F2:4 G2:4 C3:2 C3:2 D3:3 D3:1 D3:2 A2:2', dyn=.82)
    s.beat('crash', 28, 8, ('9' + '.' * 31), dyn=.88)
    s.beat('tomlow', 28, 8, '..5...5..5..5.5...5...5..5..5.66', dyn=.88)
    s.hit('bells', 28, 'D5:8 C5:8 Bb4:4 A4:4 Bb4:4 C5:4 D5:8 C5:8 D5:4 C5:4 D5:8', dyn=.7)

    # It has not let go.
    charge(36, 4, .88, .82)
    ward(36, .94)
    s.line('trumpets', 36, flat("r:2 F4:.5' Ab4:.5' D5:1> | r:2 D5:.5' Bb4:.5' G4:1> | r:2 F4:.5' Ab4:.5' D5:1> | D5:2 C#5:2"), dyn=.86, bite=True)
    s.beat('crash', 36, 1, '9' + '.' * 31, dyn=.86)
    s.line('trombones horns', 38, 'G3:3> D4:1 Eb4:3> Bb3:1 Ab3:3> D4:1 C#4:2 E4:2', dyn=[.9, .84, .92], bite=True)
    s.line('tuba', 38, 'G2:4 Eb2:4 Bb1:4 A1:4', dyn=.86, bite=True)
    s.line('trumpets', 38, 'D5:3 Bb4:1 G4:3 Bb4:1 F4:2 Ab4:2 A4:2 C#5:2', dyn=[.84, .78, .9], bite=True)
    s.line('violins violins2', 38, 'Bb5:.5 A5:.5 G5:.5 F5:.5 D5:2 Bb5:.5 G5:.5 F5:.5 Eb5:.5 Bb4:2 Ab5:.5 F5:.5 D5:.5 Bb4:.5 F5:2 A5:.5 G5:.5 E5:.5 C#5:.5 A5:2', dyn=[.8, .84], bite=True)
    s.pad('choir choir choir choir', 38, 2, dyn=[.86, .8, .88], lo='D3', hi='F5', top=68)
    s.roll('A2', 39, 4, [.5, .92], at=4)
    s.swell('swellshort', 40, dyn=.74)
    # As played: one exchange, then the breath, the opening of the motif, the height, and the fall back.
    s.keep((0, 4), (4, 8), (20, 24), (24, 28), (28, 36), (36, 40))
    return s


def way_down():
    s = Piece('The Way Down', bpm=60, beats=4, bars=15, loop=False, hall=2.9, seed=61, level=-16.0, wet=1.5, tail=5.0, boom=3.0)
    s.tempo = [(0, 1.0), (3, 1.02), (6, 1.06), (10, 1.04), (11, .96), (13, .9), (15, .78)]
    s.chords(0, 'D5:4 | Bb7/D:4 | D5:4')
    s.chords(3, CALL_H)
    s.chords(7, 'Bb:4 | F/A:4 | Gm:2 C:2 | Dm:4 | Bbmaj7:4 | Gm/D:4 | D:4 | D:4')

    # The last of the noise goes out of the stones.
    s.beat('gong', 0, 1, '4...............', dyn=.8)
    s.beat('deepdrum', 0, 2, '7...............', dyn=[.7, .4])
    s.hit('bells', 0, 'D5:4', dyn=.42)
    s.line('basses', 0, 'D2:4 | D2:4 | D2:4', dyn=[.36, .3, .24])
    s.pad('choir choir', 0, 3, dyn=[.26, .2, .16], lo='D3', hi='A3', art='hum')
    # The motif, and then the motif let go.
    s.line('cello', 0, 'r:2 D3:1.5 Eb3:.5 | Ab3:4 | D3:1.5 E3:.5 A3:2', dyn=[.5, .6, .62, .56])

    # One voice, walking.
    s.line('violin', 3, CALL, dyn=[.54, .6, .66, .7], up=12)
    s.figure('harp', 3, 4, '0 2 3 4 5 4 3 2', dyn=[.42, .5], lo='C3', art='ring')
    s.pad('cellos violas violins2', 3, 4, dyn=[.2, .26, .4], lo='C3', hi='E4')
    s.bass('basses', 3, 4, dyn=[.24, .4], lo='D1')
    s.line('horn', 5, 'F3:2 A3:2 | Bb3:2 C4:2', dyn=[.3, .46])

    # All of them.
    top = 'D5:3 E5:.5 F5:.5 | C5:1.5 Bb4:.5 A4:1 C5:1 | Bb4:1.5 A4:.5 G4:1 C5:1 | A4:4'
    s.line('violins', 7, top, dyn=[.74, .82, .76, .56], up=12)
    s.line('violins2', 7, top, dyn=[.7, .78, .72, .54])
    s.line('horns', 7, 'F4:3 F4:1 | F4:2 C4:2 | D4:2 E4:2 | F4:3 r:1', dyn=[.6, .66, .6, .4])
    s.line('cellos', 7, 'Bb3:2 D4:1 Bb3:1 | A3:2 F3:2 | G3:1.5 A3:.5 C4:1 G3:1 | F3:2 A3:2', dyn=[.66, .72, .66, .5])
    s.pad('trombones trombones violas', 7, 4, dyn=[.4, .5, .34], lo='F2', hi='D4')
    s.pad('choir choir choir', 7, 4, dyn=[.46, .56, .36], lo='D3', hi='D5', art='hum')
    s.bass('tuba', 7, 4, dyn=[.46, .5, .34], lo='D1')
    s.bass('basses', 7, 4, dyn=[.56, .62, .4], lo='D1')
    s.figure('harp', 7, 4, '0 1 2 3 4 5 4 3', dyn=.5, lo='F3', art='ring')
    s.roll('C3', 6, 2, [.1, .5], at=2)
    s.hit('timpani', 7, 'Bb2:4 | F2:4 | G2:2 C3:2 | D3:4', dyn=.5)
    s.swell('swellmid', 7, dyn=.46)

    # And home, in the major.
    s.line('horn', 11, 'r:1 D4:1.5 E4:.5 F4:1 | G4:2 F4:1 E4:1 | D4:4', dyn=[.46, .52, .4])
    s.pad('cellos violas violins2 violins', 11, 4, dyn=[.36, .34, .32, .26, .12], lo='D3', hi='D5')
    s.bass('basses', 11, 4, dyn=[.36, .3, .14], lo='D1')
    s.figure('harp', 11, 2, '0 1 2 3 4 3 2 1', dyn=[.46, .42], lo='D3', art='ring')
    s.line('recorder', 13, 'r:1 D5:1.5 E5:.5 A5:1 | A5:3 r:1', dyn=[.5, .54, .34])
    s.hit('harp', 13, 'D2+A2+D3+F#3+A3+D4:4 | r:1 D3:1 A3:1 D4+F#4:1', dyn=.4)
    return s


PIECES = {
    'setOut': set_out, 'fight': steel, 'keeper': keepers,
    'boss1': warden1, 'boss2': warden2, 'boss3': warden3, 'wayDown': way_down,
}
