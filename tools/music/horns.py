"""The horn desk. A solo call or a quartet with lip slurs and rear-facing bells."""
import numpy as np
from scipy.signal import butter, sosfilt

import sampler
from sampler import CTRL, SR

# Level, seat, delay in seconds, tuning in cents, and how much softer to thumb the horn.
DESK = ((1., -.10, .000, 0., .00), (.81, .56, .012, -5., .08),
        (.56, -.68, .018, 5.5, .02), (.44, .82, .027, -2.5, .21))
BRIGHT = butter(1, 940, 'high', fs=SR, output='sos')
FLOOR = butter(1, 152, 'low', fs=SR, output='sos')
WALL = butter(1, 4200, 'low', fs=SR, output='sos')


def _seats(table, pitch):
    roots = sorted(table, key=lambda p: abs(p - pitch))
    # Across the unusually wide C4 to D5 gap in the recording sessions,
    # keep both colours in the section as the melody crosses the break.
    if 63 <= pitch <= 74:
        other = 74 if roots[0] == 60 else 60
        return [roots[0], other, 57 if pitch <= 65 else 60, roots[0]]
    near = [p for p in roots if abs(p - pitch) <= 6.5] or roots[:1]
    return (near * len(DESK))[:len(DESK)]


def _breath(t, seconds, k, rng, late, legato, quick, approach):
    """Slow drift, vibrato which opens into a held note, and a slide from the last pitch."""
    swell = np.clip(t / max(.1, min(1.3, seconds * .6)), 0, 1)
    drift = sum(rng.uniform(.9, 2.9) * np.sin(2 * np.pi * (t * f + rng.random())) for f in (.33, .68, 1.5))
    vibrato = rng.uniform(4.2, 5.1) * t + .07 * np.sin(t * 4)
    drift += np.clip(t / .5, 0, 1) * (2.8 + 5.5 * swell + k * .8) * np.sin(2 * np.pi * vibrato)
    drift -= np.clip(t - seconds, 0, .2) * rng.uniform(37, 76)
    if legato:
        bend = np.sign(approach) * np.interp(abs(approach), [0, 1, 3, 7], [0, 47, 83, 108])
        drift += bend * np.clip((.096 + late - t) / .18, 0, 1) ** 1.55
    elif not quick:
        drift -= rng.uniform(7, 18) * np.clip((.11 + late - t) / .16, 0, 1) ** 1.8
    return .000578 * drift


def _tone(s, rate, skip, count, bend):
    length = int((skip + .01) * SR + count * rate * 1.08)
    return sampler.resample(sampler.extend(s, length), skip * SR, rate, count, bend)


def play(pitch, seconds, curve, rng, players=4, legato=False, release=.25, quick=False, approach=0):
    """A held note. The interface follows sampler.held, with approach in semitones."""
    table = sampler.articulation('horn.sus')
    pre, body = int(.17 * SR), int(seconds * SR)
    n = pre + body + int(2.8 * SR * release)
    at = np.arange(n // CTRL + 2) * CTRL
    t = (at - pre) / SR
    pressure = np.clip(np.interp(t / max(.01, seconds), np.linspace(0, 1, len(curve)), curve), .01, 1)
    pressure -= np.maximum(t - seconds, 0) / max(.1, release) * .15
    force = np.interp(max(curve), [0, .38, .60, .8, 1.], [.04, .27, .59, .88, 1.0])
    out = np.zeros((2, n), np.float32)
    norm = 0
    for k, root in enumerate(_seats(table, pitch)[:players]):
        share, seat, delay, offset, softness = DESK[k]
        levels = table[root]
        layer = round((force + sampler.spread(rng, .05) - softness) * (len(levels) - 1))
        s = sampler.sample('horn.sus', levels[np.clip(layer, 0, len(levels) - 1)][0], 'sus')
        if players == 1:
            seat = 0.
        gain = share * np.sqrt(np.array([[1 - seat], [1 + seat]], dtype=np.float32))
        norm += share ** 2
        late = delay + sampler.spread(rng, .006 if k else .003)
        note = pitch + (offset + sampler.spread(rng, 2.5)) / 100
        motion = _breath(t, seconds, k, rng, late, legato, quick, approach)
        rate = 2 ** ((note - s.root) / 12)
        if legato:  # Skip the tongued attack under a slur.
            skip = max(.42, s.lead + .21) + rng.uniform(.02, 1.6)
            fade = min(.137, .33 * seconds)
            first = pre + round((late - .57 * fade) * SR)
        else:
            skip, fade = 0., .011
            first = pre + round((late - min(.127, .8 * s.lead / rate)) * SR)
        count, bend = n - first, motion[first // CTRL:]
        x = _tone(s, rate, skip, count, bend)
        # Open the bell and bring out the overtones as air pressure increases.
        level = np.interp(np.arange(first, n), at, pressure).astype(np.float32)
        high = sosfilt(BRIGHT, x, axis=1).astype(np.float32)
        x += high * (np.clip(1.72 * level, .38, 1.69) - .84)
        driven = x * (.18 + level * .42)
        x += (np.tanh(driven) - driven) * .61
        square = x * x
        x += .087 * level * (square - sosfilt(FLOOR, square, axis=1))
        if pitch >= 65:  # Retain the ring of the A3 forte sample in high calls.
            extra = sampler.sample('horn.sus', table[57][-1][0], 'sus')
            speed = 2 ** ((note - extra.root) / 12)
            start = rng.uniform(.4, 1.65) if legato else .032
            x += _tone(extra, speed, start, count, bend) * np.maximum(0, level - .38) ** 2 * 1.07
        env = sampler.decibels(level)
        rise = int(fade * SR)
        env[:rise] *= np.sin(np.linspace(0, np.pi / 2, rise)) ** 2
        off = pre + body + round(late * SR) - first
        if off < count:
            env[off:] *= np.exp(-np.arange(count - off) / (SR * release * .41))
            tail = min(count, 1024)
            env[-tail:] *= np.linspace(1, 0, tail)
        out[:, first:] += gain * (x * env)
    # Reflections from behind the player reach each ear a few milliseconds apart.
    y = out / np.sqrt(norm)
    behind = sosfilt(WALL, y, axis=1).astype(np.float32)
    for tap, left, right in ((.023, .12, .28), (.033, .19, -.08), (.049, -.11, .14)):
        d = int(tap * SR)
        y[:, d:] += np.array([[left], [right]], np.float32) * behind[::-1, :-d]
    return y.astype(np.float32), pre
