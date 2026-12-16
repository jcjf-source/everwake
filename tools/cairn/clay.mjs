/**
 * Small offline sculpting kit for the Cairn. Units are metres, +y is up and
 * +z faces the camera. Faces share vertices by position, paint and surface.
 * Only the baked glTF travels to the game.
 */
const PI = Math.PI, TAU = 2 * PI;
const { sin, cos, sqrt, max, min, hypot } = Math;
let seed = 0xceed;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const range = (a, b) => a + (b - a) * random();
const pick = items => items[Math.floor(random() * items.length)];
const clamp = (n, lo = 0, hi = 1) => min(hi, max(lo, n));
const step = (lo, hi, n) => {
  const t = clamp((n - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};
const v = (x = 0, y = 0, z = 0) => [x, y, z];
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const length = a => hypot(...a);
const unit = a => scale(a, 1 / (length(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => plus(scale(a, 1 - t), scale(b, t));
const rgb = n => Array.isArray(n) ? n : [n >> 16, (n >> 8) & 255, n & 255];
const tint = (color, f) => scale(rgb(color), f);
const vary = (color, spread = .13) => tint(color, range(1 - spread, 1 + spread));
const arc = (c, r, a, h = 0) => plus(c, [cos(a) * r, h, sin(a) * r]);
const up = v(0, 1, 0);
// The three material values starting at lesson are the three learnable ranks.
const M = { rock: 0, earth: 1, grass: 2, x: 3, y: 4, z: 5, light: 6, needle: 7, metal: 8, leaf: 9, cloth: 10, glyph: 11, coat: 12, lamp: 13, heart: 14, gem: 15, lesson: 16 };
const pieces = new Map();
const points = [], shades = [];
const vertices = new Map();
let indices;
let pose = x => x;
const world = p => pose(p);
function piece(name, build) {
  const old = indices;
  if (!pieces.has(name)) pieces.set(name, []);
  indices = pieces.get(name);
  build();
  indices = old;
}
function local(c, yaw, build, s = 1) {
  const old = pose, a = cos(yaw) * s, b = sin(yaw) * s;
  pose = ([x, y, z]) => old([c[0] + x * a + z * b, c[1] + y * s, c[2] + z * a - x * b]);
  build();
  pose = old;
}
const byte = n => clamp(Math.round(n), 0, 255);
function point(p, color, mat, cut = 0) {
  const [x, y, z] = pose(p).map(n => Math.round(n * 10000));
  const [r, g, b] = rgb(color).map(byte);
  const key = `${x}/${y}/${z}/${(r << 16) | (g << 8) | b}/${mat}/${cut}`;
  const index = vertices.get(key);
  if (index !== undefined) return index;
  const i = points.length;
  vertices.set(key, i);
  points.push([x / 10000, y / 10000, z / 10000]);
  shades.push([r, g, b, mat, cut]);
  return i;
}
function face(ia, ib, ic) {
  if (ia !== ib && ib !== ic && ic !== ia) indices.push(ia, ib, ic);
}
function tri(a, b, c, col, mat = M.rock) {
  const ia = point(a, col, mat), ib = point(b, col, mat), ic = point(c, col, mat);
  if (ia !== ib && ib !== ic && ic !== ia) indices.push(ia, ib, ic);
}
function quad(a, b, c, d, col, mat = M.rock) {
  tri(a, b, c, col, mat);
  tri(a, c, d, col, mat);
}
function cap(loop, col, mat) {
  for (let i = 2; i < loop.length; i++) tri(loop[0], loop[i - 1], loop[i], col, mat);
}
function bridge(lo, hi, col, mat) {
  for (let i = 0; i < lo.length; i++) {
    const n = (i + 1) % lo.length;
    quad(lo[i], lo[n], hi[n], hi[i], col, mat);
  }
}
function loft(loops, col, mat = M.rock, ends = true) {
  if (ends) cap(loops[0], col, mat);
  for (let i = 1; i < loops.length; i++) bridge(loops[i - 1], loops[i], col, mat);
  if (ends) cap(loops.at(-1), col, mat);
}
function box(c, w, h, d, col, mat = M.rock, b = 0) {
  const [x, y, z] = c, X = w / 2, Y = h / 2, Z = d / 2;
  const f = min(b, X * .8, Y * .8, Z * .8);
  const ring = (y, dx, dz, cut = 0) => (cut ? [
    [-dx + cut, -dz], [dx - cut, -dz], [dx, -dz + cut], [dx, dz - cut],
    [dx - cut, dz], [-dx + cut, dz], [-dx, dz - cut], [-dx, -dz + cut],
  ] : [[-dx, -dz], [dx, -dz], [dx, dz], [-dx, dz]]).map(([i, j]) => [x + i, y, z + j]);
  if (f) loft([ring(y - Y, X - f, Z - f, f * .18), ring(y - Y + f, X, Z, f), ring(y + Y - f, X, Z, f), ring(y + Y, X - f, Z - f, f * .18)], col, mat);
  else loft([ring(y - Y, X, Z), ring(y + Y, X, Z)], col, mat);
}
function axis(a, b) {
  const w = unit(minus(b, a));
  const u = unit(cross(w, Math.abs(w[1]) > .99 ? [0, 0, 1] : up));
  return [u, unit(cross(u, w))];
}
function beam(a, b, w, d, col, mat = woodAxis(a, b)) {
  const [u, t] = axis(a, b);
  const corners = p => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, r]) => plus(plus(p, scale(u, s * w / 2)), scale(t, r * d / 2)));
  loft([corners(a), corners(b)], col, mat);
}
function woodAxis(a, b) {
  const [x, y, z] = minus(world(a), world(b)).map(Math.abs);
  return y > max(x, z) ? M.y : x > z ? M.x : M.z;
}
function rod(a, b, r, s, col, mat = M.y, n = 8, closed = true) {
  const [u, t] = axis(a, b);
  const circle = (p, r) => Array.from({ length: n }, (_, i) => plus(plus(p, scale(u, r * cos(i * TAU / n))), scale(t, r * sin(i * TAU / n))));
  loft([circle(a, r), circle(b, s)], col, mat, closed);
}
function line(nodes, r, col, mat = M.metal, n = 5) {
  for (let i = 1; i < nodes.length; i++) rod(nodes[i - 1], nodes[i], r, r, col, mat, n, false);
}
function lump(c, w, h, d, col, mat = M.rock, n = 7, rough = .18) {
  const [x, y, z] = c, spin = range(0, TAU);
  const rings = [[-.68, .72], [.15, 1], [.83, .63]].map(([k, s]) => Array.from({ length: n }, (_, i) => {
    const t = i * TAU / n + spin + range(-rough, rough);
    const r = s * range(1 - rough, 1 + rough);
    return [x + w * cos(t) * r, y + h * (k + range(-rough, rough)), z + d * sin(t) * r];
  }));
  loft(rings, col, mat);
}
function chip(c, w, h, d, col, mat = M.rock) {
  const [x, y, z] = c, a = [x, y - h, z], b = [x + w, y, z], f = [x, y, z + d], g = [x - w, y, z], l = [x, y, z - d], top = [x, y + h, z];
  tri(a, b, f, col, mat);
  tri(a, f, g, col, mat);
  tri(a, g, l, col, mat);
  tri(a, l, b, col, mat);
  tri(top, b, f, col, mat);
  tri(top, f, g, col, mat);
  tri(top, g, l, col, mat);
  tri(top, l, b, col, mat);
}

export {
  PI, TAU, sin, cos, sqrt, max, min, hypot, random, range, pick, clamp, step, v, plus, minus, scale, length, unit, cross, mix, rgb, tint, vary, arc, up,
  M, pieces, points, shades, world, piece, local, point, face, tri, quad, cap, bridge, loft, box, beam, rod, line, lump, chip,
};
