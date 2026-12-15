/**
 * What stands in a cave besides its tells: boulders and stalagmites along
 * the foot of the rock, and each chamber dressed for what it is (its `tell`,
 * systems/interior.js): a crystal grotto, a bone den, a dripstone hall. Also
 * the same round a fight in a cave (`caveBackdrop`). Pure, and the same for
 * the same cave; figurePlace.js `interiorFigures` puts it in the frame.
 *
 * The rules it keeps:
 *  - everything stands at the edge of the floor, where floor meets rock
 *    (caveRock.js `floorEdge`): a hex's middle is clear, and so is the way
 *    from one hex to the next;
 *  - only on floor that has been seen, as veiled as that floor, and gone
 *    when the floor under it has come down;
 *  - what stands on the near side of the floor is low (`lowered`), however
 *    the map is turned, so nothing hides the way or who walks it;
 *  - nothing here is a thing to take: no chest, no pack, no loose stone in
 *    a middle. A tell and a nook stay the only things with a use.
 */
import { hashCoords } from '../core/hash.js';
import { hashString } from '../core/rng.js';
import { FOG } from '../world/mapMemory.js';
import { DARK, floorEdge, OPEN, ROCK } from './caveRock.js';

const SQ3 = Math.sqrt(3);
const TAU = Math.PI * 2;
/** The ways to a hex's six neighbours, with the angle each lies at (x to z). */
const SIDES = Object.freeze([[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([dq, dr]) => Object.freeze({ dq, dr, way: Math.atan2(1.5 * dr, SQ3 * (dq + dr / 2)) })));
const middle = (h) => ({ x: SQ3 * (h.q + h.r / 2), z: 1.5 * h.r });

/** The least a tall thing on the near side keeps of its height. */
const LOWEST = 0.22;
/**
 * How much of its height a thing at (x, z) on the edge of the floor keeps: `way` is the way out from the floor's
 * middle to it, `eye` where the eye stands (caveRock.js eyeOf). All of it on the far side, `least` of it between
 * the eye and the floor.
 */
export function lowered(x, z, way, eye, least = LOWEST) {
  const dx = x - eye.x; const dz = z - eye.z;
  const far = (Math.cos(way) * dx + Math.sin(way) * dz) / (Math.hypot(dx, dz) || 1);
  const t = Math.max(0, Math.min(1, (far + 0.35) / 0.6));
  return least + (1 - least) * t * t * (3 - 2 * t);
}

/** What each tell's chamber is dressed in: how likely each side of its floor has a piece, and the pieces (key, share, scale from, to, out past the edge, least kept when near). */
const DRESS = Object.freeze({
  crystal: { fill: 0.85, heart: 1, kinds: [['crystalCluster', 0.5, 0.7, 1.15, 0.02, 0.5], ['crystalSpray', 0.34, 0.7, 1.2, -0.06, 0.7], ['caveBoulder', 0.16, 0.8, 1.2, 0.04, 0.6]] },
  bones: { fill: 0.75, heart: 0.95, kinds: [['boneScatter', 0.44, 0.8, 1.2, -0.12, 1], ['ribCage', 0.2, 0.9, 1.25, -0.1, 0.8], ['caveBoulder', 0.22, 0.8, 1.3, 0.05, 0.6], ['stalagmite', 0.14, 0.8, 1.1, 0.02, 0.4]] },
  chest: { fill: 0.7, heart: 0.95, kinds: [['caveColumn', 0.46, 0.85, 1.2, 0.06, 0.2], ['stalagmite', 0.34, 0.8, 1.3, 0, 0.4], ['caveBoulder', 0.2, 0.8, 1.2, 0.04, 0.6]] },
  altar: { fill: 0.75, heart: 1, kinds: [['caveColumn', 0.6, 0.9, 1.25, 0.06, 0.2], ['stalagmite', 0.4, 0.8, 1.3, 0, 0.4]] },
  camp: { fill: 0.5, heart: 0.7, kinds: [['caveBoulder', 0.6, 0.8, 1.3, 0.04, 0.6], ['stalagmite', 0.4, 0.7, 1, 0.02, 0.4]] },
});
/** And a passage: sparser, so the chambers are places to come to. */
const PASSAGE = Object.freeze({ fill: 0.34, kinds: [['caveBoulder', 0.48, 0.65, 1.2, 0.03, 0.6], ['stalagmite', 0.34, 0.65, 1.1, 0.01, 0.4], ['caveColumn', 0.1, 0.8, 1, 0.08, 0.2], ['crystalSpray', 0.08, 0.45, 0.65, -0.02, 0.7]] });

/** The glow of crystal, by the cave: cold green-blue, sea green, or towards violet. Near one another, and never the gold of a mark. */
const CRYSTAL_TINTS = Object.freeze([[1, 1, 1], [0.8, 1.1, 0.86], [1.15, 0.86, 1.25]]);

function pick(kinds, u) {
  let at = u;
  for (const k of kinds) { if (at < k[1]) return k; at -= k[1]; }
  return kinds[kinds.length - 1];
}

/**
 * Every piece of the cave `layout`, seen or not, in the same order each time:
 * `{ key, at (the hex of floor it stands on), chamber (index or -1), x, z, way, turn, scale, least }`.
 * Worked out from the whole floor as it was cut, so a piece never moves as more is seen or as the place comes down.
 * @param {{ index: number, at: {q:number,r:number}, hexes: ReadonlyArray<{q:number,r:number}>, heart: boolean, tell?: string }[]} chambers
 */
export function caveDressing(layout, chambers = []) {
  const wasFloor = (q, r) => { const t = layout.tileAt({ q, r }); return !!t && (t.terrain === 'caveFloor' || !!t.rubble); };
  const salt = hashString(layout.cells.reduce((s, h) => (wasFloor(h.q, h.r) ? `${s}${h.q},${h.r};` : s), '')) & 0xffff;
  const { foot } = floorEdge((q, r) => (wasFloor(q, r) ? OPEN : layout.has({ q, r }) ? ROCK : DARK));
  return { salt, foot, wasFloor, pieces: dressFloor({ floor: layout.cells.filter((h) => wasFloor(h.q, h.r)), wasFloor, foot, chambers, mouth: layout.mouth, salt }) };
}

function dressFloor({ floor, wasFloor, foot, chambers, mouth, salt }) {
  const roomOf = new Map();
  for (const c of chambers) for (const h of c.hexes) roomOf.set(`${h.q},${h.r}`, c);
  const out = [];
  for (const h of floor) {
    const room = roomOf.get(`${h.q},${h.r}`) ?? null;
    const dress = room ? DRESS[room.tell] ?? DRESS.crystal : PASSAGE;
    const fill = room?.heart ? dress.heart : dress.fill;
    const atMouth = mouth && h.q === mouth.q && h.r === mouth.r;
    const c = middle(h);
    for (let k = 0; k < 6; k++) {
      const side = SIDES[k];
      if (wasFloor(h.q + side.dq, h.r + side.dr)) continue;
      const u = (n) => hashCoords(h.q * 7 + k, h.r, 700 + salt + n);
      // The way out is framed by fallen rock, and nothing stands before it.
      const roll = atMouth ? (Math.abs(Math.cos(side.way)) > 0.4 ? 0 : 1) : u(0);
      if (roll >= (atMouth ? 1 : fill)) continue;
      const [key, , from, to, past, least] = atMouth ? ['caveBoulder', 1, 1, 1.4, 0.05, 0.7] : pick(dress.kinds, u(1));
      const way = side.way + (u(2) - 0.5) * 0.7;
      const p = foot(h, way, past);
      if (!p) continue;
      // (A tell stands at the back of its hex: nothing crowds it.)
      if (room && room.at.q === h.q && room.at.r === h.r && Math.hypot(p.x - c.x, p.z - c.z + 0.34) < 0.42) continue;
      const big = room?.heart ? 1.25 : 1;
      out.push({ key, at: h, chamber: room ? room.index : -1, heart: !!room?.heart, x: p.x, z: p.z, way, turn: u(3) * TAU, scale: (from + (to - from) * u(4)) * big, least });
      // Company: a smaller one of its kind at its foot.
      if (u(5) < (room ? 0.6 : 0.3)) {
        const way2 = way + (u(6) < 0.5 ? -1 : 1) * (0.32 + 0.2 * u(7));
        const p2 = foot(h, way2, past - 0.03);
        const small = key === 'caveColumn' ? 'stalagmite' : key === 'crystalCluster' ? 'crystalSpray' : key === 'ribCage' ? 'boneScatter' : key;
        if (p2 && !wasFloor(...neighbourAt(h, way2))) out.push({ key: small, at: h, chamber: room ? room.index : -1, heart: !!room?.heart, x: p2.x, z: p2.z, way: way2, turn: u(8) * TAU, scale: 0.5 + 0.35 * u(9), least });
      }
    }
  }
  return out;
}

/** The neighbour of `h` that lies most nearly the way `way`. */
function neighbourAt(h, way) {
  let best = SIDES[0]; let most = -2;
  for (const s of SIDES) { const c = Math.cos(s.way - way); if (c > most) { most = c; best = s; } }
  return [h.q + best.dq, h.r + best.dr];
}

/** One piece as a figure. Crystal leans out from the rock over the floor, and glows as its room says. */
function figureOf(p, { y, veil, eye, opened, tint }) {
  const tall = lowered(p.x, p.z, p.way, eye, p.least);
  const crystal = p.key === 'crystalCluster' || p.key === 'crystalSpray';
  return {
    key: p.key, x: p.x, y: y - 0.02, z: p.z, veil,
    // (A model leans the way it faces, so one that leans faces the floor.)
    turn: crystal ? -(p.way + Math.PI) : p.turn,
    ...(crystal ? { lean: 0.28, tint, lit: (opened ? 0.35 : p.heart ? 1 : 0.75) * (1 - veil) } : { lit: 0 }),
    bright: 1, ghost: false, scale: p.scale, sy: tall,
  };
}

const kept = new WeakMap();
/**
 * The figures of a cave's dressing for a frame.
 * @param {{ layout: object, chambers?: object[] }} scene as figurePlace.js interiorFigures takes it
 * @param {{ groundY: (h: object) => number, stateAt: (h: object) => number, veilOf: (h: object) => number, eye: { x: number, z: number } }} view
 */
export function caveFigures({ layout, chambers = [] }, { groundY, stateAt, veilOf, eye }) {
  // (Kept by what the rooms are: a room's tell can change as others are opened.)
  const sign = chambers.map((c) => `${c.index}:${c.tell}`).join(' ');
  let had = kept.get(layout);
  if (!had || had.sign !== sign) kept.set(layout, (had = { sign, ...caveDressing(layout, chambers) }));
  const opened = new Map(chambers.map((c) => [c.index, !!c.opened]));
  const tint = CRYSTAL_TINTS[had.salt % CRYSTAL_TINTS.length];
  const out = [];
  for (const p of had.pieces) {
    if (stateAt(p.at) === FOG.UNKNOWN || !layout.isWalkable(p.at)) continue;
    out.push(figureOf(p, { y: groundY(p.at), veil: veilOf(p.at), eye, opened: opened.get(p.chamber) ?? false, tint }));
  }
  return out;
}

/** How far behind the middle of a fight its backdrop begins (hex sizes): nothing stands before the fighters, or beside them. */
const BEHIND = 1.9;
/**
 * Round a fight in a cave: the far edge of the arena dressed the same way, with crystal to light the rock behind
 * the enemies. `tiles`: the hexes of the picture; `tileAt`: its ground; `eye`: caveRock.js eyeOf; `middle`: what the
 * eye looks at (`{ x, z }`, the middle of the fighters). Nothing stands on the near side, under the cards.
 */
export function caveBackdrop(tiles, groundY, { tileAt, eye, middle: mid = { x: 2.6, z: 0 }, salt = 0 }) {
  const isFloor = (q, r) => tileAt({ q, r })?.terrain === 'caveFloor';
  const { foot } = floorEdge((q, r) => (isFloor(q, r) ? OPEN : ROCK));
  const far = Math.hypot(mid.x - eye.x, mid.z - eye.z) || 1;
  const ax = (mid.x - eye.x) / far; const az = (mid.z - eye.z) / far;
  const tint = CRYSTAL_TINTS[Math.abs(salt) % CRYSTAL_TINTS.length];
  const out = [];
  let lights = 0;
  let last = 9;
  for (const h of tiles) {
    if (!isFloor(h.q, h.r)) continue;
    for (let k = 0; k < 6; k++) {
      const side = SIDES[k];
      if (isFloor(h.q + side.dq, h.r + side.dr)) continue;
      const u = (n) => hashCoords(h.q * 7 + k, h.r, 800 + (salt & 0xffff) + n);
      const way = side.way + (u(2) - 0.5) * 0.6;
      const p = foot(h, way, 0.05);
      if (!p) continue;
      const back = (p.x - mid.x) * ax + (p.z - mid.z) * az;
      // (Or well to one side of them, against the side wall.)
      const aside = Math.abs((p.x - mid.x) * az - (p.z - mid.z) * ax);
      if (back < BEHIND && !(aside > 2.6 && back > 0.2)) continue;
      // (Never two of a kind side by side: what the roll gives, else the next along.)
      const roll = u(1);
      let n = roll < 0.22 ? 0 : roll < 0.5 ? 1 : roll < 0.8 ? 2 : 3;
      if (n === last) n = (n + 1) % 4;
      last = n;
      const key = ['caveColumn', 'stalagmite', 'crystalCluster', 'caveBoulder'][n];
      const f = figureOf({ key, way, turn: u(3) * TAU, x: p.x, z: p.z, scale: [1.5, 1.2, 1.15, 1.2][n] + 0.5 * u(4), least: 0.6, heart: false }, { y: groundY(h), veil: 0, eye, opened: false, tint });
      if (key === 'crystalCluster' && lights < 2) { lights++; f.light = { color: 0x76e4dc, power: 1.7, reach: 2.4, y: 0.5, pulse: 'breathe' }; }
      out.push(f);
    }
  }
  return out;
}
