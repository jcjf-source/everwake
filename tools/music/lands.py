"""Country, Wake and homecoming variations. See README.md for sample sources."""
import argparse
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf
import pyloudnorm as loud
from encode import mp3, RATE
import sampler

assets = Path('src/audio/assets')
# Each variation keeps its own seed, score and instrumentation so changing
# the order or rendering one piece alone never changes another recording.
# Score: tempo, tonic relative to C, bass movement, call, title texture
# (time, root), bell partials, drum pattern. Parts: soloist, answering
# section, rhythm of the call, harp arpeggio.
pieces = {
    'Under the Boughs': (
        501,
        (68, 0, '05632046', '42754321', (9, 0), (1, 2, 3, 5), [0]),
        ('flute', 'violins', [0, 2.5, 3], [0, 4, 7, 9]),
    ),
    'Cinders in the Crown': (
        502,
        (82, 2, '02563046', '13245742', (28, 0), (1, 2, 4.01, 6), [0, 2.5]),
        ('cellos', 'horn', [0, 1.5, 2, 3.5], [0, 7, 4, 2, 4, 7]),
    ),
    'Bells Below Water': (
        503,
        (58, -2, '03510364', '75424120', (15, 0), (1, 2.003, 2.99, 5.1), [0, 3]),
        ('oboe', 'choir', [.5, 3], [7, 4, 2]),
    ),
    'The Unquiet Cairns': (
        504,
        (64, -3, '04653064', '04206542', (22, 0), (1, 3, 5, 7), [0, 1.5, 3]),
        ('horn', 'cellos', [0, 1, 3], []),
    ),
    'A Sky of Embers': (
        505,
        (76, -1, '05043654', '01457213', (32, 0), (1, 2, 3.02, 4), [0, 1.5, 2]),
        ('cellos', 'violins', [0, 2, 2.5, 3], [0, 4, 2]),
    ),
    'White Horizon': (
        506,
        (60, 3, '02653026', '75467241', (10, 0), (1, 2, 4, 8), [0]),
        ('violins', 'flute', [0, 3.5], [9, 7, 4, 2]),
    ),
    'Where Shadows Root': (
        507,
        (70, -2, '03051064', '42103142', (19, 0), (1, 2.01, 3, 6), [0, 2.5, 3]),
        ('choir', 'oboe', [0, 1.5, 3], [0, 2, 7, 4, 7]),
    ),
    'The Tide Ascends': (
        508,
        (88, 0, '00563054', '02457142', (88, 0), (1, 2, 3, 4), [0, 1.5, 2, 3.5]),
        ('violins', 'horn', [0, 1.5, 2, 3], [0, 4, 7, 9, 7, 4]),
    ),
    'Riven Earth': (
        509,
        (104, 0, '05063014', '75104210', (206, 0), (1, 3, 4, 5), [0, .75, 1.5, 2, 3, 3.5]),
        ('horn', 'choir', [0, .75, 1.5, 3], []),
    ),
    'A Fire Kept': (
        510,
        (66, 0, '05231430', '42543210', (8, 0), (1, 2, 4, 5), []),
        ('oboe', 'flute', [0, 2, 3.5], [0, 4, 7, 9, 7, 4]),
    ),
}


def render(name, source, output=assets):
    seed, score, parts = pieces[name]
    bpm, shift, roots, call, (start, base), partials, hits = score
    lead, answer, rhythm, arp = parts
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    rate = RATE // 2
    length = round(128 * beat * rate)
    mix = np.zeros((2, length))
    home = name == 'A Fire Kept'
    wake = name in ('The Tide Ascends', 'Riven Earth')
    scale = [0, 2, 4, 5, 7, 9, 11] if home else [0, 2, 3, 5, 7, 8, 10]

    def pitch(d):
        return 60 + shift + scale[d % 7] + 12 * (d // 7)

    def place(at, wave, level, pan=0):
        i = round(at * beat * rate)
        n = min(len(wave), length - i)
        mix[:, i:i+n] += wave[:n] * level * np.sqrt([[1-pan], [1+pan]])

    def play(at, instrument, degree, beats, level, pan, joined=False):
        midi = pitch(degree)
        if instrument in ('cellos', 'horn'):
            midi -= 12
        if instrument == 'harp':
            audio, pre = sampler.struck('harp.sus', midi, .62, rng, seconds=beats*beat)
        else:
            key = 'choir.hum' if instrument == 'choir' and not wake else instrument+'.sus'
            audio, pre = sampler.held(key, midi, beats*beat, [.46, .73, .58], rng,
                                      legato=joined, release=.34)
        audio = signal.resample_poly(audio, 1, 2, axis=1)
        offset = round(at*beat*rate) - pre//2
        i = max(offset, 0)
        end = min(offset+audio.shape[1], length)
        mix[:, i:end] += audio[:, i-offset:end-offset] * level * np.sqrt([[1-pan], [1+pan]])

    def voice(at, d, beats, level, kind, pan):
        dur = beats * beat
        t = np.arange(round(dur * rate)) / rate
        f = 440 * 2 ** ((pitch(d) - 69) / 12)
        phase = 2 * np.pi * t * f
        if kind == 'bell':
            y = sum(np.sin(phase * h) * np.exp(-(1.4 + j) * t / dur) / (1+j)**1.6
                    for j, h in enumerate(partials))
            attack = .009
        else:
            attack = .42 if kind == 'bow' else .085
            y = 0
            for detune in [-.004, 0, .003]:
                p = phase * (1 + detune) + rng.uniform(0, 6) + .11*np.sin(t*29 + rng.random()*4)
                y += sum(np.sin(p*h) / h**1.45 for h in range(1, 10)) / 2
            if kind == 'pulse':
                y *= np.exp(-4*t/dur)
        env = np.minimum(1, t/attack) * np.clip((dur-t) / min(dur*.48, .75), 0, 1)
        place(at, y*env, level, pan)

    # A sustained open fifth sampled from the title, repitched with each bass change.
    # Keep the resonances of the original recording behind the new parts.
    bed = source[round(start*rate):round((start+13)*rate)]
    bed = bed / bed.std()
    for bar in range(32):
        section, k = divmod(bar, 8)
        root = int(roots[k])
        at = 4 * bar
        swell = [.58, .82, 1, .72][section]
        if wake:
            swell = .72 + .28 * np.sin(bar*np.pi/32)
        n = int(4.6 * beat * rate)
        ratio = 2 ** ((pitch(root)-60-base)/12)
        t = np.arange(n)
        sample = np.interp(t * ratio, np.arange(len(bed)), bed, right=0)
        place(at, sample*np.sin(np.pi*t/n)**1.4, (.16 if home else .42)*swell)
        voice(at, root-14, 4.4, (.24 if home else .56)*swell, 'bow', 0)
        play(at, 'cellos', root-7, 3.95, .85*swell, .18)
        for j, step in enumerate([0, 4, 2]):
            if j == 2 and section == 0:
                continue
            d = (root+step+3) % 7 - 3
            voice(at+.09*j, d, 4.75, .15*swell, 'bow', [-.45,.45,.1][j])
        # The upper line passes from struck metal to a bowed answer.
        a, b = int(call[k]), int(call[(k+1)%8])
        if section == 3:
            a, b = b, a
        voice(at+.12, a, 3.8, .32, 'bell', -.24)
        if section in (1, 2) or k%2:
            voice(at+2.5, b, 1.9, .31, 'bell', .38)
        if k not in (3, 7) or section == 2:
            pattern = rhythm if k%2 == 0 or wake else [0, 2.5]
            # Resolve the first long note onto a nearby chord tone.
            chord = [root+j for j in (-7, -5, -3, 0, 2, 4, 7)]
            first = min(chord, key=lambda n: abs(n-a))
            notes = [first, first+(1 if b > first else -1), a, b]
            for j, pos in enumerate(pattern):
                until = pattern[j+1] if j+1 < len(pattern) else 3.97
                play(at+pos, answer if section == 1 else lead, notes[j],
                     until-pos, .94*swell, -.24, j > 0)
        if section == 2 or k in (3, 7):
            play(at, 'violins' if lead != 'violins' else 'choir', (root+4)%7,
                 3.75, .72*swell, .34)
        if arp and (home or section in (0, 2) or k%2):
            for j, note in enumerate(arp):
                play(at+j*4/len(arp), 'harp', root+note-7, 2.4, .54*swell, .35)
        if wake or (section == 2 and not home):
            for j in range(8 if wake else 4):
                voice(at+j*(.5 if wake else 1), root-7+[0,4,2,4][j%4], .72, .32, 'pulse', (-1)**j*.32)
        if wake or section in (1, 2) or k == 0:
            for j, offset in enumerate(hits):
                t = np.arange(rate*2)/rate
                skin = np.sin(2*np.pi*(49*t-3*np.exp(-t*25)))
                noise = signal.sosfilt(signal.butter(2, 850, fs=rate, output='sos'), rng.normal(size=len(t)))
                drum = (skin*np.exp(-4*t)+noise*np.exp(-9*t))*np.minimum(1, t*150)
                place(at+offset, drum, swell*(1.55 if j==0 else .82))
    for channel in mix:
        t = np.arange(3*rate)/rate
        ir = signal.lfilter([1], [1,-.82], rng.normal(size=len(t)))*np.exp(-2*t)
        channel += signal.oaconvolve(channel, ir/np.linalg.norm(ir))[:length]*.32
    mix *= np.clip(np.arange(length)/(rate*.09), 0, 1)
    mix *= np.clip(np.arange(length)[::-1]/(rate*3), 0, 1)
    x = signal.resample_poly(mix, 2, 1, axis=1)
    meter = loud.Meter(RATE)
    x = np.tanh(x / (4*x.std()))
    x *= 10**((-17-meter.integrated_loudness(x.T))/20)
    path = output / (name+'.mp3')
    mp3(x, path)
    decoded, sr = sf.read(path)
    print(name, sr, round(meter.integrated_loudness(decoded), 2), round(abs(decoded).max(), 3), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('samples', help='Directory from fetch_samples.py')
    parser.add_argument('names', nargs='*', help='Titles to render (default all)')
    parser.add_argument('--out', type=Path, default=assets, help='Output directory (default game assets)')
    args = parser.parse_args()
    unknown = set(args.names).difference(pieces)
    if unknown:
        parser.error('Unknown titles: ' + ', '.join(sorted(unknown)))
    args.out.mkdir(parents=True, exist_ok=True)
    sampler.set_library(args.samples)
    title, sr = sf.read(assets / 'Awakening of the Deep.mp3')
    source = signal.resample_poly(title.mean(axis=1), RATE//2, sr)
    for name in args.names or pieces:
        render(name, source, args.out)
