"""Bowed lines. A change of note can happen beneath a single sounding bow."""
from functools import lru_cache

import numpy as np
from scipy import fft
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, sosfilt

import sampler as sm
from sampler import SR, CTRL

# Principal, answering desks, relative level, position within section.
DESKS = {
    'solo': (('solo', .83, 0), ('cellos', .53, -.24)),
    'violin': (('violin', .93, 0), ('violins', .31, .31)),
    'violins': (('violins', .80, -.31), ('violins', .5, .48), ('violin', .34, .11)),
    'violins2': (('violins', .74, .21), ('violas', .58, -.37), ('violins', .32, .28)),
    'violas': (('violas', .89, .29), ('violas', .44, -.48)),
    'cello': (('cellos', .74, .11), ('solo', .61, -.14)),
    'cellos': (('cellos', .86, .29), ('cellos', .45, -.48)),
}


@lru_cache(maxsize=48)
def _bow(key, ref):
    """Even out the resonances between recorded strings while retaining each player's colour."""
    s = sm.sample(key, ref, 'sus')
    f0 = 440 * 2 ** ((s.root - 69) / 12)
    f = fft.next_fast_len(s.x.shape[1] + 1024)
    harmonics = fft.rfftfreq(f, 1 / SR) / f0
    x = fft.rfft(s.x, f)
    # Relative strengths of the first twelve partials in a singing, middle-register
    # line. The low strings favour the octave and twelfth. Keep the sound of rosin
    # above them so the bow is audible even at the edge of the room.
    energy = np.bincount(np.rint(harmonics).astype(int), weights=(np.abs(x)**2).mean(0))
    k = np.arange(1, min(13, len(energy)))
    actual = 10 * np.log10(energy[k] / energy[1:7].max() + 1e-9)
    high = [0, -9, -14, -18, -20, -23, -27, -31, -33, -37, -39, -43]
    low = [-3, 0, -9, -13, -14, -16, -22, -23, -25, -28, -31, -33]
    depth = np.clip((62 - s.root) / 18, 0, 1)
    aim = np.array(low) * depth + np.array(high) * (1 - depth)
    gain = np.clip((aim[:len(k)] - actual) * .89, -20, 16)
    gain = np.interp(harmonics, [0, *k, k[-1]+2], [-8, *gain, -11.0])
    # Above middle C the violin desks can sing out. Give the solo player
    # a more rounded upper register and a little extra bow when playing low.
    colour = .34 if key == 'solo.sus' else np.clip((s.root - 48) / 20, .31, 1.14)
    gain += np.interp(harmonics * f0, [820, 1450, 2800, 5100, 8700], [0., 5.3, 8.1, 7., 4.8]) * colour
    gain -= np.interp(harmonics * f0, [1300, 2300, 4100, 8600], [0, 2.2, 3.8, 3.8])
    x *= 10 ** (gain / 20)
    y = fft.irfft(x, f)[:, :s.x.shape[1]].copy()
    # Smooth only the broad recorded swells so the written crescendi govern
    # the performance. Leave a natural variation from bow to bow.
    level = np.sqrt(uniform_filter1d((y**2).mean(0), int(SR * .28)) + 1e-7)
    a, b = s.steady
    y *= np.clip((np.median(level[a:b]) / level)**.72, .42, 1.95)
    y /= sm.loudness(y[:, a:min(b, a + 3*SR)])
    return sm.Sample(y, s.root, s.lead, s.steady)


def _rise(x):
    return .5 - .5 * np.cos(np.pi * np.clip(x, 0, 1))


def sing(inst, pitch, seconds, curve, rng, legato=False, into=False,
         approach=0, depart=0, release=.28):
    """Perform one note. Intervals are neighbouring pitches minus this one, in semitones."""
    seconds = max(.04, seconds)
    curve = np.clip(curve, .02, 1)
    pre = int(.24 * SR)
    size = pre + int((seconds + (.21 if into else release * 2.5)) * SR)
    out = np.zeros((2, size), np.float32)
    ticks = np.arange(size // CTRL + 2) * CTRL
    grid = (ticks - pre) / SR
    samples = np.arange(size)
    dyn = np.interp(grid, np.linspace(0, seconds, len(curve)), curve)
    solo = inst in ('solo', 'violin', 'cello')
    for i, (name, weight, pan) in enumerate(DESKS[inst]):
        key = name + '.sus'
        table = sm.articulation(key)
        root = sm.nearest(table, pitch, int(i > 0 and name == DESKS[inst][0][0]))
        if key == 'solo.sus':
            # Both Es in the low register drift flat. Around middle C a
            # pronounced wolf note swamps the fundamental. Change position
            # by a semitone for these pitches.
            root = {40: 39, 52: 51, 59: 58, 60: 61}.get(root, root)
        layers = table[root]
        v = int(np.mean(curve) + sm.spread(rng, .09) > (.6 if not i else .51))
        refs = layers[min(v, len(layers)-1)]
        tone = _bow(key, refs[rng.integers(len(refs))])
        rate = 2 ** ((pitch - tone.root) / 12)
        # A bow change takes a little time. On a slur the next finger
        # arrives as the outgoing finger begins to move.
        shift = sm.spread(rng, .011 if not i else .021) + i * .006
        time = grid - shift
        cross = min(.142, seconds * .32) * (1 if solo else 1.13)
        if legato:
            attack = _rise((time + cross) / (1.55 * cross))
        else:
            attack = _rise((time + .085) / min(.37, .10 + seconds * .15))
        if into:
            end = 1 - _rise((time - seconds + cross) / (1.55 * cross))
        else:
            end = np.exp(-np.maximum(0, time - seconds + min(.09, seconds * .1)) * 2.8 / release)
            end *= _rise((grid[-1] - grid) / .04)
        # The left hand opens the vibrato as pressure grows, after the
        # pitch has settled. The samples already carry some natural vibrato.
        width = (4 + 8 * dyn) if solo and not i else (2 + 4 * dyn)
        rise = _rise((time - min(seconds * .17, .89)) / min(.96, seconds * .4))
        cents = sm.spread(rng, 2.6 if not i else 6.2)
        cents += rng.uniform(2, 5) * np.sin(2 * np.pi * (rng.uniform(.45, .98)*time + rng.random()))
        vibrato = rng.uniform(4.6, 5.7) * time + .126*np.sin(4.25*time) + rng.random()
        cents += width * rise * np.sin(2*np.pi*vibrato)
        slur = rng.uniform(.88, 1.18) * (.6 if solo else .44)
        if legato:
            bend = np.clip(approach, -3, 3) * 45
            cents += slur * bend * _rise((cross*.75 - time)/(cross*1.54))
        else:
            cents -= rng.uniform(7, 18) * _rise(1 - time/.22)
        if into:
            cents += slur * np.clip(depart, -3, 3) * 25 * _rise((time - seconds + 1.13*cross)/(cross*1.45))
        bend = 2 ** (cents/1200) - 1
        # Read a different stroke on repeats. Using the steady stroke during
        # a slur prevents a second attack (or a gap) at the join.
        skip = max(0, SR * (tone.lead - .15 * rate))
        if legato:
            start = max(tone.steady[0] * .71, SR * (tone.lead + rng.uniform(.14, .34)))
            skip = min(tone.steady[1] * .47, start)
        need = int(skip + size * rate * 1.03)
        stroke = sm.resample(sm.extend(tone, need), skip, rate, size, bend)
        gain = np.sqrt(attack * end) * sm.decibels(dyn)
        if not legato:
            gain *= _rise((time + .085) / .073)
        g = np.interp(samples, ticks, gain).astype(np.float32)
        seat = np.sqrt(np.array([[1-pan], [1+pan]], np.float32))
        out += stroke * g * weight * seat

    # Let the upper partials speak at the top of the crescendo.
    low = sosfilt(butter(1, 1410, 'low', fs=SR, output='sos'), out, axis=1).astype(np.float32)
    strength = np.clip(.20 + 1.55 * dyn ** 1.5, .32, 1.36)
    if legato:
        change = min(.24, seconds * .34)
        strength *= .54 + .46 * _rise((grid + .076) / change)
    press = np.interp(samples, ticks, strength).astype(np.float32)
    return low + (out - low) * press, pre
