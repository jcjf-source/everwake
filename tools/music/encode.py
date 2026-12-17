"""MP3, with the header that tells a player how much of it is padding.

`lameenc` (LAME) writes the frames. An encoder starts late and ends on a whole frame, so a decoder that
is not told gives back a little silence at both ends; the `Info` frame written here says how much, and
browsers then return exactly the samples that went in, which is what makes a loop point exact.
"""
from pathlib import Path

import lameenc
import numpy as np

RATE = 44100
KBPS = 160
DELAY = 576   # LAME's own delay; a decoder adds 529 and knows it.
FRAME = 1152
SAMPLES = (
    'Cello and guitar samples adapted from tonejs-instruments by Nicholaus P. Brosowsky '
    '(https://github.com/nbrosowsky/tonejs-instruments), CC BY 3.0 '
    '(https://creativecommons.org/licenses/by/3.0/). Retuned, edited, layered and mixed. '
    'VSCO 2 CE and VCSL orchestral samples by Versilian Studios, CC0.'
)


def credits(title):
    """ID3v2.3. Keep attribution with each file, outside the gapless MPEG stream."""
    def frame(tag, value):
        return tag + len(value).to_bytes(4, 'big') + b'\0\0' + value

    body = (frame(b'TIT2', b'\0' + title.encode('latin-1'))
            + frame(b'TALB', b'\0Everwake')
            + frame(b'COMM', b'\0eng\0' + SAMPLES.encode('ascii')))
    size = bytes((len(body) >> shift) & 127 for shift in (21, 14, 7, 0))
    return b'ID3\x03\0\0' + size + body


def crc16(data):
    crc = 0
    for b in data:
        crc ^= b
        for _ in range(8):
            crc = (crc >> 1) ^ 0xA001 if crc & 1 else crc >> 1
    return crc


def frames(data):
    """Where each frame starts, and its header. (MPEG 1 layer III, constant rate.)"""
    table = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
    at, out = 0, []
    while at + 4 <= len(data):
        assert data[at] == 0xFF and data[at + 1] & 0xE0 == 0xE0, f'no frame at {at}'
        out.append(at)
        at += 144 * table[data[at + 2] >> 4] * 1000 // RATE + (data[at + 2] >> 1 & 1)
    return out


def mp3(x, path, kbps=KBPS):
    enc = lameenc.Encoder()
    enc.set_bit_rate(kbps)
    enc.set_in_sample_rate(RATE)
    enc.set_channels(2)
    enc.set_quality(2)
    x = x / 0.95  # (LAME turns its input down by this much.)
    pcm = (np.clip(x.T, -1, 1) * 32767 + np.random.default_rng(0).triangular(-1, 0, 1, x.T.shape)).round().clip(-32768, 32767).astype('<i2')
    data = bytes(enc.encode(pcm.tobytes())) + bytes(enc.flush())
    starts = frames(data)
    padding = len(starts) * FRAME - DELAY - x.shape[1]
    assert 0 <= padding < 4096, padding
    # The Info frame: a silent frame of the same shape, whose data is this header.
    head = bytearray(data[:4])
    head[2] &= 0xFD  # (no padding byte)
    head[1] |= 1     # (no checksum)
    size = 144 * kbps * 1000 // RATE
    body = bytearray(size)
    body[:4] = head
    at = 4 + 32
    body[at:at + 4] = b'Info'
    body[at + 4:at + 8] = (0xF).to_bytes(4, 'big')
    body[at + 8:at + 12] = len(starts).to_bytes(4, 'big')
    total = size + len(data)
    body[at + 12:at + 16] = total.to_bytes(4, 'big')
    for i in range(100):
        body[at + 16 + i] = min(255, (size + starts[len(starts) * i // 100]) * 256 // total)
    body[at + 116:at + 120] = (50).to_bytes(4, 'big')
    lame = at + 120
    body[lame:lame + 9] = b'LAME3.100'
    body[lame + 9] = 0x01  # constant rate
    body[lame + 20] = min(255, kbps)
    body[lame + 21:lame + 24] = (DELAY << 12 | padding).to_bytes(3, 'big')
    body[lame + 28:lame + 32] = total.to_bytes(4, 'big')
    body[lame + 34:lame + 36] = crc16(body[:lame + 34]).to_bytes(2, 'big')
    tag = credits(Path(path).stem)
    with open(path, 'wb') as f:
        f.write(tag + bytes(body) + data)
    return len(tag) + total
