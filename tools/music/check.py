"""What can be told from the notes alone: ranges, the harmony covered once, and clashes nobody meant."""
import numpy as np

from sampler import midi
from score import ORCHESTRA

LETTERS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']


def name(p):
    return f'{LETTERS[p % 12]}{p // 12 - 1}'


def ranges(piece):
    out = []
    for inst, notes in piece.notes.items():
        if inst[0] == '@':
            continue
        lo, hi = midi(ORCHESTRA[inst][6]), midi(ORCHESTRA[inst][7])
        ps = [n['pitch'] for n in notes]
        bad = sorted({name(p) for p in ps if not lo <= p <= hi})
        out.append(f"{inst} {name(min(ps))}-{name(max(ps))} ({len(ps)})" + (f"  OUT OF RANGE {' '.join(bad)}" if bad else ''))
    return out


def harmony_gaps(piece):
    """Beats with no chord, or with two."""
    bad = []
    for beat in range(piece.bars * piece.beats):
        n = sum(at - 1e-6 <= beat < at + d - 1e-6 for at, d, _ in piece.harmony)
        if n != 1:
            bad.append((beat // piece.beats, beat % piece.beats, n))
    return bad


def clashes(piece, least=0.45):
    """Held notes a semitone (or a minor ninth) apart that sound together for `least` beats or more, by bar,
    and held notes outside the chord for a beat or more."""
    held = [(n['beat'], n['beat'] + n['d'], n['pitch'], i) for i, ns in piece.notes.items() if i[0] != '@' and i != 'bells' for n in ns
            if n['art'] not in ('ring', 'damp', 'pizz', 'short') and n['d'] >= least]
    held.sort()
    found = {}
    for k, (a, b, p, i) in enumerate(held):
        for c, d, q, j in held[k + 1:]:
            if c >= b:
                break
            both = min(b, d) - c
            if both >= least and abs(p - q) in (1, 13) and {i, j} != {'basses', 'sub'}:
                chord = piece.chord_at(c)
                inside = chord and p % 12 in chord.tones and q % 12 in chord.tones
                if not inside:
                    found.setdefault((int(c // piece.beats), c % piece.beats), set()).add(f"{i} {name(p)} / {j} {name(q)} {both:g} over {chord.name if chord else '-'}")
    outside = {}
    for a, b, p, i in held:
        if b - a >= 1:
            # The chord under most of the note.
            for beat in np.arange(a, b, 0.5):
                chord = piece.chord_at(beat)
                if chord and p % 12 not in chord.tones and p % 12 != chord.bass:
                    outside.setdefault((i, a, p), [b - a, 0, chord.name])[1] += 0.5
    far = [f"bar {int(a // piece.beats)}.{a % piece.beats:g} {i} {name(p)} {off:g} of {d:g} beats over {c}" for (i, a, p), (d, off, c) in sorted(outside.items(), key=lambda kv: kv[0][1]) if off >= 1]
    return found, far
