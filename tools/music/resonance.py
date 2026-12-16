"""The low pedal and the large skins.

The first octave in the title is quite wide above its centre pitch. Its
octave and fifth move independently. Make those partials anew for each
bow, in the key of the current harmony, and keep the lowest one centred.
"""
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.ndimage import median_filter
from scipy.signal import istft, resample_poly, stft

import sampler
from sampler import SR

TITLE = Path(__file__).resolve().parents[2] / 'src/audio/assets/Awakening of the Deep.mp3'


@lru_cache(maxsize=12)
def stick(at):
    """Lift the short, unpitched attack of a stick from the game's title.

    Suppress sustained partials along time, keep vertical transients across
    frequency. Only the top of the strike is used, never its note or pulse.
    """
    with sf.SoundFile(TITLE) as track:
        sr = track.samplerate
        track.seek(round((at - .58) * sr))
        x = track.read(round(1.42 * sr), dtype='float32').T
    f, _, z = stft(x, sr, nperseg=1536, noverlap=1344)
    a = np.abs(z).mean(0)
    attack = median_filter(a, size=(15, 1))
    held = median_filter(a, size=(1, 27))
    mask = np.clip(1.25 * attack / (attack + held + 1e-6), 0, 1) ** 2.5
    mask *= np.clip((f[:, None] - 140) / 430, 0, 1)
    _, y = istft(z * mask, sr, nperseg=1536, noverlap=1344)
    y = resample_poly(y[:, round(.54 * sr):round(.88 * sr)], SR, sr, axis=1)
    y *= np.interp(np.arange(y.shape[1]) / SR, [0, .015, .065, .12, .21, .34], [0, 1, 1, .83, .34, 0])
    return y / sampler.loudness(y[:, :6000])


def pedal(pitch, seconds, curve, release, rng):
    f = 440 * 2 ** ((pitch - 69) / 12)
    duration = min(release * 2.7, 2.8)
    n = int((seconds + duration) * SR)
    t = np.arange(n, dtype=np.float32) / SR
    g = sampler.decibels(np.interp(t / max(seconds, .01), np.linspace(0, 1, len(curve)), curve), 19)
    # A short stroke of the bow and a long, unforced release.
    g *= np.sin(np.minimum(1, t / min(.19, seconds * .28)) * np.pi / 2) ** 2
    g *= np.exp(-np.maximum(0, t - seconds) * (5 / duration)) * np.clip((t[-1] - t) / .06, 0, 1)
    phase = t * (2 * np.pi * f)
    bow = .05 * np.sin(1.7 * t + rng.uniform(0, 6.28))
    depth = np.clip((55 - f) / 20, 0, 1)
    mid = np.sin(phase + bow) * (.98 - .54 * depth)
    side = np.zeros_like(t)
    # Two slightly divergent ranks around each upper partial. Their slow
    # beating carries the chord on small speakers without doubling the tune.
    for harmonic, level in ((2, .30 + .91 * depth), (3, .19 + .36 * depth), (4, .11), (6, .058)):
        tone = harmonic * (phase + bow) + rng.uniform(0, 2 * np.pi)
        width = .45 + .08 * harmonic
        sway = .32 * np.sin(t * rng.uniform(.8, 2.9) + rng.uniform(0, 6.28))
        mid += level * (np.sin(tone + sway) + .31 * np.sin(tone - 1.5 * t))
        side += width * level * np.sin(tone + rng.uniform(.58, 1.6) * t - sway)
    return (np.stack((mid + side, mid - side)) * g * 1.13).astype(np.float32), 0


def skins(dyn, rng, rate, tuning, boom):
    """Three sizes of drum around the conductor. The outer players
    answer the centre stroke just late enough to hear the space.
    """
    lead, pre = sampler.drum('taiko', dyn, rng, rate=rate)
    layers = [(lead, pre, (1, 1))]
    if dyn > .22:
        rim, offset = sampler.drum('taikohi', min(.96, dyn + .15), rng, rate=rate * 1.15)
        layers.append((rim, offset - int(rng.uniform(.008, .018) * SR), (.09, .24)))
        low, offset = sampler.drum('taiko', dyn, rng, rate=rate * .72, ring=.62)
        layers.append((low, offset - int(rng.uniform(.014, .029) * SR), (.52, .23)))
        hits = (37.72, 38.83, 39.94, 41.03) if dyn < .66 else (74.06, 75.15, 96.07, 97.17, 98.27, 141.21)
        snap = stick(hits[rng.integers(len(hits))])
        gain = sampler.decibels(dyn) * (.09 + .27 * dyn ** 2)
        layers.append((snap, int(.044 * SR), (gain, gain)))
    # The resonant bottom head is struck through the skin. It starts a
    # little sharp, then settles on the same pitch as the large bass drum.
    f = tuning * 42.3
    decay = min(.48, .14 + .16 * boom)
    t = np.arange(int(6 * decay * SR), dtype=np.float32) / SR
    env = sampler.decibels(dyn) * np.minimum(1, t / .014) * np.exp(-t / decay)
    env *= np.clip((t[-1] - t) / .04, 0, 1)
    phase = 2 * np.pi * f * (t - .015 * np.exp(-t / .038))
    skin = env * (np.sin(phase) + .42 * np.sin(phase * 1.99))
    layers.append((skin[None, :], 0, (1.2, 1.2)))
    out = np.zeros((2, max(y.shape[1] + pre - at for y, at, _ in layers)), np.float32)
    for y, at, levels in layers:
        out[:, pre - at:pre - at + y.shape[1]] += y * np.array(levels, np.float32)[:, None]
    return out, pre
