"""Double courses. A thumb plays the bass string and the nail catches its neighbour."""
from functools import lru_cache

import numpy as np
import soundfile as sf
from scipy.signal import butter, istft, resample_poly, sosfilt, stft

import resonance
import sampler
from sampler import SR

# One stroke per pitch. The timestamp marks the brightest point of the pick noise.
NAILS = ((53, 234.505), (55, 233.98), (57, 233.49), (58, 233.025), (60, 232.64),
         (62, 231.925), (63, 242.60), (65, 238.995), (67, 227.13), (69, 240.185))


@lru_cache(maxsize=len(NAILS))
def nail(key):
    """Isolate the first fraction of a single pluck from the game's own title."""
    pitch, at = NAILS[key]
    with sf.SoundFile(resonance.TITLE) as src:
        sr = src.samplerate
        src.seek(round((at - .30) * sr))
        x = src.read(round(.70 * sr), dtype='float32').T
    # Estimate the orchestra in the preceding instant and subtract its spectrum.
    f, times, z = stft(x, sr, nperseg=2048, noverlap=1920)
    t = times - .30
    f = f[:, None]
    a = np.abs(z).mean(0)
    bed = np.median(a[:, (t < -.045) & (t > -.185)], axis=1, keepdims=True)
    isolated = np.maximum(0, 1 - (bed * 1.1 + 1e-6) / (a + 1e-6)) ** 1.8
    # Keep the brief pick noise, then only the ringing overtones of this string.
    f0 = 440 * 2 ** ((pitch - 69) / 12)
    partial = np.maximum(1, np.round(f / f0))
    comb = np.exp(-((f - f0 * partial) / (33 + .012 * f)) ** 2)
    ring = np.interp(t, [-.032, -.015, .01, .048, .12, .235], [0, .96, 1, .83, .45, 0])
    pick = np.interp(t, [-.029, -.017, .003, .015, .043, .10], [0, 1, 1, .71, .19, 0])
    mask = np.maximum(np.clip((f - 1300) / 1900, 0, 1) * pick,
                      comb * np.clip((f - .77 * f0) / (.18 * f0), 0, 1) * ring)
    y = istft(z * mask * isolated, sr, nperseg=2048, noverlap=1920)[1]
    y = resample_poly(y[:, round(.258 * sr):round(.55 * sr)], SR, sr, axis=1)
    y *= np.interp(np.arange(y.shape[1]) / SR, [0, .012, .25, .289], [0, 1, 1, 0])
    y /= sampler.loudness(y[:, :round(.12 * SR)])
    return sosfilt(butter(1, 6800, 'low', fs=SR, output='sos'), y, axis=1).astype(np.float32)


def pluck(name, pitch, dyn, rng, seconds):
    """The second string is a little out of unison. The low courses double at the octave."""
    y, pre = sampler.struck(name + '.sus', pitch, dyn, rng, detune=3, loose=.009, seconds=seconds, damp=.080)
    if pitch < 74:
        up = 12 if pitch < 52 else 0
        mate = 'guitar' if name == 'nylon' else 'nylon'
        z, offset = sampler.struck(mate + '.sus', pitch + up, dyn, rng, detune=9, loose=.004,
                                   seconds=min(seconds if seconds is not None else .66, .66), damp=.19)
        delay = pre - offset + int(rng.uniform(.012, .024) * SR)
        m = min(z.shape[1], y.shape[1] - delay)
        y[:, delay:delay + m] += z[::-1, :m] * (.32 if up else .54)
    # A warmer resonating body with the hand damping the strings.
    f0 = 440 * 2 ** ((pitch - 69) / 12)
    low = sosfilt(butter(2, max(390, 1.40 * f0), 'low', fs=SR, output='sos'), y, axis=1)
    direct = .21 if name == 'nylon' else .44
    y = (direct * y + (.96 - direct) * low).astype(np.float32)
    y *= np.exp(-np.arange(y.shape[1]) / SR * (1.27 if name == 'nylon' else .87))
    # Vary the touch on repetitions. Let the fingers ring out over the thumb.
    key = min(range(len(NAILS)), key=lambda i: abs(NAILS[i][0] - pitch - rng.normal(0, .48)))
    rate = 2 ** ((pitch - NAILS[key][0] + rng.uniform(-.12, .12)) / 12)
    snap = nail(key)
    z = sampler.resample(snap, 0., rate, int(snap.shape[1] / rate) - 32)
    start = max(0, pre - int((.039 / rate + rng.uniform(-.003, .004)) * SR))
    m = min(z.shape[1], y.shape[1] - start)
    touch = (.42 + .89 * dyn ** 2) * np.clip((pitch - 36) / 21, .26, 1)
    y[:, start:start + m] += sampler.decibels(dyn) * touch * z[:, :m]
    return y, pre
