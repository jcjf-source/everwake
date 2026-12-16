"""The two Quiet road pieces and the song at the sanctuary hearth.

In the empty camp a voice falls a third, then a fifth. At home the same
gesture lands a step higher. On the road even the last note is a question.
"""
from score import Piece


def camps():
    s = Piece('Abandoned Camps', bpm=69, beats=4, bars=60, loop=False,
              tonic='D1', hall=5.3, wet=1, tail=4.2, level=-16.9, seed=511)
    s.trim.update(nylon=-1.65, solo=1.0)
    s.tempo = [(0, .88), (3, .95), (5, 1), (10, .98), (11.75, .91), (13, .995),
               (18, 1.02), (19.75, .94), (21, 1.01), (27, 1.05), (32, 1.02),
               (35.75, .85), (38, .94), (41, .99), (47, 1), (50, 1.04),
               (54, .98), (56, .94), (59, .80), (60, .72)]
    ashes = 'D5 Dm7 Dsus2 D5'
    empty = 'Dm7 Bbmaj7 Fadd9/A Csus2'
    answer = 'Gmadd9 Dm/F Bbmaj7 A7sus4'
    company = 'Bbmaj7 Fadd9/A Gm7 Dm7/F'
    s.chords(0, ashes)
    s.chords(4, empty + ' ' + answer)
    s.chords(12, empty + ' Gm7 Dm/F Ebmaj7 Asus4:2 A:2')
    s.chords(20, company + ' Bbmaj7 Csus2 Dm7 C/E')
    s.chords(28, 'F C/E Gm7/D C7 Bbmaj7 Am7 Gmadd9 Asus4')
    s.chords(36, 'D5 Em7b5/D Gm/D Dsus2')
    s.chords(40, empty + ' ' + answer)
    s.chords(48, 'Bbmaj7 Cadd9 Dm7 F/A Gmadd9 Bbmaj7 C7sus4 Dm7')
    s.chords(56, ashes)

    # An answering string after each breath. The high A keeps ringing
    # as the hand drops back to the bass.
    wick = ('r:1.5 D3:.5 A3:1 D4:.5 A3:.5 | D3:.75 A3:.25 C4:1 F4:1 A3:1 | '
            'D3:.75 A3:.25 E4:1 A4:1 E4:.5 A3:.5 | D3:1 A3:.5 D4:1.5 r:1')
    thumb = ('D3:.75 A3:.25 C4:.5 F4:1.5 A3:.5 D4:.5 | Bb2:.5 F3 A3 D4:1 F3:.5 A3:1 | '
             'A2:.75 F3:.25 C4:.5 G4:1 A3:.5 C4:1 | C3:.5 G3 D4:1 G4:.5 C4:1 r:.5')
    low = ('G2:.75 D3:.25 Bb3:.5 F4:1 D3:.5 A3:1 | F2:.5 D3 A3:1 D4:.5 F4:1 A3:.5 | '
           'Bb2:.75 F3:.25 D4:1 A4:1 F4:.5 D4:.5 | A2:.5 E3 G3:1 D4:1 r:1')
    s.hit('nylon', 0, wick, .50)
    s.hit('nylon', 4, thumb, .54)
    s.hit('nylon', 8, low, .51)
    s.hit('nylon', 12, thumb, .57)
    s.hit('nylon', 16, 'G2:.5 D3 G3 Bb3 D4:1 A3:1 | F2:.75 D3:.25 A3:.5 D4:1.5 F4:1 | '
          'Eb3:.5 Bb3 D4 G4:1 D4:.5 Bb3:1 | A2:.5 E3 A3 D4 C#4:1 E4:.5 A4:.5', .53)
    s.line('sub', 0, 'D1:16', [.39, .55, .46, .61])
    s.line('basses', 0, 'D2:7 r:1 | D2:7 r:1', [.22, .38, .27, .36, .22])
    s.line('horn', 0, 'r:.5 A3:3.5 | C4:1.5 A3:.5 D3:2 | E3:2 D3:1.5 r:.5', [.26, .48, .40, .21])
    s.line('cellos', 2, 'A2:6 r:2', [.15, .30, .18])

    # One voice, held back a beat at the end of each thought.
    fall = ('C4:1.5 A3:.5 D3:2 | F3:2 D3:1 A3:1 | G3:1 A3:1 C4:1.5 A3:.5 | G3:2 D3:1_ r:1')
    reply = ('Bb3:1.5 G3:.5 D3:2 | F3:1 A3:.5 G3:.5 F3:1 D3:1 | '
             'C3:.5 D3:.5 F3:1 A3:2 | G3:.5 E3:.5 D3:2_ r:1')
    s.line('solo', 3, 'r:3 D3:.5 A3:.5', [.31, .51])
    s.line('solo', 4, fall, [.54, .63, .51, .64, .34])
    s.line('solo', 8, reply, [.56, .62, .48, .60, .33])
    s.bass('sub', 4, 16, [.53, .57, .43, .55, .63, .50], lo='C1')
    s.bass('basses', 4, 8, [.31, .36, .28, .39, .25], lo='E1')
    s.line('choir', 6, 'C4:7 r:1 | D4:6 r:2 | F4:4 E4:3 r:1', [.20, .47, .33, .46, .19], art='hum')
    s.line('violas', 8, 'r:1 D4:3 | A3:4 | Bb3:4 A3:3 r:1', [.16, .27, .35, .16], art='trem')
    s.beat('taiko', 8, 4, '8... .... .... ..3. | .... .... 5... ....', dyn=[.42, .57, .34], rate=.88)

    # Someone else once knew the song. The oboe takes its last few notes.
    s.line('solo', 12, 'C4:1.25 Bb3:.25 A3:.5 D3:2 | F3:1 A3:1 D4:2 | '
           'C4:2 A3:1 G3:1 | D4:2 C4:1 r:1', [.50, .68, .60, .69, .38])
    s.line('solo', 16, 'Bb3:1.5 G3:.5 D3:1 F3:1 | A3:2 D4:1.5 A3:.5 | '
           'Bb3:1 G3:1 Eb3:1 D3:1 | E3:2 A3:1_ r:1', [.53, .63, .59, .44])
    s.line('oboe', 14, 'r:3 A4:1 | G4:2 D4:1 r:1 | r:2 F4:1 Bb4:1 | '
           'D5:3 C5:.5 A4:.5 | G4:2 Bb4:2 | A4:3 r:1', [.24, .53, .34, .54, .38])
    s.bass('basses', 12, 8, [.30, .39, .34, .44], lo='E1')
    s.figure('cellos', 12, 6, 'b> . . 2 . . 0 . | b . 2 . . 0 . .',
             dyn=[.28, .39, .36], lo='E2', art='pizz')
    s.line('cellos', 18, 'Eb3:4 | E3:3 A2:1', [.23, .42, .28])
    s.pad('violas violins2', 16, 4, [.18, .31, .26, .39], lo='F3', hi='E5')
    s.beat('taiko', 12, 8, '8... .... ..5. .... | .... ..5. .... 4...',
           dyn=[.53, .60, .45, .65], rate=.88)
    s.swell('swellmid', 20, dyn=.39, seconds=3.6)

    # For a moment it is a busy place again. A long rising phrase over
    # two quick steps and a held one. The second time it clears the octave.
    rise = ('Bb4:1.5 C5:.5 D5:2 | C5:2.5 A4:.5 G4:1 | '
            'Bb4:1 D5:1 F5:1.5 D5:.5 | C5:2 A4:.5 C5:.5 D5:1')
    height = ('A4:1.5 Bb4:.5 D5:1 F5:1 | G5:2 D5:1 C5:1 | A5:3 G5:.5 F5:.5 | E5:2 C5:2')
    s.line('violins', 20, rise, [.40, .60, .56, .65, .54])
    s.line('violins', 24, height, [.49, .66, .73, .57])
    s.line('horn', 20, rise, [.36, .48, .55, .44], up=-12)
    s.line('horns', 24, height, [.42, .57, .69, .51], up=-12)
    s.line('violins2', 20, 'F4:4 | G4:2 F4:2 | D4:2 Bb4:2 | A4:4 | '
           'F4:3 D5:1 | C5:3 G4:1 | F5:3 D5:1 | C5:2 G4:2', [.20, .39, .47, .32])
    s.pad('choir choir choir', 20, 8, [.32, .52, .46, .61, .69, .51], lo='F3', hi='A4')
    s.figure('violas', 20, 8, '0 . 2 3 . 2 1 . | 0 2 3 . 2 . 1 2',
             dyn=[.27, .40, .35, .47], lo='C3', gate=.94)
    s.figure('nylon', 20, 8, 'b> 1 2 4 . 2 3 . | b . 2 3 4 . 2 .',
             dyn=[.44, .52, .47], lo='F2', art='ring')
    s.bass('cellos', 20, 8, [.37, .48, .45, .57, .39], lo='E2')
    s.bass('basses', 20, 8, [.40, .52, .46, .57, .49], lo='E1')
    s.bass('sub', 20, 8, [.55, .62, .57, .69, .60], lo='C1')
    s.beat('framedrum', 20, 12, '.... 5... .3.. 6... | .... 5... 4..3 ..4.', dyn=[.43, .74, .57])
    s.beat('taiko', 20, 8, '9... ..4. .... 6... | 7... .... ..5. ..3.',
           dyn=[.60, .73, .67, .80, .62], rate=.88)
    s.beat('bassdrum', 20, 12, '8... .... .... .... | .... .... .... ....', dyn=[.52, .65, .56])
    s.roll('G2', 25, 3, [.17, .52], at=1)
    s.swell('swellshort', 26, dyn=.49, seconds=2.4)

    # The horns sing back the first two bars. Underneath, a descending
    # line in the bass carries the music away from the expected ending.
    s.line('horns', 28, 'A3:1.5 C4:.5 F4:2 | E4:2 C4:1 G3:1 | '
           'Bb3:1 D4:1 F4:1.5 D4:.5 | E4:2 C4:1 r:1', [.56, .65, .54, .63, .41])
    s.line('violins', 28, 'F5:3 C5:1 | G5:2 E5:2 | F5:2 D5:2 | '
           'C5:1 Bb4:1 G4:2 | A4:3 F4:1 | G4:2 A4:2 | Bb4:2 A4:2 | E4:3 r:1',
           [.57, .61, .46, .50, .38, .19])
    s.line('solo', 32, 'D4:1.5 A3:.5 F3:2 | C4:1.5 A3:.5 E3:2 | '
           'Bb3:1 G3:1 D3:2 | E3:1.5 D3:.5 A2:1 r:1', [.49, .64, .51, .60, .31])
    s.pad('violas violins2', 28, 6, [.39, .44, .28, .20], lo='F3', hi='D5')
    s.pad('choir choir', 28, 8, [.57, .61, .45, .52, .18], lo='G3', hi='G4', art='hum')
    s.bass('basses', 28, 8, [.45, .50, .34, .39, .19], lo='E1')
    s.bass('sub', 28, 8, [.60, .64, .56, .48], lo='C1')
    s.figure('cellos', 28, 4, 'b . 2 0 . . b .', lo='E2', dyn=[.44, .51, .30])
    s.figure('nylon', 28, 6, 'b> 2 3 4 . 3 2 . | b . 2 4 . . 3 2',
             lo='F2', dyn=[.49, .54, .47], art='ring')
    s.hit('nylon', 34, 'G2:.5 D3 A3 D4 F4:1 A3:1 | A2:.5 E3 D4:1 A3:2', .45)
    s.beat('taiko', 28, 6, '8... ..5. .... 6... | 7... .... ..5. ....',
           dyn=[.65, .71, .57, .42], rate=.88)

    # In the space between two plucks even the embers seem loud.
    s.line('sub', 36, 'D1:16', [.38, .51, .47, .53])
    s.line('basses', 36, 'D2:8 D2:7 r:1', [.23, .31, .23, .33, .24])
    s.line('choir', 36, 'A3+D4:4 | Bb3+E4:4 | Bb3+G4:4 | A3+E4:3 r:1', [.21, .42, .50, .33], art='hum')
    s.hit('nylon', 36, 'D3:1 A3:.5 D4:2.5 | E4:.5 Bb3:1 D4:2.5 | '
          'G3:.5 D4 Bb4:1.5 D4:.5 G3:1 | A3:1 E4:2 r:1', .44)
    s.line('oboe', 37, 'r:2 E4:1 D4:1 | G4:2 Bb4:1 D5:1 | A4:2 E4:1 r:1', [.23, .44, .48, .23])

    # The song returns, its silences filled by the other player.
    s.hit('nylon', 40, thumb, .52)
    s.hit('nylon', 44, low, .55)
    s.line('solo', 40, fall, [.48, .61, .51, .66, .37])
    s.line('solo', 44, reply, [.55, .64, .52, .68, .44])
    s.line('violin', 41, 'r:2 A4:2 | C5:2 G4:2 | G4:1 D5:2 C5:1 | '
           'Bb4:3 G4:1 | A4:3 D5:1 | F5:2 D5:2 | E5:2 D5:1 r:1', [.18, .36, .31, .42, .49, .37])
    s.line('horn', 45, 'r:2 A3:1 C4:.5 D4:.5 | F4:2 D4:2 | A3:2 E4:1 r:1', [.22, .47, .39, .27])
    s.bass('basses', 40, 8, [.30, .38, .29, .44, .36], lo='E1')
    s.bass('sub', 40, 8, [.48, .56, .50, .63], lo='C1')
    s.figure('cellos', 42, 6, 'b> . . 2 . . 0 . | b . 2 . . 0 . .',
             dyn=[.26, .36, .43], lo='E2', art='pizz')
    s.beat('taiko', 42, 6, '7... .... ..5. .... | .... ..4. .... 6...',
           dyn=[.48, .59, .69], rate=.88)
    s.swell('swellmid', 48, dyn=.44, seconds=3.7)

    # Now it is the bow that remembers the company.
    last = ('Bb3:1.5 C4:.5 D4:2 | C4:2.5 G3:.5 E3:1 | '
            'A3:1 D4:1 F4:1.5 D4:.5 | C4:2 A3:1 C4:1 | '
            'Bb3:1.5 A3:.5 G3:1 D3:1 | F3:2 A3:1 D4:1 | '
            'C4:2 Bb3:1 G3:1 | A3:2 F3:1 D3:1')
    s.line('solo', 48, last, [.59, .71, .74, .56, .63, .49])
    s.line('violins', 48, last, [.39, .52, .58, .42, .35, .19], up=12)
    s.line('horns', 48, 'F3:2 A3:2 | G3:2 C4:2 | D4:3 A3:1 | F3:3 r:1 | '
           'G3:4 | F3:2 D3:2 | G3:2 F3:2 | D3:3 r:1', [.39, .53, .50, .43, .20])
    s.pad('choir choir choir', 48, 8, [.43, .59, .67, .54, .46, .22], lo='G3', hi='D5')
    s.pad('violas violins2', 48, 6, [.35, .45, .32, .24], lo='F3', hi='D5')
    s.bass('basses', 48, 8, [.42, .52, .44, .34, .24], lo='E1')
    s.bass('sub', 48, 8, [.60, .67, .62, .48], lo='C1')
    s.figure('nylon', 48, 6, 'b> 2 3 4 . 3 2 . | b 1 2 3 . 4 2 .',
             lo='F2', dyn=[.48, .55, .45], art='ring')
    s.hit('nylon', 54, 'C3:.5 G3 Bb3 F4 C4:1 G3:1 | D3:.5 A3 C4:1 F4:2', .46)
    s.beat('taiko', 48, 7, '9... ..4. .... 6... | 8... .... ..6. ..3.',
           dyn=[.68, .76, .57, .36], rate=.88)
    s.beat('bassdrum', 48, 5, '8... .... .... .... | .... .... .... ....', dyn=[.57, .65, .39])

    s.hit('nylon', 56, wick, .41)
    s.line('sub', 56, 'D1:16', [.41, .55, .40, .08])
    s.line('basses', 56, 'D2:7 r:1 | D2:7 r:1', [.25, .33, .23, .11])
    s.line('solo', 56, 'r:2 A3:2 | C4:1.5 A3:.5 D3:2 | E3:1 D3:5 r:2', [.26, .47, .39, .22, .12])
    return s


def fifth():
    s = Piece('The Unresolved Fifth', bpm=88, beats=5, bars=60, loop=False,
              tonic='E1', hall=5.6, wet=1, tail=4.2, level=-16.9, seed=512)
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

    pluck(0, '3..01.4.2. 0.1.3.41.. .01.23.4.. 0..2.3.1..', .48)
    pluck(4, '0.123.4.1. 01.2.3.12. 012.3.42.1 0.13..4.2.', .54)
    pluck(8, '01.234.2.1 0.12.3.42. 0.21.343.1 0..2.4..1.', .51)
    pluck(12, '0.123.4.1. 01.2.3.12. 012.3.42.1 0.13..4.2.', .56)
    pluck(16, '01.234.2.1 0..123.42. 01234.2.1.', .55)
    s.hit('guitar', 19, 'B2:.5 F#3 B3 E4:1.5 D#4:.75 F#4:.25 B4:1', .54)

    # A fifth above B, all the way to the edge of hearing.
    s.line('sub', 0, 'E1:10 E1:10', [.42, .54, .46, .58])
    s.line('basses', 0, 'E2:9 r:1 | E2:8 r:2', [.21, .34, .24, .33, .27])
    s.line('horn', 0, 'r:1.5 B3:1.5 F#4:4.5 r:2.5', [.31, .53, .45, .19])
    s.line('bowed', 0, 'B4:8 r:2 | E5:5 F#5:4 r:1', [.25, .46, .34, .43, .16])
    s.line('solo', 2, 'r:1 E3:2 G3:1 B3:1 | A3:2 F#3:1 D3:1 r:1', [.32, .52, .47, .31])
    s.beat('taiko', 1, 1, '8... .... .... .... ....', dyn=.51, rate=.91)

    road = ('B2:1.5 F#3:.5 G3:1 F#3:.5 E3:.5 B2:1 | D3:1.5 G3:.5 B3:3 | '
            'E4:2 D4:.5 C4:.5 B3:1 G3:1 | D3:3 B2:1 r:1')
    turn = ('A2:1.5 E3:.5 G3:1 A3:1 C4:1 | B3:2.5 C4:.5 G3:1 E3:1 | '
            'F#3:1.5 A3:.5 B3:1 D4:1 A3:1 | F#3:2 E3:1 B2:1 r:1')
    s.line('solo', 4, road, [.47, .61, .56, .66, .39])
    s.line('solo', 8, turn, [.47, .65, .55, .66, .36])
    s.bass('sub', 4, 8, [.52, .59, .50, .61, .46], lo='C1')
    s.bass('basses', 4, 8, [.29, .39, .28, .42, .31], lo='E1')
    s.line('violas', 5, 'D4:5 E4:5 D4:4 r:1 | C4:8 r:2 | B3:5 E4:4 r:1',
           [.16, .30, .26, .35, .17], art='trem')
    s.line('choir', 6, 'G4:6 D4:3 r:1 | E4:8 r:2 | F#4:8 r:2',
           [.23, .44, .32, .49, .19], art='hum')
    s.line('horn', 10, 'r:3 B3:2 | F#4:3.5 r:1.5', [.25, .46, .32, .15])
    s.figure('cellos', 6, 6, 'b> . . 2 . . 0 . 2 . | b . 2 . b> . . 0 . .',
             lo='E2', art='pizz', dyn=[.26, .36, .30])
    s.beat('taiko', 4, 8, '7... .... .... 5... .... | 6... .... .4.. .... ..3.',
           dyn=[.51, .61, .57, .65, .44], rate=.91)

    # The bass turns upwards. A second player finds the fifth an octave
    # higher. The two finally meet on the third of the dominant.
    s.line('solo', 12, 'B2:1.5 F#3:.5 G3:1 B3:1 E4:1 | D4:1.5 A3:.5 F#3:1 A3:1 D4:1 | '
           'B3:1 D4:1 F#4:2.5 D4:.5 | E4:2 A3:1 F#3:1 r:1', [.49, .62, .55, .68, .42])
    s.line('solo', 16, 'G3:1.5 E3:.5 C3:1 E3:1 G3:1 | F#3:1.5 A3:.5 D4:2 B3:1 | '
           'C4:2 B3:.5 A3:.5 E3:2 | F#3:1 B3:1 E4:1 D#4:1.5 r:.5', [.49, .62, .63, .55, .67, .42])
    s.line('flute', 13, 'r:3 A4:1 D5:1 | F#5:2 D5:1 B4:2 | A4:2 E5:2 r:1 | '
           'r:3 G5:1 E5:1 | D5:2 B4:1 F#5:1 r:1 | E5:3 A4:2 | B4:3 D#5:1.5 r:.5',
           [.20, .48, .27, .46, .39, .49, .26])
    s.line('horn', 16, 'E4:3 G4:2 | F#4:3 D4:1 r:1 | C4:2 A3:3 | B3:4 r:1',
           [.25, .43, .32, .46, .30])
    s.pad('violas violins2', 12, 8, [.20, .29, .26, .39, .31], lo='G3', hi='D5')
    s.bass('basses', 12, 8, [.32, .44, .34, .47, .40], lo='E1')
    s.bass('sub', 12, 8, [.49, .62, .54, .62], lo='C1')
    s.figure('cellos', 12, 7, 'b> . . 2 . . 0 . 2 . | b . 2 . b> . . 0 . 2',
             lo='E2', dyn=[.29, .38, .34, .45])
    s.beat('taiko', 12, 8, '9... .... ..3. 7... .... | 7... .... 5... .... 5..3',
           dyn=[.53, .67, .58, .73], rate=.91)
    s.beat('framedrum', 12, 8, '.... 5... .4.. .... 5.3. | .... 5... .... 6..3 ..4.', dyn=[.43, .64])
    s.roll('B2', 19, 3, [.18, .53], at=2)
    s.swell('swellmid', 20, dyn=.46, seconds=3.3)

    # The ridge. A raised sixth opens up the country below.
    ridge = ('B4:1.5 D5:.5 F#5:2 D5:1 | A5:2.5 F#5:.5 E5:.5 D5:1.5 | '
             'C#5:2 B4:1 A4:1 E5:1 | G5:3 E5:1 B4:1')
    s.line('violins', 20, ridge, [.48, .66, .57, .69, .58])
    s.line('violins', 24, 'G4:1.5 B4:.5 E5:2 G5:1 | D5:2 B4:1 G4:1 B4:1 | '
           'C#5:1.5 E5:.5 A5:2.5 E5:.5 | F#5:3 E5:1 B4:1', [.53, .66, .54, .75, .45])
    s.line('horns', 20, ridge, [.39, .56, .49, .61, .44], up=-12)
    s.line('horns', 24, 'E4:3 C4:2 | B3:2 D4:1 G4:2 | E4:3 C#4:2 | B3:4 r:1',
           [.42, .54, .62, .52, .32])
    s.line('violins2', 20, 'G4:5 | F#4:2 A4:3 | E4:3 A4:2 | B4:3 G4:2 | '
           'E4:3 G4:2 | B4:3 D5:2 | E5:3 C#5:2 | B4:4 r:1', [.29, .45, .34, .51, .29])
    s.pad('choir choir choir', 20, 8, [.40, .59, .52, .66, .71, .34], lo='A3', hi='D5')
    s.figure('violas', 20, 8, '0 . 2 3 . 2 0 . 1 2 | 0 . 2 3 0 . 2 . 1 .',
             dyn=[.32, .47, .39, .49, .26], lo='C3')
    s.bass('cellos', 20, 8, [.37, .50, .45, .52, .28], lo='E2')
    s.bass('basses', 20, 8, [.40, .53, .47, .59, .30], lo='E1')
    s.bass('sub', 20, 8, [.58, .66, .57, .69, .46], lo='C1')
    pluck(20, '0.123.4.2. 01.2.3.42. 0.123.4.2. 01.2.3.4..', .55)
    pluck(24, '012.343.21 01.2.3.42. 0.123.4.2. 01.2..4...', .57)
    s.beat('taiko', 20, 8, '9... ..5. .... 8... ..4. | 8... .... 6... ..4. 5..3',
           dyn=[.68, .77, .70, .82, .52], rate=.91)
    s.beat('framedrum', 20, 7, '.... 5... .4.. .... 5.3. | .... 5... .... 6..3 ..4.', dyn=[.63, .79])
    s.beat('bassdrum', 20, 8, '8... .... .... .... .... | .... .... .... .... ....', dyn=[.58, .72, .60])
    s.beat('taikohi', 24, 3, '.... .... ..4. .... 5... | .... ..5. .... .5.. ....', dyn=[.56, .72])
    s.swell('swellshort', 26, dyn=.43, seconds=2.5)

    # The other side is empty. A high harmonic and a low note a fifth
    # apart across four octaves, and the call starts over below them.
    s.line('sub', 28, 'B1:10 B1:10', [.42, .53, .39, .48])
    s.line('basses', 28, 'B1:8 r:2 | B1:8 r:2', [.23, .29, .22, .28, .17])
    s.line('bowed', 28, 'F#5:4 r:1 | E5:7 B4:3 | F#5:4 r:1', [.21, .46, .37, .43, .24])
    s.hit('guitar', 28, 'B2:1 E3:.5 B3 F#4:3 | r:1.5 B2:.5 E3:1 C4:1 G3:1 | '
          'B2:.5 E3 G3:1 B3:1 E4:2 | r:2 B2:1 F#3:2', .43)
    s.line('horn', 29, 'r:2 E4:3 | G4:2 E4:1 B3:2 | F#4:4 r:1', [.22, .42, .48, .25])
    s.line('choir', 28, 'G3+B3:5 E3+C4:5 G3+E4:5 F#3+B3:4 r:1', [.22, .43, .32, .48, .24], art='hum')

    # Two walkers pass one another, climbing in contrary motion.
    pluck(32, '0..123.4.2 0.12.341.. 012.3.42.1 0.1.234.2.', .47)
    pluck(36, '0.12.34.2. 0.1.2.34.2 01.234.2.1', .52)
    s.hit('guitar', 39, 'B2:.5 F#3 B3 E4:1.5 D#4:1 F#4:.5 B4:.5', .53)
    s.line('solo', 32, 'B2:1.5 F#3:.5 G3:1 B3:2 | A3:3 F#3:1 D3:1 | '
           'E3:2 A3:1 C#4:1 B3:1 | G3:3 E3:1 r:1', [.42, .59, .49, .62, .36])
    s.line('violin', 32, 'G5:3 F#5:1 E5:1 | D5:2 B4:2 A4:1 | '
           'C#5:1.5 B4:.5 A4:1 E4:2 | G4:3 B4:1 r:1', [.22, .37, .33, .45, .24])
    s.line('solo', 36, 'E3:2 G3:1 B3:1 C4:1 | D4:2 B3:1 G3:1 D3:1 | '
           'A2:1 E3:1 G3:1 A3:1 D4:1 | E4:2 F#4:1 D#4:1.5 r:.5', [.40, .60, .54, .67, .42])
    s.line('flute', 36, 'G5:3 E5:2 | D5:2 B4:1 G4:1 r:1 | '
           'r:1 A4:1 D5:1 E5:2 | B4:3 F#5:1 r:1', [.21, .45, .30, .49, .23])
    s.line('sub', 32, 'E1:10 E1:10', [.47, .58, .52, .60])
    s.bass('sub', 36, 4, [.55, .64, .57, .65], lo='C1')
    s.bass('basses', 32, 8, [.30, .39, .35, .49, .39], lo='E1')
    s.pad('violas violins2', 36, 4, [.19, .36, .31, .42], lo='G3', hi='A4', art='trem')
    s.figure('cellos', 34, 5, 'b> . . 2 . . 0 . 2 . | b . 2 . b> . . 0 . 2',
             lo='E2', dyn=[.27, .38, .46])
    s.beat('taiko', 32, 8, '8... .... .... 6... .... | 7... .... 5... .... ..4.',
           dyn=[.48, .60, .53, .74], rate=.91)
    s.beat('framedrum', 36, 4, '.... 5... .4.. .... 5.3. | .... 5... .... 6..3 ..4.', dyn=[.53, .68])
    s.roll('B2', 39, 4, [.23, .58], at=1)
    s.swell('swellmid', 40, dyn=.53, seconds=3.8)

    # The call has reached the pass. Now the horns carry it, with a single
    # high line climbing by step against their leaps.
    s.line('horns', 40, ridge, [.61, .72, .63, .75, .66], up=-12, bite=True)
    s.line('horns', 44, 'G3:1.5 B3:.5 E4:2 G4:1 | A4:2 F#4:1 D4:1 B3:1 | '
           'F#4:2 A4:1 B4:2 | F#4:3 E4:1 B3:1', [.57, .74, .66, .79, .49], bite=True)
    s.line('violins', 40, 'D5:3 B4:2 | D5:1.5 E5:.5 F#5:3 | E5:2 C#5:1 B4:2 | '
           'G4:1 B4:1 E5:3 | G5:2 E5:1 C5:1 B4:1 | D5:2 F#5:1 A5:2 | '
           'B5:2 A5:1 F#5:2 | E5:2 B4:2 r:1', [.44, .60, .51, .66, .70, .37])
    s.line('cellos', 40, ridge, [.50, .62, .51, .65, .47], up=-24)
    s.bass('cellos', 44, 4, [.45, .57, .48, .28], lo='E2')
    s.pad('choir choir choir', 40, 8, [.46, .63, .56, .72, .69, .36], lo='F#3', hi='D5')
    s.pad('violas violins2', 40, 8, [.38, .46, .41, .49, .22], lo='G3', hi='D5')
    s.bass('basses', 40, 8, [.46, .53, .50, .61, .29], lo='E1')
    s.bass('sub', 40, 8, [.61, .67, .60, .71, .46], lo='C1')
    pluck(40, '0.123.4.2. 01.2.3.42. 0.123.4.2. 01.2.3.4..', .57)
    pluck(44, '012.343.21 01.2.3.42. 0.123.4.2. 01.2..4...', .54)
    s.beat('taiko', 40, 8, '9... ..5. .... 8... ..4. | 8... .... 6... ..4. 5..3',
           dyn=[.73, .81, .76, .84, .54], rate=.91)
    s.beat('framedrum', 40, 7, '.... 5... .4.. .... 5.3. | .... 5... .... 6..3 ..4.', dyn=[.66, .78])
    s.beat('bassdrum', 40, 8, '9... .... .... .... .... | .... .... 7... .... ....', dyn=[.61, .69, .58])
    s.beat('taikohi', 44, 3, '.... .4.. 4... .... 5.3. | .... ..5. .... .5.. ....', dyn=[.54, .74])
    s.swell('swellshort', 46, dyn=.50, seconds=2.7)

    # Back on the road. The expected E is missing from the bass, even
    # beneath the first phrase. At the far end of the valley, no answer.
    s.line('solo', 48, road, [.41, .58, .55, .64, .36])
    s.line('solo', 52, 'A2:1.5 E3:.5 G3:1 A3:1 C4:1 | B3:2 G3:1 E3:2 | '
           'F#3:1.5 A3:.5 D4:1.5 A3:.5 F#3:1 | E3:2 B2:2 r:1', [.47, .61, .48, .59, .28])
    pluck(48, '0.123.4.1. 01.2.3.12. 012.3.42.1 0.13..4.2.', .48)
    pluck(52, '01.234.2.1 0.12.3.42. 0.21.343.1 0..2.4..1.', .46)
    s.bass('sub', 48, 8, [.49, .56, .47, .55, .41], lo='C1')
    s.bass('basses', 48, 8, [.27, .38, .31, .40, .23], lo='E1')
    s.line('flute', 50, 'r:3 G5:1 E5:1 | D5:2 B4:1 G4:1 r:1 | '
           'E5:3 C5:1 A4:1 | B4:4 r:1', [.21, .46, .26, .42, .20])
    s.line('choir', 52, 'E4+G4:5 G3+B3:5 A3+D4:5 B3+F#4:4 r:1', [.28, .47, .43, .22], art='hum')
    s.beat('taiko', 48, 7, '7... .... .... 5... .... | .... .... 5... .... ....',
           dyn=[.52, .59, .49, .34], rate=.91)
    pluck(56, '0..3.4..1. 0.2.3.4... 0.13..4... 0..1..2...', .40)
    s.line('sub', 56, 'B1:10 B1:10', [.40, .50, .37, .09])
    s.line('basses', 56, 'B1:9 r:1 | B1:9 r:1', [.23, .31, .23, .09])
    s.line('solo', 56, 'B2:1.5 F#3:.5 G3:1 B3:2 | E3:2 C3:1 B2:1 r:1', [.32, .51, .42, .18])
    s.line('horn', 58, 'r:1.5 B3:1.5 F#4:5 r:2', [.28, .46, .32, .11])
    return s


def sanctuary():
    s = Piece('A Fire Kept', bpm=68, beats=3, bars=56, loop=False,
              tonic='G1', hall=4.6, wet=1, tail=4.2, level=-16.9, seed=510)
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

    # The other campfire. The fall in Abandoned Camps is a fourth now,
    # coming to rest on D instead of dropping past it.
    cradle = ('G2:.75 D3:.25 G3:.5 D4:1 G3:.5 | G2:.5 D3 Bb3 D4:1 G3:.5 | '
              'G2:.75 E3:.25 C4:.5 G4:1 D4:.5 | G2:.5 D3 G3:1 D4:1')
    s.hit('nylon', 0, cradle, .47)
    s.line('sub', 0, 'G1:12', [.36, .49, .44, .52])
    s.line('basses', 0, 'G1:6 G1:5 r:1', [.18, .29, .24, .31, .21])
    s.line('cellos', 0, 'D3:5 r:1 | C3:3 D3:2 r:1', [.17, .28, .21, .31, .15])
    s.line('solo', 0, 'r:2 D3:1 | Bb3:1 G3:.5 D3:1.5 | E3:1 G3:.5 C4:1.5 | D4:2 r:1',
           [.30, .51, .47, .57, .28])
    s.line('choir', 1, 'D4:6 G3:2 r:1', [.21, .41, .28, .16], art='hum')

    # Set Out's step and fourth, rocked into three. The bass gradually
    # leaves the hearth, comes back and waits a little before starting again.
    steps = ('G3:1.5 A3:.5 D4:1 | C4:1.5 A3:.5 G3:1 | F3:.5 Bb3:.5 D4:2 | E4:2.5 C4:.5')
    rest = ('Bb3:1 G3:.5 D3:1.5 | Eb3:1 G3:.5 Bb3:.5 D4:1 | C4:1.5 A3:.5 F3:1 | G3:2 r:1')
    warmth = ('G2:.5 D3 A3 D4:1 Bb3:.5 | A2:.5 F3 C4:1 G4:.5 C4:.5 | '
              'Bb2:.75 F3:.25 A3:.5 D4:1 F3:.5 | C3:.5 G3 D4 E4:1 C4:.5')
    s.hit('nylon', 4, warmth, .50)
    s.hit('nylon', 8, 'D3:.5 G3 Bb3 F4:1 D4:.5 | Eb3:.5 Bb3 D4:1 G4:.5 Bb3:.5 | '
          'F2:.5 C3 G3 A3:1 C4:.5 | G2:.5 D3 A3 D4:1.5', .48)
    s.line('solo', 4, steps, [.44, .59, .50, .61, .48])
    s.line('solo', 8, rest, [.45, .55, .47, .58, .29])
    s.bass('sub', 4, 8, [.46, .55, .49, .54, .41], lo='C1')
    s.bass('basses', 4, 8, [.24, .36, .27, .35, .18], lo='G1')
    s.line('horn', 6, 'r:1 D4:2 | C4:2 G3:1 | D4:2 r:1', [.20, .35, .41, .22])
    s.line('oboe', 9, 'r:1 G4:1 Bb4:1 | C5:2 A4:1 | G4:2 r:1', [.21, .47, .39, .19])
    s.line('choir', 6, 'F4:3 E4:2 r:1 | D4:5 r:1 | C4:3 D4:2 r:1',
           [.21, .42, .33, .44, .16], art='hum')

    # A second voice by the fire, and a little tapping on a skin.
    s.hit('nylon', 12, warmth, .51)
    s.hit('nylon', 16, 'D3:.5 G3 Bb3 D4:1 F4:.5 | Eb3:.5 Bb3 D4 G4:1 D4:.5 | '
          'D3:.5 A3 C4 G4:1 D4:.5 | D3:.5 A3 D4 F#4:1.5', .47)
    s.line('oboe', 12, steps, [.36, .55, .48, .58, .49], up=12)
    s.line('oboe', 16, 'Bb4:1 G4:.5 D4:1.5 | Eb4:1 G4:.5 Bb4:.5 D5:1 | '
           'C5:1.5 A4:.5 G4:1 | F#4:2 r:1', [.51, .57, .46, .55, .27])
    s.line('solo', 12, 'D3:2 G3:1 | A3:2 C4:1 | Bb3:1 A3:1 F3:1 | E3:2 G3:1 | '
           'D3:2 F3:1 | G3:2 Bb3:1 | A3:2 G3:1 | D3:2 r:1', [.27, .43, .35, .46, .36, .24])
    s.line('violas', 13, 'r:1 F4:2 | D4:3 | C4:3 | Bb3:3 | D4:3 | C4:2 A3:1 | D4:2 r:1',
           [.16, .28, .26, .33, .17])
    s.bass('sub', 12, 8, [.47, .54, .49, .58, .44], lo='C1')
    s.bass('basses', 12, 8, [.26, .36, .28, .39, .20], lo='G1')
    s.figure('cellos', 12, 6, 'b . . 2 . 0 | b . 2 . . .', lo='E2', art='pizz', dyn=[.26, .38, .30])
    s.beat('framedrum', 12, 7, '6... ..4. ...3 | 5... ..3. 4...', dyn=[.42, .58, .38])
    s.beat('taiko', 14, 5, '7... .... .... | .... .... 5...', dyn=[.45, .54, .36], rate=.86)

    # Below the hearthstones. Open fifths and two very low voices.
    s.line('sub', 20, 'G1:12', [.42, .52, .47, .56])
    s.bass('sub', 24, 4, [.48, .56, .50, .54], lo='C1')
    s.line('basses', 20, 'G1:5 r:1 | G1:6', [.19, .31, .24, .32])
    s.bass('basses', 24, 4, [.25, .36, .27, .33], lo='G1')
    s.line('choir', 20, 'G2+D3:3 G2+Eb3:3 | G2+D3:3 A2+D3:2 r:1 | '
           'Bb2+G3:3 D3+Bb3:3 | C3+G3:3 D3+A3:2 r:1', [.24, .49, .38, .55, .32], art='hum')
    s.line('choir', 23, 'r:1 A4:2 | G4:3 F4:.5 G4:2.5 | Eb4:2 G4:1 | D4:2 r:1',
           [.20, .43, .37, .50, .25])
    s.line('solo', 20, 'G2:3 | C3:1.5 Eb3:.5 G3:1 | D3:2 G2:1 | A2:2 r:1 | '
           'Bb2:1 Eb3:1 G3:1 | D3:2 Bb2:1 | C3:1.5 D3:.5 Eb3:1 | D3:2 r:1',
           [.26, .46, .32, .48, .42, .50, .24])
    s.hit('nylon', 20, 'G2:1 D3:2 | r:1 C4:.5 Eb4:1.5 | G2:1 D3:.5 G3:1.5 | '
          'r:1 A3:.5 D4:1.5 | Eb3:.5 Bb3 D4:1 G4:1 | D3:.5 G3 Bb3 D4:1.5 | '
          'C3:.5 G3 D4 Eb4:1 G3:.5 | D3:.5 A3 C4 D4:1.5', .41)
    s.hit('harp', 22, 'D5:3 | r:1 A4:2 | G4:1 Bb4:.5 D5:1.5 | G4:3', .38)

    # A lantern in each window. The tune belongs to the horn for eight
    # bars, rising through the two colours of the fourth chord.
    s.line('horn', 28, 'F3:1.5 A3:.5 D4:1 | C4:1 G3:.5 A3:1.5 | '
           'Bb3:1 D4:1 G4:1 | E4:2 C4:1 | D4:1.5 F4:.5 Bb4:1 | '
           'G4:1.5 D4:.5 Bb3:1 | C4:1 A3:1 G3:1 | D4:2 r:1', [.38, .54, .50, .62, .54, .34])
    s.line('violins', 28, 'D5:3 C5:3 | Bb4:2 A4:1 | G4:2 E5:1 | F5:3 Eb5:2 D5:1 | '
           'C5:1 A4:1 G4:1 | A4:2 r:1', [.21, .38, .31, .48, .36, .26])
    s.pad('violas violins2', 28, 8, [.23, .37, .29, .41, .28], lo='F3', hi='D5')
    s.pad('choir choir', 28, 8, [.32, .51, .45, .57, .36], lo='A3', hi='A4', art='hum')
    s.bass('sub', 28, 8, [.50, .60, .53, .63, .49], lo='C1')
    s.bass('basses', 28, 8, [.33, .42, .34, .46, .29], lo='G1')
    s.figure('cellos', 28, 8, 'b> . 2 . 0 . | b . . 2 . .', dyn=[.30, .39, .33], lo='E2', art='pizz')
    s.figure('nylon', 28, 8, 'b 1 2 4 . 3 | b 2 3 . 4 2', dyn=[.45, .52, .46], lo='G2', art='ring')
    s.beat('framedrum', 28, 8, '7... ..4. ...3 | 6... ..3. 4...', dyn=[.48, .63, .49])
    s.beat('taiko', 28, 8, '8... .... ..5. | .... ..5. ....', dyn=[.51, .61, .49], rate=.86)
    s.swell('swellmid', 36, dyn=.34, seconds=3.5)

    # The song opens into daylight. That first minor third has become
    # major. The travelling player and the people here sing together.
    light = ('G3:1.5 A3:.5 D4:1 | A3:1.5 F#3:.5 D3:1 | '
             'E3:.5 G3:.5 B3:1 D4:1 | E4:2 C4:1 | B3:1 G3:.5 D3:1.5 | '
             'E3:1 G3:.5 C4:.5 D4:1 | D4:1.5 A3:.5 G3:1 | G3:2 r:1')
    s.line('solo', 36, light, [.48, .61, .54, .68, .59, .41])
    s.line('violins', 36, light, [.30, .47, .39, .54, .42, .24], up=12)
    s.line('horns', 36, 'D4:3 D4:2 A3:1 | B3:2 G3:1 | C4:2 E4:1 | '
           'D4:2 G3:1 | C4:3 | A3:3 G3:2 r:1', [.31, .45, .37, .49, .38, .17])
    s.pad('choir choir choir', 36, 8, [.38, .53, .49, .61, .47, .23], lo='G3', hi='B4')
    s.pad('violas violins2', 36, 6, [.25, .37, .32, .42, .30], lo='G3', hi='D5')
    s.bass('sub', 36, 8, [.53, .61, .54, .64, .45], lo='C1')
    s.bass('basses', 36, 8, [.32, .43, .37, .46, .21], lo='G1')
    s.hit('nylon', 36, 'G2:.5 D3 B3 D4:1 A3:.5 | F#2:.5 D3 A3 D4:1 F#4:.5 | '
          'E2:.5 B2 G3 B3:1 D4:.5 | C3:.5 G3 B3 E4:1 C4:.5', .53)
    s.hit('nylon', 40, 'B2:.5 D3 G3 D4:1 B3:.5 | C3:.5 G3 D4 E4:1 G3:.5 | '
          'D3:.5 A3 D4 G4:1 D4:.5 | G2:.5 D3 B3 D4:1.5', .48)
    s.beat('framedrum', 36, 6, '7... ..4. ...3 | 6... ..3. 4...', dyn=[.54, .67, .43])
    s.beat('taiko', 36, 7, '8... .... ..5. | 6... ..4. ....', dyn=[.53, .63, .37], rate=.86)
    s.beat('bassdrum', 36, 5, '7... .... .... | .... .... ....', dyn=[.44, .50, .40])

    # The room grows small again.
    s.hit('nylon', 44, cradle, .43)
    s.line('sub', 44, 'G1:12', [.41, .50, .45, .52])
    s.bass('sub', 48, 4, [.46, .54, .42], lo='C1')
    s.line('basses', 44, 'G1:6 G1:5 r:1', [.19, .31, .25, .18])
    s.bass('basses', 48, 4, [.24, .33, .20], lo='G1')
    s.line('oboe', 44, 'r:2 D4:1 | Bb4:1 G4:.5 D4:1.5 | E4:1 G4:.5 C5:1.5 | D5:2 r:1',
           [.21, .46, .38, .49, .26])
    s.line('solo', 48, 'G3:1.5 Bb3:.5 D4:1 | F4:1 D4:.5 Bb3:1.5 | '
           'C4:1.5 A3:.5 F3:1 | G3:2 r:1', [.34, .55, .46, .51, .24])
    s.hit('nylon', 48, 'Eb3:.5 Bb3 D4:1 G4:1 | D3:.5 F3 Bb3 D4:1.5 | '
          'F2:.5 C3 G3 A3:1 C4:.5 | G2:.5 D3 A3 D4:1.5', .44)
    s.line('choir', 48, 'Bb3+D4:5 r:1 | A3+C4:3 G3+D4:2 r:1', [.24, .44, .34, .18], art='hum')
    s.line('sub', 52, 'G1:12', [.39, .47, .35, .08])
    s.line('basses', 52, 'G1:6 G1:5 r:1', [.21, .30, .17, .09])
    s.line('solo', 52, 'B3:1 G3:.5 D3:1.5 | E3:1 G3:2 | A3:1.5 D3:.5 G3:3 r:1',
           [.35, .44, .37, .45, .16])
    s.hit('nylon', 52, 'G2:.75 D3:.25 B3:.5 D4:1 A3:.5 | G2:.5 E3 C4 E4:1 G3:.5 | '
          'G2:1 D3:.5 A3:1 D4:.5 | G2:.5 D3 G3:2', .39)
    return s
