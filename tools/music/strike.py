"""The large skin, the backs of the sticks, and the rattles.

The front of each stroke is very short. The resonance belongs to two
separate drum heads, and is allowed to move for nearly a bar. Grace
strokes lead *into* a downbeat, never delaying it. Everything here is
played before the orchestra's common room and master.
"""
import numpy as np
from scipy.signal import butter, sosfilt

import mix
import resonance
import sampler
from sampler import SR

# score.KIT seats, widths, depth buses and trims in dB.
SEATS = {
    'war': (0., .92, 'mid', 3.3),
    'flam': (0., .92, 'mid', 3.3),
    'wood': (.12, .82, 'mid', .7),
    'rattle': (-.17, .9, 'near', -9.),
}

# Individual unpitched attacks, mostly the same ones used for the old
# small drum. No sustained notes or time between strokes are sampled.
LIGHT = (37.72, 38.83, 41.03)
HARD = (39.94, 56.464, 57.544, 74.06, 75.15, 96.07, 97.17, 141.21)


def _add(bed, y, at, level, pan=0):
    end = min(y.shape[1], bed.shape[1] - at)
    bed[0, at:at + end] += y[0, :end] * (level * (1 - pan))
    bed[1, at:at + end] += y[-1, :end] * (level * (1 + pan))


def _snap(rng, dyn, rate):
    pool = HARD if dyn > .62 else LIGHT
    x = resonance.stick(pool[rng.integers(len(pool))])
    speed = rate * rng.uniform(.94, 1.04)
    part = sampler.resample(x, 0., speed, int(x.shape[1] / speed) - sampler.TAPS)
    part = mix.bell(mix.shelf(part, 2700, -3., 'high'), 6150, -3.8, .74)
    return part, round(.04 * SR / speed)


def _shell(x, dyn, tuning, boom, rng):
    # The skin stretches sharply on impact. As it settles, two ranks
    # of upper modes and a second, deeper head keep ringing underneath.
    f = tuning * 42.3
    if f < 36:
        f *= 1.5
    if f > 55:
        f *= .75
    t = np.arange(x.shape[1], dtype=np.float32) / SR
    decay = min(.68, .25 + .16 * boom) * (.55 + .45 * dyn)
    phase = 2 * np.pi * f * (t - .022 * np.exp(-t / .042))
    air = np.minimum(1, t / .031) * np.exp(-t / decay)
    body = np.minimum(1, t / .008) * np.exp(-t / .108)
    # Keep the long tail in the middle. The ribs speak off to either side.
    drift = rng.uniform(.97, 1.03)
    first = 2.29 * air * np.sin(phase)
    first += (.79 * air + .92 * body) * np.sin(phase * 2.004 + 1.2)
    first += .47 * body * np.sin(phase * 3.52 * drift)
    ribs = .51 * body + .15 * air
    x[0] += first + ribs * np.sin(phase * 2.69)
    x[1] += first + ribs * np.sin(phase * 2.59)


def _rattle(dyn, rng, rate):
    # A handful of seeds hitting a shell. Two asymmetric bursts on the
    # turn of the wrist, each followed by a trail of loose grains.
    pre = round(.076 * SR)
    sec = rng.uniform(.162, .235) / rate
    n = pre + round(SR * sec)
    t = (np.arange(n) - pre - SR * sampler.spread(rng, .007)) / SR / sec
    x = rng.normal(size=(3, n)).astype(np.float32)
    top = min(9900, rate * rng.uniform(6500, 8300))
    y = sosfilt(butter(3, top, btype='highpass', fs=SR, output='sos'), x[:2] + x[2])
    env = np.interp(t, [-.30, -.13, 0, .09, .17, .29, .57, 1], [0, .18, 1, .53, .65, .35, .12, 0])
    grit = np.interp(t, np.linspace(t[0], 1, 94), rng.uniform(.42, 1.36, 94))
    y *= env * grit
    y[:, :200] *= np.linspace(0, 1, 200)
    y[:, -200:] *= np.linspace(1, 0, 200)
    y *= .257 * sampler.decibels(dyn) / sampler.loudness(y[:, pre:pre + 3000])
    return y.astype(np.float32), pre


def sound(name, dyn, rng, rate, tuning, boom):
    """Return samples and pre-roll, like sampler.drum()."""
    if name == 'rattle':
        return _rattle(dyn, rng, rate)
    wood = name == 'wood'
    pre = round(.30 * SR)
    duration = (.67 if wood else 2.86)
    y = np.zeros((2, pre + round(SR * duration)), dtype=np.float32)
    early = pre + round(SR * sampler.spread(rng, .004))
    def stroke(key, offset, speed, level, pan):
        part, lead = sampler.drum(key, dyn, rng, span=0, rate=rate * speed, ring=.32)
        _add(y, part, early + round(offset * SR) - lead, level, pan)
    if wood:
        stroke('framedrum', .003, 1.06, .46, -.24)
        stroke('taikohi', .014, 1.02, .33, .35)
        stroke('tomlow', .009, .84, .26, -.22)
    else:
        stroke('taiko', .002, .94, .67, .03)
        stroke('taikohi', .013, .99, .22, .49)
        stroke('taiko', .019, .68, .35, -.34)
        _shell(y[:, early:], dyn, tuning, boom, rng)
    part, lead = _snap(rng, dyn, rate ** .4)
    _add(y, part, early - lead, .225 + .272 * dyn ** 2, rng.uniform(-.08, .08))
    if name == 'flam':
        # Draw a stick over the skin. Lift the head's resonance out of
        # the room and let the scrape open into the drum itself.
        tail, before = sampler.drum('taiko', dyn, rng, span=0, rate=.86 * rate)
        length = min(round(rng.uniform(.19, .24) * SR), tail.shape[1] - before)
        scrape = tail[:, before:before + length][:, ::-1].copy()
        scrape *= np.linspace(0, 1, length, dtype=np.float32) ** .6
        scrape[:, -500:] *= np.linspace(1, 0, 500)
        _add(y, scrape, early - length, .28, -.12)
        # Two players stagger the approach. The final stick is late on
        # purpose, catching the first drum just as its skin rebounds.
        for offset, level, pan in ((-.166, .055, .48), (-.092, .11, -.28), (-.044, .15, .37), (.021, .17, -.46)):
            offset += sampler.spread(rng, .005)
            stroke('tomlow', offset, 1.21, level, pan)
            part, lead = _snap(rng, .81, rate * 1.12)
            _add(y, part, early + round(offset * SR) - lead, .34 * level, pan)
    y[:, -2200:] *= np.linspace(1, 0, 2200)
    y *= sampler.decibels(dyn)
    return y, pre
