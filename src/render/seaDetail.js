/** Two tiles shared by every view of the Reach: the wind's waves and the foam.
 *
 * Waves: an ocean spectrum turned into a height field, with its crests drawn together as a real sea's
 * are. Red and green are the slope (over SLOPE_RANGE, for a slope whose variance is 1), blue the
 * height, alpha the squared slope. A mip level averages all four, so what alpha has over the slope
 * squared is the roughness of the waves too small to see from there (`seaWaves` below).
 *
 * Foam: red is lace (holes ringed by threads), green its fine bubbles, blue broad patches. Each is
 * spread evenly over 0 … 1, so `step(1 - cover, red)` covers just that share of the water.
 */
import * as THREE from '../vendor/three.module.min.js';
import { createRng } from '../core/rng.js';

const N = 256;
const MASK = N - 1;
export const SLOPE_RANGE = 3.2;
export const SQUARE_RANGE = 8;

/** In-place inverse FFT of `count` points from `at`, `stride` apart. */
function transform(re, im, at, stride) {
  for (let i = 1, j = 0; i < N; ++i) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = at + i * stride, b = at + j * stride;
      let t = re[a]; re[a] = re[b]; re[b] = t;
      t = im[a]; im[a] = im[b]; im[b] = t;
    }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, turn = Math.PI * 2 / size;
    for (let k = 0; k < half; ++k) {
      const c = Math.cos(turn * k), s = Math.sin(turn * k);
      for (let i = k; i < N; i += size) {
        const a = at + i * stride, b = a + half * stride;
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y;
        re[a] += x; im[a] += y;
      }
    }
  }
}

function transform2(re, im) {
  for (let i = 0; i < N; ++i) transform(re, im, i * N, 1);
  for (let i = 0; i < N; ++i) transform(re, im, i, N);
}

function sample(field, x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const a = (j & MASK) * N, b = ((j + 1) & MASK) * N, l = i & MASK, r = (i + 1) & MASK;
  return (field[a + l] * (1 - f) + field[a + r] * f) * (1 - g) + (field[b + l] * (1 - f) + field[b + r] * f) * g;
}

/** The wave tile's bytes. The wind blows along +v. */
export function waveBytes() {
  const random = createRng(7331).next;
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(Math.PI * 2 * random());
  const make = () => new Float64Array(N * N);
  // Two real fields travel in one transform: height + i·0, and the two horizontal shifts as x + i·y.
  const re = make(), im = make(), dr = make(), di = make();
  for (let j = 0; j < N; ++j) {
    for (let i = 0; i < N; ++i) {
      const u = i < N / 2 ? i : i - N, v = j < N / 2 ? j : j - N;
      const k = Math.hypot(u, v);
      const a = normal(), b = normal();
      if (k < 2 || k > 100) continue;
      const along = v / k;
      // Energy falls as k^-4. Most of it runs with the wind; the ripples spread wider than the waves.
      const spread = .10 + .90 * along * along * (along > 0 ? 1 : .25);
      const size = Math.pow(k, -2) * Math.sqrt(spread) * Math.exp(-((k / 74) ** 2)) * (1 - Math.exp(-((k / 3.2) ** 4)));
      const at = j * N + i;
      re[at] = a * size; im[at] = b * size;
    }
  }
  // Keep the real part: pair each wave with its mirror.
  const hr = make(), hi = make();
  for (let j = 0; j < N; ++j) {
    for (let i = 0; i < N; ++i) {
      const at = j * N + i, to = ((N - j) & MASK) * N + ((N - i) & MASK);
      hr[at] = re[at] + re[to]; hi[at] = im[at] - im[to];
      const u = i < N / 2 ? i : i - N, v = j < N / 2 ? j : j - N, k = Math.hypot(u, v) || 1;
      // shift = i·k̂·h for each axis; packed as X + iY.
      const xr = -hi[at] * u / k, xi = hr[at] * u / k, yr = -hi[at] * v / k, yi = hr[at] * v / k;
      dr[at] = xr - yi; di[at] = xi + yr;
    }
  }
  transform2(hr, hi);
  transform2(dr, di);
  // Draw the water in towards the crests as far as the steepest can bear.
  let most = 0;
  let sum = 0;
  for (let j = 0; j < N; ++j) for (let i = 0; i < N; ++i) {
    const at = j * N + i;
    const pinch = (dr[at] - dr[j * N + ((i + 1) & MASK)]) + (di[at] - di[((j + 1) & MASK) * N + i]);
    most = Math.max(most, pinch);
    sum += pinch * pinch;
  }
  const chop = Math.min(.95 / most, .42 / Math.sqrt(sum / (N * N)));
  const h = make();
  for (let j = 0; j < N; ++j) for (let i = 0; i < N; ++i) {
    let x = i, y = j;
    for (let n = 0; n < 5; ++n) {
      const sx = sample(dr, x, y), sy = sample(di, x, y);
      x = i - chop * sx; y = j - chop * sy;
    }
    h[j * N + i] = sample(hr, x, y);
  }
  const sx = make(), sy = make();
  let slopes = 0, heights = 0;
  for (let j = 0; j < N; ++j) for (let i = 0; i < N; ++i) {
    const at = j * N + i;
    sx[at] = h[j * N + ((i + 1) & MASK)] - h[j * N + ((i - 1) & MASK)];
    sy[at] = h[((j + 1) & MASK) * N + i] - h[((j - 1) & MASK) * N + i];
    slopes += sx[at] ** 2 + sy[at] ** 2;
    heights += h[at] ** 2;
  }
  const s = 1 / Math.sqrt(slopes / (N * N)), tall = 1 / Math.sqrt(heights / (N * N));
  const out = new Uint8ClampedArray(N * N * 4);
  for (let at = 0; at < N * N; ++at) {
    const x = sx[at] * s, y = sy[at] * s;
    out[at * 4] = 127.5 + 127.5 * x / SLOPE_RANGE;
    out[at * 4 + 1] = 127.5 + 127.5 * y / SLOPE_RANGE;
    out[at * 4 + 2] = 127.5 + 127.5 * h[at] * tall / 3;
    out[at * 4 + 3] = 255 * (x * x + y * y) / SQUARE_RANGE;
  }
  return new Uint8Array(out.buffer);
}

/** Distances to the nearest and next nearest of `cells`² scattered points, at every pixel of the tile. */
function cellular(cells, random) {
  const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; ++i) { px[i] = random(); py[i] = random(); }
  const wrap = n => (n + cells) % cells;
  return (x, y) => {
    const u = x * cells, v = y * cells, i = Math.floor(u), j = Math.floor(v);
    let a = 9, b = 9;
    for (let q = -1; q <= 1; ++q) for (let p = -1; p <= 1; ++p) {
      const at = wrap(j + q) * cells + wrap(i + p);
      const d = Math.hypot(i + p + px[at] - u, j + q + py[at] - v);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return b - a;
  };
}

/** Rank the values, so each byte is as common as the next. */
function level(field) {
  let low = Infinity, high = -Infinity;
  for (const v of field) { if (v < low) low = v; if (v > high) high = v; }
  const bins = new Uint32Array(4096), k = 4095 / (high - low);
  for (const v of field) bins[(v - low) * k | 0]++;
  let total = 0;
  const rank = Float32Array.from(bins, n => { total += n; return (total - n / 2) / field.length; });
  return field.map(v => rank[(v - low) * k | 0]);
}

/** The foam tile's bytes. */
export function foamBytes() {
  const random = createRng(4219).next;
  const waves = Array.from({ length: 26 }, () => {
    const f = 1 + Math.floor(random() * 5), a = random() * Math.PI * 2;
    return [Math.round(f * Math.cos(a)), Math.round(f * Math.sin(a)), random() * Math.PI * 2, 1 / (.6 + f)];
  });
  const TAU = Math.PI * 2;
  const soft = (x, y, from, to) => {
    let v = 0;
    for (let i = from; i < to; ++i) { const [a, b, p, s] = waves[i]; v += s * Math.sin(TAU * (a * x + b * y) + p); }
    return v;
  };
  const big = cellular(9, random), mid = cellular(21, random), small = cellular(52, random);
  const lace = new Float32Array(N * N), bubbles = new Float32Array(N * N), broad = new Float32Array(N * N);
  for (let j = 0; j < N; ++j) for (let i = 0; i < N; ++i) {
    const x = i / N, y = j / N, at = j * N + i;
    // Stirred, so that the holes are stretched and torn rather than round.
    const wx = x + .021 * soft(x, y, 0, 9), wy = y + .021 * soft(x, y, 9, 18);
    const inside = (v) => v - Math.floor(v);
    const a = inside(wx), b = inside(wy);
    const patch = soft(x, y, 14, 26);
    const fine = small(a, b);
    const thread = Math.exp(-7.5 * big(a, b)) + .72 * Math.exp(-6 * mid(a, b)) + .42 * Math.exp(-4.5 * fine);
    lace[at] = thread + .23 * patch;
    bubbles[at] = Math.exp(-3 * fine) + .3 * random();
    broad[at] = patch;
  }
  const r = level(lace), g = level(bubbles), b = level(broad);
  const out = new Uint8Array(N * N * 4);
  for (let at = 0; at < N * N; ++at) {
    out[at * 4] = r[at] * 255; out[at * 4 + 1] = g[at] * 255; out[at * 4 + 2] = b[at] * 255; out[at * 4 + 3] = 255;
  }
  return out;
}

const baked = {};
/** The bytes worked out so far, for another page of the game to start from (the sea battle's frame: ui/crewOrders.js). */
export const seaTiles = () => ({ ...baked });
/** Take the tiles another page has baked. What is missing or not a tile is baked here as usual. */
export function seedTiles(tiles) {
  for (const kind of ['waves', 'foam']) {
    // (A copy: the page they came from may be gone before this one.)
    if (tiles?.[kind]?.length === N * N * 4) baked[kind] ??= new Uint8Array(tiles[kind]);
  }
}
function tile(kind, bake, anisotropy) {
  const map = new THREE.DataTexture(baked[kind] ??= bake(), N, N, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  // Water is nearly always seen edge on, where plain mip levels smear it into bands.
  map.anisotropy = anisotropy;
  map.needsUpdate = true;
  return map;
}
/** Each renderer needs its own texture. The bytes are worked out once. */
export const waveTile = (sharp = 2) => tile('waves', waveBytes, sharp);
export const foamTile = (sharp = 2) => tile('foam', foamBytes, sharp);

/** GLSL. `seaWaves` adds one layer of the wave tile to a sum of slope (xy), height (z) and unseen roughness (w). */
export const seaWaves = `
vec4 seaWaves(sampler2D tile, vec2 p, float turn, float span, float speed, float steep, float t) {
  float c = cos(turn), s = sin(turn);
  vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
  vec4 v = texture2D(tile, (q - vec2(0., speed*t)) / span);
  vec2 slope = (v.xy*2. - 1.) * ${SLOPE_RANGE.toFixed(1)};
  float unseen = max(0., v.w*${SQUARE_RANGE.toFixed(1)} - dot(slope,slope));
  return vec4(vec2(c*slope.x + s*slope.y, c*slope.y - s*slope.x)*steep, (v.z*2.-1.), unseen*steep*steep);
}
// The same layer, only worked out nearer than its reach. Beyond, all of it is too small to see: roughness alone.
vec4 seaWavesNear(sampler2D tile, vec2 p, float turn, float span, float speed, float steep, float t, float away, float reach) {
  vec4 far = vec4(0.,0.,0.,steep*steep);
  if (away > reach) return far;
  return mix(seaWaves(tile,p,turn,span,speed,steep,t), far, smoothstep(.55*reach,reach,away));
}
// How much a rough sea mirrors, over all the slopes in the pixel (Bruneton, Neyret and Holzschuch, 2010).
float seaFresnel(float facing, float spread) {
  return .02 + .98*pow(1.-facing, 5.*exp(-2.69*spread)) / (1. + 22.7*pow(spread,1.5));
}
// Share of the pixel's facets that throw a light at the eye: a Beckmann lobe over their slopes.
float seaGlint(vec3 n, vec3 h, float variance) {
  float c = max(.02, dot(n,h));
  float c2 = c*c;
  return exp(-(1.-c2)/(c2*variance)) / (variance*c2*c2);
}
// Foam covering this share of the water, in lace that thickens to a solid sheet.
float seaFoam(vec4 lace, float cover) {
  float edge = 1.-cover;
  return smoothstep(edge-.10, edge+.34, lace.r*.8 + lace.g*.2) * smoothstep(0.,.07,cover);
}
`;
