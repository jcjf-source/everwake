"""An open choir with independent breath, vowel and intonation on every note."""
import numpy as np
from numba import njit
from scipy.signal import butter, resample_poly, sosfilt
import sampler

RATE = sampler.SR // 2
STEP = 64


@njit(nogil=True, cache=True, fastmath=True)
def _singer(pitch, mouth, size, colour, weight, phase):
    # The first two resonances travel from a rounded O to an open Ah.
    # A high voice tunes the first one up to her note.
    frames = len(pitch)
    count = min(52, int(8500 / pitch[frames // 2]))
    out = np.zeros((frames - 1) * STEP, np.float32)
    prev = np.zeros(count)
    tone = np.empty(count)
    for i in range(frames):
        hz = pitch[i]
        x = mouth[i]
        a = max((358 + 358 * x) * size, 1.02 * hz)
        b = max((693 + 516 * x) * size, a + 285)
        high_note = max(0., min(1., (hz - 590) / 134))
        b += high_note * (1.95 * hz - b) * .73
        ring = (2600 + 130 * x) * size
        high = (3140 + 210 * x) * size
        rising = weight * (.25 + .75 * x)
        norm = 1e-8
        for j in range(count):
            k = j + 1
            f = k * hz
            g = .026 + 1 / (1 + ((f - a) / 113) ** 2)
            g += (.21 + .41 * x + .13 * high_note) / (1 + ((f - b) / (165 + 55 * high_note)) ** 2)
            g += rising * .235 / (1 + ((f - ring) / 218) ** 2)
            g += rising * .17 / (1 + ((f - high) / 310) ** 2)
            g += rising * .051 / (1 + ((f - 4680 * size) / 390) ** 2)
            g *= k ** (-.69 + .29 * x + colour)
            if k == 1:
                g += .12 + .11 * (1 - x)
            if f > 8600:
                g = 0.
            tone[j] = g
            norm += g * g
        tone *= (1 / norm) ** .4
        if i:
            step = pitch[i - 1] / RATE
            delta = (hz / RATE - step) / STEP
            for h in range(STEP):
                phase += step
                step += delta
                # Recursive evaluation of the full harmonic series.
                c = 2 * np.cos(2 * np.pi * phase)
                y0 = np.sin(2 * np.pi * phase)
                y1 = 0.
                v = 0.
                ratio = h / STEP
                for j in range(count):
                    v += y0 * (prev[j] + (tone[j] - prev[j]) * ratio)
                    y0, y1 = y0 * c - y1, y0
                out[(i - 1) * STEP + h] = v
            phase -= np.floor(phase)
        prev[:] = tone
    return out


def _ease(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def sing(pitch, seconds, curve, rng, art='sus', legato=False, into=False, approach=0, release=.4):
    """One choir note and its lead-in. 'solo' lets one voice step out over the others."""
    seconds = max(seconds, .02)
    lead = art == 'solo'
    hum = art == 'hum'
    pre = .275
    duration = pre + seconds + (.24 if into else release * 1.7 + .10)
    t = np.arange(int(duration * RATE / STEP) + 2) * STEP / RATE - pre
    n = (len(t) - 1) * STEP
    at = np.arange(n)
    grid = np.arange(len(t)) * STEP
    dyn = np.interp(t, np.linspace(0, seconds, len(curve)), curve)
    base = 440 * 2 ** ((pitch - 69) / 12)
    female = np.clip((pitch - 54) / 9, 0, 1)

    def motion(rate, width):
        nodes = np.arange(-pre, t[-1] + 1.1 / rate, 1 / rate)
        return np.interp(t, nodes, rng.normal(0, width, len(nodes)))

    def env(a):
        return np.interp(at, grid, a).astype(np.float32)

    out = np.zeros((2, n), np.float32)
    count = 6 if lead else 9
    shade = motion(1, .036)
    arc = _ease(t / min(.62, seconds * .42)) * _ease((seconds - t) / min(.38, seconds * .31))
    for i in range(count):
        exposed = lead and i == 0
        offset = .0 if exposed else float(np.clip(rng.normal(.014, .029), -.065, .09))
        u = t - offset
        size = rng.normal(.921 + .168 * female, .038)
        # The ensemble begins slightly under pitch and settles together.
        rate = rng.uniform(4.9, 5.75) + motion(3, .21)
        wave = np.sin(2 * np.pi * (np.cumsum(rate) * STEP / RATE + rng.uniform()))
        depth = (37 if exposed else rng.uniform(18, 39)) * (.47 + .69 * dyn)
        depth *= .16 + .84 * _ease((u - .06) / rng.uniform(.45, 1.12))
        cents = rng.normal(0, 2 if exposed else 8) + motion(3, 7.) + motion(52, 1.9)
        cents += depth * wave + motion(1, 5.)
        scoop = np.clip(approach * 42, -139, 139) if legato and approach else -rng.uniform(33, 92)
        cents += scoop * (1 - _ease((u + .066) / rng.uniform(.129, .222)))
        cents += 13 * np.exp(-((u - .211) / .096) ** 2)
        frequency = base * 2 ** (cents / 1200)
        # Shape the syllable, and let the jaw react to changing breath pressure.
        op = .14 + .75 * dyn + .15 * arc + shade + rng.normal(0, .059) + motion(3, .023)
        op -= (.065 if legato else .31) * (1 - _ease((u + .02) / rng.uniform(.18, .50)))
        if hum:
            op = op * .52 - .07
        if not into:
            op -= .20 * _ease((u - seconds + .17) / .40)
        y = _singer(frequency, np.clip(op, 0, 1), size, rng.uniform(-.12, .04), rng.uniform(.58, 1.28), rng.uniform())
        if legato:
            attack = _ease((u + .085) / .225)
        else:
            attack = _ease((u + .095) / rng.uniform(.210, .383))
        if into:
            letgo = 1 - _ease((u - seconds + .063) / .229)
        else:
            letgo = 1 - _ease((u - seconds + .135) / (release * rng.uniform(.89, 1.4) + .106))
        gain = (1 + .08 * wave + motion(4, .10) + motion(24, .022)) * attack * letgo
        pan = 0 if exposed else ((i + .5) * 2 / count - 1) * .76
        y *= env(gain) * (1 if exposed or not lead else .25)
        out[0] += y * np.sqrt(1 - pan)
        out[1] += y * np.sqrt(1 + pan)
    # Air precedes the pitched sound and returns as the last vowel closes.
    out /= np.sqrt(1 + (count - 1) * .25 ** 2 if lead else count)
    air = sosfilt(butter(2, [1200, 6880], 'band', fs=RATE, output='sos'), rng.normal(size=(2, n)))
    breath = .013 + (.003 if legato else .039) * np.exp(-((t + .045) / .083) ** 2)
    breath *= _ease((t + .24) / .135) * _ease((t[-1] - t) / .20)
    out += air * env(breath)
    out *= env(sampler.decibels(dyn, 23))
    out = resample_poly(out, 2, 1, axis=1)
    # A singer at the very back can release a few milliseconds later than the group.
    out[:, -256:] *= np.linspace(1, 0, 256, dtype=np.float32)
    return out * 1.43, round(pre * sampler.SR)
