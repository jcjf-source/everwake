/**
 * Models carved in code: the stone a ruin is built of inside: its low courses, corner posts, sills, piers and broken columns.
 *
 * `carvedRuinStone(kit)` returns `{ key: () => parts }`: for each model key carved here, a builder of its parts, each
 * `[geometry, colour, false, glow]` (the kit's `part(geometry, colour, glow)`), as render/figureModels.js builds
 * its own. A key listed here is drawn from here (figureModels.js CARVED). Units are hex sizes, y up, feet at
 * y = 0; front to +z. The same numbers every time: any unevenness is hashed from a number, never Math.random.
 *
 * Each piece keeps the size of the plain one it stands in place of (walls are placed and scaled by them), and is
 * cut in a pale, neutral stone of several tones (a dark footing, a body of uneven blocks, a pale cap) so that the
 * tint of the ruin's set and room (ruinStone.js) makes it that building's. What grows and lies on the stone has its
 * own colour: moss, ivy, lichen, soot, a band of red stone, a chapel's painted plaster. Which carving stands where
 * is ruinStone.js's choice (`courseKey`, `postKey`).
 */
/** A geometry with a normal to each face (flat-shaded). */
function flat(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

/** A repeatable 0 … 1 for a block's unevenness (the same as the plain courses were laid with, so the walls keep their shape). */
const wob = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// The stones (0 … 255).
const PALE = [170, 164, 152];
const WARM = [178, 160, 134];
const COOL = [140, 150, 156];
const FOOT = [98, 94, 92];
const CAP = [194, 188, 172];
const DRESSED = [196, 188, 168];
const RED = [148, 82, 64];
const SLATE = [70, 76, 88];
const SOOT = [36, 32, 30];
const DAMP = [74, 98, 70];
const MOSS = [86, 128, 52];
const MOSS_LIT = [128, 158, 60];
const LICHEN = [168, 174, 112];
const IVY = [44, 104, 48];
const IVY_LIT = [84, 142, 60];
const STEM = [92, 72, 50];
const PLASTER = [226, 212, 180];
const OCHRE = [206, 152, 62];
const MADDER = [158, 56, 46];
const AZURE = [62, 104, 150];

/** @param {{ part: Function, C: Function, ico: Function, box: Function, cyl: Function, cone: Function, octa: Function, torus: Function }} kit */
export function carvedRuinStone(kit) {
  const { part, C, box, cyl, ico, octa } = kit;
  const P = (geo, rgb, glow = 0) => part(flat(geo), C(rgb[0], rgb[1], rgb[2]), glow);
  /** A block's own stone: most the pale one, some a warmer or a cooler one, each lighter or darker than the next. */
  const stoneOf = (n, k = 1) => {
    const which = wob(n + 71);
    const base = which < 0.2 ? WARM : which < 0.36 ? COOL : PALE;
    return times(base, k * (0.78 + 0.36 * wob(n + 13)));
  };
  /** A cushion of moss lying on (x, y, z). */
  const cushion = (x, y, z, rx, rz, n) => P(ico(rx, 0.02 + 0.008 * wob(n), rz, x, y, z), wob(n + 5) < 0.4 ? MOSS_LIT : MOSS);
  /** A leaf of ivy at (x, y, z), lying against a face that looks along z (`side`: 1 or −1; 0 lying flat on top). */
  const leaf = (x, y, z, side, n) => P(
    octa(0.04 + 0.018 * wob(n), side ? 0.04 + 0.014 * wob(n + 1) : 0.009, side ? 0.01 : 0.036 + 0.012 * wob(n + 1), x, y, z, { tz: (wob(n + 2) - 0.5) * 1.2 }),
    wob(n + 3) < 0.38 ? IVY_LIT : times(IVY, 0.8 + 0.4 * wob(n + 4)),
  );

  /**
   * One length of a wall's low courses, along x (1 long): a footing and two rows of blocks, the upper one broken by
   * `salt`. `style`: what lies on it and what it is cut from.
   */
  function course(salt, style = 'plain') {
    const whole = style === 'plaster' || style === 'dressed' || style === 'band';
    const foot = style === 'moss' ? mix3(FOOT, DAMP, 0.7) : style === 'soot' ? times(FOOT, 0.85) : style === 'dressed' ? times(PALE, 0.8) : style === 'ivy' ? mix3(FOOT, DAMP, 0.35) : FOOT;
    const out = [P(box(1.02, 0.07, 0.25, 0, 0.015, 0), foot)];
    /** The blocks laid: `{ x, w, top (its upper face), d, row }`. */
    const laid = [];
    for (const [row, y, h, d] of [[0, 0.1, 0.1, 0.19], [1, 0.195, 0.09, 0.165]]) {
      let x = -0.5;
      let n = salt * 10 + row * 5;
      while (x < 0.499) {
        let w = style === 'dressed' ? (row && x < -0.49 ? 0.125 : 0.25) : 0.2 + 0.14 * wob(n);
        if (0.5 - x - w < 0.12) w = 0.5 - x;
        if (row === 0 || whole || wob(n + 40) > 0.34) {
          const top = h * (row ? (whole ? 0.96 + 0.08 * wob(n + 9) : 0.75 + 0.5 * wob(n + 9)) : 1);
          const deep = d * (style === 'dressed' ? 1 : 0.94 + 0.12 * wob(n + 5));
          const z = style === 'dressed' ? 0 : (wob(n + 6) - 0.5) * 0.02;
          let c = stoneOf(n, row ? 1.06 : 0.9);
          if (style === 'moss') c = mix3(c, DAMP, row ? 0.12 : 0.42);
          else if (style === 'ivy') c = mix3(c, DAMP, row ? 0 : 0.14);
          else if (style === 'soot') c = mix3(c, SOOT, row ? 0.45 + 0.35 * wob(n + 21) : 0.08 + 0.22 * wob(n + 21));
          else if (style === 'band') c = row ? times(RED, 0.82 + 0.3 * wob(n + 13)) : times(mix3(PALE, CAP, 0.5), 0.86 + 0.22 * wob(n + 13));
          else if (style === 'dressed') c = times(DRESSED, 0.88 + 0.16 * wob(n + 13));
          else if (style === 'plaster') c = times(mix3(PALE, CAP, 0.3), 0.84 + 0.2 * wob(n + 13));
          else if (row && wob(n + 33) < 0.3) c = times(CAP, 0.92 + 0.1 * wob(n)); // (a cap stone, clean and pale)
          out.push(P(box(w - 0.012, top, deep, x + w / 2, y - h / 2 + top / 2, z, row && !whole ? (wob(n + 7) - 0.5) * 0.08 : 0), c));
          laid.push({ x: x + w / 2, w, top: y - h / 2 + top, d: deep, row, n });
        } else {
          laid.push({ x: x + w / 2, w, top: 0.15, d: 0.19, row: 0, n, gap: true });
        }
        x += w;
        n += 1;
      }
    }
    const tops = laid.filter((b) => b.row === 1 || b.gap);

    if (style === 'plain') {
      // Lichen: a pale yellow crust on a top or two; a chip lying at its foot.
      tops.forEach((b, i) => { if (wob(b.n + 50) < 0.36) out.push(P(box(b.w * 0.5, 0.008, 0.09, b.x + (wob(b.n + 51) - 0.5) * 0.06, b.top + 0.003, (wob(b.n + 52) - 0.5) * 0.05, wob(i) * 1.5), wob(b.n + 53) < 0.5 ? LICHEN : times(CAP, 1.04))); });
      out.push(P(ico(0.045, 0.03, 0.035, -0.3 + 0.6 * wob(salt + 60), 0.03, 0.105), stoneOf(salt + 61, 0.84)));
    }
    if (style === 'moss') {
      tops.forEach((b) => { if (wob(b.n + 50) < 0.8) out.push(cushion(b.x + (wob(b.n + 51) - 0.5) * 0.05, b.top - 0.002, (wob(b.n + 52) - 0.5) * 0.05, b.w * (0.3 + 0.16 * wob(b.n + 54)), 0.06 + 0.025 * wob(b.n + 55), b.n)); });
      // Moss creeping up from the damp at its foot, on either face.
      for (let i = 0; i < 5; i++) {
        const s = i % 2 ? -1 : 1;
        const h = 0.05 + 0.06 * wob(salt + 70 + i);
        out.push(P(box(0.1 + 0.1 * wob(salt + 80 + i), h, 0.012, -0.4 + 0.2 * i + 0.06 * wob(salt + 90 + i), 0.05 + h / 2, s * 0.103), wob(salt + 75 + i) < 0.5 ? MOSS : times(DAMP, 0.9)));
      }
    }
    if (style === 'ivy') {
      // Two stems over the wall, and their leaves down both faces and along its top.
      for (let v = 0; v < 2; v++) {
        const x0 = -0.3 + 0.52 * v + 0.12 * wob(salt + 100 + v);
        const here = tops.reduce((a, b) => (Math.abs(b.x - x0) < Math.abs(a.x - x0) ? b : a), tops[0]);
        out.push(P(box(0.014, 0.012, 0.2, x0, here.top + 0.004, 0, 0.25 * (wob(salt + 101 + v) - 0.5)), STEM));
        for (let i = 0; i < 4; i++) out.push(leaf(x0 + (wob(salt + 110 + v * 9 + i) - 0.5) * 0.2, here.top + 0.008, (i - 1.5) * 0.045, 0, salt + 120 + v * 9 + i));
        for (const s of [-1, 1]) {
          const n0 = salt + 140 + v * 20 + (s + 1) * 5;
          const fall = 5 + Math.floor(3 * wob(n0));
          for (let i = 0; i < fall; i++) {
            const t = (i + 0.5) / fall;
            out.push(leaf(x0 + (wob(n0 + i) - 0.5) * (0.14 + 0.26 * t), here.top - 0.02 - t * (here.top - 0.07), s * 0.106, s, n0 + 30 + i));
          }
        }
      }
    }
    if (style === 'soot') {
      // Streaks of black down its faces, where the smoke of years ran.
      for (let i = 0; i < 4; i++) {
        const s = i % 2 ? -1 : 1;
        const h = 0.08 + 0.08 * wob(salt + 170 + i);
        out.push(P(box(0.05 + 0.07 * wob(salt + 175 + i), h, 0.01, -0.36 + 0.24 * i + 0.05 * wob(salt + 180 + i), 0.235 - h / 2 - 0.03, s * 0.092), SOOT));
      }
    }
    if (style === 'plaster') {
      // Old plaster on both faces, fallen away in places: cream, with a dado of ochre and a line of madder; a scrap of blue.
      for (const s of [-1, 1]) {
        let x = -0.49;
        let i = 0;
        while (x < 0.45) {
          const n = salt + 200 + i * 7 + (s + 1) * 40;
          const w = 0.16 + 0.2 * wob(n);
          const gap = 0.03 + 0.1 * wob(n + 1);
          const right = Math.min(0.49, x + w);
          const top = 0.19 + 0.035 * wob(n + 2);
          const low = 0.06 + 0.05 * wob(n + 3);
          const mid = (x + right) / 2;
          out.push(P(box(right - x, top - low, 0.012, mid, (top + low) / 2, s * 0.089), times(PLASTER, 0.9 + 0.12 * wob(n + 4))));
          out.push(P(box(right - x, 0.03, 0.006, mid, 0.118, s * 0.097), wob(n + 5) < 0.75 ? OCHRE : AZURE));
          out.push(P(box(right - x, 0.014, 0.006, mid, 0.168, s * 0.097), wob(n + 6) < 0.8 ? MADDER : AZURE));
          x = right + gap;
          i += 1;
        }
      }
    }
    if (style === 'dressed') {
      // A moulding along its foot and a clean cap along its head.
      out.push(P(box(1.0, 0.018, 0.215, 0, 0.058, 0), times(DRESSED, 0.72)));
      out.push(P(box(1.0, 0.014, 0.19, 0, 0.246, 0), times(CAP, 1.06)));
    }
    if (style === 'band') {
      // A thin pale string course between the two stones.
      out.push(P(box(1.0, 0.012, 0.2, 0, 0.151, 0), times(CAP, 1.02)));
    }
    return out;
  }

  /** The block a wall ends or turns on: a dark plinth, two drums, a pale cap. */
  function post(style = 'plain') {
    const door = style === 'door';
    const moss = style === 'moss';
    const body = door ? DRESSED : PALE;
    const out = [
      P(cyl(0.17, 0.19, 0.08, 0, 0.03, 0, { seg: 6 }), moss ? mix3(FOOT, DAMP, 0.6) : door ? times(DRESSED, 0.6) : FOOT),
      P(cyl(0.135, 0.145, 0.15, 0, 0.14, 0, { seg: 6, spin: 0.1 }), moss ? mix3(times(body, 0.84), DAMP, 0.3) : times(body, door ? 0.96 : 0.84)),
      P(cyl(0.125, 0.135, 0.11, 0.006, 0.27, 0.004, { seg: 6, spin: -0.07 }), door ? times(body, 1.04) : times(WARM, 0.98)),
      P(cyl(0.155, 0.13, 0.045, 0, 0.345, 0, { seg: 6 }), times(CAP, door ? 1.06 : 1)),
    ];
    if (door) {
      // A jamb is marked: a band of dark slate and a line of red under its cap.
      out.push(P(cyl(0.143, 0.146, 0.034, 0, 0.2, 0, { seg: 6, spin: 0.1 }), SLATE));
      out.push(P(cyl(0.136, 0.134, 0.016, 0.004, 0.312, 0.003, { seg: 6, spin: -0.07 }), RED));
    }
    if (moss) {
      out.push(P(ico(0.1, 0.024, 0.085, 0.02, 0.366, -0.015), MOSS));
      out.push(P(ico(0.05, 0.016, 0.045, -0.06, 0.37, 0.05), MOSS_LIT));
      out.push(P(box(0.11, 0.1, 0.014, 0.01, 0.12, 0.122, 0.1), MOSS));
      out.push(P(box(0.09, 0.07, 0.014, -0.02, 0.1, -0.122, 0.1), times(DAMP, 0.9)));
    } else if (!door) {
      out.push(P(box(0.07, 0.008, 0.06, 0.03, 0.369, -0.02, 0.5), LICHEN));
    }
    return out;
  }

  /** The worn step of a doorway, level with the paving: pale slabs, the middle one trodden dark, between two lines of red stone. */
  function ruinSill() {
    const out = [-0.3, 0, 0.3].map((x, i) => P(box(0.285, 0.05, 0.3 + 0.03 * i, x, -0.008 + 0.004 * i, 0, (i - 1) * 0.03), times(i === 1 ? mix3(DRESSED, WARM, 0.5) : DRESSED, i === 1 ? 0.8 : 0.98 + 0.06 * i)));
    for (const s of [-1, 1]) out.push(P(box(0.8, 0.012, 0.034, 0, 0.018, s * 0.118), times(RED, 0.95 + 0.1 * s)));
    return out;
  }

  /** A great pier broken off low, its drums beside it. */
  function ruinPier() {
    return [
      P(cyl(0.42, 0.46, 0.08, 0, 0.04, 0, { seg: 8 }), mix3(FOOT, DAMP, 0.25)),
      P(cyl(0.34, 0.38, 0.08, 0, 0.12, 0, { seg: 8 }), times(PALE, 0.78)),
      P(cyl(0.27, 0.29, 0.2, 0, 0.26, 0, { seg: 8, spin: 0.2 }), times(PALE, 0.98)),
      P(cyl(0.292, 0.296, 0.03, 0, 0.345, 0, { seg: 8, spin: 0.2 }), RED),
      P(cyl(0.255, 0.27, 0.12, 0.01, 0.42, 0.01, { seg: 8, rz: 0.1 }), times(CAP, 1.02)),
      P(cyl(0.24, 0.24, 0.2, 0.56, 0.2, 0.16, { seg: 8, rx: Math.PI / 2, spin: 0.3 }), times(WARM, 0.92)),
      P(ico(0.12, 0.08, 0.1, 0.42, 0.05, -0.28), times(COOL, 0.8)),
      // Moss where the rain stands: on the plinth, and on the fallen drum.
      P(ico(0.13, 0.022, 0.09, -0.22, 0.086, 0.3), MOSS),
      P(ico(0.09, 0.02, 0.08, 0.26, 0.086, -0.3), MOSS_LIT),
      P(ico(0.12, 0.03, 0.09, 0.56, 0.432, 0.14), MOSS),
      P(box(0.1, 0.008, 0.08, -0.06, 0.482, 0.04, 0.4), LICHEN),
    ];
  }

  /** A column down: its foot standing, its drums where they rolled. */
  function brokenColumn() {
    return [
      P(cyl(0.19, 0.21, 0.06, -0.12, 0.03, -0.08, { seg: 8 }), mix3(FOOT, DAMP, 0.2)),
      P(cyl(0.135, 0.145, 0.17, -0.12, 0.145, -0.08, { seg: 8 }), times(PALE, 0.94)),
      P(cyl(0.147, 0.149, 0.022, -0.12, 0.2, -0.08, { seg: 8 }), RED),
      P(cyl(0.125, 0.135, 0.1, -0.115, 0.27, -0.08, { seg: 8, rz: 0.14 }), times(CAP, 1.02)),
      P(cyl(0.13, 0.13, 0.17, 0.17, 0.12, 0.02, { seg: 8, rx: Math.PI / 2, spin: 0.2 }).rotateY(0.4), times(WARM, 0.94)),
      P(cyl(0.125, 0.125, 0.12, 0.02, 0.115, 0.2, { seg: 8, rz: Math.PI / 2 }).rotateY(0.25), times(COOL, 0.92)),
      P(ico(0.06, 0.04, 0.05, 0.3, 0.03, 0.18), times(PALE, 0.74)),
      P(ico(0.08, 0.02, 0.06, 0.16, 0.243, 0.08), MOSS),
      P(ico(0.05, 0.016, 0.05, -0.02, 0.064, -0.2), MOSS_LIT),
    ];
  }

  return {
    ruinCourse: () => course(1),
    ruinCourseB: () => course(2),
    ruinCourseC: () => course(3),
    ruinCourseMoss: () => course(2, 'moss'),
    ruinCourseIvy: () => course(3, 'ivy'),
    ruinCourseSoot: () => course(1, 'soot'),
    ruinCoursePlaster: () => course(2, 'plaster'),
    ruinCourseBand: () => course(3, 'band'),
    ruinCourseDressed: () => course(1, 'dressed'),
    ruinPost: () => post(),
    ruinPostMoss: () => post('moss'),
    ruinPostDoor: () => post('door'),
    ruinSill,
    ruinPier,
    brokenColumn,
  };
}
