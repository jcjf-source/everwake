/**
 * What dresses a ruin's rooms beyond what stands in their bays: things that lie on the floor or hang on the
 * walls (carvedDressings.js builds them), and the colour of each room's own light. render/interiorRuins.js
 * `dress` asks here once for each room and each bay. A look only: nothing here reads or makes a rule.
 *
 * **A colour to each kind of room**, so a glance tells one from another: the court (its roof off) is green and
 * alive, the chapel crimson, purple and gold, the guardroom azure and yellow, the camp rust, teal and cream, the
 * crypt navy and bone under a cold blue-green light, the store straw gold, plum and green.
 *
 * **Where things go.** The wanderer and what it meets stand at hex middles and walk from one to the next; a room's
 * bays (its corners) are full already; its doorways must stay open; a heart has rings set in its floor. So:
 * - `wall`: against the middle lengths of a wall, away from bays and doorways, low enough to hide no hex's middle
 *   (see carvedDressings.js);
 * - `spot` and `flat`: where three hexes of the room meet, which nobody walks over; what lies flat may also lie
 *   under the way through a room (a runner);
 * - `beside`: flat beside the room's middle, across the side between its middle hex and the next (a rug before
 *   the brazier, straw by the chest);
 * - `onWall`: over the low course itself (ivy).
 * Nothing is set on another thing, in a doorway, on a bay, on a heart's inlay, or against what stands at a room's
 * middle; and nothing is set at a hex's middle, flat or not (tests/interiorRuins.test.js keeps every figure of a
 * ruin's 0.6 from each).
 *
 * Deterministic: from the plan and the site's own dice. Pure; unit tested.
 */
import { hexKey } from '../world/hex.js';

const SQ3 = Math.sqrt(3);
const APOTHEM = SQ3 / 2;
const DEG60 = Math.PI / 3;
const at = (h) => ({ x: SQ3 * (h.q + h.r / 2), z: 1.5 * h.r });
const hexNorm = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dx * 0.5 + dz * APOTHEM), Math.abs(-dx * 0.5 + dz * APOTHEM));
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const frontTurn = (x, z) => Math.atan2(x, z);

/**
 * Each model's sort (how it is set), and how far it reaches from where it is set: a `spot` or `flat` thing from its
 * middle, a `wall` thing along the wall from its middle.
 */
export const DRESSING_SORT = Object.freeze({
  chapelRunner: { sort: 'flat', reach: 0.34, long: 1.36 }, chapelBanner: { sort: 'wall', reach: 0.34 }, chapelGlass: { sort: 'flat', reach: 0.5 }, chapelKneeler: { sort: 'spot', reach: 0.27, scale: 1.25 },
  guardBanner: { sort: 'wall', reach: 0.34 }, guardShields: { sort: 'wall', reach: 0.48 }, guardRug: { sort: 'beside', reach: 0.8 }, guardKit: { sort: 'spot', reach: 0.24 },
  campRug: { sort: 'flat', reach: 0.6 }, campLine: { sort: 'wall', reach: 0.47 }, campBedding: { sort: 'spot', reach: 0.34 },
  cryptPall: { sort: 'wall', reach: 0.34 }, cryptWreath: { sort: 'wall', reach: 0.36 }, cryptBones: { sort: 'spot', reach: 0.3, scale: 1.2 }, cryptLights: { sort: 'wall', reach: 0.2 },
  storeGrain: { sort: 'spot', reach: 0.3 }, storeSacks: { sort: 'wall', reach: 0.4 }, storeCloth: { sort: 'wall', reach: 0.45 }, storeJars: { sort: 'spot', reach: 0.26 }, storeStraw: { sort: 'beside', reach: 0.68 },
  courtWeeds: { sort: 'spot', reach: 0.2 }, courtMoss: { sort: 'flat', reach: 0.5 }, courtPuddle: { sort: 'flat', reach: 0.42 }, courtIvy: { sort: 'onWall', reach: 0.49 }, courtSapling: { sort: 'spot', reach: 0.18 },
});

/**
 * What each kind of room is dressed with. `walls`: what stands against its walls, in turn, the first at the far
 * end from the court; `floor`: what is set where its hexes meet, in turn (the first gets the first choice);
 * `runner`: what lies from its doorway to its middle; `beside`: what lies beside its middle; `over`: what grows
 * over its walls.
 */
export const ROOM_DRESSINGS = Object.freeze({
  court: { walls: [], floor: ['courtPuddle', 'courtSapling', 'courtMoss', 'courtWeeds', 'courtMoss', 'courtWeeds'], over: 'courtIvy' },
  chapel: { walls: ['chapelBanner', 'chapelBanner', 'chapelBanner'], floor: ['chapelGlass', 'chapelKneeler', 'chapelKneeler'], runner: 'chapelRunner' },
  guardroom: { walls: ['guardBanner', 'guardShields', 'guardBanner', 'guardShields'], floor: ['guardKit', 'guardKit'], beside: 'guardRug' },
  camp: { walls: ['campLine', 'campLine'], floor: ['campRug', 'campBedding', 'campBedding', 'campBedding'] },
  crypt: { walls: ['cryptLights', 'cryptPall', 'cryptWreath', 'cryptPall'], floor: ['cryptBones', 'cryptBones', 'cryptBones', 'cryptBones'] },
  store: { walls: ['storeSacks', 'storeCloth', 'storeSacks', 'storeCloth'], floor: ['storeGrain', 'storeJars', 'storeGrain', 'storeJars'], beside: 'storeStraw' },
});

/** The cold light of a crypt: the one light a room is given here (glFigures.js lights only the four nearest the lantern). */
export const CRYPT_LIGHT = Object.freeze({ color: 0x58e6c6, power: 1.25, reach: 2.4, y: 0.32, pulse: 'breathe' });

/** Where the event of a chamber stands from its middle hex, and the braziers of the court from the court's (figurePlace.js interiorFigures). */
const TELL_AT = Object.freeze({ x: 0, z: -0.34 });
const COURT_FIRES = Object.freeze([{ x: 0.62, z: -0.12 }, { x: -0.62, z: -0.12 }]);

/**
 * The free places of `room` in `plan`: `walls` (lengths of wall with this room's floor before them, clear of bays,
 * doorways, corners and columns: `{ x, z, nx, nz, owners, end }`, `end` whether it is beside a bay or a doorway), `meets` (where
 * three of its hexes meet: `{ x, z, owners }`), and its `door` (the framed doorway nearest the court, or null).
 */
export function roomPlaces(room, plan) {
  const mids = room.hexes.map((h) => ({ h, ...at(h) }));
  const hexAt = (p, slack = 0.01) => mids.find((c) => hexNorm(p.x - c.x, p.z - c.z) < APOTHEM + slack) ?? null;
  const ways = [...plan.doors, plan.gate].filter(Boolean);
  const walls = [];
  for (const w of plan.walls) {
    if (w.len < 0.9 || w.len > 1.2) continue;
    for (const s of [1, -1]) {
      const nx = w.nx * s;
      const nz = w.nz * s;
      // Whose floor lies before it: a hex of this room's, or (the side a wall faces) this room's paving.
      const before = hexAt({ x: w.x + nx * 0.4, z: w.z + nz * 0.4 });
      const own = before ? [before.h] : s > 0 && w.room === room.id ? w.owners.filter((h) => mids.some((c) => c.h.q === h.q && c.h.r === h.r)) : [];
      if (!own.length) continue;
      const way = Math.min(...ways.map((d) => far(d, w)), 9);
      if (way < 0.9) continue;
      if (plan.posts.some((p) => far(p, w) < 0.3) || plan.columns.some((c) => far(c, { x: w.x + nx * 0.3, z: w.z + nz * 0.3 }) < 0.7)) continue;
      if (plan.piers.some((p) => far(p, w) < 1.3)) continue;
      const bay = Math.min(...room.bays.map((b) => far(b, w)), 9);
      if (bay < 0.45) continue;
      walls.push({ x: w.x, z: w.z, nx, nz, owners: own, end: bay < 0.95 || way < 1.2 || !before });
    }
  }
  const corners = new Map();
  for (const c of mids) {
    for (let d = 0; d < 6; d++) {
      const p = { x: c.x + Math.cos(-DEG60 * d - DEG60 / 2), z: c.z + Math.sin(-DEG60 * d - DEG60 / 2) };
      const k = `${Math.round(p.x * 50)},${Math.round(p.z * 50)}`;
      if (!corners.has(k)) corners.set(k, { ...p, owners: [] });
      corners.get(k).owners.push(c.h);
    }
  }
  // (A heart's inlay lies out to 1.8 from its middle, a great hall's to 2.5: nothing lies on it, and only small things stand at its rim.)
  const inlay = room.heart ? (room.half > 3 ? 2.55 : 1.95) : 0;
  const meets = [...corners.values()].filter((p) => p.owners.length === 3
    && room.bays.every((b) => far(b, p) > 0.75) && ways.every((d) => far(d, p) > 0.9)
    && plan.walls.every((w) => far(w, p) > 0.7) && plan.posts.every((q) => far(q, p) > 0.6)
    && far(p, room.at) > inlay);
  const byAngle = (p) => Math.atan2(p.z - room.at.z, p.x - room.at.x);
  walls.sort((p, q) => byAngle(p) - byAngle(q) || p.x - q.x || p.z - q.z);
  meets.sort((p, q) => byAngle(p) - byAngle(q) || far(p, room.at) - far(q, room.at));
  const court = plan.rooms.find((r) => r.kind === 'court')?.at ?? room.at;
  const door = plan.doors.filter((d) => d.framed && d.rooms.includes(room.id)).sort((p, q) => far(p, court) - far(q, court) || p.x - q.x || p.z - q.z)[0] ?? null;
  return { walls, meets, door };
}

/**
 * What lies in or hangs round room `room` (interiorRuins.js ruinPlan: `{ id, kind, index, at, hexes, half, heart,
 * bays }`), beyond its bays: `[{ key, x, z, turn, owners, extra }]`. `owners` are the hexes of floor it belongs
 * to (it shows once one is seen, and while one stands); `extra` is spread into its figure (`tint`, `scale`,
 * `sx`, `sy`, `lit`, `bright`, `light: { color, power, reach, y, pulse }`).
 * @param {{ room: object, name: string | null, plan: object, set: string, done: boolean, roll: (n: number, salt: number) => number }} ctx
 *   `name`: the room's kind ('court', or interiorRuins.js ROOM_KINDS' names: crypt, store, camp, chapel, guardroom),
 *   or null for a room not yet told; `done`: its chamber has been opened; `roll`: the site's own dice, 0 to 1.
 */
export function roomDressings({ room, name, plan, done = false, roll }) {
  const recipe = ROOM_DRESSINGS[name];
  if (!recipe || !room?.hexes?.length || !plan) return [];
  const { walls, meets, door } = roomPlaces(room, plan);
  const out = [];
  /** What is already set, as rounds on the floor: `{ x, z, reach }`. */
  const taken = [];
  /** What stands at the room's middle, to be kept off by what stands (not by what lies flat). */
  const stands = room.kind === 'court' ? COURT_FIRES.map((p) => ({ x: room.at.x + p.x, z: room.at.z + p.z, reach: 0.32 })) : [{ x: room.at.x + TELL_AT.x, z: room.at.z + TELL_AT.z, reach: 0.4 }];
  const free = (p, reach, flat) => taken.every((t) => far(t, p) >= t.reach + reach - 0.03) && (flat || stands.every((t) => far(t, p) >= t.reach + reach));
  let n = 0;
  /** Each thing a little its own: more or less dusty, and dimmer once the room has been gone through. */
  const look = (more) => { const k = 0.86 + 0.14 * roll(n, 707); return { tint: [k, k, k * (0.96 + 0.04 * roll(n, 708))], bright: done ? 0.84 : 1, ...more }; };
  const put = (key, p, turn, owners, more = {}) => { n += 1; const { scale } = DRESSING_SORT[key]; out.push({ key, x: p.x, z: p.z, turn, owners, extra: look(scale ? { scale, ...more } : more) }); };
  const shuffled = (list, salt) => list.map((p, i) => [roll(i, salt), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((e) => e[2]);
  // (One light to a room: the first of a crypt's grave lights; the rest only glow.)
  let lights = 0;
  const lit = (key) => (key === 'cryptLights' ? { lit: done ? 0.45 : 1, ...(lights++ ? {} : { light: CRYPT_LIGHT }) }
    : key === 'chapelGlass' ? { lit: done ? 0.5 : 0.85, tint: [1, 1, 1] }
      : key === 'courtPuddle' ? { lit: 0.5 } : {});

  // ---- the runner: from the doorway to the room's middle, where the doorway is straight across from it.
  if (recipe.runner && door && !room.heart) {
    const reach = DRESSING_SORT[recipe.runner];
    const dx = door.x - room.at.x;
    const dz = door.z - room.at.z;
    const len = Math.hypot(dx, dz);
    const mid = len - 0.42 - reach.long;
    const points = [-1, -0.5, 0, 0.5, 1].map((t) => ({ x: room.at.x + (dx / len) * (mid + t * reach.long), z: room.at.z + (dz / len) * (mid + t * reach.long) }));
    const hexes = points.map((p) => room.hexes.find((h) => { const c = at(h); return hexNorm(p.x - c.x, p.z - c.z) < APOTHEM + 0.01; }));
    if (Math.abs(len - 2 * APOTHEM * 1.5) < 0.05 && hexes.every(Boolean)) {
      put(recipe.runner, points[2], frontTurn(dx / len, dz / len), [...new Map(hexes.map((h) => [hexKey(h), h])).values()], { tint: [1, 1, 1] });
      for (const p of points) taken.push({ ...p, reach: reach.reach + 0.02 });
    }
  }

  // ---- what lies beside the room's middle (a heart has its inlay there): towards its doorway, or else another way.
  if (recipe.beside && !room.heart) {
    const { reach } = DRESSING_SORT[recipe.beside];
    const mid = room.hex ? at(room.hex) : room.at;
    const next = room.hexes.filter((h) => Math.abs(far(at(h), mid) - SQ3) < 0.05);
    const ahead = door && next.find((h) => far(at(h), { x: (mid.x + door.x) / 2, z: (mid.z + door.z) / 2 }) < 0.5);
    const h = recipe.beside === 'guardRug' && ahead ? ahead : next[Math.min(next.length - 1, Math.floor(roll(2, 712) * next.length))];
    if (h) {
      const c = at(h);
      const p = { x: (mid.x + c.x) / 2, z: (mid.z + c.z) / 2 };
      // (Long the way it lies: from the one hex into the other.)
      put(recipe.beside, p, frontTurn(c.x - mid.x, c.z - mid.z) + Math.PI / 2 + (roll(1, 711) - 0.5) * 0.2, [room.hex ?? h, h]);
      taken.push({ ...p, reach });
    }
  }

  // ---- the walls: the middle lengths, the first thing at the far end from the court.
  const way = room.way ?? 0;
  const depth = (p) => Math.cos(Math.atan2(p.z - room.at.z, p.x - room.at.x) - way);
  const mids = walls.filter((w) => !w.end);
  const order = room.kind === 'court' ? shuffled(mids, 701) : shuffled(mids, 701).map((p, i) => [-Math.round(depth(p) * 2), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((e) => e[2]);
  const hall = room.half > 3;
  const hung = recipe.walls.length ? (hall ? [...recipe.walls, ...recipe.walls] : recipe.walls) : [];
  order.forEach((w, i) => {
    const key = hung[i];
    // (Now and then a length is left bare: no two rooms are dressed quite alike.)
    if (!key || (i > 1 && roll(i, 702) < 0.18)) return;
    put(key, w, frontTurn(w.nx, w.nz), w.owners, lit(key));
    taken.push({ x: w.x + w.nx * 0.3, z: w.z + w.nz * 0.3, reach: 0.42 });
  });

  // ---- the floor: where the room's hexes meet.
  const spots = shuffled(meets, 703);
  for (const key of hall ? [...recipe.floor, ...recipe.floor.slice(1)] : recipe.floor) {
    const { sort, reach } = DRESSING_SORT[key];
    if (room.heart && (sort === 'flat' || reach > 0.3)) continue;
    const p = spots.find((q) => free(q, reach, sort === 'flat'));
    if (!p) continue;
    put(key, p, roll(n, 704) * 6.2832, p.owners, lit(key));
    taken.push({ x: p.x, z: p.z, reach });
  }
  // ---- what grows over the walls: any length of them, more often than not.
  if (recipe.over) {
    shuffled(walls, 706).forEach((w, i) => {
      if (i > 1 && roll(i, 709) < 0.4) return;
      put(recipe.over, w, frontTurn(w.nx, w.nz), w.owners);
    });
  }
  return out;
}

/**
 * More for the figure of what stands in a bay (spread over its own `lit` and `bright`): its light, its tint.
 * @param {{ name: string | null, thing: string, done: boolean, set: string, heart: boolean }} ctx `thing`: the model key
 */
export function bayLook({ name, thing }) {
  // A crypt's candles burn cold; a chapel's are gilded by their own flames; what lies out in the court has gone green.
  if (name === 'crypt' && thing === 'candles') return { tint: [0.5, 1.0, 0.92] };
  if (name === 'crypt') return { tint: [0.86, 0.96, 1.06] };
  if (name === 'chapel' && thing === 'candles') return { tint: [1.12, 1.0, 0.74] };
  if (name === 'court') return { tint: [0.86, 1.04, 0.8] };
  return {};
}
