/**
 * What the wanderer sees from the court. Each object is one static mesh,
 * built once with the same carving tools as the furniture in carvedRooms.
 * The fronts face +z. Keep the back high and the near edge low so a player
 * can see into the well, over the altar and through a gap in the rubble.
 */
import * as THREE from '../vendor/three.module.min.js';
import { odd, put, TAU } from './sculpt.js';

export function ruinProps({ P, B, X, col, wood, stone, ico, lathe, prism, frus, move, candle, tableBoards, chunk, flame }) {
  const iron = col(66, 71, 78);
  const steel = col(163, 178, 184);
  const gold = col(238, 185, 84);
  const brass = col(165, 106, 49);
  const leather = col(133, 67, 36);
  const ink = col(17, 23, 29);
  const bone = col(225, 214, 183);
  const paper = col(245, 218, 159);
  const moss = col(105, 136, 58);
  const water = col(37, 123, 150);
  const glint = col(143, 233, 232);
  const violet = col(175, 164, 255);
  const sides = [-1, 1];
  const disc = (r, h, x, y, z, n = 10) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z);
  const ring = (r, tube, x, y, z, n = 14) => new THREE.TorusGeometry(r, tube, 4, n).rotateX(Math.PI / 2).translate(x, y, z);
  const shard = (r, h, x, y, z, o = {}) => put(new THREE.OctahedronGeometry(1).scale(r, h, r), { x, y, z, ...o });

  // The little iron-bound boxes in the rooms have a clasp and raised bands.
  function box(x, y, z, size = 1, open = false) {
    const height = open ? 0.198 : 0.277;
    return move([
      P(B(0.36, 0.19, 0.24, 0, 0.095, 0, 0.016), leather),
      P(X(0.374, 0.019, 0.253, 0, 0.189, 0), iron),
      ...(open ? [
        P(X(0.312, 0.009, 0.198, 0, 0.197, 0), ink),
        P(B(0.37, 0.058, 0.25, 0, 0.304, -0.149, 0.016, { rx: 1.32 }), wood(21, 1.5)),
        ...sides.map((s) => P(disc(0.054, 0.019, s * 0.054, 0.206, s * 0.024, 7), gold)),
      ] : [P(B(0.37, 0.082, 0.25, 0, 0.228, 0, 0.021), wood(21, 1.5))]),
      ...sides.map((s) => P(B(0.034, height, 0.261, s * 0.132, height / 2, 0, 0.009), iron)),
      P(B(0.067, 0.079, 0.03, 0, 0.174, 0.13, 0.008), gold, 0.35),
      P(X(0.018, 0.036, 0.009, 0, 0.175, 0.146), ink),
    ], { x, y, z, s: size });
  }

  function jar(x, y, z, size, seed, sealed = false) {
    const clay = col(191, 98 + seed * 4, 53);
    const out = [
      P(lathe([[0, 0], [0.075, 0], [0.12, 0.135], [0.11, 0.21], [0.05, 0.25], [0.065, 0.29],
        [0.047, 0.29], [0.04, 0.25], [0, 0.21]], 7, seed), clay),
      P(ring(0.117, 0.008, 0, 0.154, 0, 7), col(229, 160, 94)),
    ];
    if (sealed) out.push(P(disc(0.065, 0.032, 0, 0.296, 0, 7), col(135, 39, 26)));
    return move(out, { x, y, z, s: size });
  }

  /** Two staggered courses of voussoirs, with a dark lining behind their joints. */
  function basin(full) {
    const out = [P(lathe([[0, 0.01], [0.53, 0.01], [0.53, 0.28], [0.42, 0.28], [0.42, 0.025], [0, 0.025]], 14), ink)];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 14; i++) {
        const t = TAU * (i + 0.5 * row) / 14;
        const k = row * 14 + i;
        const block = prism([[-0.093, 0.415], [0.093, 0.415], [0.132, 0.59], [-0.132, 0.59]], 0.16, 'y');
        out.push(P(put(block, { y: 0.08 + row * (0.15 + 0.025 * odd(k, 2)), ry: t }), stone(60 + k, row ? 1.18 : 0.83)));
        if (row && i % 4 === 2) out.push(P(ico(0.07, 0.018, 0.075, Math.sin(t) * 0.52, 0.32, Math.cos(t) * 0.52), moss));
      }
    }
    if (full) {
      out.push(P(disc(0.423, 0.025, 0, 0.239, 0, 14), water, 0.35));
      for (const r of [0.079, 0.15, 0.225]) out.push(P(ring(r, 0.006, 0.06, 0.254, 0.11), glint, 0.7));
      // A line of interlocking iron links runs over the rim and into the water.
      const links = [[0.267, 0.11], [0.31, 0.183], [0.35, 0.258], [0.38, 0.337], [0.395, 0.421], [0.398, 0.506], [0.392, 0.59],
        [0.339, 0.644], [0.255, 0.653], [0.171, 0.655], [0.09, 0.659]];
      for (const [i, [y, z]] of links.entries()) {
        const [a, b] = links[Math.min(links.length - 1, i + 1)];
        const link = new THREE.TorusGeometry(0.04, 0.012, 4, 8).scale(0.9, 1.5, 1);
        if (i % 2) link.rotateY(Math.PI / 2);
        out.push(P(link.rotateX(i === links.length - 1 ? Math.PI : Math.atan2(b - z, a - y)).translate(0.06, y, z), steel));
      }
    } else {
      // The glint is just off centre, clear of the near lip even at a low camera angle.
      for (let i = 0; i < 8; i++) {
        out.push(P(disc(0.052, 0.014, 0.27 * odd(i, 13) - 0.13, 0.037 + i * 0.01, -0.27 + 0.17 * odd(i, 19), 7), gold, 0.7));
      }
      out.push(P(shard(0.038, 0.14, 0, 0.205, -0.17), paper, 1), P(shard(0.025, 0.102, 0, 0.205, -0.17, { rz: Math.PI / 2 }), gold, 1));
      for (let i = 0; i < 3; i++) out.push(P(ring(0.118 - 0.021 * i, 0.015, 0.377, 0.342, 0.359, 10), col(196, 144, 87)));
    }
    return out;
  }

  function cellarSteps() {
    // False depth in the paving. The treads get darker and narrower as they recede.
    const out = [P(B(0.96, 0.034, 0.94, 0, 0.017, 0), ink)];
    for (let i = 0; i < 6; i++) {
      const z = 0.382 - i * 0.144;
      const h = 0.243 - i * 0.037;
      out.push(P(B(0.815 - 0.043 * i, h, 0.145, 0, h / 2, z, 0.008), stone(12 + i, 1.2 - i * 0.202)));
      for (const s of sides) out.push(P(B(0.21 + 0.025 * i, 0.248, 0.14, s * (0.514 - 0.01 * i), 0.124, z, 0.01), stone(20 + s + i)));
    }
    for (const z of [-0.23, 0.33]) out.push(P(X(0.055, 0.36, 0.06, 0.49, 0.415, z), wood(36)));
    out.push(P(B(0.076, 0.066, 0.79, 0.48, 0.59, 0.062, 0.007), wood(34, 1.5)),
      ...jar(-0.46, 0.245, -0.224, 0.87, 2), ...jar(-0.51, 0.245, 0.04, 0.63, 5));
    for (let i = 0; i < 5; i++) out.push(P(shard(0.049, 0.02, -0.48 + 0.084 * i, 0.256, 0.29 + 0.066 * Math.sin(i)), leather));
    return out;
  }

  function herbBed() {
    const out = [P(B(1.03, 0.15, 0.66, 0, 0.08, 0, 0.016), col(57, 43, 30))];
    for (const sign of sides) {
      for (let i = 0; i < 5; i++) out.push(P(B(0.239, 0.21, 0.137, (i - 2) * 0.246, 0.105, sign * 0.35, 0.011), stone(i * 3 + sign)));
      for (let i = 0; i < 3; i++) out.push(P(B(0.136, 0.21, 0.178, sign * 0.545, 0.105, (i - 1) * 0.185, 0.012), stone(14 + i + sign)));
    }
    const leaves = [col(68, 131, 60), col(139, 184, 62), col(78, 143, 70), col(175, 207, 76), col(61, 121, 82)];
    for (let i = 0; i < 10; i++) {
      const x = i % 5 * 0.206 - 0.412;
      const z = i < 5 ? -0.14 : 0.14;
      const height = (i < 5 ? 0.36 : 0.18) + 0.13 * odd(i, 17);
      for (let j = 0; j < 6; j++) {
        const blade = new THREE.OctahedronGeometry(1).scale(0.074, height * 0.53, 0.022)
          .translate(0, height * 0.46, 0).rotateX(0.25 + odd(i, j) * 1.02).rotateY(j * 2.4 + i);
        out.push(P(blade.translate(x, 0.18, z), leaves[(i * 2 + j) % leaves.length]));
      }
      if (i % 3 !== 2) {
        const y = 0.23 + height;
        out.push(P(X(0.017, height + 0.076, 0.017, x, 0.2 + height / 2, z), moss));
        if (i % 2) {
          for (let k = 0; k < 4; k++) out.push(P(ico(0.057 - k * 0.009, 0.049, 0.047, x, y - 0.06 + k * 0.044, z), violet, 0.28));
        } else {
          for (let k = 0; k < 5; k++) out.push(P(ico(0.051, 0.025, 0.043, x + 0.05 * Math.sin(k * TAU / 5), y, z + 0.05 * Math.cos(k * TAU / 5)), paper, 0.2));
          out.push(P(ico(0.043, 0.042, 0.043, x, y + 0.02, z), gold, 0.3));
        }
      }
    }
    return out;
  }

  function practicePosts() {
    const out = [];
    for (const side of [-1, 0, 1]) {
      const post = [
        P(B(0.4, 0.075, 0.093, 0, 0.04, 0, 0.008), wood(15)),
        P(B(0.09, 0.084, 0.39, 0, 0.043, 0, 0.008), wood(21)),
        P(B(0.138, 0.76, 0.132, 0, 0.39, 0, 0.015), wood(2, 1.7)),
        P(B(0.55, 0.093, 0.097, 0, 0.569, 0, 0.014), wood(5, 1.63)),
        P(X(0.158, 0.083, 0.151, 0, 0.712, 0), leather),
      ];
      for (const s of sides) {
        post.push(P(X(0.038, 0.196, 0.048, s * 0.102, 0.136, 0, { rz: s * 0.57 }), wood(6)),
          P(X(0.043, 0.112, 0.129, s * 0.216, 0.568, 0), leather),
          P(X(0.037, 0.248, 0.019, 0, 0.568, 0.082, { rz: s * 0.77 }), col(96, 49, 29)));
      }
      for (let i = 0; i < 4; i++) {
        const x = 0.03 * Math.sin(i + side);
        post.push(P(X(0.119, 0.022, 0.012, x, 0.245 + i * 0.06, 0.068, { rz: 0.52 }), i % 2 ? paper : ink),
          P(shard(0.034, 0.123, x, 0.789, 0.04 * Math.cos(i * 2), { rz: 0.3 * Math.sin(6 * side + i) }), col(218, 161, 77)));
      }
      out.push(...move(post, { x: side * 0.453, z: side ? -0.16 : 0.19, ry: -side * 0.38, s: side ? 0.8 : 1 }));
    }
    return out;
  }

  // A thin band following waymarks on a vertical surface. The same pilgrim
  // roads are set into bronze, glass or the plaster behind a locked box.
  function route(points, z, hue) {
    return points.flatMap(([x, y], i) => {
      const [u, v] = points[i - 1] ?? [x, y];
      const mark = P(ico(0.036, 0.036, 0.028, x, y, z), paper, 0.95);
      if (!i) return [mark];
      return [mark, P(X(Math.hypot(x - u, y - v), 0.022, 0.018, (u + x) / 2, (v + y) / 2, z, { rz: Math.atan2(y - v, x - u) }), hue, 0.95)];
    });
  }

  function relief(glass) {
    const out = [
      P(B(1.154, 0.86, 0.12, 0, 0.431, -0.308, 0.027), glass ? stone(2) : brass),
      P(X(1.072, 0.705, 0.03, 0, 0.464, -0.239), glass ? col(32, 77, 147) : col(102, 61, 28), glass ? 0.43 : 0),
    ];
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.192;
      const y = 0.577 + 0.153 * odd(i, 17);
      const peak = prism([[x - 0.164, 0.428], [x + 0.156, 0.428], [x - 0.016, y]], 0.032, 'z');
      out.push(P(peak.translate(0, 0, -0.202 + i * 0.005), glass ? glint : col(199, 120 + i * 11, 51), glass ? 0.57 : 0.18));
      out.push(P(prism([[x - 0.016, y], [x, 0.428], [x + 0.156, 0.428]], 0.016, 'z').translate(0, 0, -0.18 + i * 0.005),
        glass ? col(82, 163, 236) : col(136, 75, 43), 0.2));
      if (glass) out.push(P(X(0.02, 0.692, 0.022, x, 0.464, -0.159), iron));
    }
    out.push(...route([[-0.49, 0.49], [-0.27, 0.405], [-0.1, 0.445], [0.081, 0.386], [0.25, 0.48], [0.49, 0.51]], -0.137, gold));
    if (!glass) out.push(...route([[-0.26, 0.405], [-0.34, 0.24], [-0.119, 0.159]], -0.137, gold));
    return out;
  }

  function drownedAltar() {
    const out = [
      ...relief(true),
      P(B(1.23, 0.116, 0.79, 0, 0.061, 0.05, 0.009), col(24, 69, 100)),
      P(X(1.205, 0.015, 0.77, 0, 0.12, 0.05), water, 0.3),
      P(B(0.54, 0.123, 0.267, 0, 0.144, 0.068, 0.013), col(88, 150, 153)),
      ...box(0, 0.205, 0.062, 0.62),
      P(shard(0.03, 0.088, 0.043, 0.376, 0.079), paper, 1),
    ];
    for (const s of sides) {
      for (let i = 0; i < 2; i++) {
        const z = 0.014 + i * 0.238;
        out.push(P(X(0.265, 0.22, 0.051, s * 0.469, 0.204, z, { rx: -0.19 }), wood(25 + i)),
          P(X(0.268, 0.04, 0.135, s * 0.469, 0.147, z + 0.056), wood(28 + i)));
      }
      out.push(P(X(0.241, 0.016, 0.021, s * 0.073, 0.13, 0.245 + 0.039 * s, { ry: s * 0.11 }), glint, 0.68));
    }
    return out;
  }

  function signalBrazier() {
    const out = [
      ...relief(false),
      P(lathe([[0, 0], [0.155, 0], [0.133, 0.045], [0.04, 0.084], [0.044, 0.188], [0.169, 0.239], [0, 0.24]], 8).translate(0, 0, 0.155), iron),
      P(disc(0.157, 0.047, 0, 0.256, 0.155), col(253, 85, 12), 1),
      P(ring(0.199, 0.02, 0, 0.393, 0.155, 8), iron),
      ...jar(0.4, 0, 0.025, 1.14, 2, true), ...jar(0.363, 0, 0.279, 0.74, 4, true),
    ];
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      out.push(P(put(X(0.034, 0.224, 0.034, 0, 0, 0, { rx: 0.23 }), { ry: a, x: Math.sin(a) * 0.177, y: 0.324, z: 0.155 + Math.cos(a) * 0.177 }), iron));
      out.push(P(flame(0.055, 0.101 + 0.186 * odd(i, 5), i).translate(Math.sin(a) * 0.088, 0.263, 0.155 + Math.cos(a) * 0.081), i % 2 ? gold : col(255, 115, 13), 1));
    }
    return out;
  }

  function offeringBowl() {
    const out = [
      P(B(0.902, 0.112, 0.54, 0, 0.06, 0, 0.019), stone(1, 0.77)),
      P(B(0.76, 0.19, 0.43, 0, 0.2, 0, 0.022), stone(9)),
      P(B(1.034, 0.102, 0.619, 0, 0.335, 0, 0.019), stone(42, 1.28)),
      P(lathe([[0, 0], [0.114, 0], [0.107, 0.026], [0.205, 0.124], [0.203, 0.15], [0.186, 0.15], [0.096, 0.041], [0, 0.038]], 10).translate(0.1, 0.387, 0.018), brass),
      P(ring(0.199, 0.012, 0.1, 0.537, 0.018, 10), gold, 0.51),
      P(ring(0.083, 0.01, 0.37, 0.396, 0.133, 9), gold),
      P(shard(0.047, 0.034, 0.353, 0.418, 0.199), col(235, 92, 21), 0.7),
    ];
    for (let i = 0; i < 3; i++) {
      out.push(...candle(-0.36 + 0.143 * i, 0.387, i ? -0.178 : 0, [0.209, 0.314, 0.175][i], 110 + i, 0.052));
      out.push(P(disc(0.049, 0.015, -0.29 + i * 0.118, 0.397, 0.194 + 0.058 * Math.sin(i * 2), 8), gold, 0.32));
    }
    return out;
  }

  // A slanted leather flap, two straps, a brass clasp and a roll of paper at the side.
  function pack(x, y, z) {
    return move([
      P(B(0.254, 0.226, 0.17, 0, 0.12, 0, 0.029), leather),
      P(B(0.273, 0.132, 0.19, 0, 0.201, 0.012, 0.025, { rx: -0.12 }), col(160, 90, 42)),
      ...sides.map((s) => P(X(0.032, 0.251, 0.2, s * 0.08, 0.134, 0), wood(28, 0.6))),
      P(X(0.061, 0.052, 0.015, 0, 0.157, 0.118), gold, 0.35),
      P(disc(0.035, 0.269, -0.154, 0.18, 0, 7), paper),
    ], { x, y, z, ry: 0.28 });
  }

  // The two arcs meet at a pointed crown. Fit each stone to its neighbours
  // at both radii so the arch closes cleanly above the recessed doors.
  function wardenGate(mark) {
    const slate = col(67, 65, 101);
    const trim = col(207, 167, 92);
    const out = [
      P(B(1.26, 0.066, 0.65, 0, 0.033, -0.025, 0.014), stone(14)),
      P(B(1.14, 0.07, 0.48, 0, 0.099, -0.084, 0.012), stone(25, 1.22)),
    ];
    for (const s of sides) {
      const arc = (r, i) => {
        const angle = i / 6 * Math.acos(0.34 / r);
        return [s * (r * Math.cos(angle) - 0.34), 0.64 + r * Math.sin(angle)];
      };
      const edge = Array.from({ length: 7 }, (_, i) => arc(0.68, i));
      out.push(P(prism([[0, 0.13], [s * 0.34, 0.13], ...edge], 0.16, 'z').translate(0, 0, -0.144), slate));
      for (let i = 0; i < 6; i++) {
        for (const [a, b, depth, tint] of [
          [0.68, 0.713, 0.24, trim], [0.713, 0.82, 0.31, stone(i + s, 1.24)],
          [0.82, 0.829, 0.33, stone(17, 1.45)],
        ]) {
          const j = i + 0.985;
          out.push(P(prism([arc(a, i), arc(b, i), arc(b, j), arc(a, j)], depth, 'z').translate(0, 0, -0.125), tint));
        }
      }
      const x = s * 0.435;
      out.push(P(B(0.182, 0.51, 0.31, x, 0.386, -0.124, 0.012), stone(27)),
        P(disc(0.071, 0.4, x, 0.392, 0.049, 8), stone(25, 1.39)),
        P(X(0.016, 0.88, 0.012, s * 0.014, 0.577, -0.052), brass),
        P(X(0.023, 0.51, 0.019, s * 0.319, 0.385, -0.05), trim));
      for (const y of [0.174, 0.607]) {
        out.push(P(B(0.239, 0.085, 0.418, x, y, -0.078, 0.012), stone(13, 1.32)),
          P(disc(0.083, 0.028, x, y < 0.3 ? y + 0.052 : y - 0.052, 0.049, 8), brass));
      }
      for (const y of [0.37, 0.76]) {
        out.push(P(X(0.033, 0.365, 0.02, s * 0.122, y, -0.039, { rz: s * (y < 0.5 ? -0.64 : 0.64) }), trim));
      }
      out.push(P(chunk(0.08, s * 0.499, 0.19, 44 + s, { y: 0.065 }), stone(11)));
    }
    // Three empty sockets across the leaves and the journal's ring on the crown.
    const hoop = (x, y, z, radius, tube, color, light = 0) =>
      P(new THREE.TorusGeometry(radius, tube, 5, 16).translate(x, y, z), color, light);
    for (const x of [-0.202, 0, 0.202]) {
      out.push(P(ico(0.088, 0.088, 0.028, x, 0.56, -0.017, 1), ink),
        hoop(x, 0.56, 0, 0.084, 0.014, trim), hoop(x, 0.56, 0.013, 0.06, 0.012, violet, 1));
    }
    out.push(P(B(0.205, 0.205, 0.16, 0, 1.102, 0.018, 0.014, { rz: Math.PI / 4 }), trim),
      P(disc(0.099, 0.02, 0, 0, 0, 16).rotateX(Math.PI / 2).translate(0, 1.102, 0.104), ink),
      hoop(0, 1.102, 0.12, 0.077, 0.012, violet, 1));
    if (mark === 'middle') out.push(hoop(0, 1.102, 0.12, 0.039, 0.009, violet, 1));
    if (mark === 'inner') out.push(P(ico(0.041, 0.041, 0.015, 0, 1.102, 0.12, 1), violet, 1));
    return out;
  }

  function sealedSlab() {
    const out = [
      P(B(1.095, 0.092, 0.511, 0, 0.046, -0.07, 0.019), stone(13)),
      P(B(0.695, 0.803, 0.159, 0, 0.49, -0.14, 0.018), col(80, 90, 94)),
      P(B(1.1, 0.135, 0.364, 0, 0.919, -0.133, 0.019), stone(8, 1.12)),
    ];
    for (const side of sides) {
      for (let i = 0; i < 4; i++) out.push(P(B(0.178, 0.188, 0.325, side * 0.442, 0.19 + i * 0.191, -0.129, 0.012), stone(13 + side + i)));
      out.push(P(X(0.022, 0.764, 0.018, side * 0.337, 0.477, -0.047), steel, 0.15));
      out.push(P(chunk(0.114, 0.43 * side, 0.131, 45 + side, { y: 0.087 }), stone(47 + side)));
    }
    for (const x of [-0.112, 0, 0.112]) {
      out.push(P(X(0.029, 0.31, 0.018, x, 0.498, -0.045, { rz: -0.63 }), ink),
        P(X(0.017, 0.31, 0.018, x - 0.016, 0.505, -0.043, { rz: -0.63 }), bone, 0.44));
    }
    out.push(...pack(-0.295, 0, 0.254));
    for (let i = 0; i < 4; i++) out.push(P(ico(0.033, 0.013, 0.062, 0.134 - i * 0.082, 0.011, 0.241 + i % 2 * 0.111), col(83, 57, 40)));
    return out;
  }

  function collapsedHall() {
    const out = [
      P(B(1.1, 0.656, 0.066, 0, 0.33, -0.334, 0.005), wood(8, 0.53)),
      ...jar(-0.079, 0.339, -0.209, 0.93, 1), ...jar(0.144, 0.339, -0.21, 0.73, 4), ...box(0.02, 0.074, -0.207, 0.8),
    ];
    for (const y of [0.05, 0.31, 0.676]) out.push(P(X(1.093, 0.055, 0.29, 0, y, -0.193), wood(43, 1.48)));
    for (const s of sides) {
      out.push(P(B(0.21, 0.933, 0.274, s * 0.293, 0.407, 0.094, 0.017, { rz: s * 0.679 }), stone(12 + s)),
        P(B(0.29, 0.105, 0.318, s * 0.53, 0.145, 0.101, 0.012, { rz: s * 0.638 }), stone(21 + s, 1.17)));
      for (let i = 0; i < 6; i++) {
        const x = (0.117 + 0.069 * i) * s;
        out.push(P(chunk(0.067 + 0.021 * i, x, 0.271 + odd(84, i) * 0.124, 71 + i * s), stone(32 + s * i, 1.17)));
      }
    }
    return out;
  }

  function payDesk() {
    const out = [...move(tableBoards(), { s: 1.96 })];
    for (const s of sides) {
      const slope = { rz: s * 0.17 };
      out.push(P(B(0.195, 0.019, 0.278, 0.102 * s, 0.514, 0.037, 0.005, slope), leather),
        P(B(0.186, 0.038, 0.254, 0.095 * s, 0.539, 0.037, 0.006, slope), paper));
      for (let i = 0; i < 6; i++) out.push(P(X(0.127 - odd(i, s) * 0.055, 0.005, 0.01, 0.094 * s, 0.559, -0.042 + i * 0.033, slope), wood(50)));
    }
    out.push(...box(-0.305, 0.484, -0.134, 0.865, true),
      P(disc(0.067, 0.105, 0.32, 0.537, -0.016, 8), brass),
      P(disc(0.038, 0.025, 0.32, 0.592, -0.016, 8), ink),
      P(shard(0.054, 0.181, 0.394, 0.728, -0.016, { rz: -0.472 }), bone));
    for (let i = 0; i < 4; i++) out.push(P(disc(0.047, 0.018, -0.42 + i * 0.068, 0.493, 0.137 + 0.065 * Math.sin(i * 3), 7), gold));
    return out;
  }

  function cellShelf() {
    const out = [P(B(0.91, 0.049, 0.293, 0, 0.398, 0, 0.006), wood(46, 1.35))];
    for (const s of sides) out.push(P(B(0.056, 0.49, 0.058, s * 0.387, 0.245, -0.111), wood(3)),
      P(X(0.053, 0.284, 0.044, s * 0.387, 0.277, -0.009, { rx: 0.714 }), wood(12)));
    out.push(...candle(-0.091, 0.424, 0.024, 0.146, 15, 0.037),
      P(ico(0.142, 0.066, 0.102, 0.105, 0.48, 0.03, 1), col(227, 156, 70)),
      P(lathe([[0, 0], [0.051, 0], [0.067, 0.148], [0.056, 0.148], [0.04, 0.033], [0, 0.033]], 8).translate(-0.293, 0.421, 0.018), steel),
      P(lathe([[0, 0], [0.083, 0], [0.097, 0.082], [0.039, 0.162], [0.067, 0.203], [0, 0.189]], 7).translate(0.337, 0.424, 0), col(173, 144, 97)));
    return out;
  }

  function skull(x, y, z, size) {
    const bits = [
      P(ico(0.112, 0.113, 0.097, 0, 0.136, 0, 1), bone),
      P(B(0.146, 0.07, 0.085, 0, 0.046, 0.041, 0.017), bone),
      P(shard(0.017, 0.027, 0, 0.094, 0.096), ink),
      P(X(0.066, 0.007, 0.01, 0, 0.191, 0.081), ink),
    ];
    for (const s of sides) {
      bits.push(P(ico(0.038, 0.033, 0.021, s * 0.046, 0.132, 0.082), ink),
        P(X(0.008, 0.031, 0.009, s * 0.024, 0.037, 0.083), ink),
        P(X(0.007, 0.019, 0.009, s * 0.022, 0.183, 0.085, { rz: s * 0.31 }), ink));
    }
    return move(bits, { x, y, z, s: size });
  }

  function ossuaryWall() {
    const out = [P(B(1.144, 0.842, 0.101, 0, 0.421, -0.167, 0.013), ink)];
    for (let i = 0; i < 3; i++) out.push(P(B(1.163, 0.077, 0.422, 0, 0.039 + i * 0.401, -0.014, 0.018), stone(i + 14)));
    for (const x of [-0.524, -0.201, 0.201, 0.524]) out.push(P(B(0.079, 0.8, 0.309, x, 0.416, 0, 0.012), stone(Math.round(x * 100))));
    for (const x of [-0.36, 0, 0.36]) {
      out.push(...skull(x, 0.073, 0.008, 0.96));
      if (!x) out.push(P(ring(0.066, 0.01, x, 0.088, 0.129, 9), gold, 0.4));
      if (x > 0) out.push(...candle(x, 0.482, 0.043, 0.169, 613, 0.04));
      else out.push(...skull(x, 0.472, 0.026, x ? 0.947 : 1.282));
    }
    return out;
  }

  /** A guard's head is bowed, hands still folded over the pommel. */
  function strongroomDoor() {
    const red = col(156, 37, 35);
    const mail = col(100, 119, 133);
    const out = [
      P(B(1.26, 0.067, 0.8, 0, 0.034, 0, 0.014), stone(11)),
      P(B(1.16, 0.064, 0.63, 0, 0.097, -0.067, 0.012), stone(12, 1.2)),
    ];
    // Broken masonry, a hanging standard and the stores behind the open leaf.
    for (const s of sides) {
      for (let i = 0; i < (s < 0 ? 5 : 3); i++) {
        out.push(P(B(0.156, 0.17, 0.23, s * 0.536, 0.215 + i * 0.172, -0.274, 0.012), stone(i + s, 1.25)));
      }
    }
    for (const y of [0.14, 0.445, 0.75]) {
      out.push(P(B(0.55, 0.043, 0.29, -0.215, y, -0.218, 0.007), wood(17, 1.35)));
    }
    out.push(...box(-0.203, 0.162, -0.212, 0.84), ...pack(-0.178, 0.467, -0.219));
    for (const s of sides) {
      const x = -0.219 + s * 0.108;
      out.push(P(B(0.196, 0.134, 0.201, x, 0.839, -0.212, 0.029), s < 0 ? leather : paper),
        P(X(0.027, 0.139, 0.208, x, 0.839, -0.212), wood(21, 0.7)));
    }
    out.push(P(X(0.055, 0.81, 0.06, 0.035, 0.536, -0.315), wood(22)),
      P(X(0.62, 0.04, 0.046, 0.289, 0.927, -0.312), brass),
      P(prism([[0.084, 0.92], [0.48, 0.92], [0.48, 0.51], [0.282, 0.37], [0.084, 0.51]], 0.022, 'z').translate(0, 0, -0.288), red),
      P(X(0.115, 0.115, 0.018, 0.282, 0.815, -0.265, { rz: Math.PI / 4 }), gold));
    const leaf = [];
    for (let i = 0; i < 4; i++) {
      leaf.push(P(B(0.089, 0.705, 0.056, 0.092 * i, 0.353, 0, 0.007), i % 2 ? mail : iron));
    }
    for (const y of [0.105, 0.579]) {
      leaf.push(P(X(0.38, 0.062, 0.073, 0.138, y, 0), brass));
      for (const x of [0, 0.138, 0.276]) leaf.push(P(ico(0.019, 0.019, 0.018, x, y, 0.04), gold));
    }
    leaf.push(P(new THREE.TorusGeometry(0.051, 0.012, 4, 10).translate(0.244, 0.344, 0.051), gold));
    out.push(...move(leaf, { x: -0.54, y: 0.13, z: -0.12, ry: -1.09 }));

    // Bowed helm, mantle, articulated knees and a sword held point down.
    const knight = [
      P(B(0.33, 0.283, 0.246, 0, 0.143, -0.093, 0.019), stone(17)),
      P(frus(0.4, 0.224, 0.265, 0.132, 0.46).translate(0, 0.09, -0.111), red),
      P(ico(0.162, 0.194, 0.117, 0, 0.398, -0.018, 1), mail),
      P(ico(0.123, 0.147, 0.126, 0, 0.619, 0.042, 1), steel),
      P(B(0.202, 0.089, 0.08, 0, 0.596, 0.129, 0.014, { rx: 0.36 }), iron),
      P(X(0.186, 0.02, 0.019, 0, 0.606, 0.173), ink),
      P(X(0.021, 0.117, 0.02, 0, 0.609, 0.18, { rx: 0.26 }), gold),
      P(shard(0.037, 0.199, 0, 0.197, 0.289), steel),
      P(B(0.246, 0.033, 0.049, 0, 0.384, 0.289, 0.008), gold),
      P(disc(0.019, 0.147, 0, 0.46, 0.289, 7), leather),
      P(ico(0.035, 0.038, 0.037, 0, 0.537, 0.289), gold, 0.36),
    ];
    for (const s of sides) {
      const x = s * 0.133;
      knight.push(P(B(0.106, 0.247, 0.121, x, 0.143, 0.172, 0.018, { rx: -0.2 }), iron),
        P(B(0.115, 0.081, 0.182, x, 0.046, 0.223, 0.016), leather),
        P(B(0.125, 0.11, 0.212, x, 0.272, 0.069, 0.021), mail),
        P(ico(0.072, 0.077, 0.071, x, 0.273, 0.176, 1), steel),
        P(ico(0.105, 0.091, 0.134, x, 0.509, 0.011, 1), steel),
        P(disc(0.107, 0.026, x, 0.483, 0.011, 8), brass),
        P(B(0.095, 0.102, 0.261, 0.097 * s, 0.443, 0.159, 0.018, { rx: 0.21, ry: -s * 0.51 }), mail),
        P(ico(0.055, 0.047, 0.053, s * 0.035, 0.441, 0.274, 1), steel));
    }
    out.push(...move(knight, { x: 0.258, y: 0.13, z: -0.01 }),
      ...box(-0.184, 0.13, 0.113, 0.83, true));
    return out;
  }

  /** A low landing under a partly fallen arch. Living figures stand on it separately. */
  function landing(pair) {
    const out = [P(B(1.221, 0.086, 0.765, 0, 0.043, 0, 0.013), stone(19))];
    if (pair) {
      out.push(P(B(1.19, 0.081, 0.594, 0, 0.125, -0.073, 0.013), stone(23, 1.11)),
        P(B(1.102, 0.08, 0.421, 0, 0.205, -0.138, 0.009), stone(27)));
    } else {
      out.push(P(B(0.315, 0.215, 0.317, -0.387, 0.183, -0.076, 0.011), stone(45)), ...box(-0.385, 0.29, -0.076, 0.768),
        P(disc(0.051, 0.1, 0.396, 0.136, 0.06, 6), iron),
        P(disc(0.022, 0.86, 0.396, 0.516, 0.06, 6), wood(65, 1.3)),
        P(disc(0.035, 0.107, 0.396, 0.907, 0.06, 6), brass),
        P(shard(0.058, 0.139, 0.396, 1.059, 0.06), steel));
    }
    for (const s of sides) {
      for (let i = 0; i < 4; i++) out.push(P(B(0.159, 0.189, 0.222, s * 0.551, 0.181 + i * 0.189, -0.304, 0.014), stone(i * 4 + s)));
      out.push(P(B(0.225, 0.073, 0.294, s * 0.553, 0.852, -0.304, 0.009), stone(12 + s, 1.22)),
        P(B(0.132, 0.31, 0.212, s * 0.465, 0.974, -0.314, 0.006, { rz: s * 0.526 }), stone(20 - s)));
    }
    return out;
  }

  function pinnedBeam() {
    const out = [...pack(-0.348, 0, -0.195)];
    const timber = [
      P(B(1.137, 0.145, 0.146, 0, 0, 0, 0.013), wood(36, 1.44)),
      P(X(1.112, 0.009, 0.028, 0, 0.07, 0.02), wood(15, 0.83)),
      P(X(0.072, 0.167, 0.161, -0.347, 0, 0), iron),
    ];
    for (const s of sides) {
      out.push(P(chunk(0.192, s * 0.43, 0.198 - 0.126 * s, 380 + s), stone(111 + s)));
      timber.push(P(shard(0.037, 0.121, s * 0.543, 0.021, 0, { rz: 1.54 }), wood(37, 1.93)));
    }
    out.push(...move(timber, { x: 0.025, y: 0.201, z: 0.223, ry: 0.307, rz: 0.086 }));
    return out;
  }

  // Echo the warden's three hollows across the ways it keeps shut.
  function wardChain() {
    const out = [];
    for (const s of sides) {
      out.push(P(disc(0.048, 0.65, s * 0.466, 0.325, 0, 6), iron),
        P(shard(0.081, 0.119, s * 0.466, 0.674, 0), brass));
    }
    for (let i = -6; i <= 6; i++) {
      const x = i * 0.075;
      const y = 0.371 + x * x;
      const jewel = i % 3 === 0 && Math.abs(i) < 6;
      out.push(P(new THREE.TorusGeometry(jewel ? 0.087 : 0.046, 0.016, 4, 8).rotateX(i % 2 && !jewel ? 0.94 : 0).translate(x, y, 0), jewel ? gold : steel));
      if (jewel) out.push(P(shard(0.081, 0.093, x, y, 0), violet, 1));
    }
    return out;
  }

  return {
    cellarSteps, herbBed, dryWell: () => basin(false), cisternPool: () => basin(true), practicePosts,
    signalBrazier, drownedAltar, offeringBowl, sealedSlab,
    wardenSlab: () => wardenGate('outer'), wardenSlabMiddle: () => wardenGate('middle'), wardenSlabInner: () => wardenGate('inner'),
    collapsedHall, payDesk, cellShelf, ossuaryWall, strongroomDoor, sentryArch: () => landing(false),
    watchSteps: () => landing(true), pinnedBeam, wardChain,
  };
}
