/** The triangles of a mesh that belong to something at least `least` metres long, high or deep: another index over the
 * same points. A piece is whatever hangs together by points in the same place. `keep(point)` spares a piece, however
 * small. For the picture in the water, which is small, dim and broken up by the waves. */
export function large(position, index, least, keep = () => false) {
  const n = position.length / 3, piece = new Uint32Array(n);
  let bits = 10;
  while (1 << bits < 2 * n) bits++;
  // Points in one place count as one: the first of them, found by hash.
  const slots = new Uint32Array(1 << bits), mask = (1 << bits) - 1, bytes = new Int32Array(position.buffer, position.byteOffset, position.length);
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const x = bytes[j], y = bytes[j + 1], z = bytes[j + 2];
    let h = Math.imul(Math.imul(Math.imul(x, 0x9e3779b1) ^ y, 0x85ebca6b) ^ z, 0xc2b2ae35) >>> 32 - bits, k;
    while ((k = slots[h]) && !(bytes[3 * k - 3] === x && bytes[3 * k - 2] === y && bytes[3 * k - 1] === z)) h = h + 1 & mask;
    piece[i] = (slots[h] ||= i + 1) - 1;
  }
  const first = (i) => {
    while (piece[i] !== i) i = piece[i] = piece[piece[i]];
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = first(index[i]);
    piece[first(index[i + 1])] = a;
    piece[first(index[i + 2])] = a;
  }
  const low = new Float32Array(position.length).fill(Infinity), high = new Float32Array(position.length).fill(-Infinity), spared = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = first(i);
    for (let k = 0; k < 3; k++) {
      const v = position[3 * i + k];
      if (v < low[3 * p + k]) low[3 * p + k] = v;
      if (v > high[3 * p + k]) high[3 * p + k] = v;
    }
    if (keep(i)) spared[p] = 1;
  }
  return index.filter((_, i) => {
    const p = first(index[i - i % 3]);
    return spared[p] || Math.max(high[3 * p] - low[3 * p], high[3 * p + 1] - low[3 * p + 1], high[3 * p + 2] - low[3 * p + 2]) >= least;
  });
}
