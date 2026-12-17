"""The room and the master: where each instrument sits, the hall they play in, and the finished level."""
import numpy as np
from numba import njit
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt, sosfiltfilt

from sampler import KW, SR

# How much hall each distance hears, and how much of the direct sound.
DEPTHS = {'near': (0.0, -11.5), 'mid': (-1.0, -8.5), 'far': (-3.0, -5.5)}


def db(x):
    return 10 ** (x / 20)


def hall(seconds, seed=7, predelay=0.032, bright=1.0):
    """A concert hall's impulse response: first reflections off its walls, then a dense tail whose highs die first."""
    rng = np.random.default_rng(seed)
    n = int((seconds * 1.35 + 0.3) * SR)
    t = np.arange(n) / SR
    edges = [0, 120, 250, 500, 1000, 2000, 4000, 8000, 22050]
    decay = np.array([1.12, 1.12, 1.06, 1.0, 0.95, 0.80, 0.55, 0.32]) * seconds
    level = np.array([0.55, 0.8, 1.0, 1.0, 0.92, 0.74 * bright, 0.5 * bright, 0.25 * bright])
    fr = np.fft.rfftfreq(n, 1 / SR)
    out = np.zeros((2, n))
    common = np.fft.rfft(rng.normal(0, 1, n))
    sides = [np.fft.rfft(rng.normal(0, 1, n)) for _ in range(2)]
    for i in range(8):
        lo, hi = edges[i], edges[i + 1]
        # Smooth band edges, half an octave wide.
        up = 1.0 if lo == 0 else np.clip((np.log2(np.maximum(fr, 1) / lo) + 0.25) / 0.5, 0, 1)
        down = 1.0 if i == 7 else np.clip((np.log2(hi / np.maximum(fr, 1)) + 0.25) / 0.5, 0, 1)
        band = np.sqrt(np.clip(up * down, 0, 1))
        same = [0.85, 0.6, 0.3, 0.15, 0.1, 0.05, 0.05, 0.05][i]  # The lows are nearly alike in both ears.
        for c in range(2):
            spectrum = (common * np.sqrt(same) + sides[c] * np.sqrt(1 - same)) * band
            out[c] += np.fft.irfft(spectrum, n) * level[i] * np.exp(-6.91 * t / decay[i])
    out *= np.clip(t / 0.045, 0, 1) ** 0.7  # The tail gathers, it does not start at once.
    late = np.zeros((2, n))
    k = int(predelay * SR)
    late[:, k:] = out[:, :n - k]
    late /= np.sqrt((late ** 2).sum(1).mean())
    # First reflections: the images of a source in a hall of 24 by 38 by 16 metres.
    early = np.zeros((2, n))
    room, source, ear = np.array([24.0, 38.0, 16.0]), np.array([11.0, 8.0, 2.0]), np.array([12.0, 22.0, 4.0])
    direct = np.linalg.norm(source - ear)
    for x in range(-1, 2):
        for y in range(-1, 2):
            for z in range(0, 2):
                if x == y == z == 0:
                    continue
                image = np.array([(x * room[0] + (source[0] if x % 2 == 0 else room[0] - source[0])),
                                  (y * room[1] + (source[1] if y % 2 == 0 else room[1] - source[1])),
                                  (z * room[2] + (source[2] if z % 2 == 0 else room[2] - source[2]))])
                path = image - ear
                d = np.linalg.norm(path)
                at = int((d - direct) / 343 * SR) + 40
                gain = direct / d * 0.72 ** (abs(x) + abs(y) + abs(z))
                turn = np.clip(path[0] / d, -1, 1)
                for c, side in ((0, -1), (1, 1)):
                    j = at + int(side * -turn * 12)
                    if 0 < j < n:
                        early[c, j] += gain * np.sqrt(0.5 + 0.45 * side * turn)
    early = sosfiltfilt(butter(1, 5200, 'low', fs=SR, output='sos'), early, axis=1)
    early /= np.sqrt((early ** 2).sum(1).mean())
    # Keep space between the low drum strokes in the long stone decay.
    return sosfilt(butter(2, 114, 'high', fs=SR, output='sos'), late * 0.93 + early * 0.42, axis=1).astype(np.float32)


def place(x, pan, width):
    """Sit a stereo sound at `pan` (-1 left to 1 right), narrowed to `width` of its own breadth."""
    mid, side = (x[0] + x[1]) * 0.5, (x[0] - x[1]) * 0.5 * width
    a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    left, right = np.cos(a) * 2 ** 0.5, np.sin(a) * 2 ** 0.5
    return np.stack([(mid + side) * left, (mid - side) * right]).astype(np.float32)


def shelf(x, f, gain, kind):
    """A gentle shelf: what lies below (or above) `f` is moved by `gain` dB."""
    part = sosfilt(butter(1, f, kind, fs=SR, output='sos'), x, axis=1)
    return (x + part * (db(gain) - 1)).astype(np.float32)


def bell(x, f, gain, q):
    """Raise or lower the sound around `f`."""
    a = db(gain / 2)
    w = 2 * np.pi * f / SR
    s = np.sin(w) / (2 * q)
    sos = np.array([[1 + s * a, -2 * np.cos(w), 1 - s * a, 1 + s / a, -2 * np.cos(w), 1 - s / a]])
    return sosfilt(sos / sos[0, 3], x, axis=1).astype(np.float32)


def k_weighted(x):
    return sosfilt(KW, x.astype(np.float64), axis=1)


def integrated(x):
    """Integrated loudness (ITU-R BS.1770, gated), in LUFS."""
    y = (k_weighted(x) ** 2).sum(0)
    c = np.concatenate([[0], np.cumsum(y)])
    w, hop = int(0.4 * SR), int(0.1 * SR)
    i = np.arange(0, y.size - w, hop)
    p = (c[i + w] - c[i]) / w
    loud = -0.691 + 10 * np.log10(p + 1e-12)
    p = p[loud > -70]
    gate = -0.691 + 10 * np.log10(p.mean()) - 10
    return float(-0.691 + 10 * np.log10(p[-0.691 + 10 * np.log10(p) > gate].mean()))


def true_peak(x):
    """The highest point between the samples too (4x oversampled), in dB."""
    return float(20 * np.log10(max(np.abs(resample_poly(x[c], 4, 1)).max() for c in range(2)) + 1e-12))


@njit(cache=True)
def _follow(level, up, down):
    out = np.empty_like(level)
    s = level[0]
    for i in range(level.size):
        k = up if level[i] < s else down
        s += (level[i] - s) * k
        out[i] = s
    return out


def compress(x, threshold, ratio, attack=0.030, release=0.25, knee=8.0):
    """The bus compressor: both channels together, on the sound without its lowest octave so drums do not duck the rest."""
    hop = 32
    key = sosfilt(butter(1, 110, 'high', fs=SR, output='sos'), x, axis=1)
    p = uniform_filter1d((key ** 2).mean(0), int(0.010 * SR))[::hop]
    level = 10 * np.log10(p + 1e-10)
    over = level - threshold
    cut = np.where(over <= -knee / 2, 0, np.where(over >= knee / 2, over, (over + knee / 2) ** 2 / (2 * knee))) * (1 / ratio - 1)
    k = lambda s: 1 - np.exp(-hop / SR / s)
    g = _follow(cut, k(attack), k(release))
    gain = db(np.interp(np.arange(x.shape[1]), np.arange(g.size) * hop, g))
    return (x * gain).astype(np.float32), float(-g.min()), float(-g.mean())


def limit(x, ceiling):
    """A look-ahead limiter on the true peak."""
    over = np.max([np.abs(resample_poly(x[c], 4, 1)[:x.shape[1] * 4]).reshape(-1, 4).max(1) for c in range(2)], 0)
    need = np.minimum(1.0, db(ceiling) / np.maximum(over, 1e-9))
    look = int(0.0025 * SR)
    held = -maximum_filter1d(-need, look * 2 + 1)
    down = _follow(np.log(held), 1.0, 1 - np.exp(-1 / (0.09 * SR)))
    gain = np.minimum(np.exp(uniform_filter1d(down, look)), held * 1.02)
    return (x * gain).astype(np.float32), float(-20 * np.log10(gain.min()))


def master(x, target, ceiling=-1.9, drive=(-21.0, 2.0)):
    """Level, glue, level again, limit. `drive`: the compressor's threshold (at -14 LUFS in) and ratio."""
    x = sosfilt(butter(2, 26, 'high', fs=SR, output='sos'), x, axis=1).astype(np.float32)
    # Carve space between the lower strings and voices. Widen the hall
    # above the bass without changing the melody in a mono fold-down.
    x = bell(bell(x, 300, -2.8, .8), 925, -1.5, 1.5)
    x = shelf(shelf(bell(x, 620, -1.6, .7), 6200, 5.4, 'high'), 72, 2.8, 'low')
    side = sosfilt(butter(1, 140, 'high', fs=SR, output='sos'), (x[0] - x[1]) * .5).astype(np.float32)
    x[0] += .4 * side
    x[1] -= .4 * side
    del side
    x = x * db(-14 - integrated(x))
    x, most, mean = compress(x, *drive)
    notes = {'compressed': (round(most, 1), round(mean, 1))}
    gain = target - integrated(x)
    for _ in range(3):  # The limiter takes a little loudness: give it back.
        y, cut = limit(x * db(gain), ceiling)
        difference = target - integrated(y)
        if abs(difference) < .005:
            break
        gain += difference
    notes['limited'] = round(cut, 1)
    return y, notes


def reverb(x, ir):
    return np.stack([fftconvolve(x[c], ir[c]) for c in range(2)]).astype(np.float32)
