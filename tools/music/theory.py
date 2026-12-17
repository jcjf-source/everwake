"""Notes, chords and voice leading."""
import itertools
import re

from sampler import NAMES, midi

KINDS = {
    '': (0, 4, 7), 'm': (0, 3, 7), '5': (0, 7), 'dim': (0, 3, 6), 'aug': (0, 4, 8), 'sus4': (0, 5, 7), 'sus2': (0, 2, 7),
    '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'm9': (0, 3, 7, 10, 2), 'add9': (0, 4, 7, 2), 'madd9': (0, 3, 7, 2),
    'm6': (0, 3, 7, 9), '6': (0, 4, 7, 9), 'dim7': (0, 3, 6, 9), 'm7b5': (0, 3, 6, 10), '7sus4': (0, 5, 7, 10),
}


class Chord:
    """`Dm`, `Bb/D`, `Asus4`: its pitch classes, root and bass."""

    def __init__(self, name):
        self.name = name
        body, _, bass = name.partition('/')
        m = re.fullmatch(r'([A-G][#b]?)(.*)', body)
        self.root = NAMES[m[1]]
        self.tones = tuple((self.root + i) % 12 for i in KINDS[m[2]])
        self.bass = NAMES[bass] if bass else self.root
        self.third = self.tones[1] if len(self.tones) > 2 else None
        self.fifth = self.tones[2] if len(self.tones) > 2 else self.tones[-1]

    def shifted(self, n):
        other = object.__new__(Chord)
        other.name = f'{self.name}{n:+d}'
        for k in ('root', 'bass', 'third', 'fifth'):
            v = getattr(self, k)
            setattr(other, k, None if v is None else (v + n) % 12)
        other.tones = tuple((t + n) % 12 for t in self.tones)
        return other


def parse_chords(text, beats, step=0):
    """`Dm:4 | C:2 Bb:2` to [(beats from the start, length, Chord)]. Bar lines are checked."""
    out, at, length = [], 0.0, float(beats)
    for token in text.split():
        if token == '|':
            assert abs(at % beats) < 1e-6, f'bar line at beat {at} in {text}'
            continue
        name, _, d = token.partition(':')
        length = float(d) if d else length
        out.append((at, length, Chord(name).shifted(step) if step else Chord(name)))
        at += length
    assert abs(at % beats) < 1e-6, f'{at} beats in {text}'
    return out, at


def parse_line(text, beats):
    """`D4:1.5 E4:.5 A4:2> | r:4` to [(at, length, pitches, marks)]. A length holds until the next one is given.

    Marks: `>` accent, `^` a biting attack, `'` short, `_` breathe after it.
    """
    out, at, length = [], 0.0, 1.0
    for token in text.split():
        if token == '|':
            assert abs(at % beats) < 1e-6, f'bar line at beat {at} in {text}'
            continue
        m = re.fullmatch(r"(r|[A-G][#b]?-?\d(?:\+[A-G][#b]?-?\d)*)(?::([\d./]+))?([>'^_]*)", token)
        assert m, f'{token} in {text}'
        body, d, marks = m[1], m[2], m[3]
        if d:
            length = eval_fraction(d)
        if body != 'r':
            out.append((at, length, [midi(p) for p in body.split('+')], marks))
        at += length
    assert abs(at % beats) < 1e-6, f'{at} beats in {text}'
    return out, at


def eval_fraction(d):
    a, _, b = d.partition('/')
    return float(a) / float(b) if b else float(a)


def voicings(chord, count, lo, hi, widest):
    tones = [p for p in range(lo, hi + 1) if p % 12 in chord.tones]
    for v in itertools.combinations(tones, count):
        if all(b - a <= widest for a, b in zip(v[1:], v[2:])) and (count < 2 or v[1] - v[0] <= 12):
            yield v


def lead(chords, count, lo, hi, start=None, widest=9, top=None):
    """Voice a row of chords so that each part moves as little as it can (dynamic programming over every voicing).

    `top`: where the highest part would like to be, one pitch a chord (or one for all), to steer its line.
    """
    best = []
    for n, chord in enumerate(chords):
        want = top[n] if isinstance(top, (list, tuple)) else top
        here = {}
        for v in voicings(chord, count, lo, hi, widest):
            classes = [p % 12 for p in v]
            cost = 5.0 * len(set(chord.tones) - set(classes))
            if chord.third is not None:
                cost += 4.0 * (chord.third not in classes) + 2.5 * max(0, classes.count(chord.third) - 1)
            cost += sum(1.5 for a, b in zip(v, v[1:]) if b - a < 3 and a < 55)  # No mud low down.
            if want is not None:
                cost += 0.5 * abs(v[-1] - want)
            if n == 0:
                if start:
                    cost += sum(abs(a - b) for a, b in zip(v, start))
                here[v] = (cost, None)
                continue
            found = None
            for u, (c, _) in best[-1].items():
                move = sum(abs(a - b) for a, b in zip(u, v)) + 0.6 * max(abs(a - b) for a, b in zip(u, v))
                if u != v:
                    for i, j in itertools.combinations(range(count), 2):
                        if (u[j] - u[i]) % 12 == (v[j] - v[i]) % 12 and (u[j] - u[i]) % 12 in (0, 7) and u[i] != v[i]:
                            move += 4.0  # Parallel fifths and octaves.
                if found is None or c + move < found[0]:
                    found = (c + move, u)
            here[v] = (found[0] + cost, found[1])
        assert here, f'no voicing for {chord.name} in {lo}..{hi}'
        # (Keep the likeliest, so that long rows stay quick.)
        best.append(dict(sorted(here.items(), key=lambda kv: kv[1][0])[:60]))
    v = min(best[-1], key=lambda u: best[-1][u][0])
    row = [v]
    for n in range(len(best) - 1, 0, -1):
        v = best[n][v][1]
        row.append(v)
    return row[::-1]
