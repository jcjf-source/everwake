"""Three countries, each retaining the key and eight-note call of its first recording."""
from score import Piece


def barrowdowns():
    """A horn under the hill, a voice from every mound."""
    s = Piece('The Unquiet Cairns', bpm=66, beats=4, bars=40, loop=False, hall=6.2, wet=1.5,
              tail=4.2, level=-16.9, tonic='A1', seed=504, boom=1.74)
    s.tempo = [(0, .91), (3, .97), (8, 1), (14, 1), (16, .89), (19, .94),
               (24, 1), (29, 1.025), (32, .98), (36, .94), (38, .9), (40, .73)]
    s.trim.update(sub=1.2, basses=-1.2, cellos=-1.8, nylon=-1., horn=1.1, horns=-.9,
                  choir=.4, violins=.95, violin=.35)
    s.trim.update({'@rattle': 1.7, '@wood': 1.1})
    s.chords(0, 'A5 Fmaj7/A Am Fmaj7/A | Dm7 Am/C Fmaj7 Esus4:2 Em:2')
    s.chords(8, 'Am Gadd9 Fmaj7 C/E | Dm7 Am/C Bbmaj7 Esus4:2 E:2')
    s.chords(16, 'A5 Bb/A Dm/A Am | Fadd9 C/E Gsus4 Em7')
    s.chords(24, 'Fmaj7 Gadd9 Am Am/G | Dm Fmaj7 Esus4 E')
    s.chords(32, 'Dm7 Am/C Bbmaj7 Esus4:2 E:2 | Am:4 Fmaj7/A Dm/A A5')

    lament = 'A3:1.5 E4:.5 C4:1.5 A3:.5 | G3:.75 F3:1.25 E3:1.5 C3:.5'
    _hill(s, lament)
    _kneeling(s)
    _barrow_door(s)
    _procession(s)
    _last_knock(s, lament)
    return s


def _hill(s, lament):
    # A bare fifth, deep under the ground. Its answer arrives from
    # two octaves above. Leave the eight notes of the lament to the cello.
    s.line('sub', 0, 'A0:8 | A1:8', [.31, .51, .41, .5, .44])
    s.line('cellos', 0, 'E2:6 r:2', [.18, .31, .14])
    s.line('horn', 0, 'r:.5 A2:1.5 E3:4 r:2', [.2, .43, .47, .29, .14])
    s.line('choir', 0, 'r:.5 A2:1.5 E3:3 r:3', [.13, .27, .31, .12], art='hum')
    s.line('choir', 0, 'r:3 A4:1 | E5:2 C5:1 A4:.5 r:.5', [.17, .24, .39, .49, .42, .23], art='solo', shape=.028)
    s.hit('nylon', 0, 'r:1 A2:.5 E3:.5 A3:2 | r:1 F3:.5 C4:.5 E4:2', .49)
    s.beat('war', 0, 1, '7... .... .... ....', dyn=.59, rate=.85)
    s.line('solo', 2, lament, [.45, .65, .56, .62, .39])
    s.line('basses', 2, 'A2:6 r:2', [.16, .31, .23, .12])
    s.hit('nylon', 2, 'A2:.5 E3:1 C4:.5 A3:1 E3:1 | A2:.5 F3:1 C4:.5 E4:2', .5)
    s.beat('framedrum', 3, 1, '.... .... 5... 5...', dyn=.59, rate=.78)

    # The bearers fall into step, two by two.
    s.bass('sub', 4, 3, [.6, .49, .63, .51], lo='C1')
    s.line('sub', 7, 'E1:3 r:1', [.58, .67, .37])
    s.line('basses', 4, 'D2:3 r:1 | C2:3 r:1 | F2:4 | E2:3 r:1', [.32, .49, .39, .5, .24])
    s.line('solo', 4, 'D3:1.5 E3:.5 F3:1 A3:1 | C4:1.5 B3:.5 A3:1 E3:1 | '
           'F3:1.5 E3:.5 A3:1 C4:1 | B3:1.5 A3:.5 G3:1 r:1', [.4, .61, .54, .64, .53, .28])
    s.hit('nylon', 4, 'D3:.5 A3:1 C4:.5 F4:1 A3:1 | C3:.5 E3:1 A3:.5 C4:1 E4:1', .61)
    s.hit('nylon', 6, 'F2:.5 C3:1 A3:.5 E4:1 C4:1 | E2:.5 B2 E3 A3 G3:1 r:1', .57)
    s.line('choir', 4, 'r:2 A3:2 | E4:3 r:1 | C4:1 E4:3 | A4:2 G4:.75 r:1.25',
           [.24, .41, .34, .49, .57, .4], art='hum')
    s.line('violins', 5, 'r:2 E5:4 C5:2 | B4:2.75 r:1.25', [.09, .37, .49, .54, .25])
    s.line('horn', 6, 'r:1 A2:1 E3:4 r:2', [.18, .38, .47, .13])
    s.beat('war', 4, 4, '9... .... 6... .... | 8... .... ..6. ....', dyn=[.69, .58, .78], rate=.88)
    s.beat('wood', 4, 3, '.... 5... .... 7... | .... 5... .... 6..3', dyn=[.59, .85])
    s.beat('rattle', 6, 2, '..5. 6.4. ..5. 6..3 | ..5. 7.4. 6... ....', dyn=.74)


def _kneeling(s):
    # Two rows of kneeling stones. The horn call rises a fifth
    # while the answering strings descend one note per bar.
    s.bass('sub', 8, 7, [.72, .57, .69, .62, .76, .69], lo='C1')
    s.bass('basses', 8, 7, [.49, .43, .58, .5, .6, .38], lo='F1')
    s.line('horns', 8, 'A3:1.5 E4:.5 C4:1.5 A3:.5 | G3:2 D4:1 B3:1 | '
           'C4:1.5 A3:.5 F3:1 E3:1 | G3:2.5 r:1.5', [.51, .73, .64, .71, .51, .31])
    s.line('violins', 8, 'r:1.5 E5:2.5 | D5:4 | C5:4 | G4:3 r:1', [.24, .57, .46, .59, .46, .21])
    s.line('violin', 8, 'r:1.5 E5:2.5 | D5:1.5 B4:.5 A4:1 G4:1 | A4:2 r:2',
           [.18, .43, .51, .44, .29, .13])
    s.line('choir', 8, 'E3:3 r:1 | D3:4 | C3:4 | E3:2.5 r:1.5', [.31, .53, .39, .51, .22])
    s.line('choir', 10, 'r:2 A4:1 C5:1 | G4:1.5 E4:.5 C4:1 r:1', [.23, .42, .64, .59, .32], art='solo')
    s.line('solo', 10, 'r:2 A3:.5 C4:.5 E4:1 | G4:1.5 E4:.5 C4:1 G3:1', [.33, .64, .57, .36])
    s.hit('nylon', 8, 'A2:.5 E3 A3 C4 E4:1 C4:1 | G2:.5 D3 A3 B3 D4:1 B3:1', .62)
    s.hit('nylon', 10, 'F2:.5 C3 A3 C4 E4:1 A3:1 | E2:.5 G3 C4 E4 G4:1 r:1', .65)
    s.line('cellos', 8, "A2:1.5^ E3:.5' r:1 A2:1 | G2:1.5^ D3:.5' r:1 G2:.5' D3:.5' | "
           "F2:1.5^ C3:.5' r:1 A2:1 | E2:1.5^ G2:.5' C3:.5' r:1.5", [.52, .43, .55, .49, .31])
    s.beat('war', 8, 4, '9... .... 8... .... | 9... .... 7..4 ....', dyn=[.86, .77, .88, .71], rate=.89)
    s.beat('wood', 8, 4, '.... 8... .... 7.4. | .... 8... .... 6...', dyn=[.78, .89, .78])
    s.beat('rattle', 8, 4, '6.4. 7..4 6.5. 7.34 | 6.4. 7.34 ..5. 7.4.', dyn=[.77, .85, .73])

    # The voices take over the climb. The drum stops on the dominant
    # and the high E is the last note to fade.
    s.line('horns', 12, 'D4:1.5 A4:.5 F4:1.5 D4:.5 | C4:1.5 E4:.5 A3:1 E3:1 | '
           'F3:1 A3:1 Bb3:1 D4:1 | B3:1.5 A3:.5 G#3:1 r:1', [.55, .73, .56, .67, .58, .27])
    s.line('choir', 12, 'D4:1.5 A4:.5 F4:2 | E4:2 C4:2 | D4:1 F4:1 Bb4:1 A4:1 | '
           'B4:1.5 A4:.5 G#4:1 r:1', [.41, .69, .56, .64, .73, .41], shape=.03)
    s.line('choir', 12, 'D3:3 r:1 | C3:4 | Bb2:3 r:1', [.38, .54, .43, .59, .34])
    s.line('violins', 12, 'A5:3 F5:1 | E5:2 C5:2 | D5:2 F5:2 | E5:3 r:1',
           [.46, .66, .56, .64, .51, .18])
    s.line('cellos', 12, 'D3:1.5^ A2:.5 D3:2 | C3:1.5^ E3:.5 A2:2 | Bb2:1.5 F3:.5 D3:2 | E3:1.5 r:2.5',
           [.45, .58, .44, .62, .47, .22])
    s.line('sub', 15, 'E1:2.5 r:1.5', [.7, .58, .31])
    s.beat('flam', 12, 1, '9... .... .... ....', dyn=.83, rate=.91)
    s.beat('war', 12, 4, '.... .... 8... 6... | 9... .... 8..5 .... | 9... 6... 8... .... | 9... .... .... ....',
           dyn=[.85, .8, .89, .72], rate=.92)
    s.beat('wood', 12, 3, '.... 8... .... 7..4 | .... 8... .... 7...', dyn=[.82, .87, .75])
    s.beat('rattle', 12, 3, '6.4. 7.34 7.5. 8.4. | 7.5. 6.4. 7..4 7.35', dyn=[.8, .88, .69])
    s.swell('drumrise', 15, dyn=.61, seconds=2.3)


def _barrow_door(s):
    # Two knocks. This time the horn is inside the hill. The whole
    # ground stays on A while the voice above it rises to B-flat.
    s.beat('framedrum', 16, 1, '.... ..7. .7.. ....', dyn=.73, rate=.78)
    s.line('sub', 16, 'r:1 A0:15', [.18, .47, .38, .53, .3])
    s.line('horn', 16, 'r:3 A2:1 | F3:2.5 D3:.5 F3:1 | A2:3 r:1', [.22, .49, .33, .15])
    s.line('choir', 17, 'Bb4:2 F4:1 D4:1 | A4:2.5 F4:.5 D4:1 | E4:2 C4:1 r:1',
           [.23, .51, .43, .55, .39, .17], art='solo', shape=.024)
    s.line('bassoon', 18, 'F3:1.5 E3:.5 D3:1 A2:1 | C3:3 r:1', [.24, .33, .16])
    s.hit('nylon', 18, 'A2:1 D3:.5 F3 A3:2 | A2:1 E3:.5 A3 C4:2', .48)
    s.line('solo', 19, 'r:2 A2:1 E3:1 | C3:1.5 F3:.5 G3:1 A3:1 | G3:1 E3:1 G3:1 C4:1 | '
           'D4:2 C4:1 G3:1 | B3:1.5 D4:.5 E4:.75 r:1.25', [.31, .54, .51, .62, .55, .67, .48])
    s.bass('sub', 20, 3, [.42, .61, .52, .68], lo='C1')
    s.bass('basses', 20, 3, [.21, .43, .37, .53], lo='C2')
    s.line('sub', 23, 'E1:2.75 r:1.25', [.69, .74, .38])
    s.line('basses', 23, 'E2:2.75 r:1.25', [.51, .58, .29])
    s.hit('nylon', 20, 'F2:.5 C3:1 A3:.5 G4:1 C4:1 | E2:.5 G3:1 C4:.5 E4:1 G3:1', .56)
    s.hit('nylon', 22, 'G2:.5 D3 G3 C4 D4:1 G3:.5 C4 | E2:.5 B2 E3 G3 B3:.75 r:1.25', .64)
    s.line('violas', 21, 'C4:4 | D4:2 G3:2 | B3:2.75 r:1.25', [.16, .35, .32, .49], art='trem')
    s.line('horn', 22, 'r:1 G3:1 D4:2 | B3:2.5 r:1.5', [.25, .55, .47, .23])
    s.line('choir', 22, 'C4:2 D4:1 G4:1 | B4:2.75 r:1.25', [.18, .46, .65, .69, .31], shape=.03)
    s.line('violins', 22, 'r:2 G4:2 | B4:2.75 r:1.25', [.15, .36, .51, .64, .32])
    s.beat('wood', 20, 4, '.... 6... .... 5.34 | .... 6... .4.. ....', dyn=[.46, .74])
    s.beat('war', 22, 2, '9... .... .... ..6. | 8... ..6. 7... ....', dyn=[.67, .86], rate=.86)
    s.swell('drumrise', 23, at=2.75, dyn=.67, seconds=2.1)


def _procession(s):
    # A voice from each of the open barrows. Pass the head of the
    # lament from horn to singer. The last two replies meet in octaves.
    s.bass('sub', 24, 8, [.8, .69, .84, .74, .83, .77, .86, .6], lo='C1')
    s.bass('basses', 24, 8, [.52, .48, .59, .52, .61, .5, .64, .35], lo='F1')
    s.line('horns', 24, 'A3:1.5 C4:.5 E4:2 | D4:1.5 B3:.5 G3:1 r:1 | '
           'A3:1.5 E4:.5 C4:1.5 A3:.5 | G3:1.5 A3:.5 C4:1 E4:1', [.61, .76, .57, .73, .67])
    s.line('horns', 28, 'F4:1.5 D4:.5 A4:2 | A4:1.5 G4:.5 E4:1 r:1 | '
           'B3:1.5 E4:.5 A4:2 | G#4:2 E4:1 r:1', [.63, .76, .61, .74, .57, .41])
    s.line('choir', 24, 'A4:1.5 C5:.5 E5:2 | D5:1.5 B4:.5 G4:1 A4:1 | E5:2 C5:1.5 A4:.5 | '
           'G4:1.5 A4:.5 C5:1 r:1', [.48, .71, .61, .73, .79, .67, .61, .39], shape=.03)
    s.line('choir', 24, 'F3:4 | G3:3 r:1 | A3:4 | G3:2 E3:2', [.38, .53, .44, .59, .46])
    s.line('violins', 24, 'r:2 A4:1.5 C5:.5 | D5:2 G5:2 | A5:3 E5:1 | C5:1.5 E5:.5 A5:2',
           [.29, .58, .62, .54, .66, .55])
    s.line('violin', 24, 'A4:1.5 C5:.5 E5:2 | D5:1.5 B4:.5 G4:1 A4:1 | E5:2 C5:1.5 r:.5',
           [.33, .56, .48, .61, .53, .38])
    s.line('cellos', 24, "F2:1.5^ C3:.5' r:1 A2:.5' C3:.5' | G2:1.5^ D3:.5' r:1 B2:1 | "
           "A2:1.5^ E3:.5' r:1 A2:.5' E3:.5' | G2:1.5^ C3:.5' r:.5 G2:.5' A2:.5' C3:.5'", [.5, .61, .5, .65])
    s.hit('guitar', 24, 'F2:.5 C3 A3 C4 E4 C4 A3 C3 | G2 D3 G3 B3 D4 B3 G3 D3 | '
          'A2 E3 A3 C4 E4 C4 A3 E3 | G2 E3 A3 C4 E4 A4 E4 C4', .64)

    reply = 'D5:1.5 A5:.5 F5:2 | E5:2 C5:1 r:.5 E5:.5 | A5:3 E5:1 | G#5:2 E5:1 r:1'
    s.line('choir', 28, reply, [.63, .8, .75, .66, .78, .81, .74, .54, .34], shape=.025)
    s.line('choir', 28, reply, [.61, .73, .71, .63, .7, .77, .71, .53, .33], up=-12, shape=.025)
    s.line('choir', 28, 'D3:4 | C3:3 r:1 | B2:4 | E3:3 r:1', [.49, .6, .51, .56, .46, .26])
    s.line('violins', 28, 'F5:1.5 D5:.5 A5:2 | C6:1.5 A5:.5 E5:2 | A5:4 | G#5:2 E5:2',
           [.56, .64, .59, .71, .55, .25])
    s.line('violas', 28, 'A3:4 | C4:2 A3:2 | B3:3 r:1', [.36, .51, .42, .26], art='trem')
    s.line('trombones', 27, 'r:2 E3:2 | D3:2 A2:2 | C3:3 r:1 | B2:4 | E3:3 r:1',
           [.21, .46, .41, .55, .47, .28])
    s.line('cellos', 28, 'D3:1.5^ A3:.5 F3:2 | F2:1.5 C3:.5 A2:2 | E3:2 B2:2 | E2:3 r:1',
           [.61, .49, .62, .41])

    # Feet in four, the large skin in three uneven steps. For the
    # final two measures the two ranks fall in together.
    s.beat('flam', 24, 1, '9... .... .... ....', dyn=.94, rate=.87)
    s.beat('war', 24, 6, '.... ..8. .... 7... | 9... ..8. .... 7..4 | 9... ..8. .... 7... | '
           '9... ..8. .... 7.5. | 9... ..8. .... 8... | 9... ..8. .... 8.5.',
           dyn=[.88, .82, .9, .84, .95, .9], rate=.97)
    s.beat('war', 30, 2, '9... 8... 9... 8... | 9... .... 8... ....', dyn=[.92, .97, .78], rate=.84)
    s.beat('wood', 24, 6, '.... 7... 8... .... | .... 8... 8..5 ....', dyn=[.83, .92, .81, .95])
    s.beat('rattle', 24, 7, '7.4. 8.34 7.5. 8.45 | 7..4 7.5. 8.4. 7.45', dyn=[.8, .87, .79, .91])
    s.beat('taikohi', 27, 4, '.... ..6. .... .5.5 | .... ..6. .... 5.4.', dyn=[.61, .79])
    s.beat('cymbal', 24, 6, '7... .... .... .... | .... .... 6... ....', dyn=.7, rate=.89)
    s.swell('swellmid', 28, dyn=.65, seconds=3.1)
    s.beat('crash', 28, 1, '8... .... .... ....', dyn=.73)
    s.roll('E2', 30, 4, [.19, .32, .65])


def _last_knock(s, lament):
    # The last of the bearers stops. The second knock goes unanswered.
    s.bass('sub', 32, 4, [.69, .53, .62, .49, .31], lo='C1')
    s.line('basses', 32, 'D2:4 | C2:4 | Bb1:4 | E2:3 r:1', [.5, .42, .33, .21])
    s.line('violins', 32, 'F5:4 | E5:2 C5:2 | D5:3 r:1', [.46, .34, .29, .11])
    s.line('choir', 32, 'r:1 A4:1 D5:1.5 C5:.5 | A4:1.5 E4:.5 C4:1 E4:1 | '
           'F4:1 A4:1 D5:1 Bb4:1 | B4:1.5 A4:.5 G#4:1 r:1',
           [.4, .63, .54, .61, .49, .25], art='solo', shape=.03)
    s.line('choir', 32, 'D3:4 | C3:4 | Bb2:4 | B2:3 r:1', [.46, .53, .31, .41, .21], art='hum')
    s.beat('war', 32, 3, '9... .... 5... ....', dyn=[.84, .69, .43], rate=.85)
    s.beat('wood', 33, 2, '.... 6... .... 5...', dyn=[.53, .39])
    s.hit('nylon', 34, 'Bb2:.5 F3 A3 D4 F4:1 D4:1 | E2:.5 B2 E3 A3 G#3:1 E3:1', .52)
    s.line('sub', 36, 'A1:15 r:1', [.48, .55, .31, .15])
    s.line('cellos', 36, 'E2:6 r:2 | D2:4 | A2:3 r:1', [.24, .29, .18, .24, .11])
    s.line('solo', 36, lament, [.43, .6, .49, .54, .32])
    s.hit('nylon', 36, 'A2:.5 E3:1 C4:.5 A3:2 | A2:.5 F3:1 C4:.5 E4:2', .47)
    s.line('horn', 38, 'D3:2 A2:2 | E3:2 r:2', [.23, .39, .28, .11])
    s.hit('nylon', 38, 'A2:1 D3:.5 F3 A3:2 | A2:.5 E3 A3:3', .42)
    s.beat('framedrum', 39, 1, '.... ..7. .7.. ....', dyn=.6, rate=.78)


def ashlands():
    """The Kiln draws breath. A hammer in five, first three plus two, then the reverse."""
    # In B minor, with the deep drum ringing a fourth below the tonic.
    s = Piece('A Sky of Embers', bpm=84, beats=5, bars=40, loop=False, hall=5.75, wet=1.15,
              tail=4.2, level=-16.9, tonic='F#1', seed=505, boom=1.4)
    s.trim.update(sub=1.4, basses=-.8, horns=-.9, guitar=-.55, choir=.85, violas=-1., violins=.85)
    s.trim.update({'@anvil': 3.3, '@anvilhi': 2.9, '@wood': 1.35, '@war': -.55, '@rattle': 1.35})
    s.tempo = [(0, .96), (4, 1), (11, 1), (15, 1.03), (16, .92), (19, .88),
               (21, .97), (24, 1.01), (30, 1.045), (34, 1), (36, .92), (40, .79)]
    s.chords(0, 'B5 Bsus2 Gmaj7/B Aadd9/B | Em7 G D/F# F#sus4:3 F#5:2')
    s.chords(8, 'Bmadd9 Asus2 D/F# Gmaj7 | Em7 Cadd9 F#sus4 F#')
    s.chords(16, 'Em7 Bm/D Cmaj7 Bsus2 | Dadd9 A/C# Em/B F#sus4')
    s.chords(24, 'Bsus2 Gmaj7 Aadd9 D/F# | Cmaj7 Em7 Bm/F# F#7')
    s.chords(32, 'Gmaj7 Asus2:4 A:1 Bm:5 B5 | Bsus2 Gmaj7/B Aadd9/B B5')
    ember = 'B2:1 C#3:.5 F#3:3.5 | G3:2 B3:1 D4:2 | C#4:2 E4:2 r:1'
    _warm_ground(s, ember)
    _hammer(s)
    _people_of_ash(s)
    _kilnheart(s)
    _cold_iron(s, ember)
    return s


def _warm_ground(s, ember):
    # A dark double beat, one bright answer. The guitar plays the
    # outline of the call before the cello holds it up to the light.
    s.line('sub', 0, 'B1:10 | B0:10', [.45, .56, .48, .61, .5])
    s.line('cellos', 0, 'F#2:8 r:2 | B2:5 | A2:4 r:1', [.25, .37, .19, .42, .26])
    s.beat('gong', 0, 1, '6... .... .... .... ....', dyn=.66, rate=.8)
    s.beat('war', 0, 1, '9..5 .... .... .... ....', dyn=.75, rate=.83)
    s.beat('anvil', 0, 1, '.... .... .... 8... ....', dyn=.71, rate=.87)
    s.hit('guitar', 0, 'r:.5 B2:.5 F#3:1 B3:1 r:2 | B2:.5 F#3 C#4:1 B3:1 r:2', .56)
    s.hit('guitar', 2, 'B2:.5 G3 D4:1 F#4:1 B3:.5 G3 D4:1 | B2:.5 A3 E4:1 C#4:1 B3:1 E3:1', .51)
    s.line('solo', 1, ember, [.4, .61, .53, .69, .62, .38])
    s.line('choir', 2, 'G2:4 r:1 | A2:4 r:1', [.18, .43, .36, .49, .24], art='hum')
    s.line('violas', 2, 'r:2 B3:3 | E4:3 C#4:2', [.16, .38, .28], art='trem')
    s.beat('war', 2, 2, '9..5 .... .... 7... .... | 8... .... .... 6... ....', dyn=[.71, .6], rate=.87)
    s.beat('wood', 3, 1, '.... ..5. .... .... .4.6', dyn=.67, rate=.89)

    # Three strides and a spark. The bows catch the offbeats, then
    # leave the last beat empty for the ring of a single hammer.
    s.bass('sub', 4, 3, [.61, .52, .7, .62], lo='C1')
    s.line('sub', 7, 'F#1:3.5 r:1.5', [.64, .73, .43])
    s.line('basses', 4, 'E2:3 r:2 | G1:3 r:2 | F#1:5 | F#1:3.5 r:1.5', [.4, .51, .46, .58, .32])
    s.line('solo', 4, 'D4:1.5 B3:.5 G3:1 E3:2 | B3:1 D4:1 G4:2 D4:1', [.49, .42, .57, .63, .39])
    s.line('horn', 4, 'r:3 B2:2 | G3:3 D3:2 | F#3:3 A3:2 | C#4:3 r:2', [.29, .52, .41, .59, .28])
    s.line('choir', 5, 'r:2 G4:3 | F#4:2 E4:.5 D4:.5 A4:2 | B4:2 C#5:1 F#4:.5 r:1.5',
           [.2, .47, .52, .46, .6, .63, .33], art='solo', shape=.032)
    s.hit('guitar', 4, 'E2:.5 B2 G3:1 D4:1 B3:.5 G3 E3:1 | G2:.5 D3 G3:1 B3:1 D4:1 G3:1', .64)
    s.hit('guitar', 6, 'F#2:.5 A2 D3:1 A3:1 D4:1 A3:1 | F#2:.5 C#3 B3:1 C#4:1 F#3:.5 r:1.5', .66)
    s.line('cellos', 4, "E2:2 B2:.5' r:.5 G2:1.5 D3:.5' | G2:2.5 D3:.5' B2:2 | F#2:2 A2:.5' r:.5 D3:2",
           [.35, .49, .42, .54, .44])
    s.line('cellos', 7, "F#2:1.5^ C#3:.5' r:1 F#2:.5' r:1.5", [.51, .63, .43])
    s.beat('war', 4, 4, '9... .... ..4. 8... .... | 9... ..5. .... 7... ....', dyn=[.73, .85], rate=.93)
    s.beat('wood', 4, 3, '.... 5..3 6... .... 7.4. | .... 6... ..5. .... 8.4.', dyn=[.62, .81])
    s.beat('rattle', 5, 2, '6..3 5.4. 5..3 7.4. 6.4.', dyn=[.65, .78], rate=1.17)
    s.swell('gongroll', 7, at=3, dyn=.58, seconds=4.6)
    s.beat('anvilhi', 7, 1, '.... .... .... ..7. ....', dyn=.76, rate=.87)


def _hammer(s):
    # The hammer stays on four. Each time the horn comes down,
    # another voice rises out of the dust to take its place.
    s.bass('sub', 8, 7, [.78, .67, .74, .63, .8, .71, .82], lo='C1')
    s.bass('basses', 8, 7, [.53, .41, .59, .52, .64, .5], lo='F#1')
    s.line('horns', 8, 'B3:1 C#4:.5 F#4:3.5 | E4:2 B3:1 A3:1 r:1 | '
           'F#3:1 A3:.5 D4:1.5 F#4:2 | D4:2 B3:1 G3:1.5 r:.5',
           [.58, .76, .61, .54, .71, .61, .37])
    s.line('violins', 8, 'r:1.5 F#4:3.5 | A4:3 B4:2 | D5:3 A4:2 | B4:2 D5:1 F#5:2',
           [.29, .58, .51, .64, .6, .68])
    s.line('choir', 8, 'B2:3 r:2 | A2:3 r:2 | F#3:3 r:2 | G3:4 r:1',
           [.41, .62, .49, .66, .43], shape=.034)
    s.line('choir', 10, 'r:3 D4:2 | G4:2 B4:1 D5:2', [.24, .53, .6, .7])
    s.figure('guitar', 8, 4, '0> 2 . 1 . 3 4 . 2 . | 0> 2 . 1 3 . 4 . . 1',
             lo='G2', art='ring', dyn=[.61, .67, .61])
    s.line('cellos', 8, "B2:1.5^ F#3:.5' r:1 B2:2 | A2:1.5 E3:.5' r:1 B2:1.5 E3:.5' | "
           "F#2:1.5^ D3:.5' r:1 A2:2 | G2:1.5 D3:.5' r:.5 B2:.5' G2:1 D3:1", [.49, .57, .44, .58, .51])
    s.line('solo', 8, 'r:1.5 F#4:3.5 | E4:2 B3:1 A3:1 r:1 | A3:2 D4:1 F#4:2 | G4:2 D4:1 B3:1 r:1',
           [.35, .59, .44, .52, .42, .57, .47, .26])
    s.line('choir', 12, 'E5:2 D5:1 B4:1 G4:1 | C5:3 D5:1 E5:1 | '
           'F#5:2.5 C#5:.5 B4:2 | A#4:1.5 C#5:.5 F#4:1 r:2',
           [.59, .69, .6, .77, .71, .82, .63, .28], shape=.028)
    s.line('choir', 12, 'G3:3 B3:2 | E4:3 C4:2 | B3:3 F#3:2 | A#3:3 r:2',
           [.46, .55, .44, .67, .53, .24])
    s.line('violins', 12, 'G5:3 E5:2 | D5:2 C5:3 | B4:2 C#5:1 F#5:2 | A#4:3 r:2',
           [.57, .49, .68, .57, .69, .36])
    s.line('violas', 12, 'B3:3 G3:2 | C4:3 G3:2 | F#3:5 | C#4:3 r:2', [.25, .4, .53, .22], art='trem')
    s.line('cellos', 12, 'E3:3 B2:2 | C3:3 G2:2 | F#2:3 B2:2 | C#3:2 F#2:1 r:2', [.52, .47, .62, .36])
    s.line('sub', 15, 'F#1:3 r:2', [.8, .72, .49])
    s.line('basses', 15, 'F#1:3 r:2', [.61, .53, .26])
    s.beat('flam', 8, 1, '9... .... .... .... ....', dyn=.92, rate=.91)
    s.beat('war', 8, 4, '.... .... ..6. 8... ..4. | 9... ..6. .... 8... .... | '
           '9... .... .5.. 8... 5.4. | 9..4 .... .... 8... ..5.', dyn=[.83, .9, .8, .89], rate=.93)
    s.beat('war', 12, 4, '9... ..6. .... 8... 7... | 9... .... 7... 8... .... | '
           '9... ..7. .... 9... 7.5. | 9... .... 7... .... ....', dyn=[.87, .8, .94, .78], rate=.88)
    s.beat('wood', 8, 7, '.... 7... 7... .... 8.4. | .... 7... 7..5 .... 8..5', dyn=[.81, .89, .79, .94])
    s.beat('rattle', 8, 7, '7.4. 6.4. 7.34 8.4. 7..3 | 7.4. 7..5 6.4. 8.34 7.4.',
           dyn=[.77, .84, .73, .87], rate=1.06)
    s.beat('anvil', 8, 7, '.... .... .... 8... .... | .... .... .... .... ....', dyn=[.76, .86], rate=.83)
    s.beat('anvilhi', 11, 3, '.... .... .... .... 7... | .... .... .... .... ....', dyn=[.63, .78])
    s.swell('swellshort', 12, dyn=.63, seconds=1.6)
    s.beat('crash', 12, 1, '7... .... .... .... ....', dyn=.69, rate=.87)
    s.roll('F#2', 14, 2, [.23, .66], at=3)


def _people_of_ash(s):
    # The wind has stopped on the road. One singer stands alone
    # over the after-ring of the blow. The cello answers her last note.
    s.line('sub', 16, 'E1:5 | D1:5 | C1:5 | B0:3 r:2', [.35, .49, .41, .45, .19])
    s.line('choir', 16, 'r:1 B4:3 G4:1 | F#4:2 B4:1 D5:2 | C5:2 B4:.5 G4:.5 E4:2 | F#4:2 B3:1 r:2',
           [.18, .45, .36, .55, .5, .6, .43, .34, .18], art='solo', shape=.022)
    s.line('bowed', 16, 'B4:5 | r:5 | E5:3 r:2', [.44, .56, .27, .51, .23])
    s.hit('guitar', 17, 'r:1 D3:.5 F#3 B3:1.5 F#4:1.5 | C3:.5 G3 B3:1 E4:2 G3:1', .47)
    s.hit('guitar', 19, 'B2:1 F#3:.5 C#4 B3:1.5 r:1.5', .46)
    s.line('solo', 18, 'r:2 B3:.5 G3:.5 E3:2 | F#3:2 B2:1 r:2', [.24, .46, .5, .36, .17])

    # The ash starts to rise. The small drums strike first now, two
    # beats before the larger skins. The bass falls to the low B.
    s.bass('sub', 20, 3, [.43, .58, .5, .71], lo='B0')
    s.line('sub', 23, 'F#1:4 r:1', [.67, .75, .45])
    s.line('basses', 20, 'D2:5 | C#2:5 | B1:5 | F#1:4 r:1', [.21, .4, .33, .45, .54, .41])
    s.line('solo', 20, 'D3:2 F#3:.5 A3:.5 D4:2 | E4:2 C#4:1 A3:1 E3:1 | '
           'E3:1 G3:.5 B3:1.5 E4:2 | F#4:2 C#4:1 B3:1 r:1', [.29, .57, .48, .56, .67, .44])
    s.hit('guitar', 20, 'D3:.5 A3 D4:1 E4:.5 F#4 A3:1 F#3:1 | C#3:.5 A3 C#4:1 E4:.5 C#4 A3:1 E3:1', .6)
    s.hit('guitar', 22, 'B2:.5 G3 B3:1 E4:.5 B3 G3:1 E3:1 | F#2:.5 C#3 F#3:1 B3:.5 C#4 F#4:1 r:1', .64)
    s.line('horn', 21, 'C#4:2 A3:3 | G3:2 B3:3 | C#4:4 r:1', [.21, .39, .33, .53, .27])
    s.line('violas', 21, 'E3:5 | G3:2 B3:3 | C#4:4 r:1', [.17, .33, .48, .36], art='trem')
    s.line('violins', 22, 'r:2 B4:1 E5:2 | F#5:4 r:1', [.19, .39, .51, .63, .41])
    s.beat('wood', 20, 4, '7... ..5. .... ..5. .... | 7... .... ..6. 7... ....', dyn=[.54, .81], rate=1.1)
    s.beat('war', 20, 4, '.... .... 8... .... ..5. | .... .... 8... ..6. ....', dyn=[.6, .83], rate=.93)
    s.beat('rattle', 22, 2, '6.4. 5..4 7.4. 6.34 7.4. | 6..4 5.34 7..4 7.4. ....', dyn=[.71, .86])
    s.roll('F#2', 23, 2, [.22, .48, .69], at=2)
    s.swell('swellshort', 24, dyn=.64, seconds=.68)


def _kilnheart(s):
    # A broad horn call, then an answer from the high strings
    # in half the time. Underneath, the heart races in pairs.
    s.bass('sub', 24, 7, [.83, .74, .81, .69, .84, .77, .88], lo='B0')
    s.bass('basses', 24, 7, [.53, .61, .49, .64, .56, .69, .6], lo='E1')
    s.line('horns', 24, 'B3:1 C#4:.5 F#4:3.5 | G4:2 D4:1 B3:2 | C#4:2 E4:2 r:1 | '
           'A3:1 D4:.5 F#4:1.5 D4:2', [.61, .78, .73, .62, .71, .57, .73, .49])
    s.line('violins', 24, 'F#5:3 C#5:2 | G4:2 B4:1 D5:2 | C#5:2 E5:2 r:1 | '
           'B4:.5 C#5:.25 F#5:1.75 A5:1.5 F#5:1', [.49, .61, .47, .67, .56, .71, .57])
    s.line('choir', 24, 'B3:1 C#4:.5 F#4:3.5 | G4:2 B4:1 D5:2 | C#5:2 E5:2 r:1 | D5:3 A4:2',
           [.48, .69, .59, .73, .68, .76, .54, .61], shape=.03)
    s.line('choir', 24, 'B2:4 r:1 | G2:4 r:1 | A2:5 | D3:4 r:1', [.45, .62, .51, .69, .4])
    s.hit('guitar', 24, 'B2:.5 F#3 B3 C#4 F#4 B3 C#4 F#3 B2 F#3 | G2 D3 B3 D4 F#4 D4 B3 G3 D3 G3', .62)
    s.hit('guitar', 26, 'A2:.5 E3 A3 C#4 E4 C#4 B3 A3 E3 A3 | F#2 A2 D3 F#3 A3 D4 F#4 D4 A3 F#3', .65)
    s.line('cellos', 24, "B2:1.5^ F#3:.5' B2:2 F#3:1 | G2:1.5 D3:.5' B2:1.5 D3:.5' G2:1 | "
           "A2:1.5^ E3:.5' C#3:2 B2:1 | F#2:1.5 D3:.5' A2:1 F#2:.5' A2:.5' D3:1",
           [.51, .62, .56, .66, .57])
    s.line('violas', 24, 'F#3:5 | G3:3 B3:2 | C#4:2 B3:3 | A3:3 r:2', [.29, .45, .34, .56, .43, .19], art='trem')

    # C natural in the bass. All the men take up the call.
    # On the last dominant there is time to hear one stick hit iron.
    s.line('horns', 28, 'E4:2 G4:1 E4:1 r:1 | B3:1 D4:.5 E4:1.5 G4:2 | '
           'F#4:2 D4:1 B3:1 r:1 | A#3:2 C#4:1 E4:.5 r:1.5', [.63, .76, .58, .77, .63, .78, .46])
    s.line('violins', 28, 'G5:3 E5:2 | D5:2 B4:1 E5:2 | F#5:2 D5:1 B4:2 | C#5:2 E5:1.5 r:1.5',
           [.5, .61, .53, .47, .65, .54, .42])
    s.line('choir', 28, 'C3:2 G3:3 | B3:1 D4:.5 E4:1.5 B3:2 | F#3:2 D3:1 B2:2 | C#3:2 F#3:1.5 r:1.5',
           [.49, .69, .62, .78, .71, .84, .52], shape=.036)
    s.line('choir', 28, 'C4:2 G4:2 r:1 | B4:1 D5:.5 E5:1.5 G5:2 | F#5:2 D5:1 B4:2 | '
           'C#5:2 E5:1.5 r:1.5', [.48, .63, .58, .73, .65, .81, .49], shape=.032)
    s.line('cellos', 28, 'C3:2^ E3:1 G2:2 | E2:2^ B2:1 E3:2 | F#2:2^ B2:1 D3:2 | C#3:2 E3:1.5 r:1.5',
           [.52, .63, .51, .64, .59, .67, .46])
    s.line('trombones', 28, 'E3:2 C3:3 | B2:2 E3:2 r:1 | B2:2 D3:3 | C#3:2 F#2:1.5 r:1.5',
           [.35, .51, .42, .58, .62, .4])
    s.line('sub', 31, 'F#1:3.5 r:1.5', [.86, .87, .52])
    s.line('basses', 31, 'F#1:3.5 r:1.5', [.59, .73, .41])

    s.beat('war', 24, 4, '9..5 .... 9... ..7. .... | 9... .... 8..5 .... 7.5. | '
           '9..6 .... 9... ..6. .... | 9... .... 8... ..6. 7.5.', dyn=[.92, .84, .93, .86], rate=.89)
    s.beat('flam', 28, 1, '9... .... .... .... ....', dyn=.94, rate=.83)
    s.beat('war', 28, 4, '.... .... 8... ..7. .... | 9..5 .... 9... .... 7.5. | '
           '9..6 .... 9... ..7. 7.5. | 9..6 .... 9... 7... ....', dyn=[.85, .92, .86, .97], rate=.91)
    s.beat('wood', 24, 7, '.... 8... .... 8... 7..5 | .... 7.5. .... 8..4 7...', dyn=[.87, .94, .83, .97])
    s.beat('rattle', 24, 7, '7.4. 6.34 8.5. 6.4. 7.45 | 7..4 6.45 8.4. 7.54 6.4.',
           dyn=[.83, .78, .88, .81, .9], rate=.97)
    s.beat('taikohi', 27, 4, '..5. .... .... 6... ..5. | .... 5... ..4. 5..4 ....', dyn=[.64, .79])
    s.beat('anvil', 24, 7, '.... .... 8... .... .... | .... .... .... .... 6...', dyn=[.82, .72, .88], rate=.83)
    s.beat('anvilhi', 31, 1, '.... .... .... .... 9...', dyn=.79)
    s.beat('crash', 24, 1, '9... .... .... .... ....', dyn=.75, rate=.85)
    s.swell('drumrise', 31, at=3.5, dyn=.69, seconds=1.8)


def _cold_iron(s, ember):
    # Three and two return. The suspended A chord opens just
    # enough for the choir to step through it on the way to B.
    s.bass('sub', 32, 4, [.86, .8, .9, .72, .4], lo='B0')
    s.line('basses', 32, 'G1:5 | A1:5 | B1:5 | B1:3 r:2', [.61, .69, .64, .71, .54, .27])
    high = 'D5:2 B4:1 G5:2 | E5:2 B4:1 A4:1 C#5:1 | D5:2 F#5:3 | B4:3 r:2'
    s.line('choir', 32, high, [.66, .8, .85, .73, .81, .88, .72, .46, .26], shape=.024)
    s.line('choir', 32, high, [.61, .76, .81, .72, .85, .82, .68, .34], shape=.024, up=-12)
    s.line('horns', 32, 'D4:2 B3:1 G4:2 | E4:2 B3:1 A3:1 r:1 | B3:2 F#4:3 | B3:4 r:1',
           [.68, .79, .6, .78, .54, .25])
    s.line('violins', 32, 'G5:2 F#5:1 D5:2 | E5:3 A5:2 | B5:2 F#5:1 D5:2 | B4:3 r:2',
           [.58, .53, .67, .56, .74, .51, .2])
    s.line('cellos', 32, 'G2:3^ D3:2 | A2:3^ E3:2 | B2:3^ F#3:2 | B2:3 r:2', [.61, .52, .68, .5, .23])
    s.line('violin', 32, high, [.41, .58, .64, .53, .66, .61, .47, .21], shape=.043)
    s.line('trumpets', 32, 'D4:2 B3:1 G4:2 | E4:2 B3:1 A3:2 | B3:2 F#4:3 | B3:3 r:2',
           [.21, .39, .33, .45, .38, .18])
    s.beat('flam', 32, 1, '9... .... .... .... ....', dyn=.97, rate=.84)
    s.beat('war', 32, 4, '.... ..6. .... 9... 6.5. | 9... ..7. .... 9... ..6. | '
           '9... 7... 8... 9... 7... | 9..5 .... .... .... ....', dyn=[.9, .93, .97, .81], rate=.87)
    s.beat('wood', 32, 3, '.... 8... 8..4 .... 7... | .... 7... 8... .... 8..5', dyn=[.88, .97])
    s.beat('rattle', 32, 3, '7.4. 7.45 7.5. 8.4. 6.35', dyn=[.82, .88, .79])
    s.beat('gong', 34, 1, '8... .... .... .... ....', dyn=.68, rate=.8)
    s.beat('crash', 34, 1, '7... .... .... .... ....', dyn=.76, rate=.86)

    # Cooling metal. The second blow of the pair never falls.
    s.line('sub', 36, 'B1:10 | B1:9 r:1', [.39, .47, .31, .12])
    s.line('cellos', 36, 'F#2:9 r:1 | B2:5 | F#2:3 r:2', [.24, .32, .17, .28, .13])
    s.line('solo', 36, ember, [.38, .55, .43, .59, .51, .31])
    s.line('solo', 39, 'F#3:1 B2:3 r:1', [.37, .33, .14])
    s.hit('guitar', 36, 'B2:.5 F#3 C#4:1 B3:1 F#3:2 | B2:.5 G3 D4:1 B3:1 G3:2', .52)
    s.hit('guitar', 38, 'B2:.5 A3 E4:1 C#4:1 B3:2 | B2:1 F#3:.5 B3:3.5', .44)
    s.beat('anvil', 38, 1, '.... .... .... 7... ....', dyn=.58, rate=.83)


def palereach():
    """One set of tracks in the snow, a second set on the way back."""
    s = Piece('White Horizon', bpm=60, beats=3, bars=48, loop=False, hall=6.4, wet=1.6,
              tail=4.2, level=-16.9, tonic='Eb1', seed=506, boom=1.95)
    s.tempo = [(0, .93), (4, .99), (12, 1.015), (19, .96), (22, .86), (24, .93),
               (28, 1), (32, 1.02), (37, 1.04), (41, .99), (45, .9), (48, .75)]
    s.trim.update(sub=1.05, basses=-1., glock=-1.7, flute=.2, horn=-1., horns=-1.8, choir=.1, violins=.65)
    s.trim.update({'@rattle': 2., '@wood': 1.25, '@war': -.6})
    # E-flat minor. B and F-sharp stand for C-flat and G-flat.
    s.chords(0, 'Eb5 Bmaj7/Eb Bbm/Eb Dbadd9/Eb | Ebmadd9 Bmaj7/Eb Dbadd9/Eb Ebmadd9')
    s.chords(8, 'Abm7 Dbadd9 F#add9 Bmaj7 | Abm7 Ebm/Bb Bbsus4 Bbm')
    s.chords(16, 'Ebm Bmaj7 Dbadd9 Ebmadd9 | Bmaj7 Bbm Eb5 Eb5')
    s.chords(24, 'Ebmadd9 Ab/Eb F#add9 Db/F | Bmaj7 Abm7 Bbsus4 Bb')
    s.chords(32, 'Ebmadd9 Bmaj7 Dbadd9 Ebmadd9 | Abadd9 Abm7 F#add9 Db/F')
    s.chords(40, 'Bmaj7 Abm7 Bbsus4 Bbm | Eb5 Bmaj7/Eb Dbadd9/Eb Eb5')
    tracks = 'Eb3:2.5 r:.5 | B2:1.5 Bb2:1.5 | Db3:2 Eb3:1 | F#3:1.5 Bb3:.5 F3:1'
    _first_tracks(s, tracks)
    _white_wolves(s, tracks)
    _breathing_cave(s)
    _old_winter(s, tracks)
    _second_set(s)
    return s


def _first_tracks(s, tracks):
    # One bell in the snow. The wind takes the high notes of
    # the flute, then the lone player finds them on the low strings.
    s.line('sub', 0, 'Eb1:12 | Eb1:12', [.32, .49, .42, .59, .51])
    s.line('basses', 0, 'Eb2:6 | Eb2:5 r:1 | Eb2:6 | Eb2:5 r:1', [.16, .29, .17, .34, .25])
    s.line('bowed', 0, 'Eb5:5 r:1 | Bb4:3 F5:3', [.24, .5, .27, .49, .23])
    s.hit('glock', 0, 'Bb5:3 | r:2 F#6:1 | F6:3', .55)
    s.line('flute', 0, 'r:1 Eb5:2 | B4:2 r:1 | Bb4:2 Db5:1 | Eb5:2 r:1', [.2, .43, .27, .49, .23])
    s.line('choir', 2, 'r:2 Db5:1 | Eb5:2 Ab4:1 | F#4:2 r:1', [.13, .28, .47, .36, .13], art='solo')
    s.hit('nylon', 1, 'Eb3:.5 F#3 B3:2 | Eb3:1 Bb3:.5 Db4:1.5 | Eb3:1 Ab3:.5 F4:1.5', .42)
    s.line('solo', 4, tracks, [.37, .6, .46, .62, .56, .41])
    s.hit('nylon', 4, 'Eb3:.5 Bb3 F4:1 Bb3:1 | Eb3:.5 B3 F#4:1 Bb3:1', .56)
    s.hit('nylon', 6, 'Eb3:.5 Ab3 Db4:1 F4:1 | Eb3:.5 Bb3 F#4:1 F4:1', .48)
    s.line('choir', 5, 'r:1 F#4:2 | F4:4.5 r:1.5', [.18, .36, .24, .12], art='hum')
    s.beat('war', 4, 3, '8... .... .... | .... .... ....', dyn=[.62, .51], rate=.83)


def _white_wolves(s, tracks):
    # They walk when you walk. Mark two bars with three evenly
    # spaced footsteps. Only the first lands with the low drum.
    s.bass('sub', 8, 7, [.61, .51, .68, .57, .74], lo='C1')
    s.bass('basses', 8, 7, [.39, .31, .49, .41, .56], lo='F1')
    s.line('sub', 15, 'Bb1:2 r:1', [.68, .58, .39])
    s.line('basses', 15, 'Bb1:2 r:1', [.52, .39, .26])
    s.line('solo', 8, 'Eb3:1.5 Ab3:.5 B3:1 | Ab3:1 F3:.5 Eb3:.5 Db3:1 | '
           'F#3:2 Bb3:1 | Eb4:2 B3:.5 r:.5', [.44, .62, .47, .56, .69, .42])
    s.line('flute', 9, 'r:2 Ab5:1 | F#5:1.5 Ab5:.5 Bb5:1 | F#5:2 r:1', [.2, .36, .5, .23])
    s.line('violas', 9, 'Db4:3 | Bb3:3 | B3:2 r:1', [.16, .36, .3, .19], art='trem')
    s.hit('nylon', 8, 'Ab2:.5 Eb3 B3:1 F#4:.5 Eb4 | Db3:.5 Ab3 Db4:1 F4:1', .58)
    s.hit('nylon', 10, 'F#2:.5 Db3 Bb3:1 Ab4:.5 Db4 | B2:.5 F#3 Eb4:1 Bb3:1', .6)
    s.line('horn', 12, 'Ab3:2 Eb4:1 | F#4:1.5 Eb4:.5 Bb3:1 | Eb4:2 Bb3:1 | Db4:2 r:1',
           [.37, .56, .47, .59, .32])
    s.line('violins', 11, 'r:1 Eb5:5 | F#5:2 Eb5:1 | F5:5 r:1', [.17, .42, .58, .46, .63, .32])
    s.line('choir', 12, 'B3:2 F#4:1 | Bb4:2 F#4:1 | F4:1 Eb4:1 F4:1 | Bb4:2 r:1',
           [.23, .51, .62, .57, .67, .37], shape=.03)
    s.line('choir', 12, 'Ab2:3 | Bb2:5 r:1 | F3:2 r:1', [.27, .46, .37, .55, .32], art='hum')
    s.hit('nylon', 12, 'Ab2:.5 Eb3 B3:1 Eb4:1 | Bb2:.5 F#3 Bb3:1 Eb4:1', .55)
    s.line('cellos', 12, 'Eb3:2 Ab2:2 Bb2:2 | Bb2:2 F3:1 Bb2:1 r:2', [.38, .59, .47, .61], art='pizz')
    s.beat('war', 8, 8, '9... .... .... | 8... .... ....', dyn=[.68, .56, .71, .78], rate=.86)
    s.beat('wood', 10, 5, '.... .... 8... | .... 8... ....', dyn=[.66, .73, .85], rate=.94)
    s.beat('rattle', 12, 4, '...4 6..4 6.4. | ..5. 6..4 ....', dyn=[.71, .81])
    s.swell('drumrise', 15, at=2, dyn=.55, seconds=2.3)

    # A first glimpse across the ice. The horn traces the same
    # footprints an octave higher while the violins stay above them.
    s.bass('sub', 16, 4, [.77, .65, .78, .54], lo='C1')
    s.bass('basses', 16, 4, [.54, .41, .59, .43], lo='F1')
    s.line('horn', 16, tracks, [.58, .71, .61, .76, .53], up=12)
    s.line('choir', 16, 'r:1 Bb4:2 | F#5:2 Eb5:1 | F5:2 Ab5:1 | F#5:1.5 Eb5:.5 Bb4:1',
           [.48, .64, .57, .71, .55, .29], shape=.032)
    s.line('choir', 16, 'F#3:3 | Eb3:2 r:1 | Db3:3 | Bb2:3', [.43, .61, .47, .64, .33])
    s.line('violins', 16, 'Bb4:3 | F#5:2 Eb5:1 | F5:2 Ab5:1 | Bb5:2 r:1', [.42, .55, .43, .64, .34])
    s.line('violin', 16, 'Bb4:3 | F#5:2 Eb5:1 | F5:2 Ab5:1 | F#5:1 Eb5:1 r:1',
           [.27, .48, .42, .57, .46, .23])
    s.hit('harp', 16, 'Eb3:.5 Bb3 F#4:2 | B2:.5 F#3 Bb3:.5 Eb4:1.5 | Db3:.5 Ab3 F4:2 | Eb3:.5 Bb3 Eb4:2', .61)
    s.beat('flam', 16, 1, '9... .... ....', dyn=.86, rate=.85)
    s.beat('war', 16, 4, '.... .... 7... | 9... .... 6... | 9... .... 7... | 8... .... ....',
           dyn=[.76, .84, .68, .56], rate=.82)
    s.beat('wood', 16, 3, '.... 7... .... | .... 7..4 ....', dyn=[.74, .82, .61])
    s.beat('rattle', 16, 3, '6.4. 7.4. 6..4 | 6.3. 7.34 7.4.', dyn=.76)


def _breathing_cave(s):
    # Only the hall rings over the ice. A breath in the silence and
    # the major third of A-flat for the grass growing in the snow.
    s.line('sub', 20, 'B1:3 | Bb1:2 r:1', [.43, .47, .17])
    s.line('solo', 20, 'B2:1.5 F#3:.5 Eb3:1 | Db3:1 Bb2:1 r:1', [.47, .56, .35, .14])
    s.line('bowed', 20, 'F#5:3 | F5:2 r:1', [.42, .59, .19])
    s.line('choir', 22, 'r:1.5 Bb3:3 r:1.5', [.07, .11, .16, .09], art='hum')
    s.line('bowed', 22, 'Eb5:5 r:1', [.17, .33, .26, .09])
    s.hit('nylon', 23, 'r:1 Bb3:.5 Eb4:1.5', .4)
    s.line('sub', 24, 'Eb1:6', [.28, .49, .42])
    s.line('cellos', 24, 'Bb2:3 | Ab2:3', [.18, .33, .28])
    s.line('choir', 24, 'Eb4:1.5 F4:.5 Bb4:1 | C5:2 Ab4:1 | Bb4:1.5 Db5:.5 F#5:1 | '
           'F5:2 Db5:.5 r:.5', [.21, .45, .59, .42, .54, .62, .34], art='solo', shape=.031)
    s.line('solo', 25, 'r:2 Ab3:1 | Bb3:1.5 Db4:.5 F#4:1 | F4:2 Db4:.5 r:.5',
           [.26, .47, .56, .61, .41, .21])
    s.hit('nylon', 24, 'Eb3:.5 Bb3 F4:.5 Eb4:1.5 | Eb3:.5 Ab3 C4:.5 Eb4:1.5', .5)
    s.hit('nylon', 26, 'F#2:.5 Db3 Bb3:.5 Db4 Ab4:1 | F2:.5 Db3 Ab3:.5 Db4 F4:1', .55)
    s.bass('sub', 26, 5, [.49, .58, .52, .69, .62], lo='C1')
    s.bass('basses', 26, 5, [.2, .4, .34, .52, .45], lo='F1')
    s.line('sub', 31, 'Bb1:2 r:1', [.73, .78, .36])
    s.line('basses', 31, 'Bb1:2 r:1', [.52, .61, .3])
    s.line('solo', 28, 'B3:1.5 Bb3:.5 F#3:1 | Eb3:1 Ab3:1 B3:1 | Bb3:1 F4:1 Eb4:1 | D4:2 r:1',
           [.51, .42, .59, .68, .36])
    s.hit('nylon', 28, 'B2:.5 F#3 Bb3:.5 Eb4 F#4:1 | Ab2:.5 Eb3 B3:.5 Eb4 F#4:1', .59)
    s.hit('nylon', 30, 'Bb2:.5 F3 Bb3:.5 Eb4 F4:1 | Bb2:.5 F3 Bb3:.5 D4 r:1', .61)
    s.line('violas', 28, 'F#3:3 | Ab3:2 B3:1 | Bb3:5 r:1', [.17, .31, .41, .52], art='trem')
    s.line('horn', 29, 'r:1 Eb3:2 | F3:1 Bb3:2 | D4:2 r:1', [.25, .46, .58, .34])
    s.line('choir', 29, 'Eb4:2 F#4:1 | Bb4:2 Eb5:1 | D5:2 r:1', [.26, .51, .57, .69, .37], shape=.03)
    s.line('violins', 30, 'F5:5 r:1', [.14, .48, .62], art='trem')
    s.beat('war', 28, 4, '8... .... .... | 8... .... 6... | 9... .... 7... | 9... 7... ....',
           dyn=[.6, .66, .81], rate=.79)
    s.beat('wood', 29, 3, '.... 6... .... | .... 7..4 .... | .... .6.6 ....', dyn=[.58, .82])
    s.swell('drumrise', 31, at=2, dyn=.63, seconds=3.2)
    s.swell('swellshort', 32, dyn=.64, seconds=.62)


def _old_winter(s, tracks):
    # Old Winter stands. The horns take the low part of the call.
    # Two ranks of voices have room to climb above it.
    s.bass('sub', 32, 8, [.76, .71, .81, .73, .84, .74, .83, .65], lo='C1')
    s.bass('basses', 32, 8, [.55, .48, .59, .54, .66, .55, .62, .43], lo='F1')
    s.line('horns', 32, tracks, [.63, .76, .62, .77, .65], up=12)
    s.line('horns', 36, 'Eb4:1.5 C4:.5 Ab3:1 | B3:1 Eb4:1 F#4:1 | '
           'Ab4:1.5 F#4:.5 Db4:1 | F4:2 r:1', [.65, .57, .77, .81, .55])
    s.line('violins', 32, tracks, [.51, .64, .57, .69, .53], up=24)
    s.line('violin', 32, 'r:1 Eb5:2 | B4:1.5 Bb4:1.5 | Db5:2 Eb5:1 | F#5:2 F5:1',
           [.21, .46, .39, .56, .44, .33])
    s.line('choir', 32, 'r:1.5 Bb4:1 F#4:.5 | F#4:2 Bb4:1 | Db5:2 Eb5:1 | F#5:2 F5:.5 Eb5:.5',
           [.42, .64, .57, .7, .73, .65, .54], shape=.028)
    s.line('choir', 32, 'Eb3:3 | B2:2 r:1 | Db3:3 | Eb3:3', [.42, .61, .53, .67, .49])
    s.hit('harp', 32, 'Eb3:.5 Bb3 F#4:.5 Bb4:1.5 | B2:.5 F#3 Bb3:.5 Eb4:1.5 | '
          'Db3:.5 Ab3 F4:.5 Ab4:1.5 | Eb3:.5 Bb3 Eb4:.5 F#4:1.5', .64)
    s.line('cellos', 32, 'Eb3:2 F#3:2 Eb3:2 | Db3:2 Ab2:1 Bb2:2 Eb3:1 | '
           'Ab2:2 Eb3:2 F#3:2 | F#2:2 Db3:2 F3:2', [.43, .57, .45, .61, .57, .41])

    # The major third from the cave drops a semitone. Hold the top
    # of the line steady against it. Let the flute cross the violins.
    rise = 'C5:1 Eb5:1 Ab5:2.5 F#5:.5 Eb5:1 | F#5:2 Ab5:1 | F5:2 Db5:1'
    s.line('choir', 36, rise, [.63, .77, .83, .73, .8, .78, .67, .46], shape=.024)
    s.line('choir', 36, rise, [.59, .71, .77, .71, .79, .68, .54], up=-12, shape=.024)
    s.line('choir', 36, 'C3:3 B2:3 | Bb2:3 Ab2:2 r:1', [.47, .59, .53, .56, .31])
    s.line('violins', 36, 'C5:1 Eb5:1 Ab5:1 | B5:2 F#5:1 | Bb5:1.5 Ab5:.5 F#5:1 | F5:3',
           [.51, .63, .66, .57, .68, .44])
    s.line('flute', 36, 'Eb5:2 Ab5:1 | F#5:2 B5:1 | Db6:2 Bb5:1 | Ab5:2 r:1', [.32, .53, .61, .46, .25])
    s.line('violas', 36, 'C4:3 B3:3 | Bb3:3 Ab3:2 r:1', [.39, .51, .43, .59, .36], art='trem')
    s.hit('glock', 35, 'r:2 Bb5:1 | C6:3 | B5:3 | Bb5:3', .63)

    # The large skin marks all three beats. The sticks divide the
    # bar in two, answering halfway between the second and third.
    s.beat('flam', 32, 1, '9... .... ....', dyn=.94, rate=.84)
    s.beat('war', 32, 4, '.... 7... 8... | 9... 6... 8..4 | 9... 7... 8... | 9... 8... 8.5.',
           dyn=[.86, .89, .83, .94], rate=.88)
    s.beat('war', 36, 4, '9... 8... 9... | 9... 7... 8..5 | 9... 8... 9... | 9... .... 8...',
           dyn=[.96, .91, .97, .85], rate=.83)
    s.beat('wood', 32, 8, '.... ..8. .... | .... ..8. ...5', dyn=[.86, .94, .88, .97, .82])
    s.beat('rattle', 32, 8, '7.45 6.4. 7.5. | 7.4. 6.34 7.45', dyn=[.78, .88, .81, .91, .76])
    s.swell('swellmid', 36, dyn=.62, seconds=3.2)
    s.beat('crash', 36, 1, '8... .... ....', dyn=.72, rate=.9)
    s.beat('cymbal', 37, 2, '5... .... ....', dyn=.65, rate=1.14)


def _second_set(s):
    # The flute has walked this way before. The cello follows a step
    # behind and catches up on the last fifth.
    s.bass('sub', 40, 4, [.64, .52, .57, .41, .37], lo='C1')
    s.line('solo', 40, 'Eb4:2 B3:1 | Ab3:1 B3:1 Eb4:1 | F4:1.5 Eb4:.5 Bb3:1 | Db4:1 F3:1 r:1',
           [.51, .68, .5, .64, .42, .29])
    s.line('choir', 40, 'Eb5:2 B4:1 | Ab4:1 B4:1 Eb5:1 | F5:1.5 Eb5:.5 Bb4:1 | Db5:1 F4:1 r:1',
           [.49, .6, .51, .56, .39, .21], art='solo', shape=.026)
    s.line('violins', 40, 'Eb5:3 | F#5:3 | F5:4 r:2', [.38, .34, .29, .12])
    s.beat('war', 40, 3, '8... .... ....', dyn=[.83, .65, .45], rate=.81)
    s.hit('nylon', 42, 'Bb2:.5 F3 Eb4:2 | Bb2:.5 F3 Db4:2', .49)
    s.line('sub', 44, 'Eb1:11 r:1', [.37, .49, .33, .13])
    s.line('cellos', 44, 'Bb2:5 r:1 | Eb2:5 r:1', [.19, .31, .16, .24, .09])
    s.line('flute', 44, 'Eb5:2 r:1 | B4:1 Bb4:2 | Db5:1 Eb5:2 | Bb4:2 r:1', [.32, .46, .34, .41, .18])
    s.line('solo', 44, 'r:1 Eb3:2 | r:.5 B2:1 Bb2:1.5 | r:.5 Db3:1 Eb3:1.5 | Bb2:2 r:1',
           [.26, .49, .31, .46, .18])
    s.hit('nylon', 44, 'Eb3:.5 Bb3:1 Eb4:1.5 | Eb3:.5 B3:1 F#4:1.5 | Eb3:.5 Ab3:1 F4:1.5 | Eb3:3', .4)
    s.line('bowed', 46, 'Eb5:5 r:1', [.19, .49, .13])
