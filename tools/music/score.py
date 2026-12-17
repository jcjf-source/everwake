"""Writing a piece: the orchestra, and the ways to give it something to play.

A `Piece` holds notes by instrument. `line` writes a melody, `pad` voices chords over several
instruments, `figure` runs a pattern over the harmony, `beat` writes drums. `render` plays it:
each instrument by itself, then into the hall, then (for a loop) with its tail laid over its
own start. Bars are counted from 0, beats from 0 within a bar.
"""
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import bow
import choir
import horns
import lute
import mix
import resonance
import sampler
import strike
from sampler import SR
from theory import lead, parse_chords, parse_line

# The orchestra: samples, players, seat (pan, breadth, distance), level (dB), range, and release (s).
ORCHESTRA = {
    'violins': ('violins', 2, -0.30, 0.9, 'near', -0.6, 'G3', 'D7', 0.25),
    'violins2': ('violins', 2, -0.18, 0.8, 'near', -1.0, 'G3', 'A6', 0.25),
    'violas': ('violas', 2, 0.16, 0.7, 'near', -2.0, 'C3', 'D6', 0.25),
    'cellos': ('cellos', 2, 0.36, 0.6, 'near', 0.0, 'C2', 'A5', 0.28),
    'basses': ('basses', 3, 0.48, 0.5, 'near', -1.0, 'C1', 'C4', 0.30),
    'violin': ('violin', 1, -0.22, 0.4, 'near', -2.0, 'G3', 'C7', 0.25),
    'cello': ('cellos', 1, 0.18, 0.4, 'near', -1.5, 'C2', 'A5', 0.30),
    'solo': ('solo', 1, 0.07, 0.6, 'near', -2.8, 'C2', 'C5', 0.34),
    'nylon': ('nylon', 1, -0.20, 0.78, 'near', -6.5, 'E2', 'A5', 0.38),
    'guitar': ('guitar', 1, 0.29, 0.78, 'near', -7.2, 'E2', 'A5', 0.38),
    'harp': ('harp', 1, -0.55, 0.6, 'mid', -6.0, 'C1', 'G7', 0.5),
    'horns': ('horn', 4, -0.34, 0.8, 'mid', 0.5, 'B1', 'F5', 0.25),
    'horn': ('horn', 1, -0.28, 0.5, 'mid', -1.0, 'B1', 'F5', 0.25),
    'trumpets': ('trumpet', 3, 0.22, 0.6, 'mid', 0.0, 'E3', 'C6', 0.18),
    'trombones': ('trombone', 3, 0.42, 0.6, 'mid', -1.0, 'Bb1', 'C5', 0.20),
    'tuba': ('tuba', 1, 0.50, 0.5, 'mid', -1.0, 'C1', 'F4', 0.22),
    'flute': ('flute', 1, -0.10, 0.5, 'mid', -5.0, 'C4', 'C7', 0.18),
    'piccolo': ('piccolo', 1, -0.12, 0.5, 'mid', -13.0, 'D5', 'C8', 0.15),
    'oboe': ('oboe', 1, 0.08, 0.5, 'mid', -5.0, 'Bb3', 'G6', 0.18),
    'clarinet': ('clarinet', 1, -0.14, 0.5, 'mid', -6.0, 'D3', 'G6', 0.2),
    'bassoon': ('bassoon', 1, 0.14, 0.5, 'mid', -4.5, 'Bb1', 'D5', 0.2),
    'recorder': ('recorder', 1, -0.05, 0.5, 'mid', -3.5, 'F4', 'G6', 0.2),
    'choir': ('choir', 1, -0.05, 1.0, 'far', -2.2, 'D2', 'A5', 0.40),
    'organ': ('organ', 1, 0.0, 1.0, 'far', -7.0, 'C2', 'C7', 0.35),
    'pedal': ('pedal', 1, 0.0, 0.8, 'far', -5.0, 'C1', 'F#3', 0.40),
    'glock': ('glock', 1, 0.30, 0.4, 'mid', -19.0, 'G5', 'C8', 0.5),
    'bells': ('bells', 1, -0.45, 0.6, 'far', -8.0, 'C4', 'F5', 0.8),
    'bowed': ('bowed', 1, 0.32, 0.8, 'far', -12.0, 'F3', 'F6', 0.8),
    'timpani': ('timpani', 1, 0.10, 0.6, 'mid', 1.0, 'D2', 'C4', 0.35),
    'sub': ('sub', 1, 0.0, 1.0, 'near', 1.5, 'C0', 'C3', 0.3),
}
# The drums' seats and levels.
KIT = {
    **strike.SEATS,
    'bassdrum': (0.05, 0.8, 'mid', 2.5), 'deepdrum': (0.0, 0.7, 'mid', 5.5),
    'taiko': (-0.06, 0.8, 'mid', 4.25), 'taikohi': (0.25, 0.8, 'mid', -1.0),
    'tomlow': (0.30, 0.7, 'mid', -1.0), 'tomhigh': (-0.30, 0.7, 'mid', -3.0), 'framedrum': (-0.15, 0.7, 'mid', -4.0), 'frametap': (0.2, 0.7, 'mid', -9.0),
    'snare': (-0.08, 0.6, 'mid', -7.0), 'anvil': (0.38, 0.6, 'mid', -8.0), 'anvilhi': (0.45, 0.6, 'mid', -15.0), 'crash': (0.12, 1.0, 'mid', -4.0),
    'cymbal': (-0.2, 1.0, 'mid', -12.0), 'gong': (0.35, 1.0, 'far', -5.0), 'swellshort': (-0.2, 1.0, 'mid', -9.0), 'swellmid': (-0.2, 1.0, 'mid', -8.0),
    'swelllong': (-0.2, 1.0, 'mid', -9.0), 'drumroll': (0.0, 0.9, 'mid', -3.0), 'drumrise': (0.0, 0.9, 'mid', 0.0), 'gongroll': (0.3, 1.0, 'far', -8.0),
}
PAD = int(0.5 * SR)


class Piece:
    def __init__(self, name, bpm, beats, bars, loop=True, over=2, hall=2.4, seed=1, level=-14.0, wet=0.0, tail=5.0, tonic='D1', boom=1.8):
        self.name, self.bpm, self.beats, self.bars, self.loop, self.over, self.hall = name, bpm, beats, bars, loop, over, hall
        self.seed, self.level, self.wet, self.tail, self.boom = seed, level, wet, tail, boom
        self.drumhead = 440 * 2 ** ((sampler.midi(tonic) - 69) / 12) / 42.3  # The deep drum hums at 42.3 Hz: tune it to the key
        self.notes = {}
        self.harmony = []  # (beat, length, Chord)
        self.tempo = []    # (bar, tempo against the given one), for pieces that breathe
        self.trim = {}     # An instrument's level in this piece, in dB
        self.step = 0      # Everything written from here on is moved by this many semitones

    # ---- Time ----

    def seconds(self, beat):
        if not self.tempo:
            return beat * 60.0 / self.bpm
        if not hasattr(self, '_clock'):
            grid = np.arange(0, (self.bars + 4) * self.beats * 16 + 1) / 16
            speed = np.interp(grid / self.beats, [b for b, _ in self.tempo], [s for _, s in self.tempo])
            self._clock = (grid, np.concatenate([[0], np.cumsum(60.0 / self.bpm / 16 / speed[:-1])]))
        return float(np.interp(beat, *self._clock))

    # ---- Writing ----

    def add(self, inst, **note):
        self.notes.setdefault(inst, []).append(note)

    def chords(self, bar, text):
        """The harmony, from `bar` on: what `pad` and `figure` play, and what the notes are checked against."""
        row, total = parse_chords(text, self.beats, self.step)
        self.harmony += [(bar * self.beats + at, d, c) for at, d, c in row]
        return bar + int(round(total / self.beats))

    def chord_at(self, beat):
        for at, d, c in reversed(self.harmony):
            if at - 1e-6 <= beat < at + d - 1e-6:
                return c
        return None

    def span(self, bar, bars):
        a, b = bar * self.beats, (bar + bars) * self.beats
        return [(max(at, a), min(at + d, b) - max(at, a), c) for at, d, c in sorted(self.harmony, key=lambda h: h[0]) if at < b - 1e-6 and at + d > a + 1e-6]

    def line(self, inst, bar, text, dyn=0.6, up=0, art='sus', shape=0.05, legato=True, bite=False):
        """A melody. `dyn`: one value, or several spread evenly over it. `inst` may name several, in unison."""
        row, total = parse_line(text, self.beats)
        dyns = [dyn] if np.isscalar(dyn) else list(dyn)
        grid = np.linspace(0, total, len(dyns))
        level = lambda at: float(np.interp(at, grid, dyns))
        mean = np.mean([p for _, _, ps, _ in row for p in ps]) if row else 60
        for one in inst.split():
            last = None
            for i, (at, d, pitches, marks) in enumerate(row):
                beat = bar * self.beats + at
                # A phrase leans towards its height, and a little on the bar.
                lean = float(np.clip((np.mean(pitches) - mean) / 9, -1, 1)) * shape + (0.015 if at % self.beats < 1e-6 else 0)
                a, b = level(at) + lean, level(at + d) + lean
                if '>' in marks:
                    a, b = a + 0.09, b + 0.02
                mid = (a + b) / 2
                curve = [a - shape * 0.8, mid + shape * 0.8, mid + shape * 0.4, b - shape * 1.4] if d * 60 / self.bpm > 1.1 else [a, b - shape * 0.5]
                nxt = row[i + 1] if i + 1 < len(row) else None
                joined = legato and nxt is not None and abs(nxt[0] - at - d) < 1e-6 and nxt[2] != pitches and not set("_'") & set(marks)
                # A slur belongs to this phrase. Chords or other lines sharing
                # the same player must never supply the neighbouring pitch.
                single = len(pitches) == 1
                for p in pitches:
                    approach = row[i - 1][2][0] - p if last and single and len(row[i - 1][2]) == 1 else 0
                    depart = nxt[2][0] - p if joined and single and len(nxt[2]) == 1 else 0
                    self.add(one, beat=beat, d=d, pitch=p + up + self.step, curve=curve, art='short' if "'" in marks else art,
                             legato=bool(last and legato), into=joined, bite=bite or '^' in marks or ('>' in marks and one in BITES),
                             approach=approach, depart=depart)
                last = joined
        return bar + int(round(total / self.beats))

    def pad(self, insts, bar, bars, dyn=0.45, lo='C3', hi='C5', art='sus', tie=True, top=None, start=None, widest=9, pulse=None, bite=False, shape=0.04):
        """The harmony of these bars in held chords, one instrument to a part, named from the lowest up.

        Parts keep still where they can. `pulse`: repeat the chord every so many beats instead of holding it.
        """
        insts = insts.split()
        span = self.span(bar, bars)
        rows = lead([c for _, _, c in span], len(insts), sampler.midi(lo), sampler.midi(hi), start, widest, top)
        dyns = [dyn] if np.isscalar(dyn) else list(dyn)
        grid = np.linspace(0, bars * self.beats, len(dyns))
        level = lambda beat: float(np.interp(beat - bar * self.beats, grid, dyns))
        for k, inst in enumerate(insts):
            notes = []
            for (at, d, _), v in zip(span, rows):
                if pulse:
                    n = int(round(d / pulse))
                    notes += [[at + i * pulse, pulse, v[k]] for i in range(n)]
                elif tie and notes and notes[-1][2] == v[k] and notes[-1][1] + d <= self.beats * 2 + 1e-6:
                    notes[-1][1] += d
                else:
                    notes.append([at, d, v[k]])
            for i, (at, d, p) in enumerate(notes):
                a, m, b = level(at), level(at + d / 2), level(at + d)
                joined = i > 0 and art in ('sus', 'trem', 'hum') and not pulse
                self.add(inst, beat=at, d=d, pitch=p, curve=[a - shape, m + shape, m + shape * 0.5, b - shape], art=art, legato=joined, into=i + 1 < len(notes) and not pulse, bite=bite)
        return rows

    def bass(self, inst, bar, bars, dyn=0.5, lo='D1', art='sus', pulse=None, bite=False, tie=True):
        """The chords' bass notes, each in the octave from `lo` up."""
        low = sampler.midi(lo)
        dyns = [dyn] if np.isscalar(dyn) else list(dyn)
        grid = np.linspace(0, bars * self.beats, len(dyns))
        level = lambda beat: float(np.interp(beat - bar * self.beats, grid, dyns))
        for one in inst.split():
            notes = []
            for at, d, c in self.span(bar, bars):
                p = low + (c.bass - low) % 12
                if pulse:
                    notes += [[at + i * pulse, pulse, p] for i in range(int(round(d / pulse)))]
                elif tie and notes and notes[-1][2] == p and notes[-1][1] + d <= self.beats * 2 + 1e-6:
                    notes[-1][1] += d
                else:
                    notes.append([at, d, p])
            for i, (at, d, p) in enumerate(notes):
                a, m, b = level(at), level(at + d / 2), level(at + d)
                self.add(one, beat=at, d=d, pitch=p, curve=[a - 0.03, m + 0.04, m, b - 0.04], art=art, legato=i > 0 and not pulse, into=i + 1 < len(notes) and not pulse, bite=bite)

    def figure(self, inst, bar, bars, text, step=0.5, dyn=0.5, lo='D3', art='short', accent=0.13, gate=0.9):
        """A pattern over the harmony, one bar (or more) long, repeated.

        Its tokens are steps of `step` beats: `0 1 2 3..` the chord's notes from its root upward from `lo`
        (`-1` the one below), `b` the bass, `.` a rest, `=` hold on; `>` after one accents it, and `+2` after
        one moves it by so many semitones within the key's neighbour notes.
        """
        tokens = [t for t in text.split() if t != '|']
        assert abs(len(tokens) * step % self.beats) < 1e-6, f'{len(tokens)} steps in {text}'
        low = sampler.midi(lo)
        dyns = [dyn] if np.isscalar(dyn) else list(dyn)
        grid = np.linspace(0, bars * self.beats, len(dyns))
        total = int(round(bars * self.beats / step))
        for one in inst.split():
            notes = []
            for i in range(total):
                token = tokens[i % len(tokens)]
                beat = bar * self.beats + i * step
                if token == '=' and notes:
                    notes[-1]['d'] += step
                    continue
                if token in '.=':
                    continue
                hard = token.endswith('>')
                token = token.rstrip('>')
                body, plus, more = token.partition('+')
                chord = self.chord_at(beat)
                root = low + (chord.root - low) % 12
                if body == 'b':
                    p = low + (chord.bass - low) % 12
                else:
                    tones = sorted((t - chord.root) % 12 for t in chord.tones)
                    k = int(body)
                    p = root + tones[k % len(tones)] + 12 * (k // len(tones))
                if plus:
                    p += int(more)
                a = float(np.interp(i * step, grid, dyns)) + (accent if hard else 0)
                notes.append(dict(beat=beat, d=step, pitch=p, curve=[a, a - 0.02], art=art, legato=False, into=False, bite=False))
            for n in notes:
                n['d'] *= gate
                self.add(one, **n)

    def roll(self, pitch, bar, beats, dyn, at=0.0):
        """A timpani roll."""
        self.add('timpani', beat=bar * self.beats + at, d=beats, pitch=sampler.midi(pitch) + self.step, curve=list(dyn), art='roll', legato=False, into=False, bite=False)

    def hit(self, inst, bar, text, dyn=0.8):
        """Struck notes left to ring (timpani, bells, harp): like `line`."""
        row, _ = parse_line(text, self.beats)
        for at, d, pitches, marks in row:
            for p in pitches:
                a = dyn + (0.1 if '>' in marks else 0)
                self.add(inst, beat=bar * self.beats + at, d=d, pitch=p + self.step, curve=[a], art='ring' if "'" not in marks else 'damp', legato=False, into=False, bite=False)

    def beat(self, name, bar, bars, text, step=0.25, dyn=1.0, rate=1.0):
        """Drums: a character a step, `.` for nothing, `1` to `9` for how hard. `dyn` scales them, and may change along the way."""
        text = text.replace(' ', '').replace('|', '')
        assert abs(len(text) * step % self.beats) < 1e-6, f'{len(text)} steps in {text}'
        dyns = [dyn] if np.isscalar(dyn) else list(dyn)
        total = int(round(bars * self.beats / step))
        grid = np.linspace(0, total, len(dyns))
        for i in range(total):
            c = text[i % len(text)]
            if c != '.':
                a = (int(c) / 9) * float(np.interp(i, grid, dyns))
                self.add('@' + name, beat=bar * self.beats + i * step, d=step, curve=[a], rate=rate)
                if name == 'bassdrum':  # The stroke, and the air it moves.
                    self.add('@deepdrum', beat=bar * self.beats + i * step, d=step, curve=[a * 0.92], rate=rate)

    def swell(self, name, bar, at=0.0, dyn=0.7, seconds=None):
        """A cymbal or drum that grows, so that it is loudest at this beat."""
        self.add('@' + name, beat=bar * self.beats + at, d=0, curve=[dyn], rate=1.0, swell=True, seconds=seconds)

    def keep(self, *spans):
        """Play only these bars, in this order: `(8, 16)` is bars 8 to 15. The piece is written longer than it is played.

        A note that began before a cut is dropped, and one that lasts past it ends there. What swells towards a
        bar goes with that bar.
        """
        beats = self.beats
        bars = sum(b - a for a, b in spans)
        notes, harmony, at = {}, [], 0
        for a, b in spans:
            start, end, shift = a * beats, b * beats, (at - a) * beats
            for inst, row in self.notes.items():
                for n in row:
                    if start - 1e-6 <= n['beat'] < end - 1e-6 and not (n.get('swell') and at == 0 and n['beat'] == start):
                        notes.setdefault(inst, []).append({**n, 'beat': n['beat'] + shift, 'd': min(n['d'], end - n['beat'])})
            for beat, d, c in self.harmony:
                lo, hi = max(beat, start), min(beat + d, end)
                if hi > lo + 1e-6:
                    harmony.append((lo + shift, hi - lo, c))
            at += b - a
        # What leads into the end leads into the start again.
        for inst, row in self.notes.items():
            for n in row:
                if n.get('swell') and n['beat'] == spans[-1][1] * beats:
                    notes.setdefault(inst, []).append({**n, 'beat': bars * beats})
        self.notes, self.harmony, self.bars = notes, harmony, bars

    # ---- Playing ----

    def string_lengths(self, inst):
        """An open string rings until the hand returns to its course.

        Use the six strings in low positions. A chord can put two high
        notes on adjacent strings, so simultaneous notes don't mute one another.
        """
        lengths, following = {}, {}
        for i, n in sorted(enumerate(self.notes[inst]), key=lambda item: -item[1]['beat']):
            course = np.searchsorted([45, 50, 55, 59, 64], n['pitch'], side='right')
            start = self.seconds(n['beat'])
            stop = following.get(course, start + 3.6)
            if stop > start:
                lengths[i] = min(3.6, stop - start)
            following[course] = start
        return lengths

    def sound(self, inst, i, n, ring=None):
        """One note, as (sound, samples of it before its beat)."""
        rng = np.random.default_rng(sampler.stable_seed(self.seed, self.name, inst, i))
        if inst[0] == '@':
            if n.get('swell'):
                return sampler.swell(inst[1:], n['curve'][0], n['seconds'])
            deep = inst == '@deepdrum'
            dyn = float(np.clip(n['curve'][0] + sampler.spread(rng, 0.018), 0.03, 1))
            if inst[1:] in strike.SEATS:
                return strike.sound(inst[1:], dyn, rng, n['rate'], self.drumhead, self.boom)
            if inst == '@taiko':
                return resonance.skins(dyn, rng, n['rate'], self.drumhead, self.boom)
            return sampler.drum(inst[1:], dyn, rng,
                                rate=self.drumhead if deep else n['rate'], ring=self.boom if deep else None)
        name, players, release = ORCHESTRA[inst][0], ORCHESTRA[inst][1], ORCHESTRA[inst][8]
        seconds = self.seconds(n['beat'] + n['d']) - self.seconds(n['beat'])
        wave = sampler.spread(rng, 0.015)
        curve = [float(np.clip(c + wave, 0.02, 1)) for c in n['curve']]
        art, pitch = n['art'], n['pitch']
        if not self.loop and n['beat'] + n['d'] > self.bars * self.beats - 0.01:
            release = 1.5  # The last chord is let go slowly.
        if inst == 'sub':
            return resonance.pedal(pitch, seconds, curve, release, rng)
        if inst == 'choir':
            return choir.sing(pitch, seconds, curve, rng, art, n['legato'], n['into'], n.get('approach', 0), release)
        if art == 'sus' and not n['bite']:
            if inst in bow.DESKS:
                return bow.sing(inst, pitch, seconds, curve, rng, n['legato'], n['into'],
                                n.get('approach', 0), n.get('depart', 0), release)
            if inst in ('horn', 'horns'):
                return horns.play(pitch, seconds if n['into'] else max(.12, seconds - .098), curve, rng, players,
                                  n['legato'], .17 if n['into'] else max(release, .41), seconds < .45, n.get('approach', 0))
        if art == 'roll':
            return sampler.held('timpani.roll', pitch, seconds, curve, rng, release=0.5, detune=0, loose=0.002)
        if inst == 'timpani':
            return sampler.struck('timpani.sus', pitch, curve[0], rng, players=1, detune=3, loose=0.003, seconds=seconds if art == 'damp' else None, damp=0.18)
        if art in ('ring', 'damp'):
            pluck = inst in ('nylon', 'guitar')
            if art == 'damp':
                ring = min(seconds, ring) if ring is not None else seconds
            if pluck:
                return lute.pluck(name, pitch, curve[0], rng, ring)
            return sampler.struck(name + '.sus', pitch, curve[0], rng, players=1, detune=0,
                                  loose=0.004, seconds=ring, damp=0.2)
        if art in ('short', 'pizz'):
            key = name + ('.pizz' if art == 'pizz' else '.spic' if name + '.spic' in sampler.ARTS else '.stac')
            return sampler.struck(key, pitch, curve[0], rng, players=players, seconds=max(seconds, 0.16) if art == 'short' else None, damp=0.09)
        key = name + ('.' + art if art != 'sus' else '.vib' if name == 'trumpet' and players == 1 else '.sus')
        # (Notes meet: a joined one is held a little into the next.)
        if n['into']:
            seconds += 0.05
            release = min(release, 0.2)
        else:
            seconds = max(0.08, seconds - min(0.12, seconds * 0.12))
        y, pre = sampler.held(key, pitch, seconds, curve, rng, players=players, legato=n['legato'], release=release, quick=seconds < 0.42,
                              loose=0.011 if players > 1 else 0.005, approach=n.get('approach', 0))
        bite = name + ('.spic' if name + '.spic' in sampler.ARTS else '.stac')
        if n['bite'] and bite in sampler.ARTS:
            z, at = sampler.struck(bite, pitch, float(np.clip(curve[0] + 0.02, 0, 1)), rng, players=players, seconds=min(seconds, 0.5), damp=0.1)
            first = pre - at
            end = min(y.shape[1], first + z.shape[1])
            y[:, first:end] += 0.7 * z[:, :end - first]
        return y, pre

    def length(self):
        return int(round(self.seconds(self.bars * self.beats) * SR))

    def play(self, threads=2, only=None, log=None):
        """Every instrument by itself, seated. Returns the three distances' sound, on a timeline that starts PAD early."""
        body = self.length()
        size = PAD + body + int(24 * SR)
        rows = {d: np.zeros((2, size), np.float32) for d in mix.DEPTHS}

        def one(inst):
            y = np.zeros((2, size), np.float32)
            lengths = self.string_lengths(inst) if inst in ('nylon', 'guitar') else {}
            for i, n in enumerate(self.notes[inst]):
                x, pre = self.sound(inst, i, n, lengths.get(i, 3.6 if lengths else None))
                at = PAD + int(round(self.seconds(n['beat']) * SR)) - pre
                if at < 0:
                    x, at = x[:, -at:].copy(), 0
                    x[:, :200] *= np.linspace(0, 1, 200, dtype=np.float32)
                end = min(size, at + x.shape[1])
                y[:, at:end] += x[:, :end - at]
            if inst[0] == '@':
                pan, width, depth, level = KIT[inst[1:]]
            else:
                _, _, pan, width, depth, level = ORCHESTRA[inst][:6]
            y = mix.place(y, pan, width) * mix.db(level + self.trim.get(inst, 0))
            if inst == 'solo':
                y = mix.bell(y, 2100, -2, 1.2)
            return inst, depth, y

        names = [n for n in self.notes if only is None or n in only]
        with ThreadPoolExecutor(threads) as pool:
            # Bound the number of full-length stems in memory. Always sum
            # in score order so the master is independent of worker timing.
            queue = [pool.submit(one, name) for name in names[:threads]]
            for i in range(len(names)):
                inst, depth, y = queue.pop(0).result()
                if i + threads < len(names):
                    queue.append(pool.submit(one, names[i + threads]))
                rows[depth] += y
                if log is not None:
                    log(inst, y)
        return rows, body

    def render(self, threads=2, only=None, log=None, finish=True):
        """The finished sound, and for a loop the samples it runs from and to."""
        rows, body = self.play(threads, only, log)
        ir = mix.hall(self.hall, seed=11)
        dry, wet = 0, 0
        for d, (direct, send) in mix.DEPTHS.items():
            dry = dry + rows[d] * mix.db(direct)
            wet = wet + rows.pop(d) * mix.db(send + self.wet)
        y = mix.reverb(wet, ir)
        y[:, :dry.shape[1]] += dry
        del dry, wet
        if not self.loop:
            y = y[:, PAD:PAD + body + int(self.tail * SR)]
            y[:, :int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR))
            k = int(2.5 * SR)
            y[:, -k:] *= np.linspace(1, 0, k) ** 2
            notes = {}
            if finish:
                y, notes = mix.master(y, self.level)
            return y, None, notes
        # A loop: the end's tail rings on over the start. The file opens clean, so over its first bars (`over`)
        # that tail is brought in from nothing; they are heard again at the end, with it, and the loop joins there.
        ring = np.zeros((2, body + PAD), np.float32)
        for k in range(1, int(np.ceil((y.shape[1] - PAD) / body)) + 1):
            part = y[:, k * body:k * body + ring.shape[1]]
            ring[:, :part.shape[1]] += part
        early = y[:, :PAD].copy()  # What sounds just before the first beat belongs to the bar before, too.
        first = y[:, PAD:PAD + body]
        ring = ring[:, PAD:]
        ring[:, -PAD:] += early
        join = int(round(self.seconds(self.over * self.beats) * SR))
        grow = np.ones(body, np.float32)
        grow[:join] = np.linspace(0, 1, join) ** 1.5
        extra = int(0.25 * SR)
        steady = first + ring
        out = np.concatenate([first + ring * grow, steady[:, :join + extra]], 1)
        out[:, :int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
        out[:, -int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
        notes = {}
        if finish:
            out, notes = mix.master(out, self.level)
        return out, (join, join + body), notes


BITES = {'horns', 'trumpets', 'trombones', 'tuba', 'violins', 'violins2', 'violas', 'cellos', 'basses'}
