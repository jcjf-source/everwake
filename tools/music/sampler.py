"""The sampler: reads the samples (fetch_samples.py), and plays notes with them.

An instrument has articulations; an articulation has samples by pitch, loudness layer and
round robin. Every sample is trimmed to its onset, tuned, and levelled, so that `dyn`
(0 to 1) alone says how loud a note is. A held note blends the two nearest loudness layers as
`dyn` moves, and is looped with a crossfade when it outlasts its sample. A section of players is
made from neighbouring samples, each a few cents and a few milliseconds off the others.
"""
import glob
import os
import re
import threading
import zlib

import numpy as np
import soundfile as sf
from numba import njit
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt

import choir

SR = 44100
SPAN = 23.0  # How many dB lie between the softest note and the loudest.
CTRL = 64  # Samples between points of a note's loudness curve.
NAMES = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
V = 'VSCO-2-CE/'
L = 'VCSL/'
T = 'tonejs-instruments/samples/'


def midi(name):
    m = re.fullmatch(r'([A-G][#b]?)(-?\d)', name)
    return 12 * (int(m[2]) + 1) + NAMES[m[1]]


# articulation: files, the sample names' octave offset (the libraries call middle C C3), kind.
ARTS = {
    'solo.sus': (T + 'cello/*', 0, 'sus'),
    'nylon.sus': (T + 'guitar-nylon/*', 0, 'ring'),
    'guitar.sus': (T + 'guitar-acoustic/*', 0, 'ring'),
    'violins.sus': (V + 'Strings/Violin Section/susVib/*', 12, 'sus'),
    'violins.trem': (V + 'Strings/Violin Section/Trem/*', 12, 'sus'),
    'violins.spic': (V + 'Strings/Violin Section/Spic/*', 12, 'short'),
    'violins.pizz': (V + 'Strings/Violin Section/Pizz/*', 12, 'short'),
    'violas.sus': (V + 'Strings/Viola Section/susvib/*', 12, 'sus'),
    'violas.trem': (V + 'Strings/Viola Section/trem/*', 12, 'sus'),
    'violas.spic': (V + 'Strings/Viola Section/spic/*', 12, 'short'),
    'cellos.sus': (V + 'Strings/Cello Section/susvib/*', 12, 'sus'),
    'cellos.trem': (V + 'Strings/Cello Section/trem/*', 12, 'sus'),
    'cellos.spic': (V + 'Strings/Cello Section/spic/*', 12, 'short'),
    'cellos.pizz': (V + 'Strings/Cello Section/pizzT/*', 12, 'short'),
    'basses.sus': (V + 'Strings/Solo Contrabass/SusVib/*', 12, 'sus'),
    'basses.trem': (V + 'Strings/Solo Contrabass/Trem/*', 12, 'sus'),
    'basses.spic': (V + 'Strings/Solo Contrabass/Spic/*', 12, 'short'),
    'basses.pizz': (V + 'Strings/Solo Contrabass/Pizz/*', 12, 'short'),
    'violin.sus': (V + 'Strings/Solo Violin/Arco Vib/*', 0, 'sus'),
    'harp.sus': (V + 'Strings/Harp/*', 0, 'ring'),
    'horn.sus': (V + 'Brass/F Horn/sus/*', 12, 'sus'),
    'horn.stac': (V + 'Brass/F Horn/stac/*', 12, 'short'),
    'trumpet.sus': (V + 'Brass/Trumpet/sus/*', 12, 'sus'),
    'trumpet.vib': (V + 'Brass/Trumpet/susvib/*', 12, 'sus'),
    'trumpet.stac': (V + 'Brass/Trumpet/stac/*', 12, 'short'),
    'trombone.sus': (V + 'Brass/Tenor Trombone/sus/*', 12, 'sus'),
    'trombone.stac': (V + 'Brass/Tenor Trombone/stac/*', 12, 'short'),
    'tuba.sus': (V + 'Brass/Tuba/sus/*', 12, 'sus'),
    'tuba.stac': (V + 'Brass/Tuba/stac/*', 12, 'short'),
    'flute.sus': (V + 'Woodwinds/Flute/susvib/*', 12, 'sus'),
    'piccolo.sus': (V + 'Woodwinds/Piccolo/Sus/*', 12, 'sus'),
    'oboe.sus': (V + 'Woodwinds/Oboe/Vib/*', 12, 'sus'),
    'clarinet.sus': (V + 'Woodwinds/Clarinet/susLong/*', 12, 'sus'),
    'bassoon.sus': (V + 'Woodwinds/Bassoon/vib/*', 12, 'sus'),
    'recorder.sus': (L + 'Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/SusVib/*', 12, 'sus'),
    'organ.sus': (V + 'Keys/Organ/Loud/Rode_Man3Open_*', 35, 'organ'),
    'pedal.sus': (V + 'Keys/Organ/Loud/Rode_Pedal_*', 23, 'organ'),
    'glock.sus': (V + 'Percussion/Glock/*', 12, 'ring'),
    'bells.sus': (L + 'Idiophones/Struck Idiophones/Tubular Bells 1/*', 12, 'ring'),
    'bowed.sus': (L + 'Idiophones/Struck Idiophones/Vibraphone/Bowed/*', 12, 'sus'),
}
LAYER = {'ppp': 0, 'pp': 1, 'p': 2, 'mp': 3, 'mf': 4, 'f': 5, 'ff': 6, 'fff': 7}

# Samples that hold a whole section already.
ENSEMBLES = {'violins', 'violas', 'cellos', 'choir'}

# The timpani's samples are not named by pitch: the principal mode of each, measured, in Hz.
TIMPANI = {1: 90.2, 2: 121.5, 3: 142.0, 4: 168.5, 5: 190.5}
TIMPANI_ROLL = {(1, 3): 91.5, (1, 5): 95.0, (2, 3): 127.0, (2, 5): 126.5, (3, 3): 141.5, (3, 5): 144.0, (4, 3): 161.0, (4, 5): 167.5, (5, 3): 201.0, (5, 4): 196.0}

P1 = V + 'VSCO 1 Percussion/'
P2 = V + 'Percussion/'
M = L + 'Membranophones/Struck Membranophones/'
BD = P1 + 'drums/bass/bdrum_'
GIANT = P1 + 'drums/other/ethnic/giant/sticks/'
# Unpitched: files in order of loudness (several of one loudness are round robins), and the playback rate.
DRUMS = {
    'bassdrum': ([BD + 'pp_*', BD + 'mp_*', BD + 'f_*', BD + 'fff_*'], 0.92),
    'deepdrum': ([M + 'Bass Drum 2/bassdrum_hit_pp*', M + 'Bass Drum 2/bassdrum_hit_mp*', M + 'Bass Drum 2/bassdrum_hit_mf*', M + 'Bass Drum 2/bassdrum_hit_f*'], 1.0),
    'taiko': ([GIANT + '*_p_*', GIANT + '*_mf_*', GIANT + '*_f_*', P1 + 'drums/other/ethnic/giant/mallet/*_ff_*'], 0.72),
    'taikohi': ([GIANT + '*_mp_*', GIANT + '*_mf_*', GIANT + '*_f_*'], 1.02),
    'tomlow': ([P1 + 'drums/tenor/tenor_lower/tenor_%s_*' % d for d in ('pp', 'mf', 'f', 'fff')], 0.78),
    'tomhigh': ([P1 + 'drums/tenor/tenor_higher/tenorH_%s_*' % d for d in ('p', 'mf', 'ff', 'fff')], 0.85),
    'framedrum': ([M + 'Frame Drum/HDrumL_Hit_v2*', M + 'Frame Drum/HDrumL_Hit_v3*'], 0.85),
    'frametap': ([M + 'Frame Drum/HDrumL_HitMuted_v2*', M + 'Frame Drum/HDrumL_HitMuted_v3*'], 1.0),
    'snare': ([P2 + 'Snare2-HitSN_v%d*' % d for d in (1, 3, 5, 7)], 0.88),
    'anvil': ([P2 + 'BrakeDrum1_Hammer_v%d*' % d for d in (1, 2, 3)], 0.62),
    'anvilhi': ([P2 + 'Anvil_Hit1_v%d*' % d for d in (1, 2, 3)], 0.5),
    'crash': ([P2 + 'cymbal-crash1_mp*', P2 + 'cymbal-crash1_mf*', P2 + 'cymbal-crash1_ff*', P1 + 'varMetal/Cymbals/clash/crash_hit_fff_loose*'], 0.94),
    'cymbal': ([P2 + 'susCymb1-hit_%s*' % d for d in ('pp', 'mp', 'f_')], 0.92),
    'gong': ([P1 + 'varMetal/Gong/gong_hit_%s' % d for d in ('p', 'mf', 'f', 'ff')], 0.85),
}
# Sounds that swell to a point: they are placed so that their loudest moment falls on the beat.
SWELLS = {
    'swellshort': (P2 + 'susCymb1-cresc-Short_v1.wav', 0.95),
    'swellmid': (P2 + 'susCymb1-cresc-Median_v1.wav', 0.95),
    'swelllong': (P2 + 'susCymb1-cresc-Long_v1.wav', 0.95),
    'drumroll': (BD + 'roll1.wav', 0.9),
    'drumrise': (M + 'Bass Drum 2/bassdrum_cresc_short.wav', 1.0),
    'gongroll': (P1 + 'varMetal/Gong/gong_roll_medium_f.wav', 0.9),
}

_root = None
_cache = {}
_lock = threading.RLock()


def set_library(path):
    global _root
    _root = path


class Sample:
    __slots__ = ('x', 'root', 'lead', 'steady', 'top')

    def __init__(self, x, root, lead, steady, top=0):
        self.x, self.root, self.lead, self.steady, self.top = x, root, lead, steady, top


def envelope(x, ms=12):
    """Loudness over time, one value a millisecond."""
    hop = SR // 1000
    p = (x ** 2).mean(0)
    c = np.concatenate([[0.0], np.cumsum(p, dtype=np.float64)])
    i = np.arange(0, p.size, hop)
    w = ms * hop
    return np.sqrt(np.maximum(c[np.minimum(i + w, p.size)] - c[i], 0) / w + 1e-18)


def read(path, rate=1.0, gate=0.02):
    """A file as 2 rows of floats at 44.1 kHz, cut to its onset; `rate` changes pitch and speed."""
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    x = x[:, :2].T if x.shape[1] > 1 else np.repeat(x.T, 2, 0)
    if sr != SR:
        x = resample_poly(x, SR // 300, sr // 300, axis=1).astype(np.float32)
    env = envelope(x)
    on = int(np.argmax(env > gate * env.max())) * (SR // 1000)
    x = np.ascontiguousarray(x[:, max(0, on - 90):])
    if rate != 1.0:
        x = resample(x, 0.0, rate, int(x.shape[1] / rate) - 20)
    else:
        x = x.copy()
    k = min(88, x.shape[1])
    x[:, :k] *= np.linspace(0, 1, k, dtype=np.float32)
    return x


KW = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1.0, -1.69065929318241, 0.73248077421585],
               [1.0, -2.0, 1.0, 1.0, -1.99004745483398, 0.99007225036621]])


def loudness(x):
    """The K-weighted level of a piece of sound."""
    return float(np.sqrt((sosfilt(KW, x.astype(np.float64), axis=1) ** 2).mean()) + 1e-9)


def prepare(path, root, kind):
    x = read(path)
    f0 = 440 * 2 ** ((root - 69) / 12)
    if kind != 'organ':
        x = np.ascontiguousarray(sosfiltfilt(butter(2, max(24, f0 * 0.62), 'high', fs=SR, output='sos'), x, axis=1).astype(np.float32))
    env = envelope(x, 30)
    if kind in ('sus', 'organ'):
        a, b = int(0.35 * SR), int(min(3.2 * SR, x.shape[1] * 0.75))
        x /= loudness(x[:, a:b])
        body = np.median(env[350:max(400, min(3000, env.size * 3 // 4))])
        lead = float(np.argmax(env > body * 0.6)) / 1000
        # The steady part, for looping: up to where the player begins to let go.
        kept = np.nonzero(env > body * 0.6)[0]
        end = int(min(kept[-1] if kept.size else env.size, env.size - 60) / 1000 * SR)
        steady = (int(min(max(0.9, lead + 0.6) * SR, end * 0.4)), int(end * 0.94))
    else:
        w = int((0.12 if kind == 'short' else 0.6) * SR)
        x /= loudness(x[:, :w])
        lead = min(float(np.argmax(env > env.max() * 0.6)) / 1000, 0.05)
        steady = None
    return Sample(x.astype(np.float32), root, lead, steady)


def tune(path, root):
    """How far a held note is from its name, in semitones (within 40 cents)."""
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    x = x.mean(1)[int(0.4 * sr):int(3.4 * sr)]
    if x.size < sr // 2:
        return 0.0
    n = 1 << 19
    mag = np.log(np.abs(np.fft.rfft(x * np.hanning(x.size), n)) + 1e-5)
    f = 440 * 2 ** ((root - 69) / 12)
    cents = np.arange(-40, 41, 2)
    total = np.zeros(cents.size)
    for k in range(1, 7):
        i = (f * k * 2 ** (cents / 1200) * n / sr).astype(int)
        if i[-1] < mag.size:
            total += mag[i]
    return float(cents[int(np.argmax(total))]) / 100


def files(pattern):
    return sorted(glob.glob(os.path.join(_root, pattern if pattern.endswith('.wav') else pattern + '.wav')))


def articulation(key):
    """{ pitch: [layer][round robin] } of samples, with the loudness layers in order."""
    with _lock:
        if key in _cache:
            return _cache[key]
        table = {}
        if key.startswith('choir'):
            table = choir.table(key)
        elif key == 'timpani.sus':
            for i, hz in TIMPANI.items():
                root = 69 + 12 * np.log2(hz / 440)
                layers = [files(P2 + f'Timpani/Timpani{i}_Hit_v{v}_*') for v in (1, 3, 4)]
                table[root] = [[(p, root) for p in fs] for fs in layers if fs]
            del table[69 + 12 * np.log2(TIMPANI[1] / 440)][0]  # (Too faint: noise.)
        elif key == 'timpani.roll':
            for (i, v), hz in sorted(TIMPANI_ROLL.items()):
                root = 69 + 12 * np.log2(hz / 440)
                table.setdefault(i, []).append([(files(P2 + f'Timpani/Rolls/Timpani{i}_Roll_v{v}_*')[0], root)])
            table = {v[-1][0][1]: v for v in table.values()}
        else:
            pattern, shift, _ = ARTS[key]
            found = {}
            for path in files(pattern):
                name = os.path.basename(path)
                if key in ('organ.sus', 'pedal.sus'):
                    root, layer = shift + int(re.search(r'_(\d+)\.', name)[1]), 0
                elif pattern.startswith(T):
                    root, layer = midi(name[:-4].replace('s', '#')), 0
                else:
                    m = re.search(r'_([A-G]#?)(\d)(?=[_.])', name)
                    root = midi(m[1] + m[2]) + shift
                    v = re.search(r'_v(\d)', name)
                    d = re.search(r'_(p{1,3}|m[pf]|f{1,3})(?=[_.])', name)
                    layer = int(v[1]) if v else LAYER[d[1]] if d else 0
                found.setdefault(root, {}).setdefault(layer, []).append(path)
            for root, layers in found.items():
                table[root] = [[(p, root) for p in layers[v]] for v in sorted(layers)]
            most = max(len(t) for t in table.values())
            full = [r for r, t in table.items() if len(t) > 1]
            if most > 1 and full:  # A pitch with one loudness only does not answer to `dyn`: use it where there is no better near.
                table = {r: t for r, t in table.items() if len(t) > 1 or min(abs(r - f) for f in full) > 5}
        _cache[key] = table
        return table


def sample(key, ref, kind):
    path, root = ref
    name = ('s', key, path, root)
    with _lock:
        s = _cache.get(name)
    if s is None:
        if key.startswith('choir'):
            x = choir.voices(key, path, root)
            s = Sample(x / loudness(x[:, SR // 2:SR * 3]), root, 0.12, (int(1.2 * SR), x.shape[1] - SR // 2))
        elif key == 'timpani.roll':
            x = read(path)
            x /= loudness(x[:, SR:SR * 4])
            s = Sample(x, root, 0.0, (int(1.0 * SR), int(min(8 * SR, x.shape[1] * 0.5))))
        else:
            s = prepare(path, root, kind)
            if kind == 'sus' and key != 'bowed.sus':
                s.root = root + tune(path, root)
            if key == 'glock.sus':
                s.root = root + 0.13
        with _lock:
            _cache[name] = s
    return s


# ---- Reading a sample at any speed ----------------------------------------------------------

TAPS, PHASES = 16, 512


def _sinc():
    t = np.arange(TAPS) - (TAPS // 2 - 1)
    a = t[None, :] - np.arange(PHASES + 1)[:, None] / PHASES
    h = np.sinc(a * 0.96) * np.cos(np.pi * a / (TAPS + 1)) ** 2
    return (h / h.sum(1, keepdims=True)).astype(np.float32)


SINC = _sinc()


@njit(nogil=True, cache=True, fastmath=True)
def _read(x, start, rate, bend, n, table):
    out = np.zeros((2, n), np.float32)
    size = x.shape[1]
    pos = start
    half = TAPS // 2 - 1
    for i in range(n):
        j = int(pos)
        if j + TAPS >= size:
            break
        f = (pos - j) * PHASES
        p = int(f)
        f -= p
        a = 0.0
        b = 0.0
        for k in range(TAPS):
            q = j + k - half
            if q >= 0:
                w = table[p, k] + (table[p + 1, k] - table[p, k]) * f
                a += x[0, q] * w
                b += x[1, q] * w
        out[0, i] = a
        out[1, i] = b
        c = i / CTRL
        e = int(c)
        if e + 1 < bend.size:
            pos += rate * (1.0 + bend[e] + (bend[e + 1] - bend[e]) * (c - e))
        else:
            pos += rate
    return out


def resample(x, start, rate, n, bend=None):
    bend = np.zeros(2, np.float32) if bend is None else np.ascontiguousarray(bend, dtype=np.float32)
    return _read(np.ascontiguousarray(x, dtype=np.float32), float(start), float(rate), bend, int(n), SINC)


def extend(s, need):
    """The sample, looped with crossfades until it lasts `need` samples."""
    x = s.x
    if need + TAPS < s.steady[1]:
        return x
    a, b = s.steady
    fade = min(int(0.7 * SR), (b - a) // 3)
    t = np.linspace(0, np.pi / 2, fade, dtype=np.float32)
    out = [x[:, :b - fade]]
    total = b - fade
    while total < need + TAPS:
        out.append(x[:, b - fade:b] * np.cos(t) + x[:, a:a + fade] * np.sin(t))
        out.append(x[:, a + fade:b - fade])
        total += b - a - fade
    return np.concatenate(out, 1)


# ---- Notes ----------------------------------------------------------------------------------

def decibels(dyn, span=SPAN):
    return 10 ** (-span * (1 - dyn) / 20)


def spread(rng, width):
    return float(np.clip(rng.normal(0, width), -2 * width, 2 * width)) if width else 0.0


def nearest(table, pitch, k):
    """The samples' pitches by distance from `pitch`; the k-th player takes the k-th, within reason."""
    roots = sorted(table, key=lambda r: (abs(r - pitch), r))
    near = [r for r in roots if abs(r - pitch) <= 4.5] or roots[:1]
    return near[k % min(len(near), 3)]


def held(key, pitch, seconds, curve, rng, players=1, legato=False, release=0.22, detune=6.0, span=SPAN, loose=0.010, quick=False, approach=0):
    """A held note. `curve`: dyn at points evenly spread over the note. Returns (sound, samples of it before the beat)."""
    table = articulation(key)
    kind = 'ring' if key == 'timpani.roll' else 'sus' if key.startswith('choir') else ARTS[key][2]
    tail = int(release * 2.6 * SR)
    pre = int(0.16 * SR)
    body = int(seconds * SR)
    n = pre + body + tail
    out = np.zeros((2, n), np.float32)
    ctrl_n = n // CTRL + 2
    at = np.arange(ctrl_n) * CTRL
    dyn = np.interp((at - pre) / max(1, body), np.linspace(0, 1, len(curve)), curve)
    total = 0.0
    for k in range(players):
        # The first player leads; the others sit to either side of him.
        share = 1.0 if k == 0 else 0.58 - 0.03 * k
        total += share ** 2
        turn = 0.0 if k == 0 else (0.38 if k % 2 else -0.38) * (1 + k // 3 * 0.5)
        seat = share * np.array([[np.sqrt(1 - turn)], [np.sqrt(1 + turn)]], np.float32)
        layers = table[nearest(table, pitch, k)]
        late = spread(rng, loose) + (0.004 * k if players > 1 else 0)
        cents = spread(rng, detune * 1.5 if k else detune * 0.4) / 100
        # Each player's pitch is alive: slow drifts and the least of a vibrato, a few cents deep. Without
        # them, steady samples in unison cancel one another for seconds at a time.
        time = at / SR
        wander = sum(rng.uniform(1.5, 3.5) * np.sin(2 * np.pi * (f * rng.uniform(0.8, 1.25) * time + rng.uniform(0, 1))) for f in (0.23, 0.6, 1.4))
        if players > 1:
            wander = wander * 1.3 + rng.uniform(2, 5) * np.sin(2 * np.pi * (rng.uniform(4.4, 5.8) * time + rng.uniform(0, 1)))
        if key == 'solo.sus':
            # Change of position on a connected bow. Ease into the new pitch from
            # the preceding one, then let the vibrato open as the note blooms.
            t = np.maximum(0, time - pre / SR + 0.025)
            if approach and legato:
                slide = np.clip(approach, -4, 4) * rng.uniform(11, 18)
                wander += slide * np.maximum(0, 1 - t / min(0.14, seconds * 0.35)) ** 2
            vibrato = rng.uniform(4.5, 5.6) * t + .13 * np.sin(4.1 * t)
            wander += np.clip((t - .12) / .55, 0, 1) * (4 + 8 * dyn) * np.sin(2 * np.pi * vibrato)
        wander = wander * 0.000578  # (cents)
        place = np.clip(np.clip(dyn, 0, 0.999) * len(layers) - 0.5, 0, len(layers) - 1)
        if key.split('.')[0] not in ENSEMBLES and max(curve) - min(curve) < 0.3:
            # Samples of one player: two loudness layers of him at once would beat, so he takes one of them.
            place = np.full(ctrl_n, np.clip(np.round(np.mean(place) + (spread(rng, 0.3) if k else 0)), 0, len(layers) - 1))
        for v in range(len(layers)):
            pick = int(rng.integers(len(layers[v])))
            w = np.clip(1 - np.abs(place - v), 0, 1)
            if w.max() < 0.01:
                continue
            s = sample(key, layers[v][pick], kind)
            rate = 2 ** ((pitch + cents - s.root) / 12)
            lead = min(s.lead / rate, 0.13)
            if legato or quick:  # Under the last note's end: skip the start of the attack.
                skip, rise = s.lead * (0.7 if legato else 0.45), 0.055 if legato else 0.015
                first = pre + int((late - (0.03 if legato else lead * 0.5)) * SR)
            else:
                skip, rise = 0.0, 0.004
                first = pre + int((late - lead * 0.8) * SR)
            first = max(0, first)
            m = n - first
            y = resample(extend(s, int(skip * SR + m * rate * 1.01)), skip * SR, rate, m, wander[first // CTRL:])
            t = np.arange(m) + first
            g = np.sqrt(np.interp(t, at, w)) * decibels(np.interp(t, at, dyn), span)
            r = int(rise * SR)
            g[:r] *= np.sin(np.linspace(0, np.pi / 2, r)) ** 2
            off = max(0, pre + body - first)
            if off < m:
                t = np.arange(m - off) / SR
                g[off:] *= np.exp(-t / (release / 2.2)) * np.clip((t[-1] - t) / 0.05, 0, 1)
            out[:, first:] += (y * g).astype(np.float32) * seat
    return out / total ** 0.5, pre


def struck(key, pitch, dyn, rng, seconds=None, players=1, detune=5.0, span=SPAN, loose=0.006, damp=0.12):
    """A short, plucked or struck note, which rings as long as its sample (or is damped after `seconds`)."""
    table = articulation(key)
    kind = 'ring' if key == 'timpani.sus' else ARTS[key][2]
    parts = []
    pre = int(0.06 * SR)
    for k in range(players):
        layers = table[nearest(table, pitch, k)]
        refs = layers[int(np.clip(dyn + spread(rng, 0.03), 0, 0.999) * len(layers))]
        s = sample(key, refs[int(rng.integers(len(refs)))], kind)
        rate = 2 ** ((pitch + spread(rng, detune) / 100 - s.root) / 12)
        m = int(s.x.shape[1] / rate) - TAPS
        if seconds is not None:
            m = min(m, int((seconds + damp * 5) * SR))
        y = resample(s.x, 0.0, rate, m) * decibels(dyn, span)
        if key in ('nylon.sus', 'guitar.sus'):
            # Fingertip to nail. A quiet pluck loses much of the initial
            # snap. Keep the steel strings brighter than the gut courses.
            touch = np.clip(dyn + spread(rng, .045), .05, 1)
            cutoff = (710 if key == 'nylon.sus' else 1540) + 2750 * touch ** 2
            warm = sosfilt(butter(1, cutoff, 'low', fs=SR, output='sos'), y, axis=1)
            y += ((warm - y) * (.96 - .58 * touch)).astype(np.float32)
            count = min(m, int(SR * (.008 + .05 * (1 - touch))))
            y[:, :count] *= np.linspace(.33 + .55 * touch, 1, count) ** 2
        if seconds is not None and m > seconds * SR:
            t = np.arange(m - int(seconds * SR)) / SR
            y[:, int(seconds * SR):] *= np.exp(-t / damp).astype(np.float32)
        end = min(m, 2000)
        y[:, m - end:] *= np.linspace(1, 0, end, dtype=np.float32)
        parts.append((max(0, pre + int((spread(rng, loose) - s.lead) * SR)), y))
    out = np.zeros((2, max(a + y.shape[1] for a, y in parts)), np.float32)
    for a, y in parts:
        out[:, a:a + y.shape[1]] += y
    return out / players ** 0.5, pre


def drum(name, dyn, rng, span=SPAN, rate=1.0, ring=None):
    """An unpitched hit. `ring`: seconds in which it falls by two thirds, for a drum that would boom too long."""
    patterns, base = DRUMS[name]
    with _lock:
        layers = _cache.get(('d', name))
        if layers is None:
            layers = [files(p) for p in patterns]
            assert all(layers), name
            _cache[('d', name)] = layers
    choice = layers[int(np.clip(dyn + spread(rng, 0.02), 0, 0.999) * len(layers))]
    path = choice[int(rng.integers(len(choice)))]
    with _lock:
        s = _cache.get(('s', name, path))
    if s is None:
        x = read(path, base, gate=0.05)
        env = envelope(x, 20)
        x /= loudness(x[:, :int(0.25 * SR)])
        s = Sample(x, 0, min(float(np.argmax(env > env.max() * 0.7)) / 1000, 0.06), None)
        with _lock:
            _cache[('s', name, path)] = s
    speed = rate * 2 ** (spread(rng, 0.03 if name == 'deepdrum' else 0.12) / 12)
    n = int(s.x.shape[1] / speed) - TAPS
    if ring:
        n = min(n, int(ring * 7 * SR))
    y = resample(s.x, 0.0, speed, n) * decibels(dyn, span)
    if ring:
        y *= np.exp(-np.arange(n) / SR / ring).astype(np.float32)
    end = min(y.shape[1], 2000)
    y[:, -end:] *= np.linspace(1, 0, end, dtype=np.float32)
    pre = int(0.07 * SR)
    first = max(0, pre + int((spread(rng, 0.004) - s.lead) * SR))
    return np.concatenate([np.zeros((2, first), np.float32), y], 1), pre


def swell(name, dyn, seconds=None, span=SPAN):
    """A sound that grows to its beat. Returns it and where its height is."""
    path, rate = SWELLS[name]
    with _lock:
        s = _cache.get(('s', name))
    if s is None:
        x = read(os.path.join(_root, path), rate)
        top = int((np.argmax(envelope(x, 150)) + 60) / 1000 * SR)
        s = Sample(x / loudness(x[:, max(0, top - SR // 2):top + SR // 2]), 0, 0, None, top)
        with _lock:
            _cache[('s', name)] = s
    x, top = s.x * decibels(dyn, span), s.top
    if seconds is not None and seconds * SR < top:
        cut = top - int(seconds * SR)
        x, top = x[:, cut:].copy(), top - cut
        k = int(0.6 * top)
        x[:, :k] *= np.linspace(0, 1, k, dtype=np.float32) ** 2
    return x, top


def stable_seed(*parts):
    return zlib.crc32('|'.join(map(str, parts)).encode())
