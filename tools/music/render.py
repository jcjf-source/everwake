"""Play the pieces and write them down.

    python render.py <samples> <out> [piece ...] [--check] [--publish]

Writes `<out>/<name>.wav` and the MP3 beside it, and prints what can be measured on the way: each
instrument's level through the piece, and the mix's. `--check` only reads the notes. `--publish` copies
the seven timed MP3s to the game's assets, and writes src/audio/tracks.js.
"""
import json
import os
import shutil
import sys
import time

import numpy as np
import soundfile as sf

import check
import encode
import mix
import sampler
from pieces import PIECES
from sampler import SR


def levels(piece):
    """A row for each instrument: its level (K-weighted, dB) in each stretch of bars, before the master."""
    rows = {}
    stretch = 4 if piece.bars > 20 else 2
    from score import PAD

    def log(inst, y):
        p = (mix.k_weighted(y) ** 2).sum(0)
        c = np.concatenate([[0], np.cumsum(p)])
        edge = [PAD + int(piece.seconds(b * piece.beats) * SR) for b in range(0, piece.bars + 1, stretch)]
        rows[inst] = [10 * np.log10((c[b] - c[a]) / (b - a) + 1e-9) for a, b in zip(edge, edge[1:])]
    return rows, log, stretch


def main(argv, streams=None):
    flags = {a for a in argv if a.startswith('--')}
    library, out, *names = [a for a in argv if not a.startswith('--')]
    sampler.set_library(library)
    if '--check' not in flags:
        os.makedirs(out, exist_ok=True)
    catalogue = streams if streams is not None else PIECES
    for key in names or catalogue:
        piece = catalogue[key]()
        if streams is not None and (piece.name != key or piece.loop):
            raise ValueError(f'Incorrect stream registration: {key}')
        print(f'== {piece.name}: {piece.bars} bars, {piece.seconds(piece.bars * piece.beats):.1f} s, {sum(map(len, piece.notes.values()))} notes')
        for line in check.ranges(piece):
            if 'OUT' in line or '--check' in flags:
                print('  ', line)
        gaps = check.harmony_gaps(piece)
        if gaps:
            print('   harmony not covered once at', gaps[:12])
        if '--check' in flags:
            found, far = check.clashes(piece)
            for at in sorted(found):
                print(f'   clash bar {at[0]}.{at[1]:g}:', '; '.join(sorted(found[at])[:5]))
            for line in far:
                print('   outside:', line)
            continue
        t = time.time()
        rows, log, every = levels(piece)
        y, loop, notes = piece.render(log=log)
        if streams is None:
            sf.write(os.path.join(out, piece.name + '.wav'), y.T, SR, subtype='FLOAT')
        print('   levels, every %d bars:' % every)
        for inst, row in sorted(rows.items(), key=lambda kv: -np.max(kv[1])):
            print(f'   {inst:12s}', ' '.join('  . ' if v < -60 else f'{v:4.0f}' for v in row))
        seam = ''
        if loop:
            a, b = loop
            w = int(0.2 * SR)
            gap = y[:, a:a + w] - y[:, b:b + w]
            seam = f', loop {a}-{b} ({a / SR:.4f}-{b / SR:.4f} s), seam differs by {20 * np.log10(np.abs(gap).max() / np.abs(y[:, a:a + w]).max() + 1e-9):.0f} dB'
        print(f'   {y.shape[1] / SR:.1f} s, {mix.integrated(y):.1f} LUFS, true peak {mix.true_peak(y):.1f} dB, {notes}{seam}  [{time.time() - t:.0f} s]', flush=True)
        encode.mp3(y, os.path.join(out, piece.name + '.mp3'))
        if streams is not None:
            continue
        book = os.path.join(out, 'tracks.json')
        tracks = json.load(open(book)) if os.path.exists(book) else {}
        ends = [n / SR for n in loop] if loop else [0, y.shape[1] / SR]
        tracks[key] = dict(file=piece.name + '.mp3', bpm=piece.bpm, beatsPerBar=piece.beats, loopStart=round(ends[0], 7), loopEnd=round(ends[1], 7), gain=1)
        with open(book, 'w') as f:
            json.dump(tracks, f, indent=1)
    if '--publish' in flags and '--check' not in flags and streams is None:
        publish(out)


def publish(out):
    here = os.path.dirname(os.path.abspath(__file__))
    audio = os.path.join(here, '..', '..', 'src', 'audio')
    tracks = json.load(open(os.path.join(out, 'tracks.json')))
    missing = set(SAID).difference(tracks)
    if missing:
        raise ValueError('Missing loop metadata for ' + ', '.join(sorted(missing)))
    # Validate the entire batch before replacing any of the game's audio.
    for key in SAID:
        expected = PIECES[key]().name + '.mp3'
        if tracks[key]['file'] != expected or not os.path.isfile(os.path.join(out, expected)):
            raise ValueError(f'Expected {expected} for {key} in {out}')
    rows = []
    for key in SAID:
        t = tracks[key]
        shutil.copyfile(os.path.join(out, t['file']), os.path.join(audio, 'assets', t['file']))
        rows.append(f"  /** {SAID[key]} */\n  {key}: Object.freeze({{ file: '{t['file']}', bpm: {t['bpm']}, beatsPerBar: {t['beatsPerBar']}, loopStart: {t['loopStart']:.9g}, loopEnd: {t['loopEnd']:.9g}, gain: {t['gain']} }}),")
    with open(os.path.join(audio, 'tracks.js'), 'w', newline='\n') as f:
        f.write(HEAD + '\n'.join(rows) + '\n});\n')


SAID = {
    'fight': 'An ordinary fight.', 'keeper': "A keeper, a country's lord, an elite or a champion, and the Hound.",
    'boss1': "The Stair-warden's three phases: one bar's length, one key.", 'boss2': 'The three seals.', 'boss3': 'The last watch.',
    'wayDown': 'After the warden falls: once through.', 'setOut': 'Out on the map: one of the calm tracks, and the first a new world hears.',
}
HEAD = '''/**
 * The recorded tracks written for the game (src/audio/assets/): what the engine (audio/music.js) must know
 * to loop them without a seam and to change between them on a bar line. Data only.
 *
 * - `file`: the file's name in src/audio/assets/.
 * - `bpm`, `beatsPerBar`: a bar is 60 / bpm * beatsPerBar seconds, counted from `loopStart`.
 * - `loopStart`, `loopEnd`: seconds. From `loopEnd` it goes back to `loopStart`, a whole number of bars before;
 *   what comes before `loopStart` is heard once, as it begins. (`wayDown` and `setOut` don't loop: theirs are the
 *   file's start and end.)
 * - `gain`: its level beside the other tracks (1: as recorded).
 *
 * Written by `tools/music/render.py --publish`, which makes the recordings too: change them there.
 */
export const TRACKS = Object.freeze({
'''


if __name__ == '__main__':
    main(sys.argv[1:])
