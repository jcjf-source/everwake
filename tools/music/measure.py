"""Measure finished files, and draw them: there is no ear here, so this is what stands in for one.

    python measure.py <out.png or -> <file.mp3 or .wav> ...

For each: length, integrated loudness, true peak, how far the quiet and loud parts lie apart, the
energy by band, stereo breadth, the longest near-silence, and clicks (jumps no instrument makes).
The picture has a spectrogram (log frequency) and the short-term loudness of each file.
"""
import os
import sys

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly, stft, welch

import mix
from sampler import SR

BANDS = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]


def load(path):
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    if sr != SR:
        x = resample_poly(x, SR // 300, sr // 300, axis=0)
    return np.ascontiguousarray(x.T)


def short_term(x, seconds=3.0, hop=0.5):
    p = np.concatenate([[0], np.cumsum((mix.k_weighted(x) ** 2).sum(0))])
    w = int(seconds * SR)
    i = np.arange(0, max(1, x.shape[1] - w), int(hop * SR))
    return i / SR + seconds / 2, -0.691 + 10 * np.log10((p[i + w] - p[i]) / w + 1e-12)


def measure(path):
    x = load(path)
    f, p = welch(x.mean(0), SR, nperseg=8192)
    bands = [10 * np.log10(p[(f >= a) & (f < b)].sum() / p.sum()) for a, b in BANDS]
    t, st = short_term(x)
    inner = st[(t > 4) & (t < t[-1] - 4)] if t[-1] > 10 else st
    m, s = x[0] + x[1], x[0] - x[1]
    quiet = np.sqrt((x ** 2).mean(0).reshape(-1)[:x.shape[1] // 2205 * 2205].reshape(-1, 2205).mean(1)) < 10 ** (-55 / 20)
    run = best = 0
    for q in quiet:
        run = run + 1 if q else 0
        best = max(best, run)
    jump = np.abs(np.diff(x, 3, axis=1)).max(0)
    local = np.sqrt(np.convolve(jump ** 2, np.ones(441) / 441, 'same')) + 1e-4
    clicks = int((jump > 14 * local).sum())
    print(f'{os.path.basename(path):28s} {x.shape[1] / SR:6.1f} s  {mix.integrated(x):6.1f} LUFS  peak {mix.true_peak(x):5.1f} dBTP  '
          f'short-term {np.percentile(inner, 5):.0f}..{np.percentile(inner, 95):.0f}  side/mid {(s ** 2).mean() / (m ** 2).mean():.2f}  '
          f'silence {best * 0.05:.2f} s  clicks {clicks}  {os.path.getsize(path) / 1e6:.2f} MB')
    print('      ', ' '.join(f'{b:5.1f}' for b in bands))
    return x, t, st


def draw(rows, path):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, axes = plt.subplots(len(rows) * 2, 1, figsize=(17, 4.6 * len(rows)), gridspec_kw={'height_ratios': [3.2, 1] * len(rows)})
    for k, (name, x, t, st) in enumerate(rows):
        f, at, z = stft(x.mean(0), SR, nperseg=4096, noverlap=4096 - 1024)
        db = 20 * np.log10(np.abs(z) + 1e-7)
        grid = np.geomspace(28, 14000, 420)
        db = db[np.searchsorted(f, grid).clip(0, f.size - 1)]
        a, b = axes[2 * k], axes[2 * k + 1]
        a.imshow(db, origin='lower', aspect='auto', extent=[0, at[-1], 0, 420], vmin=-95, vmax=-22, cmap='magma')
        marks = [50, 100, 200, 500, 1000, 2000, 5000, 10000]
        a.set_yticks([np.interp(np.log(m), np.log(grid), np.arange(420)) for m in marks], marks)
        a.set_title(name, loc='left')
        b.plot(t, st, color='#335')
        b.set_xlim(0, at[-1])
        b.set_ylim(-40, -6)
        b.grid(alpha=0.3)
        b.set_ylabel('LUFS, 3 s')
    fig.tight_layout()
    fig.savefig(path, dpi=70)


if __name__ == '__main__':
    out, *files = sys.argv[1:]
    rows = [(os.path.basename(p), *measure(p)) for p in files]
    if out != '-':
        draw(rows, out)
