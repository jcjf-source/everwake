/**
 * Small coastal landmarks, built only when a known hex first needs them.
 * One unit is a hex radius. The pier meets the beach at the top of the sand.
 */
import * as THREE from '../vendor/three.module.min.js';
import { carvedBoats } from './carvedBoats.js';
import { carvedContacts } from './carvedContacts.js';

const PI = Math.PI;

// A strip of cloth or a leaf, seen from either side of the map.
function sheet(...vertices) {
  const coords = [];
  for (let i = 1; i < vertices.length - 1; ++i) {
    const a = vertices[0], b = vertices[i], c = vertices[i + 1];
    coords.push(...a, ...b, ...c, ...c, ...b, ...a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  geo.computeVertexNormals();
  return geo;
}

/** The old lighthouse up to its lamp floor. The gallery is still broken here,
 * and whole once the captain has mended it (carvedHarbour.js). */
export function towerStone({ part, C, box, cyl }) {
  const stone = C(131, 126, 110), pale = C(232, 218, 178), chalk = C(246, 227, 189), rust = C(170, 61, 38);
  const dark = C(53, 49, 46), iron = C(48, 68, 72);
  return [
    part(cyl(0.46, 0.54, 0.16, 0, 0.08, 0, { seg: 10 }), stone),
    part(cyl(0.29, 0.4, 0.56, 0, 0.43, 0, { seg: 10 }), pale),
    part(cyl(0.26, 0.3, 0.25, 0, 0.82, 0, { seg: 10 }), rust),
    part(cyl(0.21, 0.265, 0.45, 0, 1.16, 0, { seg: 10 }), chalk),
    part(cyl(0.36, 0.23, 0.13, 0, 1.4, 0, { seg: 10 }), stone),
    part(cyl(0.37, 0.37, 0.06, 0, 1.485, 0, { seg: 10 }), iron),
    part(box(0.17, 0.34, 0.055, 0, 0.31, 0.36), dark),
    part(box(0.23, 0.05, 0.09, 0, 0.49, 0.355), stone),
    part(box(0.075, 0.17, 0.04, 0, 1.14, 0.236), iron),
    part(box(0.04, 0.17, 0.075, -0.243, 1.14, 0), iron),
    part(box(0.25, 0.08, 0.21, 0, 0.1, 0.51), stone),
  ];
}

/** Two of the six cottages on the quay. `pane` is how much light is behind the glass. */
export function cottageRow({ part, C, box, cyl }, pane = 0) {
  const timber = C(124, 77, 48), rail = C(185, 125, 72), stone = C(131, 126, 110), pale = C(232, 218, 178);
  const glass = pane ? C(255, 201, 112) : C(53, 49, 46);
  const out = [];
  for (const [x, z, roof] of COTTAGES) {
    out.push(part(box(0.52, 0.43, 0.56, x, 0.21, z), pale),
      part(box(0.14, 0.28, 0.035, x - 0.08, 0.13, z + 0.28), timber),
      part(box(0.11, 0.12, 0.035, x + 0.11, 0.26, z + 0.28), glass, pane),
      part(box(0.11, 0.44, 0.1, x + 0.12, 0.48, z - 0.13), stone));
    for (const sign of [-1, 1]) {
      out.push(part(box(0.4, 0.054, 0.68, 0, 0, 0).rotateZ(-sign * 0.54).translate(x + sign * 0.17, 0.51, z), C(...roof)));
    }
    out.push(part(box(0.33, 0.22, 0.51, x, 0.44, z), pale));
  }
  for (const x of [-0.6, -0.21, 0.48]) out.push(part(cyl(0.028, 0.032, 0.32, x, 0.15, 0.36), timber));
  out.push(part(box(1.14, 0.052, 0.044, -0.06, 0.22, 0.36), rail));
  return out;
}
export const COTTAGES = Object.freeze([[-0.32, -0.15, [170, 61, 38]], [0.29, -0.34, [42, 119, 117]]]);

export function carvedCoast({ part, C, box, cyl, cone, ico, torus, octa }) {
  const dark = C(53, 49, 46), timber = C(124, 77, 48), rail = C(185, 125, 72), rope = C(220, 185, 119);
  const stone = C(131, 126, 110), pale = C(232, 218, 178), chalk = C(246, 227, 189), rust = C(170, 61, 38);
  const copper = C(42, 119, 117), iron = C(48, 68, 72), gold = C(239, 172, 78);
  function beam(a, b, radius, colour, tip = radius) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const length = Math.hypot(dx, dy, dz);
    const geo = cyl(tip, radius, length, 0, 0, 0, { seg: 5 });
    geo.rotateZ(-Math.acos(dy / length)).rotateY(-Math.atan2(dz, dx));
    return part(geo.translate(a[0] + dx / 2, a[1] + dy / 2, a[2] + dz / 2), colour);
  }

  function jetty(shore) {
    const y = shore ? 0.04 : 0.25;
    const out = [];
    for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * 0.145;
      out.push(part(box(0.138, 0.052, 0.71 + 0.03 * (i % 3), x, y, 0, Math.sin(i * 3) * 0.032), i % 4 === 0 ? timber : rail));
    }
    for (const side of [-1, 1]) {
      const z = side * 0.33;
      out.push(part(box(1.72, 0.11, 0.075, 0, y - 0.06, z), timber));
      for (const x of [-0.69, 0.68]) {
        out.push(part(cyl(0.051, 0.063, y + 0.32, x, y / 2 + 0.12, z), timber),
          part(cyl(0.062, 0.062, 0.046, x, y + 0.18, z), rope));
        if (shore && side < 0) {
          out.push(part(box(0.105, 0.14, 0.105, x, y + 0.34, z), gold, 0.85),
            part(cone(0.12, 0.085, x, y + 0.45, z, { seg: 4, spin: PI / 4 }), iron));
        }
      }
      if (side < 0) {
        out.push(beam([-0.69, y + 0.19, z], [0, y + 0.08, z], 0.014, rope),
          beam([0, y + 0.08, z], [0.68, y + 0.19, z], 0.014, rope));
      }
    }
    if (shore) out.push(part(box(0.24, 0.23, 0.24, -0.5, 0.16, -0.51, 0.18), rail),
      part(box(0.28, 0.19, 0.26, -0.26, 0.14, -0.58, -0.12), timber));
    else out.push(part(torus(0.112, 0.026, 0.43, y + 0.05, -0.1), rope));
    return out;
  }

  function lighthouse() {
    const out = towerStone({ part, C, box, cyl });
    out.push(part(cyl(0.15, 0.18, 0.26, 0, 1.63, 0, { seg: 8 }), iron));
    // Broken gallery, with one side of the frame and its roof still hanging on.
    for (let i = 0; i < 10; i++) {
      const a = i * PI / 5, x = Math.sin(a), z = Math.cos(a);
      if (i > 1 && i < 9) out.push(part(cyl(0.015, 0.017, 0.21, x * 0.34, 1.61, z * 0.34), iron));
      if (i > 1 && i < 8) {
        const b = a + PI / 5;
        out.push(beam([x * 0.34, 1.7, z * 0.34], [Math.sin(b) * 0.34, 1.7, Math.cos(b) * 0.34], 0.016, iron));
      }
      if (i % 2 === 0) out.push(part(box(0.14, 0.21, 0.13, x * 0.38, 0.19, z * 0.38, a), stone));
      if (i > 2 && i < 9) out.push(part(cyl(0.022, 0.022, 0.35, x * 0.22, 1.67, z * 0.22), rail));
    }
    out.push(part(cone(0.32, 0.24, -0.08, 1.94, -0.03, { seg: 8, rz: 0.24 }), copper),
      part(cyl(0.017, 0.027, 0.18, -0.13, 2.08, -0.03, { rz: 0.24 }), iron),
      part(ico(0.17, 0.12, 0.12, -0.5, 0.07, 0.24), stone),
      part(ico(0.11, 0.08, 0.15, 0.52, 0.05, 0.04), pale));
    return out;
  }

  function skiff() {
    const out = [];
    // Planks narrow at each end. The bow rises and one side is staved in.
    const stations = [[-0.72, 0.11, 0.29], [-0.44, 0.29, 0.25], [0.11, 0.33, 0.24], [0.51, 0.23, 0.28], [0.83, 0, 0.42]];
    for (const side of [-1, 1]) {
      for (let i = 1; i < stations.length; i++) {
        const [z, x, y] = stations[i - 1], [end, w, high] = stations[i];
        const a = [side * x, y, z], b = [side * w, high, end];
        out.push(part(sheet([0, -0.12, z], a, b, [0, -0.12, end]), i % 2 ? timber : dark));
        if (side !== 1 || i !== 2) out.push(beam(a, b, 0.028, rail));
      }
    }
    out.push(part(box(0.21, 0.21, 0.044, 0, 0.18, -0.71), timber),
      part(box(0.46, 0.07, 1.02, 0, 0.1, 0), timber),
      part(box(0.54, 0.04, 0.13, 0, 0.23, -0.38), rail),
      part(box(0.46, 0.04, 0.14, 0, 0.22, 0.35), rail),
      beam([0, 0.12, -0.09], [-0.14, 1.42, -0.19], 0.046, timber, 0.025),
      beam([-0.56, 1.08, -0.26], [0.41, 1.24, -0.08], 0.024, rail),
      beam([-0.13, 1.35, -0.17], [0, 0.42, 0.81], 0.009, rope),
      beam([-0.13, 1.35, -0.17], [0, 0.3, -0.72], 0.009, rope),
      part(sheet([-0.14, 1.42, -0.18], [-0.14, 1.3, -0.18], [0.26, 1.39, -0.23]), rust));
    // Strips of canvas, torn through below the yard.
    for (let i = 0; i < 6; i++) {
      const x = -0.53 + 0.15 * i, y = 1.15 + 0.16 * x, z = -0.15 + x * 0.18;
      const length = [0.47, 0.55, 0.37, 0.6, 0.27, 0.43][i];
      out.push(part(sheet([x, y, z], [x + 0.151, y + 0.024, z + 0.027],
        [x + 0.19, y - length * 0.78, z + 0.14], [x + 0.06, y - length, z + 0.15]), i % 3 === 0 ? rope : chalk));
    }
    return out;
  }

  function palms() {
    const out = [];
    for (const [x, z, h] of [[-0.23, -0.16, 1.04], [0.24, 0.12, 0.76]]) {
      out.push(beam([x * 0.58, 0, z], [x, h * 0.52, z], 0.065, timber, 0.048),
        beam([x, h * 0.51, z], [x, h, z], 0.05, rail, 0.034));
      for (let i = 0; i < 8; i++) {
        const a = i * PI / 4 + h;
        const point = (d, y, w = 0) => [x + (Math.sin(a) * d + Math.cos(a) * w) * h,
          h * (1 + y), z + (Math.cos(a) * d - Math.sin(a) * w) * h];
        const tip = point(0.55, i % 2 ? -0.2 : -0.08);
        for (const side of [-1, 1]) out.push(part(sheet(point(0, 0), point(0.23, 0.17), tip,
          point(0.27, 0.06, side * 0.107)), side === 1 ? C(70, 155, 82) : C(34, 106, 74)));
      }
      out.push(part(ico(0.12, 0.078, 0.1, x, h - 0.02, z), C(88, 91, 43)));
    }
    return out;
  }

  function coral() {
    const out = [];
    for (const [x, z, colour] of [[-0.26, 0.12, C(229, 105, 75)], [0.15, -0.14, C(245, 152, 82)], [0.23, 0.24, C(196, 80, 80)]]) {
      out.push(part(ico(0.28, 0.18, 0.24, x, -0.03, z), C(62, 112, 105)));
      for (let i = -1; i <= 1; ++i) {
        const fork = [x + i * 0.13, 0.22 - Math.abs(i) * 0.045, z + 0.05 * i];
        out.push(beam([x, 0.02, z], fork, 0.055, colour, 0.042));
        for (const s of [-1, 1]) out.push(beam(fork, [fork[0] + 0.048 * s, fork[1] + 0.112, z + s * 0.08], 0.037, colour, 0.018));
      }
    }
    return out;
  }

  function kelp() {
    return Array.from({ length: 12 }, (_, i) => {
      const a = i * 2.4, x = Math.sin(a) * i * 0.036, z = Math.cos(a) * i * 0.036;
      return part(sheet([x, -0.07, z], [x + 0.08, -0.07, z + 0.02], [x + 0.16, 0.18 + 0.045 * (i % 4), z - 0.05]),
        i % 2 ? C(89, 142, 77) : C(34, 105, 84));
    });
  }

  function arch() {
    const out = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) out.push(part(box(0.32, 0.265, 0.4, side * 0.44, 0.131 + i * 0.26, 0, i * 0.043), i % 2 ? stone : pale));
      out.push(part(box(0.39, 0.12, 0.5, side * 0.44, 1.07, 0), pale));
    }
    out.push(part(box(1.46, 0.25, 0.49, 0, 1.25, 0), stone), part(box(0.26, 0.36, 0.54, 0, 1.24, 0), pale));
    return out;
  }

  return {
    ...carvedBoats({part,C,box,octa,beam,sheet}),
    ...carvedContacts({part,C,box,cyl,ico,torus,beam,sheet}),
    'coast:quay': () => jetty(true), 'coast:pier': () => jetty(false), 'coast:skiff': skiff,
    'coast:lighthouse': lighthouse, 'coast:cottages': () => cottageRow({ part, C, box, cyl }), 'coast:palms': palms,
    'coast:coral': coral, 'coast:kelp': kelp, 'coast:arch': arch,
  };
}
