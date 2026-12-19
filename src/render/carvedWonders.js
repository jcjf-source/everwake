/**
 * The living figures of the singing grounds. One merged mesh per key,
 * built on first sight in the same kit as the shrines and great gates.
 * Small alone, they have an entire clearing when a traveller nears.
 */
import * as THREE from '../vendor/three.module.min.js';

const PI = Math.PI;
const sides = [-1, 1];

export function carvedWonders({ C, part, ico, cone, cyl, octa, torus, box }) {
  const up = new THREE.Vector3(0, 1, 0);
  const gold = C(253, 189, 77);
  const brass = C(181, 105, 53);
  const coal = C(43, 34, 51);
  const ice = C(135, 227, 255);
  const bone = C(255, 240, 197);
  const jade = C(103, 249, 206);
  const pearl = C(243, 249, 255);
  const amethyst = C(204, 153, 253);

  /** A tapered piece between two joints. */
  function stem(a, b, start, end, colour, glow = 0) {
    const p = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(p);
    const mid = p.addScaledVector(d, 0.5);
    const g = cyl(end, start, d.length(), 0, 0, 0, { seg: 6 });
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    return part(g.translate(mid.x, mid.y, mid.z), colour, glow);
  }

  /** A white deer in mid-stride. The light forks out through the tines. */
  function hind(silver) {
    const milk = silver ? C(142, 196, 232) : C(240, 245, 226);
    const dusk = silver ? C(79, 123, 176) : C(150, 192, 198);
    const trim = silver ? ice : gold;
    const pale = silver ? pearl : bone;
    const eye = C(44, 30, 27);
    const out = [
      part(ico(0.264, 0.122, 0.105, -0.06, 0.46, 0, 1), milk, 0.3),
      part(ico(0.124, 0.145, 0.115, -0.236, 0.46, 0, 1), milk, 0.25),
      part(ico(0.121, 0.148, 0.114, 0.112, 0.46, 0, 1), pale, 0.28),
      stem([-0.3, 0.49, 0], [-0.43, 0.6, 0], 0.066, 0.008, milk, 0.35),
      stem([0.112, 0.5, 0], [0.244, 0.78, 0], 0.126, 0.064, milk, 0.42),
      part(ico(0.105, 0.09, 0.074, 0.274, 0.79, 0, 1), milk, 0.3),
      stem([0.31, 0.792, 0], [0.428, 0.77, 0], 0.064, 0.036, pale, 0.3),
      part(ico(0.026, 0.021, 0.036, 0.436, 0.782, 0), eye),
      stem([0.159, 0.488, 0], [0.215, 0.617, 0], 0.108, 0.088, trim, 0.4),
      part(octa(0.038, 0.077, 0.037, 0.274, 0.479, 0), trim, 0.95),
    ];
    for (const side of sides) {
      const z = side * 0.07;
      const high = side > 0;
      const shoulder = [0.117, 0.456, z];
      const knee = high ? [0.224, 0.274, z] : [0.105, 0.232, z];
      const foot = high ? [0.116, 0.174, z] : [0.103, 0.04, z];
      const hip = [-0.231, 0.43, z];
      const hock = high ? [-0.21, 0.196, z] : [-0.314, 0.238, z];
      const heel = high ? [-0.194, 0.035, z] : [-0.4, 0.102, z];
      out.push(stem(shoulder, knee, 0.051, 0.028, milk, 0.25), stem(knee, foot, 0.028, 0.018, pale, 0.3),
        stem(hip, hock, 0.079, 0.029, high ? milk : dusk, 0.25), stem(hock, heel, 0.027, 0.019, pale, 0.28),
        stem([0.219, 0.825, z * 0.5], [0.113, 0.906, z * 2.2], 0.045, 0.004, pale, 0.27),
        part(ico(0.018, 0.016, 0.014, 0.315, 0.811, z * 0.9), eye));
      for (const [x, y, z] of [foot, heel]) out.push(part(ico(0.034, 0.033, 0.026, x + 0.01, y, z), trim, 0.48));
      const base = [0.24, 0.83, z * 0.42];
      const fork = [0.144, 0.974, z * 1.6];
      const crook = [0.022, 1.029, z * 3];
      out.push(stem(base, fork, 0.021, 0.021, trim, 0.6), stem(fork, crook, 0.021, 0.013, trim, 0.74),
        stem(crook, [-0.028, 1.204, z * 3.4], 0.015, 0, pale, 0.9),
        stem(crook, [-0.094, 1.085, z * 3.3], 0.014, 0, trim, 1),
        stem(fork, [0.17, 1.121, z * 1.6], 0.018, 0, trim, 1),
        stem([0.2, 0.899, z], [0.304, 1.006, z], 0.016, 0, pale, 0.83));
      for (let j = 0; j < 5; j++) out.push(part(ico(0.017, 0.015, 0.013, -0.227 + 0.067 * j, 0.51 + (j % 2) * 0.032, z * 1.29), trim, 0.94));
    }
    return out;
  }

  /** A chain of alternating oval links above a flared bronze shell. */
  function drownedBell() {
    const patina = C(42, 103, 101);
    const out = [
      part(ico(0.226, 0.206, 0.226, 0, 0.54, 0, 1), brass),
      part(cyl(0.203, 0.276, 0.31, 0, 0.44, 0, { seg: 12 }), patina),
      part(cyl(0.269, 0.349, 0.111, 0, 0.241, 0, { seg: 12 }), brass),
      part(torus(0.337, 0.038, 0, 0.185, 0), gold, 0.27),
      part(torus(0.285, 0.013, 0, 0.271, 0), jade, 0.9),
      part(torus(0.206, 0.023, 0, 0.6, 0), gold, 0.35),
      part(ico(0.077, 0.096, 0.077, 0, 0.101, 0), gold, 0.75),
      part(octa(0.078, 0.113, 0.053, 0, 0.447, 0.248), jade, 0.93),
    ];
    for (let i = 0; i < 5; i++) {
      const g = torus(0.072, 0.018, 0, 0, 0).rotateX(PI / 2).scale(0.8, 1.2, 0.8);
      out.push(part(g.rotateY(i % 2 === 0 ? -0.48 : 0.98).translate(0, 0.756 + i * 0.105, 0), i % 2 ? brass : gold, 0.36));
    }
    for (let j = 0; j < 12; j++) {
      const a = 2 * PI * j / 12;
      out.push(part(octa(0.024, 0.043, 0.024, Math.cos(a) * 0.281, 0.302, Math.sin(a) * 0.281), gold, 0.43));
    }
    return out;
  }

  /** The barrows' bells are set in an arc of slate and violet stone. */
  function peal() {
    const out = [];
    for (const side of [-1, 0, 1]) {
      const x = side * 0.32;
      const z = side ? 0.058 : -0.056;
      const h = side === 0 ? 1.03 : side === 1 ? 0.68 : 0.78;
      out.push(part(cyl(0.126, 0.163, h, x, h / 2, z, { seg: 6 }), C(92, 86, 110)),
        part(cyl(0.137, 0.149, 0.112, x, 0.11, z), coal),
        part(cyl(0.138, 0.124, 0.045, x, h - 0.16, z), brass),
        part(cyl(0.126, 0.14, 0.035, x, h, z), gold, 0.35),
        part(octa(0.088, 0.143, 0.088, x, h + 0.082, z), amethyst, 0.8),
        part(box(0.03, h * 0.51, 0.03, x, h * 0.51, z + 0.135), amethyst, 0.97),
        part(octa(0.061, 0.112, 0.03, x, h * 0.626, z + 0.135), pearl, 0.85));
    }
    return out;
  }

  function fallenStar() {
    const ember = C(255, 87, 28);
    const out = [part(ico(0.2, 0.2, 0.2, 0, 0.576, 0, 1), gold, 1)];
    for (let i = 0; i < 8; i++) {
      const a = PI * i / 4;
      const axis = [Math.sin(a), Math.cos(a)];
      const r = i % 2 ? 0.375 : i % 4 ? 0.47 : 0.56;
      out.push(stem([0.104 * axis[0], 0.576 + 0.104 * axis[1], 0], [r * axis[0], 0.576 + r * axis[1], 0], 0.102, 0.005, i % 2 ? ember : bone, 0.96));
      out.push(part(octa(0.078, 0.14, 0.071, 0.362 * axis[0], 0.576 + 0.367 * axis[1], i % 2 ? 0.157 : -0.15, { tz: a + 0.24 }), i % 2 ? coal : ember, i % 2 ? 0 : 0.72));
    }
    return out;
  }

  function tracks() {
    const deep = C(52, 112, 159);
    const out = [];
    for (const side of sides) {
      for (let i = 0; i < 4; i++) {
        const x = (0.354 - i * 0.071) * side;
        const y = 0.51 + i * 0.161 - (side === 1 ? 0.08 : 0);
        const z = -0.079 * i;
        out.push(stem([x, 0, z], [x, y, z], 0.121, 0.091, i % 2 ? ice : deep, 0.13),
          stem([x, y, z], [x - side * 0.112, y + 0.23, z], 0.091, 0, pearl, 0.74),
          stem([x, 0.119, z + 0.1], [x, y - 0.025, z + 0.1], 0.013, 0.011, ice, 0.83));
      }
    }
    out.push(part(octa(0.091, 0.189, 0.07, 0, 0.659, 0.032), ice, 0.95));
    return out;
  }

  function garden() {
    const out = [];
    const lime = C(215, 255, 140);
    for (const [x, y, z, r] of [[0, 0.783, -0.032, 0.456], [-0.258, 0.337, 0.124, 0.196], [0.241, 0.215, 0.182, 0.157]]) {
      out.push(stem([x * 0.84, 0, z], [x, y, z], r * 0.27, r * 0.13, C(203, 208, 158), 0.32),
        part(cyl(r * 0.98, r * 0.38, r * 0.21, x, y - 0.04 * r, z, { seg: 12 }), lime, 0.9),
        part(torus(r * 0.94, r * 0.052, x, y + 0.02 * r, z), jade, 0.8),
        part(cyl(r * 0.38, r, r * 0.524, x, y + r * 0.37, z, { seg: 12 }), C(50, 104, 124), 0.11),
        part(ico(r * 0.42, r * 0.17, r * 0.42, x, y + r * 0.578, z, 1), C(95, 176, 135), 0.17));
      for (let j = 0; j < 8; j++) {
        const a = PI * j / 4;
        const b = r * (0.7 - j % 2 * 0.17);
        const k = (j % 2 ? 0.094 : 0.062) * r;
        out.push(part(ico(k, k, k, x + b * Math.cos(a), y + (j % 2 ? 0.496 : 0.356) * r, z + b * Math.sin(a)), j % 2 ? lime : jade, 0.79));
      }
    }
    return out;
  }

  return { whiteHind: () => hind(false), silverHind: () => hind(true), drownedBell, pealStones: peal, fallenStar, snowArch: tracks, nightCaps: garden };
}
