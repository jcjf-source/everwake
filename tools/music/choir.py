"""The choir: synthesised, as the sample libraries have none.

Each held pitch is sung by eight voices. A voice is a sum of harmonics weighted by the
formants of a vowel (the published tables for bass, tenor, alto and soprano), with its own
vibrato, drift and tuning, and a little breath. The result is handed to the sampler as if it
were a sample, in two loudness layers: a closed vowel and an open one.
"""
import zlib

import numpy as np
from numba import njit

SR = 44100
SECONDS = 9.0

# Formants: frequencies, levels (dB), bandwidths.
VOWELS = {
    'bass': {'u': ([350, 600, 2400, 2675, 2950], [0, -20, -32, -28, -36], [40, 80, 100, 120, 120]),
             'o': ([400, 750, 2400, 2600, 2900], [0, -11, -21, -20, -40], [40, 80, 100, 120, 120]),
             'a': ([600, 1040, 2250, 2450, 2750], [0, -7, -9, -9, -20], [60, 70, 110, 120, 130])},
    'tenor': {'u': ([350, 600, 2700, 2900, 3300], [0, -20, -17, -14, -26], [40, 60, 100, 120, 120]),
              'o': ([400, 800, 2600, 2800, 3000], [0, -10, -12, -12, -26], [40, 80, 100, 120, 120]),
              'a': ([650, 1080, 2650, 2900, 3250], [0, -6, -7, -8, -22], [80, 90, 120, 130, 140])},
    'alto': {'u': ([325, 700, 2700, 3500, 4950], [0, -12, -30, -40, -64], [50, 60, 170, 180, 200]),
             'o': ([450, 800, 2830, 3500, 4950], [0, -9, -16, -28, -55], [70, 80, 100, 130, 135]),
             'a': ([800, 1150, 2800, 3500, 4950], [0, -4, -20, -36, -60], [80, 90, 120, 130, 140])},
    'soprano': {'u': ([325, 700, 2700, 3800, 4950], [0, -16, -35, -40, -60], [50, 60, 170, 180, 200]),
                'o': ([450, 800, 2830, 3800, 4950], [0, -11, -22, -22, -50], [70, 80, 100, 130, 135]),
                'a': ([800, 1150, 2900, 3900, 4950], [0, -6, -32, -20, -50], [80, 90, 120, 130, 140])},
}
# The sampler's articulations: the vowels of the soft and the loud layer.
SETS = {'choir.sus': 'oa', 'choir.hum': 'uo'}


def table(key):
    return {p: [[(v, p)] for v in SETS[key]] for p in range(36, 85)}


@njit(nogil=True, cache=True, fastmath=True)
def _sing(f0, harmonics, freqs, amps, widths, tilt):
    """One voice. `f0`: its pitch every 64 samples; the formants stand still while the pitch moves through them."""
    n = (f0.size - 1) * 64
    out = np.zeros(n, np.float32)
    for k in range(1, harmonics + 1):
        phase = (k * k * 0.37) % 1.0
        last = 0.0
        for c in range(f0.size - 1):
            f = f0[c] * k
            g = 0.0
            for i in range(freqs.size):
                d = (f - freqs[i]) / (widths[i] * 1.25)
                g += amps[i] / (1.0 + d * d)
            g = (g + 0.004) * k ** -tilt if f < 9000 else 0.0
            step0 = f0[c] * k / SR
            step1 = f0[c + 1] * k / SR
            for j in range(64):
                r = j / 64
                phase += step0 + (step1 - step0) * r
                out[c * 64 + j] += np.sin(2 * np.pi * phase) * (last + (g - last) * r)
            phase -= np.floor(phase)
            last = g
    return out


def voices(key, vowel, pitch, count=8):
    rng = np.random.default_rng(zlib.crc32(f'{key}{vowel}{pitch}'.encode()))
    kind = 'bass' if pitch < 50 else 'tenor' if pitch < 60 else 'alto' if pitch < 69 else 'soprano'
    freqs, levels, widths = VOWELS[kind][vowel]
    base = 440 * 2 ** ((pitch - 69) / 12)
    ctrl = int(SECONDS * SR / 64) + 1
    t = np.arange(ctrl) * 64 / SR
    out = np.zeros((2, (ctrl - 1) * 64), np.float32)
    for v in range(count):
        size = rng.normal(1.0, 0.035)  # Each singer's own throat.
        depth = rng.uniform(14, 34) * np.clip((t - rng.uniform(0.1, 0.5)) / 0.8, 0.25, 1)
        rate = rng.uniform(4.7, 6.1)
        wobble = np.cumsum(rng.normal(0, 1, ctrl))
        wobble = (wobble - np.linspace(0, wobble[-1], ctrl)) / (np.abs(wobble).max() + 1e-9)
        scoop = -rng.uniform(10, 45) * np.exp(-t / 0.07)
        vibrato = depth * np.sin(2 * np.pi * (rate * t + 0.15 * np.sin(2 * np.pi * 0.31 * t + v)) + rng.uniform(0, 6.28))
        cents = rng.normal(0, 7) + rng.uniform(4, 9) * wobble + scoop + vibrato
        # (The fundamental of a high voice lies above the first formant: singers raise the formant to it.)
        f = np.array([max(freqs[0] * size, base * 1.02)] + [x * size for x in freqs[1:]])
        y = _sing(base * 2 ** (cents / 1200), int(min(60, 7500 / base)), f, 10 ** (np.array(levels) / 20), np.array(widths, float) * 1.3, 0.55)
        # Breath: noise through the vowel, very quiet.
        noise = np.fft.rfft(rng.normal(0, 1, y.size))
        fr = np.fft.rfftfreq(y.size, 1 / SR)
        breath = np.fft.irfft(noise * (1 / (1 + ((fr - freqs[1] * 1.6) / 900) ** 2) + 0.35 / (1 + ((fr - 3400) / 1500) ** 2)), y.size)
        y = y / (np.sqrt((y ** 2).mean()) + 1e-9) + 0.045 * breath / (breath.std() + 1e-9)
        y = y * (1 + 0.12 * np.interp(np.arange(y.size), np.arange(ctrl) * 64, wobble))
        late = int(rng.uniform(0, 0.05) * SR)
        rise = int(rng.uniform(0.09, 0.2) * SR)
        y = np.concatenate([np.zeros(late), y])[:y.size]
        y[late:late + rise] *= np.sin(np.linspace(0, np.pi / 2, rise)) ** 2
        pan = ((v + 0.5) / count * 1.5 - 0.75 + 1) * np.pi / 4
        out[0] += (y * np.cos(pan)).astype(np.float32)
        out[1] += (y * np.sin(pan)).astype(np.float32)
    return out
