/**
 * The architecture inside a ruin (docs/INTERIORS_IDEAS.md §5): the building a
 * `ruinInterior` layout (world/interiorGen.js) is the floor plan of, with its
 * roof off. A look only: nothing here reads or makes a rule.
 *
 * **Rooms, not hexes.** A room of seven hexes is a flower; the building round
 * it is the straight-sided hexagon that just holds the flower (each side three
 * hex sides long). Every line of that hexagon runs along hex sides or from a
 * hex's middle to its corners, so the bits of wall hex inside it are whole
 * sixths of a hex (`sector`), paved like the floor. Rooms beside each other
 * share a side, and the one pair of hexes that can be walked between lies at
 * its middle third: a doorway with a length of wall either side. Passages (the
 * threshold, the cells) are straight-sided too, by thirds (`ear`) of a hex.
 * `ruinPlan` works this out once for a layout: paving, walls (runs of lengths
 * about one hex side), corners, doorways, and each room's bays (its corners,
 * where nobody walks: what stands in a room stands there).
 *
 * **Cut away.** Each length has a low course, safe to see over from any side,
 * and what stands tall on it (the sculpted walls, arcades, pillars and arches
 * of the ruin's own set, ruinSets.js) only where nothing to be seen lies
 * behind it from where the map is turned to: `rise`, worked out for each sixth
 * of a turn, and between two as the map turns, so walls sink into the ground
 * as they come round to the near side and rise as they go to the far one. What
 * counts as "to be seen" is all of the floor, seen or not, so a room not yet
 * opened is never hidden.
 *
 * Nothing is given away: a piece shows only once a hex of floor it belongs to
 * has been seen, as veiled as that hex; and only while one of those hexes
 * stands (systems/collapse.js): where the floor has fallen its walls are down.
 *
 * Deterministic: the plan from the layout, the choice of pieces from the site.
 * Pure.
 */
import { DIRECTIONS, hexKey } from '../world/hex.js';
import { FOG } from '../world/mapMemory.js';
import { hashCoords } from '../core/hash.js';
import { RUIN_SETS } from './ruinSets.js';
import { darkAt } from './insideDark.js';
import { roomDressings, bayLook } from './ruinDressings.js';
import { SET_TINT, stoneTint, courseKey, postKey } from './ruinStone.js';

const SQ3 = Math.sqrt(3);
/** Half the width of a hex: from its middle to a side. */
const APOTHEM = SQ3 / 2;
const DEG60 = Math.PI / 3;
/** How far the map's remembered ground is veiled (tiltRenderer.js REMEMBERED_MIX). */
const REMEMBERED_VEIL = 0.58;

/** The squash of the camera inside (main.js INSIDE_CAMERA): a thing `h` high hides the ground for h / squash behind it. */
const INSIDE_SQUASH = 0.52;
/** How near a hex's middle the ground must stay in view (in the hex's own measure, where its side is at 0.866). */
const KEEP_CLEAR = 0.62;
/** The same for a pillar, which stands in front of whatever is behind it: nearly the whole of the hex. */
const KEEP_CLEAR_PILLAR = 0.8;
/** The tallest a piece that never sinks may stand where floor lies behind it: it hides no hex's middle from any turn. */
export const LOW = 0.45;
/** How tall the sculpted lengths, the pillars and the doorways' arches stand, as `rise` reckons it. */
const TALL = Object.freeze({ wall: 0.95, pillar: 1.15, arch: 1.5, hall: 1.3 });

const at = (h) => ({ x: SQ3 * (h.q + h.r / 2), z: 1.5 * h.r });
/** The angle (from +x towards +z) of the side that faces direction `d` (DIRECTIONS), and of the corner between `d` and `d + 1`. */
const sideAngle = (d) => -DEG60 * d;
const cornerAngle = (d) => -DEG60 * d - DEG60 / 2;
const cornerOf = (c, d) => ({ x: c.x + Math.cos(cornerAngle(d)), z: c.z + Math.sin(cornerAngle(d)) });
const step = (h, d, n = 1) => ({ q: h.q + DIRECTIONS[(d + 6) % 6].q * n, r: h.r + DIRECTIONS[(d + 6) % 6].r * n });
const mod6 = (d) => ((d % 6) + 6) % 6;
/** A point's distance from a hex's middle in the hex's own measure. */
const hexNorm = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dx * 0.5 + dz * APOTHEM), Math.abs(-dx * 0.5 + dz * APOTHEM));
const pointKey = (p) => `${Math.round(p.x * 100)},${Math.round(p.z * 100)}`;
/** The turn (figurePlace.js Figure) that faces a site's front (+z) along (x, z). */
const frontTurn = (x, z) => Math.atan2(x, z);

const plans = new WeakMap();

/**
 * The building round `layout`, a ruin's (worked out once: a place coming down
 * is the same building, so the plan is kept by the layout's `cells`, which
 * every picture of it shares).
 *
 * @returns {{
 *   floor: Array<{q:number,r:number}>,
 *   rooms: Array<{ id: string, kind: 'court'|'chamber'|'passage', index: number, at: {x:number,z:number}, hexes: Array<{q:number,r:number}>, half: number, heart: boolean, bays: Array<{ x: number, z: number, angle: number, owners: Array<{q:number,r:number}> }> }>,
 *   paving: Array<{ shape: 'sector'|'ear', at: {q:number,r:number}, d: number, x: number, z: number, turn: number, room: string, owners: Array<{q:number,r:number}> }>,
 *   walls: Array<Wall>, posts: Array<object>, doors: Array<object>, gate: object | null, piers: Array<object>, columns: Array<object>,
 *   pavedBy: Map<string, Array<object>>, lay: Map<string, number>,
 * }}
 * A wall: `{ x, z, nx, nz, len, outer, room, owners, run, place, of, rise }`: its middle, the way its front faces (into
 * its room), how long it is, whether solid ground lies behind it, which run of wall it is the `place`th of `of`
 * lengths of, and how far what stands tall on it may rise at each sixth of a turn (0 or 1).
 */
export function ruinPlan(layout) {
  let plan = plans.get(layout.cells);
  if (!plan) plans.set(layout.cells, (plan = makePlan(layout)));
  return plan;
}

function makePlan(layout) {
  // All the floor the building was built with: what has fallen is still part of its plan.
  const floor = layout.cells.filter((h) => { const t = layout.tileAt(h); return t.terrain === 'ruinFloor' || t.rubble; });
  const isFloor = new Set(floor.map(hexKey));

  // ---- rooms: the court, the chambers, and what is left: passages, each a connected piece.
  const roomOf = new Map();
  const rooms = [];
  const court = at(layout.court);
  const room = (id, kind, index, middle, hexes, heart = false) => {
    const c = at(middle);
    // How far its sides stand from its middle: those of the hexagon that just holds its hexes.
    const half = kind === 'passage' ? 0 : Math.max(...hexes.map((h) => { const p = at(h); return hexNorm(p.x - c.x, p.z - c.z); })) + APOTHEM;
    const made = { id, kind, index, at: c, hex: middle, hexes, half, heart, bays: [], way: kind === 'chamber' ? Math.atan2(c.z - court.z, c.x - court.x) : 0 };
    rooms.push(made);
    for (const h of hexes) roomOf.set(hexKey(h), made);
    return made;
  };
  room('court', 'court', -1, layout.court, [layout.court, ...DIRECTIONS.map((_, d) => step(layout.court, d))]);
  for (const ch of layout.chambers) room(`c${ch.index}`, 'chamber', ch.index, ch.at, [...ch.hexes], ch.heart);
  for (const h of floor) {
    if (roomOf.has(hexKey(h))) continue;
    const hexes = [h];
    const seen = new Set([hexKey(h)]);
    for (let i = 0; i < hexes.length; i++) {
      for (let d = 0; d < 6; d++) {
        const n = step(hexes[i], d);
        const k = hexKey(n);
        if (!isFloor.has(k) || seen.has(k) || roomOf.has(k)) continue;
        seen.add(k);
        hexes.push(n);
      }
    }
    room(`p${rooms.length}`, 'passage', -1, hexes[0], hexes);
  }
  const roomAt = (h) => roomOf.get(hexKey(h)) ?? null;
  const halls = rooms.filter((r) => r.half > 0);

  // ---- paving of what wall hexes lie inside the rooms' straight sides.
  const solid = new Map();
  for (const h of floor) for (let d = 0; d < 6; d++) for (const n of [step(h, d), step(step(h, d), d + 1)]) if (!isFloor.has(hexKey(n))) solid.set(hexKey(n), n);
  const paving = [];
  const polys = floor.map((h) => {
    const c = at(h);
    return { room: roomAt(h), owners: [h], floor: true, points: Array.from({ length: 6 }, (_, d) => cornerOf(c, d)) };
  });
  /** The hexes of `r`'s floor beside wall hex `h`. */
  const besides = (h, r) => DIRECTIONS.map((_, d) => step(h, d)).filter((n) => roomAt(n) === r);
  for (const h of [...solid.values()].sort((a, b) => a.r - b.r || a.q - b.q)) {
    const c = at(h);
    const taken = new Array(6).fill(null);
    for (let d = 0; d < 6; d++) {
      const a = sideAngle(d);
      const p = { x: c.x + Math.cos(a) * 0.55, z: c.z + Math.sin(a) * 0.55 };
      const beside = roomAt(step(h, d));
      let best = null;
      for (const r of halls) {
        const depth = r.half - hexNorm(p.x - r.at.x, p.z - r.at.z);
        if (depth <= 0) continue;
        // A sixth against a hex of floor is that hex's room's; another, the room's it is deepest in.
        if (beside && beside !== r) continue;
        if (!best || depth > best.depth) best = { r, depth };
      }
      if (best && !beside && !besides(h, best.r).length) best = null;
      if (best) taken[d] = best.r;
    }
    for (let d = 0; d < 6; d++) {
      if (!taken[d]) continue;
      const owners = besides(h, taken[d]);
      paving.push({ shape: 'sector', at: h, d, x: c.x, z: c.z, turn: -sideAngle(d), room: taken[d].id, owners });
      polys.push({ room: taken[d], owners, points: [cornerOf(c, d), c, cornerOf(c, d - 1)] });
    }
    // Passages: the notch between two hexes side by side is filled to a straight side.
    for (let d = 0; d < 6; d++) {
      const r = roomAt(step(h, d));
      if (!r || r.half > 0 || taken[d] || taken[mod6(d + 1)] || roomAt(step(h, d + 1)) !== r) continue;
      if (roomAt(step(h, d - 1)) === r || roomAt(step(h, d + 2)) === r) continue;
      const owners = [step(h, d), step(h, d + 1)];
      paving.push({ shape: 'ear', at: h, d, x: c.x, z: c.z, turn: -cornerAngle(d), room: r.id, owners });
      polys.push({ room: r, owners, points: [cornerOf(c, d + 1), cornerOf(c, d), cornerOf(c, d - 1)] });
    }
  }

  // ---- the sides of all of it: inside one room nothing; between two, a doorway or a wall; at the edge, a wall.
  const sides = new Map();
  for (const poly of polys) {
    const n = poly.points.length;
    for (let i = 0; i < n; i++) {
      const a = poly.points[i];
      const b = poly.points[(i + 1) % n];
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const k = pointKey(mid);
      if (!sides.has(k)) sides.set(k, { a, b, mid, of: [] });
      sides.get(k).of.push(poly);
    }
  }
  const middle = (poly) => ({ x: poly.points.reduce((s, p) => s + p.x, 0) / poly.points.length, z: poly.points.reduce((s, p) => s + p.z, 0) / poly.points.length });
  const down = layout.mouth;
  const inward = { x: Math.sign(layout.court.q - down.q), z: Math.sign(layout.court.r - down.r) };
  const beyond = at({ q: down.q - inward.x, r: down.r - inward.z });
  const gateAt = { x: (at(down).x + beyond.x) / 2, z: (at(down).z + beyond.z) / 2 };
  let gate = null;
  const raw = [];
  const doors = [];
  for (const s of sides.values()) {
    const [p, q] = s.of;
    if (q && p.room === q.room) continue;
    const m = middle(p);
    const len = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
    let nx = -(s.b.z - s.a.z) / len;
    let nz = (s.b.x - s.a.x) / len;
    if (nx * (m.x - s.mid.x) + nz * (m.z - s.mid.z) < 0) { nx = -nx; nz = -nz; }
    const side = { x: s.mid.x, z: s.mid.z, nx, nz, len, a: s.a, b: s.b, owners: [...p.owners, ...(q?.owners ?? [])] };
    if (q && p.floor && q.floor) doors.push({ ...side, rooms: [p.room.id, q.room.id] });
    else if (Math.hypot(s.mid.x - gateAt.x, s.mid.z - gateAt.z) < 0.05) gate = side;
    else raw.push({ ...side, outer: !q, room: p.room.id, other: q?.room.id ?? null });
  }

  // ---- runs: lengths in one line, one after another, of one room, are one wall.
  raw.sort((p, q) => p.z - q.z || p.x - q.x);
  const byEnd = new Map();
  raw.forEach((w, i) => { for (const e of [w.a, w.b]) { const k = pointKey(e); if (!byEnd.has(k)) byEnd.set(k, []); byEnd.get(k).push(i); } });
  const sameWall = (w, v) => w.room === v.room && w.other === v.other && Math.abs(w.nx * v.nx + w.nz * v.nz) > 0.999;
  const run = new Array(raw.length).fill(-1);
  const runs = [];
  raw.forEach((_, i) => {
    if (run[i] >= 0) return;
    const list = [i];
    run[i] = runs.length;
    for (let k = 0; k < list.length; k++) {
      const w = raw[list[k]];
      for (const e of [w.a, w.b]) for (const j of byEnd.get(pointKey(e))) if (run[j] < 0 && sameWall(w, raw[j])) { run[j] = runs.length; list.push(j); }
    }
    runs.push(list);
  });
  const clear = floor.map(at);
  const riseOf = (p, tall, across = null) => Array.from({ length: 6 }, (_, k) => (hides(clear, p, tall, k, across) ? 0 : 1));
  const pillarRise = (p) => Array.from({ length: 6 }, (_, k) => (hides(clear, p, TALL.pillar, k, null, KEEP_CLEAR_PILLAR) ? 0 : 1));
  const walls = [];
  runs.forEach((list, n) => {
    const w0 = raw[list[0]];
    // Along the wall, left to right as it is seen from its room.
    const along = (w) => w.x * w0.nz - w.z * w0.nx;
    list.sort((i, j) => along(raw[i]) - along(raw[j]));
    list.forEach((i, place) => {
      const w = raw[i];
      const heart = rooms.find((r) => r.id === w.room).heart;
      walls.push({
        x: w.x, z: w.z, nx: w.nx, nz: w.nz, len: w.len, outer: w.outer, room: w.room, owners: w.owners,
        run: n, place, of: list.length, heart,
        rise: riseOf(w, heart ? TALL.hall : TALL.wall, { x: w.nz, z: -w.nx, half: w.len / 2 }),
      });
    });
  });

  // ---- corners: where a wall ends, turns, or stops at a doorway.
  const ends = new Map();
  const endAt = (p, w, door) => {
    const k = pointKey(p);
    if (!ends.has(k)) ends.set(k, { x: p.x, z: p.z, walls: [], doors: 0, owners: [], gate: false });
    const e = ends.get(k);
    if (door) e.doors += 1; else e.walls.push(w);
    e.owners.push(...w.owners);
    return e;
  };
  for (const w of raw) { endAt(w.a, w, false); endAt(w.b, w, false); }
  for (const d of doors) { endAt(d.a, d, true); endAt(d.b, d, true); }
  if (gate) { endAt(gate.a, gate, true).gate = true; endAt(gate.b, gate, true).gate = true; }
  const posts = [];
  for (const e of ends.values()) {
    if (!e.walls.length) continue; // (between two ways through there is nothing)
    const [w, v] = e.walls;
    const straight = !e.doors && e.walls.length === 2 && Math.abs(w.nx * v.nx + w.nz * v.nz) > 0.999;
    if (straight) continue;
    posts.push({ x: e.x, z: e.z, door: e.doors > 0, gate: e.gate, owners: unique(e.owners), heart: e.walls.some((x) => rooms.find((r) => r.id === x.room).heart), rise: pillarRise(e) });
  }
  posts.sort((p, q) => p.z - q.z || p.x - q.x);
  const archRise = (d) => riseOf(d, TALL.arch, { x: d.nz, z: -d.nx, half: 0.4 });
  // (A doorway's arch stands only where walls meet it at both ends: a way open along a whole side is no doorway.)
  const walled = (p) => ends.get(pointKey(p)).walls.length > 0;
  const gated = doors.map((d) => ({ x: d.x, z: d.z, nx: d.nx, nz: d.nz, len: d.len, rooms: d.rooms, owners: d.owners, framed: walled(d.a) && walled(d.b), rise: archRise(d) }));

  // ---- bays: a hall's corners, in off the walls, where nobody walks.
  for (const r of halls) {
    const out = r.half / APOTHEM; // its corners' distance from its middle
    for (let d = 0; d < 6; d++) {
      const a = cornerAngle(d);
      const p = { x: r.at.x + Math.cos(a) * (out - 0.56), z: r.at.z + Math.sin(a) * (out - 0.56) };
      const own = paving.filter((s) => s.room === r.id && Math.hypot(s.x + Math.cos(sideAngle(s.d)) * 0.55 - p.x, s.z + Math.sin(sideAngle(s.d)) * 0.55 - p.z) < 0.62);
      if (own.length < 2) continue; // (given to the room next door)
      // Its place in the room: 0 and 1 at the far end from the court, 2 and 3 at the sides, 4 and 5 by the court.
      const turned = Math.atan2(Math.sin(a - r.way), Math.cos(a - r.way));
      const place = 2 * Math.round(Math.abs(turned) / DEG60 - 0.5) + (turned < 0 ? 0 : 1);
      r.bays.push({ d, place, ...p, angle: a, owners: unique(own.flatMap((s) => s.owners)) });
    }
  }

  // A great hall has columns before its walls, a pair to each corner.
  const columns = [];
  for (const r of halls) {
    if (r.half < 3) continue;
    for (const b of r.bays) {
      for (const s of [-1, 1]) {
        const a = b.angle + s * 0.21;
        const p = { x: r.at.x + Math.cos(a) * 4.12, z: r.at.z + Math.sin(a) * 4.12 };
        const own = paving.filter((q) => q.room === r.id && hexNorm(q.x - p.x, q.z - p.z) < 0.8);
        if (own.length) columns.push({ ...p, room: r.id, owners: unique(own.flatMap((q) => q.owners)), rise: pillarRise(p) });
      }
    }
  }

  // Wall hexes wholly inside a hall: the piers that stand in it.
  const piers = [];
  for (const h of solid.values()) {
    const r = roomAt(step(h, 0));
    if (r && r.half > 0 && DIRECTIONS.every((_, d) => roomAt(step(h, d)) === r)) piers.push({ ...at(h), at: h, room: r.id, owners: DIRECTIONS.map((_, d) => step(h, d)) });
  }

  const pavedBy = new Map();
  for (const p of paving) { const k = hexKey(p.at); if (!pavedBy.has(k)) pavedBy.set(k, []); pavedBy.get(k).push(p); }
  return Object.freeze({
    floor, rooms, paving, walls, posts, doors: gated, gate: gate && { ...gate, rise: archRise(gate) }, piers, columns, pavedBy,
    /** How a hex's paving is laid: the way its room's stones run (radians). */
    lay: new Map(floor.map((h) => [hexKey(h), layOf(roomAt(h))])),
  });
}

/** The way a room's stones run: from the court's side in, so each room's floor is laid to its own doorway. */
function layOf(r) {
  return r.kind === 'court' ? 0 : sideAngle(mod6(r.index + 1)) + Math.PI / 2;
}

const unique = (hexes) => [...new Map(hexes.map((h) => [hexKey(h), h])).values()];

/**
 * Whether something `tall` at `p` (as wide as `across`: a direction and half a length; a point without) hides the
 * middle of a hex of floor (`clear`: their middles) from an eye inside, with the map turned by `k` sixths.
 */
function hides(clear, p, tall, k, across = null, keep = KEEP_CLEAR) {
  const a = k * DEG60;
  const ax = -Math.sin(a);
  const az = -Math.cos(a);
  const far = tall / INSIDE_SQUASH;
  for (const s of across ? [-0.85, 0, 0.85] : [0]) {
    const x = p.x + (across ? across.x * across.half * s : 0);
    const z = p.z + (across ? across.z * across.half * s : 0);
    for (let t = 0.2; t <= far; t += 0.2) {
      if (clear.some((c) => hexNorm(x + ax * t - c.x, z + az * t - c.z) < keep)) return true;
    }
  }
  return false;
}

/** How far up a piece with `rise` stands when the map is turned by `angle` (radians): between two sixths, between the two. */
export function riseAt(rise, angle = 0) {
  const k = (((angle / DEG60) % 6) + 6) % 6;
  const i = Math.floor(k + 1e-6);
  const f = Math.max(0, k - i);
  const a = rise[i % 6];
  const b = rise[(i + 1) % 6];
  return a + (b - a) * (f * f * (3 - 2 * f));
}

// ---------------------------------------------------------------- what stands where


// Floor and wall treatment, centrepiece, light and six furnishing bays.
// The room is seen through the entrance opposite its first pair of bays.
const furnish = (name, model, color, bays) => Object.freeze({ name, model, color, bays: Object.freeze(bays) });
const guard = ['weaponRack', 'weaponRack', 'candles', 'barrels', 'pew', 'crates'];
const stores = ['shelf', 'shelf', 'barrels', 'crates', 'urns', 'crates'];
const chapel = ['candles', 'candles', 'pew', 'pew', 'pew', 'pew'];

/**
 * What each kind of room holds in its bays, by its tell (systems/interior.js tellOfEvent): the two at the far end from
 * the court, the two at its sides, the two by the court.
 */
export const ROOM_KINDS = Object.freeze({
  bones: Object.freeze({ name: 'crypt', bays: ['sarcophagus', 'sarcophagus', 'sarcophagusOpen', 'candles', 'urns', 'sarcophagus'] }),
  chest: Object.freeze({ name: 'store', bays: ['shelf', 'shelf', 'barrels', 'crates', 'urns', 'crates'] }),
  camp: Object.freeze({ name: 'camp', bays: ['bedroll', 'bedroll', 'woodStack', 'crates', 'fallenBeam', 'urns'] }),
  altar: Object.freeze({ name: 'chapel', bays: ['candles', 'candles', 'pew', 'pew', 'pew', 'pew'] }),
  patrolMap: furnish('guardroom', 'patrolTable', 0xffc577, guard),
  practice: furnish('guardroom', 'practicePosts', 0xffc483, ['weaponRack', 'weaponRack', 'pew', 'pew', 'weaponRack', 'weaponRack']),
  signal: furnish('guardroom', 'signalBrazier', 0xff9038, ['urns', 'urns', 'weaponRack', 'barrels', 'woodStack', 'guardTable']),
  sentry: furnish('guardroom', 'sentryArch', 0xb4daef, guard),
  watch: furnish('guardroom', 'watchSteps', 0xffbd68, guard),
  strongroom: furnish('store', 'strongroomDoor', 0xffcc75, stores),
  cellar: furnish('store', 'cellarSteps', 0x93c7ec, ['urns', 'shelf', 'barrels', 'urns', 'crates', 'fallenBeam']),
  desk: furnish('store', 'payDesk', 0xffd894, ['shelf', 'shelf', 'candles', 'crates', 'pew', 'crates']),
  rubble: furnish('store', 'collapsedHall', 0xffce7b, ['shelf', 'shelf', 'brokenColumn', 'fallenBeam', 'brokenColumn', 'fallenBeam']),
  seal: furnish('store', 'sealedSlab', 0xffdda3, stores),
  garden: furnish('court', 'herbBed', 0xffec99, ['pew', 'pew', 'urns', 'brokenColumn', 'urns', 'brokenColumn']),
  well: furnish('court', 'dryWell', 0xffd891, ['urns', 'barrels', 'crates', 'brokenColumn', 'urns', 'brokenColumn']),
  cistern: furnish('court', 'cisternPool', 0x74e7f4, ['urns', 'urns', 'brokenColumn', 'brokenColumn', 'barrels', 'barrels']),
  flood: furnish('chapel', 'drownedAltar', 0x64cfe6, chapel),
  offering: furnish('chapel', 'offeringBowl', 0xffba65, chapel),
  ossuary: furnish('crypt', 'ossuaryWall', null, ['urns', 'candles', 'sarcophagusOpen', 'candles', 'urns', 'sarcophagus']),
  warden: furnish('chapel', 'wardenSlab', 0xb4a4ff, ['brokenColumn', 'brokenColumn', 'candles', 'urns', 'candles', 'urns']),
  wolf: furnish('camp', 'pinnedBeam', 0xffbb6d, ['fallenBeam', 'fallenBeam', 'bedroll', 'brokenColumn', 'woodStack', 'crates']),
  stranger: furnish('camp', 'player:slate:amber', 0xffc27a, ['bedroll', 'woodStack', 'barrels', 'crates', 'pew', 'bedroll']),
  brazier: Object.freeze({ name: 'guardroom', bays: ['weaponRack', 'weaponRack', 'guardTable', 'barrels', 'pew', 'crates'] }),
});
const COURT_BAYS = Object.freeze(['brokenColumn', 'fallenBeam', 'urns', 'brokenColumn', 'fallenBeam', 'brokenColumn']);

/** A room's centrepiece, just behind the middle of its hex. Occupants leave when the scene resolves. */
export function encounterFigures({ tell, opened, warded, ring }, c, y, veil, beat) {
  const { model, color } = ROOM_KINDS[tell];
  if (opened && tell === 'stranger') return [];
  const x = c.x;
  const z = c.z - 0.44;
  const quiet = opened || warded;
  const base = { x, y, z, turn: -0.12, veil, lit: quiet ? 0.1 : 1, bright: quiet ? 0.64 : 1, ghost: false };
  const fire = ['patrolMap', 'signal', 'offering', 'stranger'].includes(tell);
  const slab = ring === 'middle' ? 'wardenSlabMiddle' : ring === 'inner' ? 'wardenSlabInner' : model;
  const out = [{
    ...base, key: tell === 'warden' ? slab : model,
    ...(tell === 'stranger' ? { turn: -0.86, scale: 1.5 } : {}),
    ...(quiet || !color ? {} : { light: { color, power: 1.3, reach: 2.2, y: 0.82, pulse: beat(fire ? 'fire' : 'breathe') } }),
  }];
  if (!opened) {
    if (tell === 'sentry') out.push({ ...base, key: 'skeleton', x: x + 0.12, y: y + 0.086, turn: -1.12, scale: 0.71 });
    if (tell === 'watch') out.push(
      { ...base, key: 'skeleton', x: x - 0.24, y: y + 0.245, z: z - 0.13, turn: -1.27, scale: 0.62 },
      { ...base, key: 'husk', x: x + 0.24, y: y + 0.245, z: z - 0.08, turn: -1.9, scale: 0.62 },
    );
    if (tell === 'wolf') out.push({ ...base, key: 'wolf', x: x + 0.04, y: y - 0.016, z: z + 0.06, turn: -1.04, scale: 1.04, stance: -1, sy: 0.85 });
  }
  return out;
}

const pick = (list, roll) => list[Math.min(list.length - 1, Math.floor(roll * list.length))];

/**
 * The figures (figurePlace.js Figure) of a ruin's architecture and what its rooms hold, for `scene` (main.js
 * `interiorScene`: `{ layout, chambers, site }`), as far as it has been seen and still stands.
 * @param {object} scene
 * @param {{ groundY: (h: object) => number, stateAt: (h: object) => number, angle?: number, set?: string }} opts
 *   `angle`: how far the map is turned (radians); `set`: which set of ruins it is built of (figurePlace.js ruinSet)
 */
export function ruinFigures(scene, { groundY, stateAt, angle = 0, set = 'ashlar' }) {
  const { layout, chambers = [] } = scene;
  const plan = ruinPlan(layout);
  const site = scene.site ?? { q: 0, r: 0 };
  const y = groundY(layout.mouth);
  // While the map turns only the heights of what rises change: the rest is kept from one frame to the next.
  const rooms = chambers.map((c) => `${c.index}${c.tell}${c.opened ? 1 : 0}`).join();
  const about = `${set}|${site.q},${site.r}|${y}|${rooms}`;
  const states = layout.cells.map((h) => stateAt(h)); // (the ground round the floor too: what is built there goes into the dark with it)
  let made = dressed.get(plan);
  if (!made || made.layout !== layout || made.about !== about || states.some((st, i) => st !== made.states[i])) {
    dressed.set(plan, (made = { layout, about, states, ...dress(plan, { layout, chambers, site, y, stateAt, set }) }));
  }
  const out = made.still.slice();
  for (const { figure, rise, tall } of made.rising) {
    const up = riseAt(rise, angle);
    if (up > 0.02) out.push({ ...figure, y: y - (1 - up) * tall });
  }
  return out;
}

/** What each building was last dressed with (`dress`), by its plan, and for what. */
const dressed = new WeakMap();

/** All of a ruin's figures: those that stand `still`, and those `rising` out of the ground by the turn of the map (`rise`) to their height `tall`. */
function dress(plan, { layout, chambers, site, y, stateAt, set }) {
  const pieces = RUIN_SETS[set];
  const still = [];
  const risen = [];
  const roll = (n, salt) => hashCoords(site.q * 97 + n, site.r, salt);

  // ---- the stone's colour (ruinStone.js): by the set, the kind of room, the place and the site's dice.
  /** The kind of room `id` is, as the stone knows it: the court, a passage, or what a chamber is by its tell. */
  const kindOf = new Map(plan.rooms.map((r) => [r.id, r.kind === 'chamber' ? ROOM_KINDS[chambers.find((c) => c.index === r.index)?.tell]?.name ?? 'hall' : r.kind]));
  const roomAt = (p) => { let best = null; let near = Infinity; for (const r of plan.rooms) { const d = r.half > 0 ? Math.hypot(p.x - r.at.x, p.z - r.at.z) - r.half : Math.min(...r.hexes.map((h) => Math.hypot(p.x - at(h).x, p.z - at(h).z))); if (d < near) { near = d; best = r; } } return best; };
  /** The ends of every way through: a length of wall that stops at one is of dressed stone. */
  const jambs = new Set([...plan.doors, ...(plan.gate ? [plan.gate] : [])].flatMap((d) => [-1, 1].map((e) => pointKey({ x: d.x + e * d.nz * d.len / 2, z: d.z - e * d.nx * d.len / 2 }))));
  const byDoor = (w) => [-1, 1].some((e) => jambs.has(pointKey({ x: w.x + e * w.nz * w.len / 2, z: w.z - e * w.nx * w.len / 2 })));
  /** The tint of `part` in a room of `room`'s kind; `n` and `run`: whose dice (a length's, and its run of wall's). */
  const stone = (part, room, n, run, more) => stoneTint({ set, part, room, wear: 0.6 * roll(run, 680) + 0.4 * roll(n, 681), hue: roll(n, 682), ...more });

  /** The veil over what belongs to `owners`, or null where none has been seen; and whether any of them still stands. */
  const shown = (owners) => {
    let veil = null;
    let stands = false;
    for (const h of owners) {
      const st = stateAt(h);
      if (st === FOG.UNKNOWN) continue;
      veil = st === FOG.REMEMBERED && veil !== 0 ? REMEMBERED_VEIL : 0;
      if (layout.tileAt(h).terrain === 'ruinFloor') stands = true; // (paved, so a doorway barred by a gate stands too)
    }
    return veil === null ? null : { veil, stands };
  };
  const known = (h) => !layout.has(h) || stateAt(h) !== FOG.UNKNOWN; // (past the edge of the map there is nothing to find)
  /** `veil`, deeper the nearer (x, z) is to what is not known (insideDark.js). */
  const shaded = (veil, x, z) => 1 - (1 - veil) * (1 - 0.94 * darkAt(x, z, known));
  const figure = (key, p, turn, veil, extra) => ({ key, x: p.x, y, z: p.z, turn, veil: shaded(veil, p.x, p.z), lit: 0, bright: 1, ghost: false, ...extra });
  const put = (key, p, turn, veil, extra) => still.push(figure(key, p, turn, veil, extra));
  /** A piece that rises out of the ground as the map turns (`rise`), `tall` high. */
  const rising = (key, p, turn, veil, rise, tall, extra) => { if (rise.some((up) => up > 0)) risen.push({ figure: figure(key, p, turn, veil, extra), rise, tall }); };

  // ---- walls
  plan.walls.forEach((w, i) => {
    const s = shown(w.owners);
    if (!s) return;
    const turn = frontTurn(w.nx, w.nz);
    if (!s.stands) {
      // Where its floor has fallen the wall is down: now and then a heap of it lies at the edge.
      if (roll(i, 610) < 0.4) put(pick(pieces.low, roll(i, 611)), w, turn + (roll(i, 612) - 0.5), s.veil, { scale: 0.7, y: y - 0.08, bright: 0.8, tint: stone('rubble', kindOf.get(w.room), i, w.run) });
      return;
    }
    const room = kindOf.get(w.room);
    const door = byDoor(w);
    const look = { outer: w.outer, door, heart: w.heart };
    put(courseKey({ set, room, door, heart: w.heart, roll: roll(i, 601), byRun: roll(w.run, 605) }), w, turn + (roll(i, 602) < 0.5 ? Math.PI : 0), s.veil, { sx: w.len, tint: stone('course', room, i, w.run, look) });
    if (!w.outer && w.of < 2 && w.len < 0.9) return;
    const tall = tallPiece(w, set, roll(w.run, 603), roll(i, 604));
    if (tall) rising(tall.key, w, turn, s.veil, w.rise, 1.4, { sx: w.len * (tall.sx ?? 0.94), sy: (tall.sy ?? 1) * (w.heart ? 1.28 : 1), tint: stone('tall', room, i, w.run, look) });
  });

  // ---- corners
  plan.posts.forEach((p, i) => {
    const s = shown(p.owners);
    if (!s?.stands) return;
    const room = kindOf.get(roomAt(p)?.id) ?? 'hall';
    const look = { door: p.door, heart: p.heart };
    put(postKey({ set, door: p.door, roll: roll(i, 623) }), p, Math.floor(roll(i, 620) * 6) * DEG60, s.veil, { tint: stone(p.gate ? 'gate' : 'post', room, i + 400, i + 400, look), sy: p.door ? 1.25 : 0.95 });
    if (roll(i, 621) < 0.72 || p.heart || p.door) rising(pieces.column[0], p, Math.floor(roll(i, 622) * 6) * DEG60, s.veil, p.rise, 1.6, { scale: p.heart ? 0.95 : 0.8, sy: p.heart ? 1.3 : 1, tint: stone(p.gate ? 'gate' : 'pillar', room, i + 400, i + 400, look) });
  });

  // ---- doorways, and the way out
  const arch = set === 'ashlar' ? 'ruinsAshlarArch' : 'ruinsCloisterArch';
  for (const d of plan.doors) {
    const s = shown(d.owners);
    if (!s?.stands) continue;
    // Across every way into the sealed rooms, including the passages between wings.
    if (layout.warded && d.owners.some(layout.warded) && !d.owners.every(layout.warded)) {
      put('wardChain', d, frontTurn(d.nx, d.nz), s.veil, { lit: 1, sx: d.len });
    }
    if (!d.framed) continue;
    const room = kindOf.get(d.rooms[0]) ?? 'hall';
    const n = 500 + Math.round(d.x * 7 + d.z * 13);
    put('ruinSill', d, frontTurn(d.nx, d.nz), s.veil, { tint: stone('sill', room, n, n) });
    rising(arch, d, frontTurn(d.nx, d.nz), s.veil, d.rise, 1.8, { sx: 1.22, sy: set === 'ashlar' ? 2.1 : 1.8, sz: 1, tint: stone('arch', room, n, n) });
  }
  if (plan.gate) {
    const s = shown([layout.mouth]);
    if (s) {
      const g = plan.gate;
      const turn = frontTurn(g.nx, g.nz);
      put('ruinThreshold', g, turn, s.veil, { lit: 0.9, light: { color: 0xcce2ee, power: 1.1, reach: 1.9, y: 0.5, pulse: 'steady' }, tint: stone('gate', 'passage', 700, 700) });
      rising(arch, g, turn, s.veil, g.rise, 1.8, { sx: 1.22, sy: set === 'ashlar' ? 2.1 : 1.8, tint: stone('gate', 'passage', 700, 700) });
    }
  }

  // ---- the piers that stand in a great hall: broken off low, as floor lies behind them from every side
  plan.piers.forEach((p, i) => {
    const s = shown(p.owners);
    if (s?.stands) put('ruinPier', p, roll(i, 630) * 6.28, s.veil, { tint: stone('pier', kindOf.get(p.room), i + 800, i + 800, { heart: true }) });
  });

  plan.columns.forEach((c, i) => {
    const s = shown(c.owners);
    if (!s?.stands) return;
    const room = kindOf.get(c.room);
    put(postKey({ set, roll: roll(i, 633) }), c, i * DEG60, s.veil, { tint: stone('column', room, i + 900, i + 900), scale: 1.25, sy: 0.9 });
    if (roll(i, 632) < 0.8) rising(pieces.column[0], c, Math.floor(roll(i, 631) * 6) * DEG60, s.veil, c.rise, 1.6, { scale: 0.95, sy: 1.4, tint: stone('pillar', room, i + 900, i + 900, { heart: true }) });
  });

  // ---- what the rooms hold
  for (const r of plan.rooms) {
    if (!r.bays.length) continue;
    const ch = chambers.find((c) => c.index === r.index) ?? null;
    const kind = r.kind === 'court' ? null : ROOM_KINDS[ch?.tell] ?? null;
    if (r.kind !== 'court' && !kind) continue;
    const n = r.index + 2;
    const things = kind ? kind.bays : COURT_BAYS;
    const flip = roll(n, 640) < 0.5 ? 1 : 0;
    const done = !!ch?.opened;
    r.bays.forEach((b, i) => {
      const s = shown(b.owners);
      if (!s?.stands) return;
      // Bespoke rooms use their own far bays, including the practice hall's blade racks.
      const place = b.place ^ flip;
      const thing = !kind?.model && r.heart && place < 2 && r.half < 3 ? 'candles' : things[place];
      const glow = thing === 'candles';
      put(thing, b, frontTurn(-Math.cos(b.angle), -Math.sin(b.angle)) + (roll(n * 7 + i, 641) - 0.5) * 0.3, s.veil, {
        lit: glow ? (done ? 0.1 : 1) : 0, bright: done ? 0.82 : 1,
        // [dressings] Each room's own light and tint for what stands in it (ruinDressings.js).
        ...bayLook({ name: kind?.name ?? 'court', thing, done, set, heart: !!r.heart }),
      });
    });
    // [dressings] What lies on this room's floor and hangs on its walls (ruinDressings.js).
    for (const d of roomDressings({ room: r, name: kind?.name ?? 'court', plan, set, done, roll: (k, salt) => roll(n * 31 + k, salt) })) {
      const s = shown(d.owners);
      if (s?.stands) put(d.key, d, d.turn ?? 0, s.veil, d.extra);
    }
    if (r.heart) {
      const s = shown([r.hex]);
      const glow = { tint: SET_TINT[set], lit: done ? 0 : 0.5 };
      // (The inlay lies about the middle and out over the sides, so it is as dark as the floor is there.)
      const rim = [0, 1, 2, 3, 4, 5].map((d) => shaded(0, r.at.x + Math.cos(sideAngle(d)) * 0.8, r.at.z + Math.sin(sideAngle(d)) * 0.8));
      if (s?.stands) put('heartInlay', r.at, 0, s.veil, { ...glow, scale: r.half > 3 ? 1.2 : 1, veil: 1 - (1 - s.veil) * (1 - rim.reduce((a, b) => a + b, 0) / 6) });
      for (let d = 0; d < 6; d++) {
        // (Where a pier stands, the ring goes round its foot: it is the middle hex's.)
        const h = step(r.hex, d);
        const own = shown([r.hexes.some((x) => x.q === h.q && x.r === h.r) ? h : r.hex]);
        if (!own?.stands) continue;
        // As dark as the darkest of the floor under it, end to end; and not there at all until that floor is seen, or its gilt would hang in the dark.
        const reach = r.half > 3 ? 2.4 : 1.6;
        const dim = Math.max(...[-0.45, 0, 0.45].map((a) => darkAt(r.at.x + Math.cos(sideAngle(d) + a) * reach, r.at.z + Math.sin(sideAngle(d) + a) * reach, known)));
        if (dim < 0.6) put('heartInlaySide', r.at, -sideAngle(d), own.veil, { ...glow, scale: r.half > 3 ? 1.4 : 1, veil: 1 - (1 - own.veil) * (1 - 0.94 * dim) });
      }
      // In a great hall, candles where the hexes meet about the middle, off everybody's way.
      if (s?.stands && r.half > 3) {
        for (let d = 0; d < 6; d++) {
          const p = { x: r.at.x + Math.cos(cornerAngle(d)) * 2, z: r.at.z + Math.sin(cornerAngle(d)) * 2 };
          if (plan.piers.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.1)) continue;
          put('candles', p, roll(d, 645) * 6.28, s.veil, { lit: done ? 0.1 : 1, bright: done ? 0.82 : 1, scale: 0.85 });
        }
      }
    }
  }
  return { still, rising: risen };
}

/** The sculpted length that stands on wall `w`: a run of three or more is composed about its middle. */
function tallPiece(w, set, byRun, own) {
  const middle = w.of % 2 === 1 && w.place === (w.of - 1) / 2;
  if (set === 'ashlar') {
    if (middle && w.of >= 3) return { key: 'ruinsAshlarArchWall', sx: 0.98 };
    if (own < 0.12) return null;
    return { key: byRun < 0.3 && own < 0.4 ? 'ruinsAshlarArchWall' : 'ruinsAshlarWall', sx: 0.94, sy: 1.35 + 0.5 * own };
  }
  if (middle && w.of >= 3) return { key: byRun < 0.55 ? 'ruinsCloisterRoseWall' : 'ruinsCloisterIvyArch', sx: byRun < 0.55 ? 0.96 : 1.12 };
  if (own < 0.12) return null;
  return { key: 'ruinsCloisterArcade', sx: 0.94 };
}

// ---------------------------------------------------------------- a fight in a ruin

/** The hall a fight in a ruin is drawn in (interiorGen.js `ruinArenaTile`): its two far walls, and how large its pieces stand beside the fighters. */
export const RUIN_ARENA = Object.freeze({ back: -4.05, side: 10.2, from: -8.4, to: 5, scale: 1.75 });

/**
 * What stands round a fight in a ruin (figurePlace.js battleBackdropFigures): the hall's two far walls, with pillars
 * before them and braziers between, and fallen stone at the near edge. Nothing stands among the fighters.
 * @param {(h: object) => number} groundY
 * @param {{ site?: {q:number,r:number}, set?: string }} opts
 */
export function ruinArenaFigures(groundY, { site = { q: 0, r: 0 }, set = 'ashlar' } = {}) {
  const { back, side, from, to, scale } = RUIN_ARENA;
  const pieces = RUIN_SETS[set];
  const y = groundY({ q: 0, r: 0 });
  const out = [];
  const put = (key, x, z, turn, extra = {}) => out.push({ key, x, y, z, turn, veil: 0, lit: 0, bright: 1, ghost: false, lamp: false, scale, ...extra });
  const roll = (n, salt) => hashCoords(site.q * 97 + n, site.r, salt);
  /** The stone's colour, as inside (ruinStone.js): a hall lit by braziers, so sooted here and there. */
  const stone = (part, n, run) => stoneTint({ set, part, room: 'hall', outer: true, wear: 0.6 * roll(run, 680) + 0.4 * roll(n, 681), hue: roll(n, 682) });
  /** A wall from (x, z) on along (dx, dz), `n` lengths, its front facing (fx, fz). */
  const wall = (x, z, dx, dz, n, fx, fz, salt) => {
    const turn = frontTurn(fx, fz);
    for (let i = 0; i < n; i++) {
      const px = x + dx * (i + 0.5) * scale;
      const pz = z + dz * (i + 0.5) * scale;
      const run = salt + Math.floor(i / 3);
      put(courseKey({ set, room: i % 3 === 1 ? 'guardroom' : 'hall', roll: roll(i, salt) }), px, pz, turn, { tint: stone('course', salt + i, run) });
      const w = { of: 3, place: i % 3 };
      const t = tallPiece(w, set, roll(Math.floor(i / 3), salt + 1), 0.15 + 0.85 * roll(i, salt + 2));
      put(t.key, px - fx * 0.04, pz - fz * 0.04, turn, { sx: t.sx, sy: (t.sy ?? 1) * 1.15, tint: stone('tall', salt + i, run) });
      if (i % 3 === 0) put(pieces.column[0], x + dx * i * scale + fx * 0.75, z + dz * i * scale + fz * 0.75, roll(i, salt + 3) * 6.28, { scale: scale * 1.05, sy: 1.25, tint: stone('pillar', salt + i, run) });
    }
  };
  const along = Math.round((side - from) / scale);
  wall(side - along * scale, back, 1, 0, along, 0, 1, 650);
  wall(side, back, 0, 1, Math.round((to - back) / scale), -1, 0, 660);
  for (const [x, z] of [[-1.2, back + 1.0], [4.1, back + 1.0], [side - 1.1, 0.4]]) {
    put('ruinBrazier', x, z, 0, { lit: 1, scale: 1.7, light: { color: 0xffae54, power: 2.6, reach: 3.4, y: 1.05 } });
  }
  for (const [key, x, z, n] of [['brokenColumn', 1.4, back + 0.9, 1], ['urns', side - 1.0, -2.6, 2], ['fallenBeam', side - 1.3, 2.6, 3], ['brokenColumn', -6.2, -1.4, 4], ['sarcophagus', 7.0, back + 1.0, 5]]) put(key, x, z, roll(n, 670) * 0.8 - 0.4, { scale: 1.5 });
  return out;
}
