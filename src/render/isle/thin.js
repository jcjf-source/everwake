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
  // The earlier point stands for both, so that one pass forward settles who stands for whom.
  const join = (a, b) => {
    if (a < b) piece[b] = a;
    else piece[a] = b;
  };
  for (let i = 0; i < index.length; i += 3) {
    join(first(index[i]), first(index[i + 1]));
    join(first(index[i + 1]), first(index[i + 2]));
  }
  const low = new Float32Array(position), high = new Float32Array(position), stays = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const p = piece[i] = piece[piece[i]], q = 3 * p;
    if (keep(i)) stays[p] = 1;
    if (p === i || stays[p]) continue;
    for (let k = 0; k < 3; k++) {
      const v = position[j + k];
      if (v < low[q + k]) low[q + k] = v;
      else if (v > high[q + k]) high[q + k] = v;
      if (high[q + k] - low[q + k] >= least) stays[p] = 1;
    }
  }
  const kept = new index.constructor(index.length);
  let m = 0;
  for (let i = 0; i < index.length; i += 3) {
    if (!stays[piece[index[i]]]) continue;
    kept[m++] = index[i];
    kept[m++] = index[i + 1];
    kept[m++] = index[i + 2];
  }
  return kept.slice(0, m);
}
