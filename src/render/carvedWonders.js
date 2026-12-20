/**
 * Singing grounds. One flat-shaded mesh per figure, feet at y = 0.
 * The camera sees the +z face. Only the hinds turn to follow a path.
 */
import * as THREE from '../vendor/three.module.min.js';
import { limb, rock, stone, sway, TAU, warp } from './sculpt.js';

const sides = [-1, 1];

// Join elliptical sections [height, radius, centre x, depth]. A section
// can double back under a rim, or end at a point. The hind uses these
// sideways too, with height running from rump to muzzle.
function profile(rows, count = 12) {
  const pos = [];
  let last;
  let lastRadius;
  for (const [y, r, x = 0, depth = r] of rows) {
    const ring = Array.from({ length: count }, (_, i) => {
      const a = TAU * i / count;
      return [x + r * Math.sin(a), y, depth * Math.cos(a)];
    });
    if (last) {
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        if (lastRadius) pos.push(...last[i], ...last[j], ...ring[i]);
        if (r) pos.push(...ring[i], ...last[j], ...ring[j]);
      }
    }
    last = ring;
    lastRadius = r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export function carvedWonders({ C, part, ico, cyl, octa, torus }) {
  const gold = C(225, 165, 78);
  const bronze = C(145, 87, 55);
  const dark = C(57, 43, 46);
  const cream = C(255, 231, 171);
  const jade = C(108, 241, 197);
  const snow = C(228, 242, 250);
  const ice = C(130, 220, 255);

  // Compress the wider groups to fit the map footprint, then give every
  // triangle its own normal, including the kit's smooth metalwork.
  function finish(parts, width = 1, depth = 1) {
    for (const piece of parts) {
      const g = piece[0].index ? piece[0].toNonIndexed() : piece[0];
      g.scale(width, 1, depth);
      g.computeVertexNormals();
      piece[0] = g;
    }
    return parts;
  }

  function branch(points, start, end, colour, glow = 0) {
    return part(limb(points, t => start + (end - start) * t,
      { seg: 5, steps: 2 * (points.length - 1), ridge: 0.04 }), colour, glow);
  }

  function hind(silver) {
    const coat = silver ? C(140, 179, 212) : C(224, 218, 196);
    const shadow = silver ? C(86, 119, 159) : C(169, 153, 136);
    const bib = silver ? C(202, 230, 244) : C(250, 241, 216);
    const trim = silver ? ice : gold;
    const light = silver ? snow : cream;
    const hide = silver ? C(51, 80, 121) : C(127, 65, 43);
    const along = rows => profile(rows).rotateZ(-Math.PI / 2);
    const out = [
      // High haunch, narrow flank and deep chest.
      part(along([[-0.38, 0, -0.49], [-0.34, 0.103, -0.48, 0.092],
        [-0.27, 0.146, -0.47, 0.126], [-0.17, 0.121, -0.48, 0.11],
        [-0.06, 0.127, -0.464, 0.109], [0.072, 0.161, -0.447, 0.129],
        [0.155, 0.142, -0.46, 0.111], [0.204, 0.078, -0.493, 0.08], [0.217, 0, -0.5]]), coat),
      part(profile([[0.405, 0.09, 0.101], [0.528, 0.144, 0.097, 0.118],
        [0.622, 0.098, 0.158, 0.085], [0.731, 0.066, 0.199], [0.81, 0.066, 0.228]]), coat),
      part(profile([[0.35, 0, 0.178], [0.47, 0.059, 0.182, 0.084],
        [0.601, 0.052, 0.218, 0.064], [0.751, 0.025, 0.247, 0.048]]), bib),
      part(along([[0.149, 0, -0.795], [0.186, 0.073, -0.79, 0.071],
        [0.26, 0.094, -0.79, 0.083], [0.318, 0.071, -0.781, 0.065],
        [0.38, 0.045, -0.756, 0.04], [0.438, 0.033, -0.75, 0.036], [0.45, 0, -0.751]]), coat),
      part(ico(0.027, 0.022, 0.037, 0.437, 0.761, 0, 1), dark),
      branch([[-0.31, 0.526, 0], [-0.399, 0.56, 0], [-0.456, 0.636, 0]], 0.063, 0.004, bib),
      part(profile([[0.553, 0.144, 0.124, 0.123], [0.615, 0.12, 0.152, 0.105]]), hide),
      part(octa(0.038, 0.068, 0.043, 0.277, 0.517, 0), trim, 0.48),
      part(octa(0.019, 0.039, 0.027, 0.303, 0.517, 0), light, 0.86),
    ];
    for (const s of sides) {
      const near = s > 0;
      const z = s * 0.075;
      // Foreleg folded at the wrist. The hind legs bend back at the hock.
      const knee = near ? [0.252, 0.308, z] : [0.09, 0.237, z];
      const wrist = near ? [0.148, 0.177, z] : [0.08, 0.056, z];
      const hock = near ? [-0.28, 0.201, z] : [-0.366, 0.24, z];
      const heel = near ? [-0.246, 0.056, z] : [-0.449, 0.11, z];
      out.push(branch([[0.093, 0.49, z], [0.117, 0.37, z], knee], 0.065, 0.028, near ? coat : shadow),
        branch([knee, wrist], 0.028, 0.017, bib),
        branch([[-0.263, 0.49, z], [-0.201, 0.335, z], hock], 0.091, 0.027, near ? coat : shadow),
        branch([hock, heel], 0.026, 0.017, bib));
      for (const [x, y] of [wrist, heel]) {
        out.push(part(profile([[-0.052, 0, 0.017], [-0.052, 0.038, 0.017, 0.026],
          [-0.021, 0.027, 0.004], [0.012, 0.02]], 7).translate(x, y, z), hide),
        part(cyl(0.022, 0.026, 0.017, x, y - 0.003, z), trim, 0.28));
      }
      const ear = profile([[0, 0.02], [0.074, 0.044, 0, 0.026], [0.16, 0]], 8);
      const place = g => g.rotateZ(0.81).rotateX(s * 0.89).translate(0.22, 0.814, z * 0.68);
      out.push(part(place(ear), coat),
        part(place(octa(0.025, 0.059, 0.016, 0.016, 0.078, 0.013 * s)), hide),
        part(ico(0.023, 0.019, 0.012, 0.302, 0.801, 0.069 * s, 1), dark),
        part(ico(0.007, 0.007, 0.006, 0.309, 0.807, 0.079 * s), light, 0.56));
      const fork = [0.166, 0.993, s * 0.15];
      const beam = [0.011, 1.047, s * 0.244];
      out.push(branch([[0.243, 0.843, s * 0.042], fork, beam, [-0.12, 1.13, s * 0.256],
        [-0.166, 1.218, s * 0.245]], 0.032, 0.003, trim, 0.29),
        branch([beam, [-0.012, 1.158, s * 0.269], [0.034, 1.237, s * 0.25]], 0.019, 0.002, light, 0.48),
        branch([fork, [0.161, 1.107, s * 0.162], [0.211, 1.168, s * 0.14]], 0.02, 0.002, trim, 0.53),
        branch([[0.211, 0.929, s * 0.102], [0.32, 1.031, s * 0.105]], 0.017, 0.002, light, 0.62));
      for (let i = 0; i < 6; i++) {
        const x = -0.28 + 0.058 * i;
        out.push(part(octa(0.019, 0.027, 0.014, x, 0.514 + (i % 2) * 0.033, s * (i < 2 ? 0.114 : 0.098)), trim, 0.41));
      }
    }
    return out;
  }

  // Cast from the inside out so the mouth stays hollow when hauled up.
  function bell(body, rim, light, segments) {
    return [
      part(profile([[0.49, 0], [0.46, 0.143], [0.26, 0.196], [0.19, 0.307],
        [0.153, 0.33], [0.153, 0.372], [0.186, 0.38], [0.214, 0.352],
        [0.25, 0.307], [0.323, 0.269], [0.45, 0.23], [0.603, 0.214],
        [0.672, 0.181], [0.71, 0.11], [0.72, 0]], segments), body),
      part(profile([[0.153, 0.328], [0.147, 0.376], [0.177, 0.392], [0.202, 0.375],
        [0.216, 0.347]], segments), rim, 0.12),
      part(cyl(0.223, 0.23, 0.034, 0, 0.594, 0, { seg: segments }), rim),
      part(cyl(0.305, 0.322, 0.016, 0, 0.253, 0, { seg: segments }), light, 0.64),
      part(cyl(0.026, 0.038, 0.44, 0, 0.31, 0), dark),
      part(ico(0.077, 0.088, 0.077, 0, 0.099, 0, 1), rim, 0.21),
    ];
  }

  function drownedBell() {
    const verdigris = C(59, 123, 114);
    const out = bell(verdigris, gold, jade, 24);
    out.push(part(profile([[0.695, 0.132], [0.727, 0.146], [0.751, 0.091], [0.756, 0]], 16), bronze),
      part(torus(0.215, 0.014, 0, 0.624, 0), bronze));
    for (let i = 0; i < 5; i++) {
      const link = torus(0.072, 0.021, 0, 0, 0).rotateX(Math.PI / 2).scale(0.81, 1.23, 0.81);
      out.push(part(link.rotateY(i % 2 ? 1.07 : -0.5).translate(0, 0.782 + i * 0.096, 0), i % 2 ? bronze : gold));
    }
    // The raised ribs split into little pointed arches. Drops of marsh
    // light sit inside the arches and along the scalloped skirt.
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      const place = g => g.rotateY(a);
      out.push(part(place(profile([[0.284, 0, 0.29], [0.341, 0.032, 0.262, 0.026],
        [0.555, 0.016, 0.219], [0.594, 0.025, 0.21]], 6).rotateY(-Math.PI / 2)), bronze),
        part(place(octa(0.058, 0.11, 0.031, 0, 0.421, 0.246, { tx: -0.21 }).rotateY(TAU / 16)), gold),
        part(place(octa(0.034, 0.081, 0.03, 0, 0.421, 0.262, { tx: -0.21 }).rotateY(TAU / 16)), jade, 0.79),
        part(place(octa(0.033, 0.043, 0.027, 0, 0.218, 0.351)), bronze));
      for (const s of sides) {
        const rib = branch([[0, 0.39, 0.247], [s * 0.032, 0.504, 0.226],
          [s * 0.086, 0.571, 0.205]], 0.014, 0.009, gold);
        place(rib[0]);
        out.push(rib);
      }
    }
    return out;
  }

  function pealStones() {
    const slate = C(105, 95, 120);
    const violet = C(162, 139, 173);
    const out = [];
    const notes = [cream, ice, C(246, 181, 255)];
    for (const s of [-1, 0, 1]) {
      const x = s * 0.365;
      const z = s ? 0.071 : -0.09;
      const h = s ? 0.849 - s * 0.04 : 1.19;
      const light = notes[s + 1];
      const scale = s ? 0.31 : 0.396;
      const top = h - 0.198;
      const foot = top - 0.76 * scale;
      out.push(part(stone(s ? 0.31 : 0.38, h, 0.277, { seed: 8 + s, slope: -s * 0.085,
        foot: 0.032, rough: 0.068, top: 0.85 }).translate(x, 0, z), slate),
        part(stone(s ? 0.36 : 0.414, 0.167, 0.365, { seed: 4 + s, rough: 0.08,
          top: 0.93, foot: 0.02, up: 2 }).translate(x, 0, z), C(77, 68, 89)),
        part(octa(0.098, 0.179, 0.052, x, h - 0.135, z + 0.116), violet),
        part(octa(0.046, 0.077, 0.033, x, h - 0.12, z + 0.157), light, 0.84),
        part(octa(0.064, foot * 0.37, 0.034, x, foot * 0.55, z + 0.149), violet),
        part(octa(0.021, foot * 0.269, 0.024, x, foot * 0.55, z + 0.174), light, 0.64),
        part(cyl(0.03, 0.03, 0.208, x, top, z + 0.184, { rx: Math.PI / 2 }), gold));
      for (const piece of bell(bronze, gold, light, 12)) {
        piece[0].scale(scale, scale, scale).translate(x, foot, z + 0.245);
        out.push(piece);
      }
      for (let j = 0; j < 4; j++) {
        out.push(part(rock(0.081, 0.067, 0.074, { detail: 0, seed: j + s * 5 })
          .translate(x + (j - 1.5) * 0.091, 0.034, z + 0.198 + 0.049 * sway(j, s)), j % 2 ? slate : violet));
      }
    }
    return out;
  }

  /** The star is creased down each ray, with smaller copper rays between. */
  function fallenStar() {
    const flame = C(255, 103, 36);
    const ember = C(209, 61, 29);
    const glass = C(69, 51, 63);
    const out = [];
    const centre = 0.685;
    const point = (a, r, z) => [Math.sin(a) * r, centre + Math.cos(a) * r, z];
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      const r = i % 2 ? 0.342 : i % 4 ? 0.481 : 0.567;
      const tip = point(a, r, 0);
      for (const s of sides) {
        const valley = point(a + s * TAU / 16, 0.179, 0);
        const pos = [];
        for (const face of sides) {
          const ridge = point(a, 0.143, face * 0.134);
          const mid = [0, centre, face * 0.199];
          if (face === s) pos.push(...mid, ...valley, ...ridge, ...ridge, ...valley, ...tip);
          else pos.push(...mid, ...ridge, ...valley, ...ridge, ...tip, ...valley);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        out.push(part(g, i % 2 ? (s > 0 ? flame : ember) : (s > 0 ? cream : gold), s > 0 ? 0.86 : 0.41));
      }
    }
    for (const s of sides) {
      out.push(part(octa(0.096, 0.145, 0.061, 0, centre, s * 0.174), C(255, 250, 211), 1));
    }
    out.push(part(rock(0.436, 0.107, 0.364, { detail: 1, rough: 0.18 }), glass),
      part(ico(0.368, 0.069, 0.294, 0, 0.079, 0, 1), flame, 0.78));
    for (let i = 0; i < 13; i++) {
      const angle = i * TAU / 13;
      const h = 0.17 + 0.233 * Math.sin(angle) ** 2 + 0.083 * sway(i);
      const place = g => g.rotateX(0.44 + 0.22 * sway(i, 2)).translate(0, 0, 0.25).rotateY(angle);
      out.push(part(place(profile([[0, 0.113], [h * 0.47, 0.086, 0, 0.062],
        [h, 0, 0.047]], 5)), i % 3 ? glass : C(106, 70, 71)),
        part(place(octa(0.023, h * 0.38, 0.019, 0.031, h * 0.37, 0.067, { tx: -0.18 })), ember, 0.67));
      if (i % 2) out.push(part(octa(0.023, 0.052, 0.021, Math.sin(angle) * 0.439,
        h + 0.134, Math.cos(angle) * 0.3), flame, 0.92));
    }
    return out;
  }

  function snowArch() {
    const blue = C(75, 127, 161);
    const frost = C(139, 185, 208);
    const out = [];
    for (const s of sides) {
      const x = s * 0.393;
      out.push(part(stone(0.256, 0.628, 0.364, { seed: s + 4, top: 0.82, foot: 0.022, rough: 0.068 })
        .translate(x, 0, 0), blue),
        part(stone(0.316, 0.193, 0.44, { seed: s + 3, up: 2, top: 0.93, foot: 0.03 })
          .translate(x, 0, 0), frost),
        part(octa(0.054, 0.193, 0.041, x, 0.379, 0.157), ice, 0.47));
      for (let i = 0; i < 5; i++) {
        const z = i * 0.139 - 0.254;
        const dx = x + s * (0.019 + 0.05 * sway(i, s));
        const h = 0.139 + 0.077 * sway(i, 3);
        out.push(part(rock(0.123, h, 0.132, { detail: 1, rough: 0.23, seed: i }).translate(dx, 0.011, z), snow));
      }
    }
    // Separate wedge stones carry one uneven drift over the crown.
    const step = Math.PI / 11;
    for (let i = -5; i <= 5; i++) {
      const place = (inner, outer, depth, width) => warp(new THREE.BoxGeometry(1, 1, 1, 3, 1, 2), (x, y, z) => {
        const a = (i + width * x) * step;
        const r = (y > 0 ? outer : inner) + 0.012 * sway(i + x, z);
        return [r * Math.sin(a), 0.57 + r * Math.cos(a), z * depth * (1 - 0.22 * Math.abs(x))];
      });
      out.push(part(place(i ? 0.293 : 0.224, 0.499 + 0.016 * sway(i), i ? 0.348 : 0.425, 0.986), i % 2 ? blue : frost),
        part(place(0.467, 0.581 + 0.028 * sway(i, 4), 0.427, 1.04), snow));
      if (i && Math.abs(i) < 5) {
        const a = i * step;
        const y = 0.57 + 0.335 * Math.cos(a);
        const len = 0.142 + 0.074 * sway(i, 5);
        out.push(part(profile([[-len, 0], [0, 0.035], [0, 0]], 5)
          .translate(0.337 * Math.sin(a), y, 0.143), ice, 0.27));
      }
    }
    out.push(part(octa(0.087, 0.154, 0.049, 0, 0.956, 0.206), blue),
      part(octa(0.052, 0.103, 0.038, 0, 0.956, 0.232), ice, 0.77),
      part(octa(0.058, 0.124, 0.058, 0, 0.701, 0), ice, 0.78));
    return out;
  }

  function nightCaps() {
    const moss = C(78, 113, 73);
    const lime = C(211, 249, 135);
    const stalk = C(205, 194, 148);
    const out = [];
    const ripple = a => 0.053 * Math.sin(3 * a) + 0.038 * Math.cos(5 * a);
    const caps = [
      [0.041, 0.726, -0.076, 0.447, -0.123],
      [-0.313, 0.378, 0.073, 0.223, 0.244],
      [0.283, 0.269, 0.225, 0.173, -0.204],
      [-0.148, 0.166, 0.303, 0.117, 0.119],
      [0.314, 0.364, -0.201, 0.124, -0.313],
    ];
    for (const [x, y, z, r, tilt] of caps) {
      const large = r > 0.3;
      const stem = profile([[0, 0.418, -0.32], [0.152, 0.35, -0.282], [0.461, 0.193, -0.051],
        [0.734, 0.161, 0.039], [0.82, 0.231], [1, 0.147]], 10);
      out.push(part(stem.scale(r, y, r).translate(x, 0, z), stalk));
      const place = g => g.scale(r, r, r).rotateZ(tilt).translate(x, y, z);
      const cap = rows => place(warp(profile(rows, large ? 20 : 10), (u, v, w) => {
        const a = Math.atan2(u, w);
        const wave = ripple(a);
        return [u, v + wave * Math.hypot(u, w), w];
      }));
      out.push(part(cap([[-0.19, 0.14], [-0.112, 0.587], [0.012, 0.994]]), lime, 0.55),
        part(cap([[0.012, 0.994], [0.084, 1], [0.139, 0.957]]), jade, 0.61),
        part(cap([[0.139, 0.957], [0.372, 0.786], [0.569, 0.531], [0.631, 0.408]]), C(53, 117, 122)),
        part(cap([[0.631, 0.408], [0.704, 0.211], [0.716, 0]]), C(91, 158, 124)),
        part(place(profile([[-0.46, 0], [-0.332, 0.354], [-0.237, 0.195]], 10)), C(234, 218, 159)));
      const spots = large ? 14 : 6;
      for (let j = 0; j < spots; j++) {
        const a = j * TAU / spots;
        const k = j % 2 ? 0.481 : 0.798;
        const h = j % 2 ? 0.594 : 0.348;
        const b = 0.089 + 0.042 * sway(j, 7);
        const wave = ripple(a);
        out.push(part(place(ico(b, 0.042, b, 0, 0, 0).rotateX(j % 2 ? 0.47 : 0.86)
          .translate(0, h + k * wave, k).rotateY(a)), j % 2 ? lime : jade, 0.58),
          part(place(octa(0.044, 0.052, 0.388, 0, -0.103 + wave * 0.55, 0.536,
            { tx: -0.226 - wave }).rotateY(a)), stalk, 0.21));
      }
    }
    for (let i = 0; i < 14; i++) {
      const a = TAU * i / 14;
      const x = Math.sin(a) * 0.314;
      const z = Math.cos(a) * 0.287;
      out.push(part(rock(0.176, 0.084, 0.142, { detail: 0, seed: i }).translate(x, 0.023, z), moss),
        part(octa(0.039, 0.163 + 0.049 * sway(i), 0.023, 0, 0.098, 0.388, { tx: 0.52 })
          .rotateY(a), i % 2 ? moss : C(137, 173, 84)));
    }
    return out;
  }

  return {
    whiteHind: () => finish(hind(false)),
    silverHind: () => finish(hind(true)),
    drownedBell: () => finish(drownedBell()),
    pealStones: () => finish(pealStones(), 0.84),
    fallenStar: () => finish(fallenStar()),
    snowArch: () => finish(snowArch(), 0.81),
    nightCaps: () => finish(nightCaps(), 0.91, 0.91),
  };
}
