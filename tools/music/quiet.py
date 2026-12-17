"""The two Quiet road pieces and the song at the sanctuary hearth.

In the empty camp a voice falls a third, then a fifth. At home the same
gesture lands a step higher. On the road even the last note is a question.
"""
from score import Piece


def camps():
    s = Piece('Abandoned Camps', bpm=69, beats=4, bars=60, loop=False,
              tonic='D1', hall=5.7, wet=1.2, tail=4.2, level=-16.9, seed=511)
    s.trim.update(nylon=-.45, oboe=-2.3, choir=.25, horn=-.55, horns=-1.85, violas=-1.1)
    s.trim.update({'@wood': 1.5, '@rattle': 3.65, '@framedrum': .85})
    s.tempo = [(0, .88), (3, .95), (5, 1), (10, .98), (11.75, .91), (13, .995),
               (18, 1.02), (19.75, .94), (21, 1.01), (27, 1.05), (32, 1.02),
               (35.75, .85), (38, .94), (41, .99), (47, 1), (50, 1.04),
               (54, .98), (56, .94), (59, .80), (60, .72)]
    ashes = 'D5 Dm7 Dsus2 D5'
    empty = 'Dm7 Bbmaj7 Fadd9/A Csus2'
    answer = 'Gmadd9 Dm/F Bbmaj7 A7sus4'
    s.chords(0, ashes)
    s.chords(4, empty + ' ' + answer)
    s.chords(12, empty + ' Gm9 Dm/F Ebmaj7 Asus4:2 A:2')
    s.chords(20, 'Bbmaj7 Fadd9/A Gm7 Dm7/F Bbmaj7 Csus2 Dm7 C/E')
    s.chords(28, 'F C/E Gm7/D C7 Bbmaj7 Am7 Gm9 Asus4')
    s.chords(36, 'D5 Em7b5/D Gm/D Dsus2')
    s.chords(40, empty + ' ' + answer)
    s.chords(48, 'Bbmaj7 Cadd9 Dm7 F/A Gmadd9 Bbmaj7 C7sus4 Dm7')
    s.chords(56, ashes)

    # The plucked notes hang in the air while the bow drops a third
    # and a fifth. Leave the last beat of the answer to the room.
    wick = ('r:1.5 D3:.5 A3:1 D4:.5 A3:.5 | D3:.75 A3:.25 C4:1 F4:1 A3:1 | '
            'D3:.75 A3:.25 E4:1 A4:1 E4:.5 A3:.5 | D3:1 A3:.5 D4:1.5 r:1')
    thumb = ('D3:.75 A3:.25 C4:.5 F4:1.5 A3:.5 D4:.5 | Bb2:.5 F3 A3 D4:1 F3:.5 A3:1 | '
             'A2:.75 F3:.25 C4:.5 G4:1 A3:.5 C4:1 | C3:.5 G3 D4:1 G4:.5 C4:1 r:.5')
    low = ('G2:.75 D3:.25 Bb3:.5 D4:1 D3:.5 A3:1 | F2:.5 D3 A3:1 D4:.5 F4:1 A3:.5 | '
           'Bb2:.75 F3:.25 D4:1 A4:1 F4:.5 D4:.5 | A2:.5 E3 G3:1 D4:1 r:1')
    fall = 'C4:1.5 A3:.5 D3:2 | F3:2 D3:1 A3:1 | G3:1 A3:1 C4:1.5 A3:.5 | G3:2 D3:1 r:1'
    reply = ('Bb3:1.5 G3:.5 D3:2 | F3:1 A3:.5 G3:.5 F3:1 D3:1 | '
             'C3:.5 D3:.5 F3:1 A3:2 | G3:.5 E3:.5 D3:2 r:1')
    s.hit('nylon', 0, wick, .49)
    s.line('sub', 0, 'D1:16', [.35, .55, .42, .51, .34])
    s.line('basses', 0, 'D2:7 r:1 | D2:6 r:2', [.23, .39, .25, .35, .18])
    s.line('horn', 0, 'r:.5 A3:3.5 | C4:1.5 A3:.5 D3:2 | E3:2 D3:1.5 r:.5',
           [.20, .45, .53, .38, .14])
    s.line('violin', 1, 'r:2 A4:6 D5:2 r:2', [.11, .36, .47, .19])
    s.beat('bassdrum', 0, 1, '7... .... .... ....', dyn=.53)
    s.line('solo', 3, 'r:3 D3:.5 A3:.5', [.26, .47])
    # Stay close to the grain of a single bow. The steel strings
    # answer from the other side of the ring of stones.
    s.line('solo', 4, fall, [.49, .62, .54, .66, .38])
    s.hit('nylon', 4, thumb, .58)
    s.hit('nylon', 8, low, .60)
    s.hit('guitar', 8, 'r:1.5 D4:.5 A3:1 r:1 | r:1 A3:.5 D4:1 A3:.5 r:1 | '
          'r:1 D4:.5 A4:1.5 F4:.5 D4:.5 | A3:1 E4:.5 D4:1.5 r:1', .46)
    s.bass('sub', 4, 8, [.56, .65, .52, .64, .44], lo='C1')
    s.bass('basses', 4, 8, [.33, .45, .30, .46, .23], lo='E1')
    s.line('choir', 6, 'C4:6 r:2', [.17, .36, .29, .12], art='hum')
    s.line('solo', 8, reply, [.62, .75, .63, .71, .78, .43], bite=True)
    s.line('violas', 8, 'r:1 D4:3 | A3:4 | Bb3:4 A3:3 r:1',
           [.14, .29, .34, .13], art='trem')
    s.line('choir', 10, 'r:2 F3:2 | E3:2 r:2', [.12, .29, .37, .12], art='hum')
    s.beat('taiko', 4, 8, '8... .... .... .... | .... .... 5... ....',
           dyn=[.53, .42, .63, .46], rate=.86)

    # A passing oboe knows the answer too. The company gathers above
    # the flat second and cuts off together, before the downbeat.
    s.hit('nylon', 12, thumb, .58)
    s.hit('nylon', 16, 'G2:.5 D3 G3 Bb3 D4:1 A3:1 | F2:.75 D3:.25 A3:.5 D4:1.5 F4:1 | '
          'Eb3:.5 Bb3 D4 G4:1 D4:.5 Bb3:1 | A2:.5 E3 A3 D4 C#4:.75 r:1.25', .54)
    s.line('solo', 12, 'C4:1.25 Bb3:.25 A3:.5 D3:2 | F3:1 A3:1 D4:2 | '
           'C4:2 A3:1 G3:1 | D4:2 C4:1 r:1', [.43, .68, .54, .72, .35])
    s.line('solo', 16, 'Bb3:1.5 G3:.5 D3:1 F3:1 | A3:2 D4:1.5 A3:.5 | '
           'Bb3:1 G3:1 Eb3:1 D3:1 | E3:2 A3:.75 r:1.25', [.51, .66, .58, .72, .38])
    s.line('oboe', 14, 'r:3 A4:1 | G4:2 D4:1 r:1 | r:2 F4:1 Bb4:1 | '
           'D5:3 C5:.5 A4:.5 | G4:2 Bb4:2 | A4:2.75 r:1.25', [.21, .55, .34, .58, .33])
    s.line('violins', 16, 'D5:7 r:1 | G4:2 Bb4:2 | D5:2 C#5:.75 r:1.25',
           [.19, .46, .35, .50, .69, .36])
    s.line('choir', 17, 'r:1 F3:3 | G3:2 Bb3:2 | A3:2.75 r:1.25',
           [.22, .51, .60, .66, .34])
    s.bass('sub', 12, 7, [.53, .64, .55, .73], lo='C1')
    s.line('sub', 19, 'A1:2.75 r:1.25', [.66, .74, .37])
    s.bass('basses', 12, 7, [.31, .45, .38, .57], lo='E1')
    s.figure('cellos', 12, 4, 'b> . . 2 . . 0 . | b . 2 . . 0 . .',
             dyn=[.26, .42, .32], lo='E2', art='pizz')
    s.line('cellos', 16, 'G2:1.5 D3:.5 r:1 G2:.5 D3:.5 | F2:1.5 D3:.5 r:1 A2:.5 D3:.5 | '
           'Eb3:1.5 Bb2:.5 Eb3:1 G3:1 | A2:1.5 E3:.5 A3:.75 r:1.25',
           [.27, .42, .51, .61, .31])
    s.beat('taiko', 12, 6, '8... .... ..5. .... | .... ..5. .... 4...',
           dyn=[.61, .67, .53, .76], rate=.88)
    s.beat('wood', 16, 3, '.... ..5. .... .4.. | .... 4... ..5. ....', dyn=[.52, .74, .65])
    s.beat('rattle', 16, 3, '6.3. 5... 6.34 6..3', dyn=[.62, .78])
    s.beat('war', 18, 2, '8... .... .... 6... | 9... .... 7... ....', dyn=[.66, .72], rate=.92)
    s.roll('A2', 19, 2.75, [.16, .54, .21])
    s.swell('swellmid', 20, dyn=.68, seconds=.91)
    _company(s)

    # Two voices over four bars of open strings, with the plucks
    # far enough apart to count.
    s.line('sub', 36, 'D1:16', [.26, .47, .39, .53])
    s.line('choir', 36, 'r:2 A3:2 | Bb3:7 r:1 | A3:2 r:2', [.13, .38, .43, .29, .16], art='hum')
    s.line('choir', 36, 'D4:4 | E4:2 D4:2 | G4:2 Bb4:1 D5:1 | A4:2 E4:1 r:1',
           [.21, .43, .31, .53, .46, .18], art='solo', shape=.026)
    s.hit('nylon', 36, 'D3:1 A3:.5 D4:2.5 | E4:.5 Bb3:1 D4:2.5 | '
          'G3:.5 D4 Bb4:1.5 D4:.5 G3:1 | A3:1 E4:2 r:1', .44)

    # The first tune returns. A violin starts on A above the cello.
    s.hit('nylon', 40, thumb, .53)
    s.hit('nylon', 44, low, .57)
    s.line('solo', 40, fall, [.43, .65, .49, .66, .31])
    s.line('solo', 44, reply, [.45, .66, .51, .67, .36])
    s.line('violin', 41, 'r:2 A4:2 | C5:2 G4:2 | G4:1 D5:2 C5:1 | '
           'Bb4:3 G4:1 | A4:3 D5:1 | F5:2 D5:2 | E5:2 D5:1 r:1', [.17, .43, .34, .54, .61, .30])
    s.line('horn', 45, 'r:2 A3:1 C4:.5 D4:.5 | F4:2 D4:2 | A3:2 E4:1 r:1',
           [.20, .56, .48, .28])
    s.bass('basses', 40, 8, [.29, .43, .34, .54, .44], lo='E1')
    s.bass('sub', 40, 8, [.48, .63, .58, .71], lo='C1')
    s.figure('cellos', 42, 6, 'b> . . 2 . . 0 . | b . 2 . . 0 . .',
             dyn=[.27, .38, .48], lo='E2', art='pizz')
    s.beat('taiko', 42, 6, '7... .... ..5. .... | .... ..4. .... 6...',
           dyn=[.52, .64, .71], rate=.88)
    s.beat('rattle', 44, 4, '.... 4.2. 5... 4.23 | 5... ..4. 5.3. ..4.', dyn=[.57, .79, .51])
    _last_watch(s)
    s.hit('nylon', 56, wick, .41)
    s.line('sub', 56, 'D1:16', [.41, .52, .41, .09])
    s.line('basses', 56, 'D2:7 r:1 | D2:5 r:3', [.15, .30, .21, .17, .09])
    s.line('solo', 56, 'r:2 A3:2 | C4:1.5 A3:.5 D3:2 | E3:1 D3:5 r:2',
           [.21, .49, .34, .23, .12])
    s.line('oboe', 58, 'r:1 A4:4 D4:1 r:2', [.12, .32, .23, .10])
    return s


def _company(s):
    # A living camp. The call passes from the horns to the whole company.
    # On the second ascent the bows and sopranos clear the octave together.
    rise = ('Bb4:1.5 C5:.5 D5:2 | C5:2.5 A4:.5 G4:1 | '
            'Bb4:1 D5:1 F5:1.5 D5:.5 | C5:2 A4:.5 C5:.5 D5:.75 r:.25')
    height = 'A4:1.5 Bb4:.5 D5:1 F5:1 | G5:2 D5:1 C5:1 | A5:3 G5:.5 F5:.5 | E5:2 C5:1.25 r:.75'
    s.line('horns', 20, rise, [.48, .72, .63, .77, .54], up=-12)
    s.line('violins', 20, rise, [.38, .62, .49, .71, .61])
    s.line('choir', 20, 'r:1.5 F4:2.5 | G4:2 F4:2 | D4:2 Bb4:2 | A4:3.5 r:.5',
           [.28, .64, .47, .73, .51])
    s.line('choir', 20, 'D3:4 | C3:3 r:1 | G3:4 | F3:2 A3:1.5 r:.5',
           [.32, .52, .45, .60, .44], art='hum')
    s.line('violas', 20, "F3:1.5 D4:.5' r:1 F3:1 | A3:1.5 C4:.5' r:1 G3:1 | "
           "G3:1.5 Bb3:.5' G3:1 D4:1 | A3:1.5 D4:.5' F3:1 A3:1", [.38, .50, .43, .56])
    # The choir holds the high notes, letting the first desk turn
    # back down on its own. The seconds lift into the last long A.
    s.line('choir', 24, 'r:2 D5:1 F5:1 | G5:2 D5:2 | A5:2.5 F5:1.5 | E5:2 C5:1 r:1',
           [.38, .62, .69, .61, .74, .67, .47], shape=.027)
    s.line('choir', 24, height, [.52, .66, .64, .73, .70, .76, .68, .51],
           up=-12, shape=.03)
    s.line('violins', 24, height, [.55, .76, .69, .81, .83, .58], shape=.032)
    s.line('violins2', 24, 'F4:2 A4:1 D5:1 | C5:1.5 G4:.5 D5:1 G5:1 | '
           'F5:2 D5:1 A4:1 | G4:2 C5:1 r:1', [.34, .59, .51, .66, .54, .27])
    s.line('horns', 24, 'F4:3 D4:1 | G4:2 D4:1.5 r:.5 | F4:3 D4:1 | C4:2 G3:1 r:1',
           [.49, .64, .60, .73, .48])
    s.line('violas', 24, 'D4:4 G4:3 r:1 | A4:3 F4:1 | E4:2 C4:2', [.25, .53, .47, .59, .38])
    s.line('choir', 24, 'F3:3 Bb3:1 | C4:3 G3:1 | D3:4 | G3:3 r:1',
           [.32, .56, .61, .69, .39])
    s.figure('nylon', 20, 6, 'b> 1 2 4 . 2 3 . | b . 2 3 4 . 2 .',
             dyn=[.51, .62, .54], lo='F2', art='ring')
    s.line('cellos', 20, 'Bb2:3 F3:1 | A2:4 | G2:3 D3:1 | F2:3 A2:1 | '
           'Bb2:1.5 F3:.5 Bb3:2 | C3:1.5 G3:.5 D4:2 | D3:3 A2:1 | E3:3 r:1',
           [.43, .57, .47, .64, .59, .68, .47])
    s.bass('basses', 20, 8, [.44, .58, .48, .65, .56], lo='E1')
    s.bass('sub', 20, 8, [.75, .87, .72, .85, .91, .78], lo='C1')

    # Two steps and a held note. The last stroke is the one left empty.
    s.beat('flam', 20, 1, '9... .... .... ....', dyn=.91, rate=.90)
    s.beat('war', 20, 4, '.... ..5. .... 7... | 8... .... ..6. ..4. | '
           '9... ..5. .... 7... | 8... .... ..6. ..4.',
           dyn=[.73, .82, .89, .76, .84], rate=.88)
    s.beat('wood', 20, 4, '.... 8... .5.. ..4. | .... 7... 5..4 ....',
           dyn=[.69, .83, .75, .88], rate=.98)
    s.beat('wood', 24, 3, '.... 8... .5.. ..4. | .... 9... .... ..5. | .... 8... .... 9...',
           dyn=[.87, .82, .95], rate=.97)
    s.beat('rattle', 21, 7, '6.4. 7.24 6... 7.5. | 6.3. 7.4. 6.34 7.5.',
           dyn=[.72, .81, .76, .87, .74])
    s.beat('war', 24, 4, '9... .... ..6. 7... | 9... ..6. 7... .... | '
           '9... 7... 8... 6... | 8... ..5. .... ....', dyn=[.89, .85, .96, .74], rate=.95)
    s.roll('G2', 25, 3, [.21, .61], at=1)
    s.swell('swellshort', 26, dyn=.58, seconds=2.3)
    s.beat('crash', 26, 1, '8... .... .... ....', dyn=.65, rate=.90)

    # A descent in the bass carries the voices away from the expected ending.
    s.line('horns', 28, 'A3:1.5 C4:.5 F4:2 | E4:2 C4:1 G3:1 | '
           'Bb3:1 D4:1 F4:1.5 D4:.5 | E4:2 C4:1 r:1', [.60, .73, .55, .71, .38])
    s.line('violins', 28, 'F5:3 C5:1 | G5:2 E5:2 | F5:2 D5:2 | '
           'C5:1 Bb4:1 G4:2 | A4:3 F4:1 | G4:2 A4:2 | Bb4:2 A4:2 | E4:3 r:1',
           [.60, .72, .56, .43, .57, .35, .16])
    s.line('choir', 28, 'C5:4 | G4:2 E4:2 | D4:2 Bb4:2 | G4:3 r:1',
           [.50, .68, .56, .63, .31], shape=.027)
    s.line('choir', 30, 'G3:4 C4:3 r:1 | D4:2 F4:2 | E4:2 C4:2 | D4:4 | A3:2 r:2',
           [.29, .61, .47, .51, .17], art='hum')
    s.line('solo', 32, 'D4:1.5 A3:.5 F3:2 | C4:1.5 A3:.5 E3:2 | '
           'Bb3:1 G3:1 D3:2 | E3:1.5 D3:.5 A2:1 r:1', [.46, .66, .52, .63, .25])
    s.bass('basses', 28, 7, [.48, .55, .36, .44, .23], lo='E1')
    s.bass('sub', 28, 7, [.73, .79, .62, .52], lo='C1')
    s.line('sub', 35, 'A1:2.5 r:1.5', [.51, .55, .21])
    s.line('cellos', 28, 'F2:1.5 C3:.5 F3:1 F2:1 | E2:1.5 G2:.5 C3:1 E3:1 | '
           'D3:2 Bb2:1 G2:1 | C3:2 G2:1 r:1', [.39, .53, .46, .56, .27])
    s.figure('nylon', 28, 6, 'b> 2 3 4 . 3 2 . | b . 2 4 . . 3 2',
             lo='F2', dyn=[.54, .60, .47], art='ring')
    s.hit('nylon', 34, 'G2:.5 D3 A3 D4 F4:1 A3:1 | A2:.5 E3 D4:1 r:2', .46)
    s.beat('war', 28, 4, '9... ..6. .... 7... | 8... .... ..5. ....',
           dyn=[.82, .78, .72, .58], rate=.88)
    s.beat('rattle', 28, 4, '6.3. 5.4. 6... 5.3. | 5... 6.3. 6... ..4.', dyn=[.77, .66, .58])
    s.beat('framedrum', 28, 5, '.... 7... .4.. 6... | .... 5... 4..3 ..4.', dyn=[.76, .68, .49])
    s.beat('taiko', 32, 3, '7... .... .... .... | .... .... ..5. ....', dyn=[.69, .41], rate=.88)


def _last_watch(s):
    # The tune is an octave lower now. One voice sings long tones
    # above the cello while the others hum their reply.
    last = ('Bb3:1.5 C4:.5 D4:2 | C4:2.5 G3:.5 E3:1 | '
            'A3:1 D4:1 F4:1.5 D4:.5 | C4:2 A3:1 C4:.5 r:.5 | '
            'Bb3:1.5 A3:.5 G3:1 D3:1 | F3:2 A3:1 D4:1 | '
            'C4:2 Bb3:1 G3:1 | A3:2 F3:1 D3:1')
    s.line('solo', 48, last, [.57, .72, .76, .56, .69, .58, .33])
    s.line('violins', 48, last, [.39, .60, .71, .51, .59, .33, .16], up=12)
    s.line('choir', 48, 'D5:4 | C5:3 G4:1 | A4:2 D5:2 | F5:3 E5:.5 r:.5 | '
           'D5:3 Bb4:1 | A4:3 F4:1 | G4:2 F4:2 | D4:3 r:1',
           [.44, .73, .66, .82, .69, .58, .31, .13], art='solo', shape=.032)
    s.line('choir', 48, 'F3:4 G3:4 | D4:4 A3:4 | G3:2 D3:2 | Bb2:4 | C3:3 r:1',
           [.43, .57, .68, .62, .47, .22], art='hum')
    s.line('horns', 48, 'F3:2 A3:2 | G3:2 C4:2 | D4:3 A3:1 | F3:3 r:1 | '
           'G3:4 | F3:2 D3:2 | G3:2 F3:2 | D3:3 r:1', [.35, .59, .51, .64, .45, .18])
    s.line('cellos', 50, 'D3:4 C3:4 | Bb2:2 D3:2 | F3:3 r:1', [.32, .53, .41, .48, .21])
    s.bass('basses', 48, 8, [.46, .57, .49, .38, .20], lo='E1')
    s.bass('sub', 48, 8, [.68, .82, .77, .69, .38], lo='C1')
    s.figure('nylon', 48, 6, 'b> 2 3 4 . 3 2 . | b 1 2 3 . 4 2 .',
             lo='F2', dyn=[.52, .61, .48], art='ring')
    s.hit('nylon', 54, 'C3:.5 G3 Bb3 F4 C4:1 G3:1 | D3:.5 A3 C4:1 F4:2', .49)
    s.beat('wood', 48, 4, '.... 7... ..5. .... | .... 8... ..4. .5..', dyn=[.74, .84, .62])
    s.beat('war', 48, 4, '9... ..4. .... 6... | 8... .... ..6. ..3.',
           dyn=[.77, .86, .79, .65], rate=.88)
    s.beat('rattle', 48, 5, '6... 7..3 5.3. 7... | ..4. 6.3. 6.2. ..4.', dyn=[.74, .85, .57])
    s.beat('taiko', 52, 3, '8... .... .... 5... | .... .... ..4. ....', dyn=[.72, .38], rate=.85)


def fifth():
    s = Piece('The Unresolved Fifth', bpm=88, beats=5, bars=60, loop=False,
              tonic='E1', hall=5.8, wet=1.35, tail=4.2, level=-16.9, seed=512)
    s.trim.update(guitar=.55, harp=-1.6, choir=.2, flute=-1.5, horns=-1.9, bowed=-4.2)
    s.trim.update({'@rattle': 3.15, '@wood': 1.3, '@war': -.6})
    s.tempo = [(0, .91), (4, .98), (8, 1.01), (11.75, .94), (13, 1.01),
               (18, 1.03), (19.8, .95), (21, 1.02), (26, 1.05), (28, .88),
               (31, .94), (34, 1), (38, 1.03), (39.75, .97), (42, 1.045),
               (46, 1.07), (48, .99), (54, .97), (56, .89), (60, .73)]
    s.chords(0, 'Emadd9 Bm/E Cmaj7/E D6/E')
    s.chords(4, 'Emadd9 Em7/D Cmaj7 G/B Am7 Cmaj7 D6/A Bsus4')
    s.chords(12, 'Emadd9 D/F# Gmaj7 Dadd9/A Cmaj7 Bm7 Amadd9 Bsus4:3 B:2')
    s.chords(20, 'Gmaj7 D/F# Aadd9 Em/B Cmaj7 G/B Aadd9 Bsus4')
    s.chords(28, 'Emadd9/B Cmaj7/B Em/B B5')
    s.chords(32, 'Emadd9 D6/E Aadd9/E Emadd9 Cmaj7 G/B A7sus4 Bsus4:3 B:2')
    s.chords(40, 'Gmaj7 D/F# Aadd9 Em/B Cmaj7 D6 Bm7 Bsus4')
    s.chords(48, 'Emadd9/B Em7/D Cmaj7 G/B Am7 Em/G D/A Bsus4')
    s.chords(56, 'Emadd9/B Cmaj7/B D6/B B5')

    # Five steel strings. The fingers keep their places while the hand
    # travels. A long step then a short one, sometimes the other way round.
    shapes = {
        'Emadd9': 'E2 B2 G3 B3 F#4', 'Bm/E': 'E2 B2 F#3 D4 F#4',
        'Cmaj7/E': 'E2 C3 G3 B3 E4', 'D6/E': 'E2 D3 A3 B3 F#4',
        'Em7/D': 'D3 G3 B3 D4 E4', 'Cmaj7': 'C3 E3 G3 B3 E4',
        'G/B': 'B2 D3 G3 B3 G4', 'Am7': 'A2 E3 G3 C4 E4',
        'D6/A': 'A2 D3 F#3 B3 F#4', 'Bsus4': 'B2 F#3 B3 E4 F#4',
        'D/F#': 'F#2 D3 A3 D4 F#4', 'Gmaj7': 'G2 D3 G3 B3 F#4',
        'Dadd9/A': 'A2 D3 F#3 D4 E4', 'Bm7': 'B2 F#3 A3 D4 F#4',
        'Amadd9': 'A2 E3 B3 C4 E4', 'Aadd9': 'A2 E3 B3 C#4 E4',
        'Em/B': 'B2 E3 G3 B3 E4', 'Emadd9/B': 'B2 E3 G3 B3 F#4',
        'Cmaj7/B': 'B2 E3 G3 C4 E4', 'B5': 'B2 F#3 B3 F#4 B4',
        'Aadd9/E': 'E2 A2 E3 C#4 B4', 'A7sus4': 'A2 E3 G3 D4 E4',
        'D6': 'D3 F#3 A3 B3 F#4', 'Em/G': 'G2 E3 G3 B3 E4',
        'D/A': 'A2 D3 F#3 D4 F#4', 'D6/B': 'B2 D3 A3 D4 F#4',
    }

    def pluck(bar, hands, dyn):
        for i, hand in enumerate(hands.split()):
            strings = shapes[s.chord_at(5 * (bar + i)).name].split()
            notes = ['r' if x == '.' else strings[int(x)] for x in hand]
            s.hit('guitar', bar + i, ' '.join(n + ':.5' for n in notes), dyn)

    pluck(0, '3..01.4.2. 0.1.3.41.. .01.23.4.. 0..2.3.1..', .50)
    road_hand = '0.123.4.1. 01.2.3.12. 012.3.42.1 0.13..4.2.'
    turn_hand = '01.234.2.1 0.12.3.42. 0.21.343.1 0..2.4..1.'
    pluck(4, road_hand, .56)
    pluck(8, turn_hand, .52)
    pluck(12, road_hand, .58)
    pluck(16, '01.234.2.1 0..123.42. 01234.2.1.', .58)
    s.hit('guitar', 19, 'B2:.5 F#3 B3 E4:1.5 D#4:.75 r:1.25', .59)

    # From the valley the traveller hears the last two notes of the song.
    # The bowed metal holds the gap between them, one octave higher.
    s.line('sub', 0, 'E1:20', [.38, .61, .48, .65, .39])
    s.line('basses', 0, 'E2:9 r:1 | E2:8 r:2', [.17, .39, .21, .35, .18])
    s.line('horn', 0, 'r:1.5 B3:1.5 F#4:5 r:2', [.19, .48, .57, .44, .16])
    s.line('bowed', 0, 'B4:8 r:2 | E5:5 F#5:4 r:1', [.23, .51, .33, .48, .16])
    s.line('violin', 0, 'r:3 B4:4 F#5:2 r:1', [.10, .31, .38, .14])
    s.line('solo', 2, 'r:1 E3:2 G3:1 B3:1 | A3:2 F#3:1 D3:1 r:1', [.27, .57, .48, .22])
    s.line('choir', 2, 'r:2 G4:3 | F#4:2 D4:2 r:1', [.11, .39, .47, .18], art='hum')
    s.beat('taiko', 1, 1, '8... .... .... .... ....', dyn=.63, rate=.90)

    road = ('B2:1.5 F#3:.5 G3:1 F#3:.5 E3:.5 B2:1 | D3:1.5 G3:.5 B3:3 | '
            'E4:2 D4:.5 C4:.5 B3:1 G3:1 | D3:3 B2:1 r:1')
    turn = ('A2:1.5 E3:.5 G3:1 A3:1 C4:1 | B3:2.5 C4:.5 G3:1 E3:1 | '
            'F#3:1.5 A3:.5 B3:1 D4:1 A3:1 | F#3:2 E3:1 B2:1 r:1')
    s.line('solo', 4, road, [.45, .67, .54, .71, .38])
    s.line('solo', 8, turn, [.41, .66, .55, .69, .32])
    s.bass('sub', 4, 8, [.62, .70, .49, .71, .51], lo='C1')
    s.bass('basses', 4, 8, [.36, .49, .30, .48, .31], lo='E1')
    s.line('violas', 5, 'D4:5 E4:5 D4:4 r:1', [.12, .27, .36, .17], art='trem')
    s.line('choir', 6, 'G4:6 D4:3 r:1 | E4:8 r:2 | F#4:8 r:2',
           [.22, .48, .36, .54, .24], art='hum')
    s.line('flute', 8, 'r:3 A4:1 C5:1 | B4:2.5 C5:.5 G4:1 E4:1 | '
           'F#4:1.5 A4:.5 B4:1 D5:1 A4:1 | F#4:3 r:2', [.21, .51, .38, .54, .23])
    s.line('horn', 10, 'r:3 B3:2 | F#4:3.5 r:1.5', [.24, .53, .46, .15])
    s.figure('cellos', 6, 6, 'b> . . 2 . . 0 . 2 . | b . 2 . b> . . 0 . .',
             lo='E2', art='pizz', dyn=[.24, .43, .28])
    s.beat('taiko', 4, 8, '8... .... .... 6... .... | 6... .... .4.. .... ..3.',
           dyn=[.58, .68, .54, .71, .46], rate=.91)
    s.beat('wood', 8, 4, '.... ..5. .... .... .6.. | .... 6... .... ..7. ....',
           dyn=[.55, .71, .43])

    # Three steps and two. A singer catches the fifth from the cello
    # and carries it all the way up to the pass.
    s.line('solo', 12, 'B2:1.5 F#3:.5 G3:1 B3:1 E4:1 | D4:1.5 A3:.5 F#3:1 A3:1 D4:1 | '
           'B3:1 D4:1 F#4:2.5 D4:.5 | E4:2 A3:1 F#3:1 r:1', [.40, .65, .51, .73, .38])
    s.line('choir', 13, 'r:3 A4:1 D5:1 | F#5:2 D5:1 B4:2 | A4:2 E5:2 r:1 | '
           'G4:1.5 E4:.5 C4:1 E4:1 G4:1 | F#4:1.5 A4:.5 D5:2 B4:.75 r:.25 | '
           'C5:2 B4:.5 A4:.5 E4:2 | F#4:1 B4:1 E5:1 D#5:.75 r:1.25',
           [.17, .51, .64, .41, .58, .52, .71, .61, .75, .35], art='solo', shape=.024)
    s.line('horn', 16, 'E4:3 G4:2 | F#4:3 D4:1 r:1 | C4:2 A3:3 | B3:3.75 r:1.25',
           [.26, .57, .41, .63, .30])
    s.line('violin', 14, 'B4:5 A4:3 r:2 | E5:5 D5:4 r:1 | '
           'C5:2 B4:1 A4:2 | F#4:2 B4:1.75 r:1.25', [.17, .41, .31, .55, .41, .65, .27])
    s.line('choir', 18, 'A2:5 B2:3.75 r:1.25', [.25, .57, .66, .31], art='hum')
    s.bass('basses', 12, 7, [.32, .48, .36, .57, .50], lo='E1')
    s.bass('sub', 12, 7, [.53, .74, .61, .79], lo='C1')
    s.line('sub', 19, 'B1:3.75 r:1.25', [.63, .77, .39])
    s.figure('cellos', 12, 4, 'b> . . 2 . . 0 . 2 . | b . 2 . b> . . 0 . 2',
             lo='E2', dyn=[.28, .39, .34, .46], art='pizz')
    s.line('cellos', 16, 'C3:1.5 G3:.5 r:1 C3:1 E3:.5 G3:.5 | B2:1.5 F#3:.5 r:1 B2:1 D3:1 | '
           'A2:1.5 E3:.5 r:1 A2:1 C3:.5 E3:.5 | B2:1.5 F#3:.5 B2:1.75 r:1.25',
           [.36, .51, .44, .63, .32])
    s.beat('war', 12, 7, '9... .... ..4. 7... .... | 7... .... 6... .... 5..3',
           dyn=[.61, .74, .63, .77], rate=.92)
    s.beat('framedrum', 12, 7, '.... 5... .4.. .... 5.3. | .... 5... .... 6..3 ..4.', dyn=[.52, .72])
    s.beat('rattle', 16, 3, '6.3. .... 5.24 6... ..4.', dyn=[.63, .81])
    s.roll('B2', 19, 3.75, [.22, .66, .44])
    s.swell('swellshort', 20, dyn=.57, seconds=.95)

    ridge = ('B4:1.5 D5:.5 F#5:2 D5:1 | A5:2.5 F#5:.5 E5:.5 D5:1.5 | '
             'C#5:2 B4:1 A4:1 E5:1 | G5:3 E5:1 B4:.5 r:.5')
    _first_ridge(s, ridge)
    pluck(20, '0.123.4.2. 01.2.3.42. 0.123.4.2. 01.2.3.4..', .61)
    pluck(24, '012.343.21 01.2.3.42. 0.123.4.2. 01.2..4...', .57)
    _far_side(s)
    pluck(32, '0..123.4.2 0.12.341.. 012.3.42.1 0.1.234.2.', .49)
    pluck(36, '0.12.34.2. 0.1.2.34.2 01.234.2.1', .57)
    s.hit('guitar', 39, 'B2:.5 F#3 B3 E4:1.5 D#4:.75 r:1.25', .61)
    _pass(s, ridge)

    # Below the ridge the singer takes the first step. Even here the
    # expected E is missing from the bass. No answer at the end of the road.
    s.line('choir', 48, road, [.26, .58, .47, .65, .24], art='solo', up=12, shape=.027)
    s.line('solo', 49, 'r:2 D3:1 G3:1 B3:1 | E4:3 B3:1 G3:1 | D3:3 B2:1 r:1',
           [.22, .46, .53, .43, .22])
    s.line('solo', 52, 'A2:1.5 E3:.5 G3:1 A3:1 C4:1 | B3:2 G3:1 E3:2 | '
           'F#3:1.5 A3:.5 D4:1.5 A3:.5 F#3:1 | E3:2 B2:2 r:1', [.43, .63, .51, .60, .24])
    pluck(48, road_hand, .49)
    pluck(52, turn_hand, .48)
    s.bass('sub', 48, 8, [.49, .61, .52, .59, .42], lo='C1')
    s.bass('basses', 48, 7, [.26, .41, .34, .39, .22], lo='E1')
    s.line('flute', 50, 'r:3 G5:1 E5:1 | D5:2 B4:1 G4:1 r:1 | '
           'E5:3 C5:1 A4:1 | B4:4 r:1', [.21, .49, .24, .47, .17])
    s.line('choir', 52, 'G4:5 E4:4 r:1 | D4:5 F#4:4 r:1',
           [.21, .41, .30, .44, .16], art='hum')
    s.beat('taiko', 50, 5, '8... .... .... 5... .... | .... .... 5... .... ....',
           dyn=[.57, .65, .48, .30], rate=.91)
    pluck(56, '0..3.4..1. 0.2.3.4... 0.13..4... 0..1..2...', .43)
    s.line('sub', 56, 'B1:20', [.40, .54, .33, .09])
    s.line('basses', 56, 'B1:9 r:1 | B1:8 r:2', [.20, .31, .21, .09])
    s.line('solo', 56, 'B2:1.5 F#3:.5 G3:1 B3:2 | E3:2 C3:1 B2:1 r:1', [.28, .54, .42, .15])
    s.line('violas', 56, 'B3:5 C4:3 r:2 | D4:2 B3:3 F#3:3 r:2', [.15, .31, .38, .24, .09])
    s.line('bowed', 57, 'E5:4 r:1 | B4:3 F#5:5 r:2', [.15, .41, .32, .22, .11])
    s.line('horn', 58, 'r:1.5 B3:1.5 F#4:5 r:2', [.23, .53, .42, .11])
    return s


def _first_ridge(s, ridge):
    # The raised sixth opens the view. The first violins carry the tune
    # while a single singer and a horn share it in the octave below.
    s.line('violins', 20, ridge, [.54, .74, .65, .79, .60])
    s.line('horns', 20, ridge, [.49, .65, .54, .71, .41], up=-12)
    s.line('choir', 20, 'r:2 F#4:2 D4:1 | A4:2.5 F#4:.5 E4:.5 D4:1.5 | '
           'C#4:2 B3:1 A3:1 E4:1 | G4:3 E4:1 B3:.5 r:.5',
           [.35, .67, .59, .70, .61, .72, .42], art='solo', shape=.03)
    s.line('choir', 20, 'G3:5 F#3:4 r:1 | E3:3 A2:2 | B2:4 r:1', [.30, .55, .49, .62, .34], art='hum')
    s.line('violas', 20, "G3:1.5 B3:.5' r:1 D4:1 B3:1 | F#3:1.5 A3:.5' r:1 D4:2 | "
           "E3:1.5 A3:.5' r:1 C#4:1 B3:1 | B3:3 G3:2", [.31, .47, .39, .57, .30])
    answer = ('G4:1.5 B4:.5 E5:2 G5:1 | D5:2 B4:1 G4:1 B4:1 | '
              'C#5:1.5 E5:.5 A5:2.5 E5:.5 | F#5:3 E5:1 B4:.5 r:.5')
    s.line('violins', 24, answer, [.49, .70, .61, .81, .72, .36])
    s.line('choir', 24, answer, [.56, .74, .69, .78, .81, .61, .29], up=-12, shape=.029)
    s.line('choir', 24, 'C5:3 B4:5 D5:2 | E5:3 C#5:2 | B4:3 r:2',
           [.30, .62, .47, .71, .65, .32])
    s.line('horns', 24, 'E4:3 C4:2 | B3:2 D4:1 G4:2 | E4:3 C#4:2 | B3:4 r:1',
           [.40, .62, .51, .68, .57, .29])
    s.line('cellos', 20, 'G2:3 D3:2 | F#2:3 A2:2 | A2:5 B2:5 | '
           'C3:3 G2:2 | B2:3 D3:2 | A2:3 E3:2 | B2:4 r:1',
           [.45, .54, .44, .62, .55, .65, .28])
    s.bass('basses', 20, 8, [.45, .62, .53, .68, .27], lo='E1')
    s.bass('sub', 20, 8, [.69, .84, .71, .89, .56], lo='C1')
    s.beat('war', 20, 8, '9... ..5. .... 8... ..4. | 8... .... 6... ..4. 5..3',
           dyn=[.85, .78, .87, .70, .88, .92, .54], rate=.90)
    s.beat('wood', 20, 7, '.... 8... .5.. .... 7.4. | .... 7... .... 8..4 ..5.',
           dyn=[.74, .86, .76, .91, .84])
    s.beat('rattle', 20, 7, '6.4. ..3. 5.34 6.2. 5..3 | 5... 6.24 5... ..3. 6.4.',
           dyn=[.78, .86, .72, .87])
    s.beat('taikohi', 24, 3, '.... .... ..4. .... 5... | .... ..5. .... .5.. ....', dyn=[.62, .79])
    s.swell('swellmid', 26, dyn=.59, seconds=2.1)
    s.beat('crash', 26, 1, '8... .... .... .... ....', dyn=.67, rate=.94)


def _far_side(s):
    # Far below the last step, a fifth stretching across four octaves.
    # The steel strings are almost alone for a bar, then a voice answers.
    s.line('sub', 28, 'B1:20', [.31, .48, .38, .54])
    s.line('bowed', 28, 'F#5:4 r:1 | E5:7 B4:3 | F#5:4 r:1', [.23, .54, .40, .51, .21])
    s.line('violin', 28, 'r:1 F#5:4 | E5:4 r:1', [.11, .32, .37, .16])
    s.hit('guitar', 28, 'B2:1 E3:.5 B3 F#4:3 | r:1.5 B2:.5 E3:1 C4:1 G3:1 | '
          'B2:.5 E3 G3:1 B3:1 E4:2 | r:2 B2:1 F#3:2', .46)
    s.line('choir', 29, 'r:2 E4:3 | G4:2 E4:1 B3:2 | F#4:4 r:1',
           [.15, .44, .55, .41, .13], art='solo', shape=.023)
    s.line('horn', 30, 'E3:3 G3:2 | B3:3 r:2', [.18, .43, .35, .14])
    s.line('choir', 30, 'B2:8 r:2', [.18, .44, .27, .11], art='hum')

    # The next two walkers come together from opposite ends of the
    # register. The long step moves to the end of the bar.
    s.line('solo', 32, 'B2:1.5 F#3:.5 G3:1 B3:2 | A3:3 F#3:1 D3:1 | '
           'E3:2 A3:1 C#4:1 B3:1 | G3:3 E3:1 r:1', [.36, .61, .47, .68, .28])
    s.line('violin', 32, 'G5:3 F#5:1 E5:1 | D5:2 B4:2 A4:1 | '
           'C#5:1.5 B4:.5 A4:1 E4:2 | G4:3 B4:1 r:1', [.21, .43, .35, .55, .22])
    s.line('solo', 36, 'E3:2 G3:1 B3:1 C4:1 | D4:2 B3:1 G3:1 D3:1 | '
           'A2:1 E3:1 G3:1 A3:1 D4:1 | E4:2 F#4:1 D#4:.75 r:1.25', [.40, .65, .51, .72, .35])
    s.line('flute', 36, 'G5:3 E5:2 | D5:2 B4:1 G4:1 r:1 | '
           'r:1 A4:1 D5:1 E5:2 | B4:3.75 r:1.25', [.24, .53, .31, .57, .22])
    s.line('sub', 32, 'E1:20', [.44, .66, .49, .69])
    s.line('sub', 36, 'C1:5 B1:5 A1:5 B1:3.75 r:1.25', [.58, .71, .65, .85, .37])
    s.bass('basses', 32, 7, [.31, .43, .39, .59, .51], lo='E1')
    s.line('choir', 36, 'G3:5 B3:5 | E4:2 D4:1 A3:2 | B3:3.75 r:1.25',
           [.23, .55, .63, .72, .44])
    s.line('choir', 38, 'r:2 A4:3 | F#4:1 B4:1 E5:1 D#5:.75 r:1.25',
           [.28, .60, .76, .77, .43], shape=.024)
    s.line('violins', 37, 'r:2 D5:3 | E5:5 | F#5:3.75 r:1.25', [.14, .39, .47, .64, .35], art='trem')
    s.line('cellos', 36, 'C3:1.5 G3:.5 E3:1.5 C3:.5 G2:1 | B2:1.5 D3:.5 G3:1.5 D3:.5 B2:1 | '
           'A2:1.5 E3:.5 G3:1 A3:1 E3:.5 A2:.5 | B2:1.5 F#3:.5 B2:1.75 r:1.25',
           [.32, .54, .48, .62, .35])
    s.beat('taiko', 32, 4, '8... .... 6... .... .... | 7... .... 5... .... ..4.',
           dyn=[.53, .67, .59, .72], rate=.91)
    s.beat('war', 36, 3, '9... ..4. 8... ..6. .... | 8... .... 7... .4.. 6..4', dyn=[.72, .84], rate=.92)
    s.beat('wood', 36, 3, '.... 7... .4.. .... 6.4. | .... 6... .... 7..4 ..5.', dyn=[.68, .85])
    s.roll('B2', 39, 3.75, [.24, .65, .52])
    s.swell('swellmid', 40, dyn=.66, seconds=.83)


def _pass(s, ridge):
    # From here the call travels the whole width of the valley. The
    # choir stops climbing on A. Only the first violins find the high B.
    s.line('choir', 40, ridge, [.59, .79, .72, .83, .76, .72, .65], shape=.026)
    s.line('choir', 40, ridge, [.52, .74, .65, .81, .74, .66, .59], up=-12, shape=.029)
    s.line('horns', 40, ridge, [.51, .68, .61, .71, .57], up=-12)
    s.line('choir', 44, 'G4:1.5 B4:.5 E5:2 G5:1 | A5:2 F#5:1 D5:1 B4:1 | '
           'F#5:2 A5:1 F#5:2 | E5:2 F#5:1 B4:.75 r:1.25',
           [.58, .75, .71, .85, .78, .87, .65, .31], shape=.03)
    s.line('horns', 44, 'G3:1.5 B3:.5 E4:2 G4:1 | A4:2 F#4:1 D4:1 B3:1 | '
           'F#4:2 A4:1 B4:2 | F#4:3 E4:1 B3:1', [.52, .71, .66, .83, .43])
    s.line('choir', 44, 'E4:3 G4:2 | A4:2 F#4:1 D4:1 B3:1 | '
           'F#4:2 A4:1 B4:2 | F#4:3 E4:1 r:1', [.45, .77, .72, .79, .68, .29], shape=.028)
    s.line('violins', 40, 'D5:3 B4:2 | D5:1.5 E5:.5 F#5:3 | E5:2 C#5:1 B4:2 | '
           'G4:1 B4:1 E5:3 | G5:2 E5:1 C5:1 B4:1 | D5:2 F#5:1 A5:2 | '
           'B5:2 A5:1 F#5:2 | E5:2 B4:2 r:1', [.42, .67, .57, .71, .56, .76, .81, .29])
    s.line('choir', 41, 'A2:5 | E3:3 A2:2 | B2:4 r:1 | C3:3 E3:2 | '
           'D3:5 B2:5 F#3:3 r:2', [.25, .54, .64, .56, .69, .59, .26], art='hum')
    s.line('violas', 42, 'C#4:5 | B3:3 G4:2 | G4:2 E4:1 B3:2 | '
           'D4:2 F#4:1 A4:2 | B4:4 r:1 | F#4:3 r:2', [.29, .51, .45, .62, .54, .25])
    s.line('cellos', 40, ridge, [.43, .57, .47, .63, .44], up=-24)
    s.bass('cellos', 44, 4, [.41, .59, .47, .26], lo='E2')
    s.bass('basses', 40, 8, [.53, .61, .53, .69, .47], lo='E1')
    s.bass('sub', 40, 8, [.78, .87, .76, .92, .82, .49], lo='C1')
    s.hit('guitar', 40, 'G2:.5 D3 G3 B3 F#4:1 D4:.5 B3 G3:1 | F#2:.5 D3 A3 D4:1 F#4:.5 D4:1 A3:1 | '
          'A2:.5 E3 B3 C#4 E4:1 C#4:.5 B3 E3:1 | B2:.5 E3 G3 B3:1 E4:.5 B3:1 r:1', .64)
    s.hit('harp', 44, 'C3:1 G3:.5 E4 B4:1 E5:1 G5:1 | D3:1 A3:.5 D4 F#4:1 A4:1 D5:1', .61)
    s.beat('flam', 40, 1, '9... .... .... .... ....', dyn=.89, rate=.90)
    s.beat('war', 40, 4, '.... ..5. .... 8... ..4. | 8... .... 6... ..4. 5..3 | '
           '9... ..5. .... 8... ..4. | 8... .... 6... ..4. 5..3',
           dyn=[.79, .89, .78, .88, .72], rate=.89)
    s.beat('war', 44, 4, '9... .... 8... .... 7... | 8... .... ..6. 8... ..6. | '
           '9... ..6. 8... .... 7... | 9... .... .... .... ....',
           dyn=[.88, .82, .93, .79], rate=.91)
    s.beat('wood', 40, 4, '.... 8... .5.. .... 7.4. | .... 8... .... 8..4 ..5.',
           dyn=[.84, .91, .79, .89])
    s.beat('wood', 44, 3, '.... 9... .... 8... ..5. | .... 8... 7... .... 9... | '
           '.... 9... .... 8... ..6.', dyn=[.89, .84, .93])
    s.beat('rattle', 40, 7, '6.3. 7.34 6.4. 8.3. 6.4. | 6.3. ..4. 7... 6.34 7.4.',
           dyn=[.81, .90, .78, .89])
    s.beat('taikohi', 44, 3, '.... .4.. 4... .... 5.3. | .... ..5. .... .5.. ....', dyn=[.58, .78])
    s.swell('swellshort', 46, dyn=.64, seconds=1.7)


def sanctuary():
    s = Piece('A Fire Kept', bpm=68, beats=3, bars=56, loop=False,
              tonic='G1', hall=5.1, wet=.6, tail=4.2, level=-16.9, seed=510)
    s.trim.update(choir=.2, oboe=-2.7, horn=-1.1, horns=-2.1, harp=-.4, nylon=.6)
    s.trim.update({'@rattle': 3.1, '@framedrum': 1.7})
    s.tempo = [(0, .94), (4, 1), (8, 1.02), (11.8, .91), (13, .99), (17, 1.03),
               (20, .89), (24, .97), (27.8, .89), (29, 1.01), (33, 1.04),
               (35.8, .96), (37, 1.02), (41, 1.05), (44, .94), (47, .98),
               (51.7, .89), (53, .95), (56, .72)]
    glow = 'G5 Gm7 Cadd9/G G5'
    road = 'Gmadd9 Fadd9/A Bbmaj7 Cadd9 Gm7/D Ebmaj7'
    s.chords(0, glow)
    s.chords(4, road + ' Fadd9 Gsus2')
    s.chords(12, road + ' D7sus4 D')
    s.chords(20, 'G5 Cm/G G5 Dsus4/G Ebmaj7 Gm/D Cmadd9 D7sus4')
    s.chords(28, 'Bbmaj7 Fadd9/A Gmadd9 Cadd9 Bb/D Ebmaj7 Fadd9 D7sus4')
    s.chords(36, 'Gadd9 Dadd9/F# Em7 Cmaj7 G/B Cadd9 Dsus4 G')
    s.chords(44, glow + ' Ebmaj7 Bb/D Fadd9 Gsus2')
    s.chords(52, 'Gadd9 C6/G Gsus2 G')

    # One voice at the fire. The fall in Abandoned Camps stops on D here.
    cradle = ('G2:.75 D3:.25 G3:.5 D4:1.5 | r:.5 G2:.5 D3 Bb3 D4:1 | '
              'G2:.75 E3:.25 C4:.5 G4:1 D4:.5 | G2:.5 D3 G3:1 r:1')
    home = 'r:1.5 D4:1.5 | Bb4:1 G4:.5 D4:1.5 | E4:1 G4:.5 C5:1.5 | D5:2 r:1'
    s.hit('nylon', 0, cradle, .51)
    s.line('sub', 0, 'G1:12', [.36, .60, .45, .55])
    s.line('cellos', 0, 'G2:5 r:1 | C3:3 D3:2 r:1', [.18, .34, .19, .32, .15])
    s.line('choir', 0, home, [.14, .29, .48, .43, .55, .33, .14], art='solo', shape=.026)
    s.line('solo', 2, 'r:1 E3:.5 G3:1.5 | D3:2 r:1', [.19, .39, .43, .19])

    _hearth_song(s)
    _hearth_stones(s)
    _hearth_light(s)

    # One woodwind takes the singer's place as the room grows small again.
    s.hit('nylon', 44, cradle, .47)
    s.line('sub', 44, 'G1:12', [.32, .50, .44, .52])
    s.line('oboe', 44, home, [.11, .35, .49, .35, .49, .19])
    s.line('solo', 45, 'G3:3 | E3:2 C3:1 | D3:2 r:1', [.20, .40, .30, .44, .25])
    s.hit('harp', 47, 'G3:1 D4:1 G4:1', .35)
    s.line('solo', 48, 'G3:1.5 Bb3:.5 D4:1 | F4:1 D4:.5 Bb3:1.5 | '
           'C4:1.5 A3:.5 F3:1 | G3:2 r:1', [.32, .58, .49, .54, .26])
    s.line('choir', 48, 'Bb3:2 D4:4 | C4:3 D4:2 r:1', [.26, .48, .37, .17], art='hum')
    s.line('violin', 49, 'r:1 D5:2 | C5:2 A4:1 | G4:2 r:1', [.12, .41, .27, .14])
    s.hit('nylon', 48, 'Eb3:.5 Bb3 D4:1 G4:1 | D3:.5 F3 Bb3 D4:1.5 | '
          'F2:.5 C3 G3 A3:1 C4:.5 | G2:.5 D3 A3 D4:1.5', .48)
    s.bass('sub', 48, 4, [.44, .57, .48, .35], lo='C1')
    s.bass('basses', 48, 4, [.24, .38, .24, .17], lo='G1')
    # A final B natural, held up to the light, and the room is still.
    s.line('sub', 52, 'G1:12', [.44, .52, .36, .09])
    s.line('solo', 52, 'B3:1 G3:.5 D3:1.5 | E3:1 G3:2 | A3:1.5 D3:.5 G3:3 r:1',
           [.31, .48, .38, .48, .22])
    s.line('choir', 52, 'B4:1.5 G4:1.5 | E4:2 G4:1 | D4:2 r:1 | G4:2 r:1',
           [.37, .53, .36, .26, .12], art='solo', shape=.023)
    s.hit('nylon', 52, 'G2:.75 D3:.25 B3:.5 D4:1 A3:.5 | G2:.5 E3 C4 E4:1 G3:.5 | '
          'G2:1 D3:.5 A3:1 D4:.5 | G2:.5 D3 G3:2', .44)
    return s


def _hearth_song(s):
    # Set Out's step and fourth, rocked into three. The oboe catches
    # the last few notes, then begins a second verse above the bow.
    steps = 'G3:1.5 A3:.5 D4:1 | C4:1.5 A3:.5 G3:1 | F3:.5 Bb3:.5 D4:2 | E4:2.5 C4:.5'
    warmth = ('G2:.5 D3 A3 D4:1 Bb3:.5 | A2:.5 F3 C4:1 G4:.5 C4:.5 | '
              'Bb2:.75 F3:.25 A3:.5 D4:1 F3:.5 | C3:.5 G3 D4 E4:1 C4:.5')
    # The traveller sits close to the hearth. Let the rasp of the bow
    # through here, before the distant strings take the tune.
    s.line('solo', 4, steps, [.43, .66, .54, .71, .51], bite=True)
    s.line('solo', 8, 'Bb3:1 G3:.5 D3:1.5 | Eb3:1 G3:.5 Bb3:.5 D4:1 | '
           'C4:1.5 A3:.5 F3:1 | G3:2 r:1', [.56, .70, .60, .72, .40], bite=True)
    s.hit('nylon', 4, warmth, .58)
    s.hit('nylon', 8, 'D3:.5 G3 Bb3 F4:1 D4:.5 | Eb3:.5 Bb3 D4:1 G4:.5 Bb3:.5 | '
          'F2:.5 C3 G3 A3:1 C4:.5 | G2:.5 D3 A3 D4:1.5', .60)
    s.hit('guitar', 7, 'r:1 E4:1 G4:1 | r:1 Bb3:.5 D4:1 F4:.5 | '
          'r:1 D4:.5 G4:1 Bb3:.5 | r:1 C4:.5 G4:1 A3:.5 | G3:1 D4:1 r:1', .45)
    s.bass('sub', 4, 8, [.57, .52, .63, .49, .58, .41], lo='C1')
    s.bass('basses', 4, 8, [.31, .43, .27, .38, .22], lo='G1')
    s.line('horn', 5, 'r:1 C4:2 | D4:3 | E4:2 G3:1 | D4:2 r:1', [.14, .34, .43, .31, .14])
    s.line('choir', 6, 'F4:3 E4:2 r:1 | D4:5 r:1 | C4:3 D4:2 r:1',
           [.14, .36, .26, .39, .14], art='hum')
    s.line('oboe', 9, 'r:1 G4:1 Bb4:1 | C5:2 A4:1 | G4:2 r:1', [.18, .46, .38, .17])
    s.beat('bassdrum', 4, 1, '8... .... ....', dyn=.57)

    s.hit('nylon', 12, warmth, .57)
    s.hit('nylon', 16, 'D3:.5 G3 Bb3 D4:1 F4:.5 | Eb3:.5 Bb3 D4 G4:1 D4:.5 | '
          'D3:.5 A3 C4 G4:1 D4:.5 | D3:.5 A3 D4 F#4:1.5', .53)
    s.line('oboe', 12, steps, [.33, .51, .43, .57, .39], up=12)
    s.line('solo', 12, 'D3:2 G3:1 | A3:2 C4:1 | Bb3:1 A3:1 F3:1 | E3:2 G3:1 | '
           'D3:2 F3:1 | G3:2 Bb3:1 | A3:2 G3:1 | D3:2 r:1', [.25, .46, .34, .51, .34, .22])
    s.line('choir', 13, 'r:1 F4:2 | D4:3 C4:3 | Bb4:1 G4:.5 D4:1.5 | '
           'Eb4:1 G4:.5 Bb4:.5 D5:1 | C5:1.5 A4:.5 G4:1 | F#4:2 r:1',
           [.19, .48, .41, .63, .51, .66, .43, .16], art='solo', shape=.03)
    s.line('violins', 14, 'D5:4.5 E5:1.5 | F5:3 Eb5:2 D5:1 | C5:2 A4:1 | F#4:2 r:1',
           [.18, .47, .59, .48, .66, .52, .17])
    s.line('choir', 16, 'G3:3 | Bb3:3 | A3:3 D4:1.5 r:1.5', [.22, .50, .57, .37, .12])
    s.bass('sub', 12, 8, [.57, .66, .55, .72, .46], lo='C1')
    s.bass('basses', 12, 8, [.30, .43, .36, .52, .19], lo='G1')
    s.figure('cellos', 12, 6, 'b . . 2 . 0 | b . 2 . . .', lo='E2', art='pizz', dyn=[.24, .40, .27])
    s.beat('framedrum', 12, 6, '6... ..4. ...3 | 5... ..3. 4...', dyn=[.45, .66, .46])
    s.beat('rattle', 14, 4, '.... 5.3. ..4. | 6... ..4. 5...', dyn=[.64, .77, .51])
    s.beat('taiko', 14, 5, '8... .... .... | .... .... 5...', dyn=[.57, .64, .39], rate=.84)


def _hearth_stones(s):
    # The harp speaks from across the room. The low voices wait a bar
    # before answering, then sustain the fifth beneath a single singer.
    s.line('sub', 20, 'G1:12', [.27, .44, .41, .58])
    s.bass('sub', 24, 4, [.46, .59, .53, .36], lo='C1')
    s.line('choir', 21, 'G2:6 | A2:2 r:1 | Bb2:3 D3:3 | C3:3 D3:2 r:1',
           [.14, .39, .33, .53, .41, .19], art='hum')
    s.line('choir', 21, 'Eb3:3 D3:5 r:1 | G3:3 Bb3:3 | G3:3 A3:2 r:1',
           [.17, .46, .31, .41, .54, .17], art='hum')
    s.line('choir', 23, 'r:1 A4:2 | G4:3 F4:.5 G4:2.5 | Eb4:2 G4:1 | D4:2 r:1',
           [.17, .49, .39, .55, .21], art='solo', shape=.03)
    s.line('solo', 20, 'r:1 G2:2 | C3:1.5 Eb3:.5 G3:1 | D3:2 G2:1 | A2:2 r:1',
           [.17, .42, .35, .46, .18])
    s.hit('harp', 20, 'G3:1.5 D4:.5 G4:1 | r:1 C4:.5 Eb4:1.5 | D5:3 | r:1 A4:2', .46)
    s.hit('nylon', 24, 'Eb3:.5 Bb3 D4:1 G4:1 | D3:.5 G3 Bb3 D4:1.5 | '
          'C3:.5 G3 D4 Eb4:1 G3:.5 | D3:.5 A3 C4 D4:1.5', .46)
    s.hit('harp', 26, 'r:1 C4:.5 G4:.5 Eb5:1 | D5:1 A4:.5 r:1.5', .44)
    s.line('cellos', 24, 'Bb2:3 G2:3 | C3:3 A2:2 r:1', [.20, .43, .34, .45, .18])


def _hearth_light(s):
    # The horn finds E natural over C. The first violins answer
    # with E-flat two bars later. Everything waits on the last suspension.
    s.line('horn', 28, 'F3:1.5 A3:.5 D4:1 | C4:1 G3:.5 A3:1.5 | '
           'Bb3:1 D4:1 G4:1 | E4:2 C4:1 | D4:1.5 F4:.5 Bb4:1 | '
           'G4:1.5 D4:.5 Bb3:1 | C4:1 A3:1 G3:1 | D4:1.5 r:1.5',
           [.33, .54, .47, .65, .54, .69, .50, .25])
    s.line('violins', 28, 'D5:3 C5:3 | Bb4:2 A4:1 | G4:2 E5:1 | F5:3 Eb5:2 D5:1 | '
           'C5:1 A4:1 G4:1 | A4:1.5 r:1.5', [.18, .46, .31, .52, .68, .54, .29])
    s.line('choir', 28, 'Bb3:3 A3:3 | G3:3 G4:2 r:1', [.19, .46, .42, .58, .31], art='hum')
    s.line('choir', 32, 'D4:1 F4:1 Bb4:1 | G4:3 | A4:1 C5:1 F5:1 | D5:1.5 r:1.5',
           [.35, .67, .61, .77, .43], shape=.028)
    s.line('choir', 33, 'Bb3:3 | C4:2 F4:1 | A3:1.5 r:1.5', [.34, .57, .68, .25])
    s.line('sub', 28, 'Bb1:3 A1:3 G1:3 C1:3 | D1:3 Eb1:3 F1:3 D1:1.5 r:1.5',
           [.55, .65, .59, .72, .64, .77, .38])
    s.bass('basses', 28, 7, [.36, .43, .39, .54, .47], lo='G1')
    s.figure('cellos', 28, 6, 'b> . 2 . 0 . | b . . 2 . .', dyn=[.31, .46, .35], lo='E2', art='pizz')
    s.figure('nylon', 28, 7, 'b 1 2 4 . 3 | b 2 3 . 4 2', dyn=[.49, .56, .50], lo='G2', art='ring')
    s.beat('framedrum', 28, 6, '7... ..4. .... | 6... ..3. 4...', dyn=[.48, .67, .55])
    s.beat('taiko', 28, 7, '8... .... .... | .... ..5. ....', dyn=[.59, .69, .57], rate=.86)
    s.beat('rattle', 30, 5, '..4. 6... ..4. | 6.3. ..5. 6...', dyn=[.61, .83, .66])
    # The company draws breath. A single plucked fourth answers
    # the suspended chord and the harp rolls into the major third.
    s.hit('nylon', 35, 'r:1.5 D4:.5 G4:.75 r:.25', .53)
    s.hit('harp', 35, 'r:2.5 D3:.25 A3:.25', .51)

    # The fire seen from the road. The minor third becomes major.
    # The low voices join the high ones in the third bar of the phrase.
    light = ('G3:1.5 A3:.5 D4:1 | A3:1.5 F#3:.5 D3:1 | '
             'E3:.5 G3:.5 B3:1 D4:1 | E4:2 C4:1 | B3:1 G3:.5 D3:1.5 | '
             'E3:1 G3:.5 C4:.5 D4:1 | D4:1.5 A3:.5 G3:1 | G3:2 r:1')
    s.line('solo', 36, light, [.53, .67, .59, .75, .63, .40])
    s.line('violins', 36, light, [.49, .70, .59, .79, .73, .53, .27], up=12)
    s.line('choir', 36, 'G4:1.5 A4:.5 D5:1 | F#5:2 D5:1 | E5:3 | G5:2 E5:.5 D5:.5 | '
           'B4:2 D5:1 | E5:2 C5:1 | D5:2 A4:1 | G4:2 r:1',
           [.49, .68, .62, .72, .79, .67, .72, .55, .22], shape=.026)
    s.line('choir', 36, 'B3:3 A3:2 D4:1 | E4:3 G4:2 E4:.5 D4:.5 | '
           'B3:2 D4:1 | E4:2 C4:1 | D4:2 A3:1 | G3:2 r:1',
           [.41, .64, .57, .70, .74, .68, .62, .48, .19], shape=.028)
    s.line('choir', 38, 'B2:3 C3:3 | D3:3 G3:3 | A3:2 r:1', [.31, .51, .61, .46, .20])
    s.line('horns', 36, 'D4:3 D4:2 A3:1 | B3:2 G3:1 | C4:2 E4:1 | '
           'D4:2 G3:1 | C4:3 | A3:3 G3:2 r:1', [.29, .48, .44, .62, .58, .45, .15])
    s.line('violas', 37, 'F#4:3 | G4:2 B4:1 | C5:3 | G4:3 | G4:2 E4:1 | D4:2 r:1',
           [.19, .47, .53, .62, .53, .38, .21])
    s.bass('sub', 36, 8, [.76, .84, .72, .91, .80, .54], lo='C1')
    s.bass('basses', 36, 8, [.48, .58, .53, .67, .51, .19], lo='G1')
    s.hit('nylon', 36, 'G2:.5 D3 B3 D4:1 A3:.5 | F#2:.5 D3 A3 D4:1 F#4:.5 | '
          'E2:.5 B2 G3 B3:1 D4:.5 | C3:.5 G3 B3 E4:1 C4:.5', .61)
    s.hit('nylon', 40, 'B2:.5 D3 G3 D4:1 B3:.5 | C3:.5 G3 D4 E4:1 G3:.5 | '
          'D3:.5 A3 D4 G4:1 D4:.5 | G2:.5 D3 B3 D4:1.5', .53)
    s.hit('harp', 36, 'G3:.25 D4 A4 B4 D5:2 | A4:1 F#4:.5 D4:1.5', .62)
    s.hit('harp', 38, 'r:2 E4:.25 G4 B4 D5 | E5:2 G5:1 | D5:2 r:1', .59)
    s.beat('bassdrum', 36, 1, '9... .... ....', dyn=.62)
    s.beat('war', 38, 2, '7... .... .... | 8... .... ....', dyn=[.71, .77], rate=.84)
    s.beat('taiko', 40, 3, '8... .... .... | .... ..6. .... | 7... .... ....',
           dyn=[.71, .54], rate=.88)
    s.beat('wood', 36, 6, '.... ..6. .... | 7... .... ..4.', dyn=[.64, .81, .55], rate=.86)
    s.beat('rattle', 36, 6, '7.4. ..5. 6..4 | 6... 5.4. ..4.', dyn=[.71, .86, .59])
