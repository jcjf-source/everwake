/**
 * The floors of a ruin, room by room: which kind of room each hex of floor lies in, and how that room's floor
 * is coloured and laid, so a crypt, a chapel, a store and the court between them are not one grey.
 * render/glTerrain.js paves with it. A look only: nothing here reads or makes a rule. Pure; unit tested.
 */
import { hashCoords } from '../core/hash.js';
import { ROOM_KINDS } from './interiorRuins.js';

/** The kinds of room a floor can lie in. */
export const FLOOR_ROOMS = Object.freeze(['court', 'passage', 'crypt', 'store', 'camp', 'chapel', 'guardroom']);

/** The floor of a room that is of no kind: a chamber with no tell, or the hall of a fight. */
export const PLAIN_FLOOR = 'plain';

/** How a floor is laid: the number glTerrain.js hands its shader (RUIN_GROUND `look`). */
export const FLOOR_LAYS = Object.freeze({ flags: 0, greatFlags: 1, setts: 2, slate: 3, boards: 4, sooted: 5, chequer: 6, herringbone: 7 });

const look = (lay, stone, accent, share, turn = 0) => Object.freeze({ lay: FLOOR_LAYS[lay], layName: lay, stone: Object.freeze(stone), accent: Object.freeze(accent), share, turn });

/**
 * Each kind's floor: `stone` its colour (sRGB, 0 to 255, as TERRAIN_COLORS), `accent` its second colour (the moss
 * in a court's joints, a chapel's dark tiles, a camp's soot…), `share` how much of the floor the second takes, `lay`
 * how it is laid, and `turn` how far its courses are turned from the way the room's stones run (radians).
 * Told apart by value and by hue both, to survive a lantern's warm light: pale green-grey, near black, blue,
 * brown, sand under soot, cream and dark, brick red.
 */
export const FLOOR_LOOKS = Object.freeze({
  // The hall of a fight and a room not told: the worn flags all ruin floor once was (terrainStyle.js ruinFloor).
  plain: look('flags', [132, 125, 111], [21, 17, 13], 0.1),
  // The roof is off: big pale flags gone green, moss and grass in every joint.
  court: look('greatFlags', [190, 190, 166], [84, 106, 54], 0.26),
  // Threshold and cells: small dark setts, nothing to look at.
  passage: look('setts', [98, 94, 90], [30, 27, 25], 0.18),
  // Long dark slates, blue-grey and close-jointed.
  crypt: look('slate', [110, 121, 140], [76, 86, 106], 0.2),
  // Boards, brown, their grain running the way of the room.
  store: look('boards', [124, 88, 48], [72, 46, 24], 0.22),
  // Sandy flags under soot and ash.
  camp: look('sooted', [176, 150, 94], [30, 27, 26], 0.22),
  // Square tiles set cornerwise, cream and dark by turns.
  chapel: look('chequer', [226, 204, 158], [112, 84, 90], 0.5, Math.PI / 4),
  // Red brick in herringbone.
  guardroom: look('herringbone', [184, 98, 72], [144, 72, 56], 0.4, Math.PI / 4),
});

/** What kind a chamber with this tell is (interiorRuins.js ROOM_KINDS), or the plain floor's. */
export function floorOfTell(tell) {
  const name = ROOM_KINDS[tell]?.name;
  return FLOOR_ROOMS.includes(name) ? name : PLAIN_FLOOR;
}

const made = new WeakMap();

/**
 * Which kind of room each hex of a ruin's floor, and each part of its paving, lies in: for a `plan`
 * (interiorRuins.js ruinPlan) and the scene's `chambers` (`{ index, tell }`; main.js interiorScene). A chamber
 * not among them, or with no tell, has the plain floor. Kept by the plan and what the chambers are.
 * @returns {{ key: string, ofRoom: (id: string) => string, ofHex: (h: {q:number,r:number}) => string, ofPart: (p: {room: string}) => string }}
 */
export function ruinFloors(plan, chambers = []) {
  const key = floorsKey(chambers);
  let kept = made.get(plan);
  if (kept?.key === key) return kept;
  const rooms = new Map();
  const hexes = new Map();
  for (const r of plan.rooms) {
    const kind = r.kind === 'court' ? 'court' : r.kind === 'passage' ? 'passage' : floorOfTell(chambers.find((c) => c.index === r.index)?.tell);
    rooms.set(r.id, kind);
    for (const h of r.hexes) hexes.set(`${h.q},${h.r}`, kind);
  }
  kept = {
    key,
    ofRoom: (id) => rooms.get(id) ?? PLAIN_FLOOR,
    ofHex: (h) => hexes.get(`${h.q},${h.r}`) ?? PLAIN_FLOOR,
    ofPart: (p) => rooms.get(p.room) ?? PLAIN_FLOOR,
  };
  made.set(plan, kept);
  return kept;
}

/** What of the chambers the floors hang on, as a string: the floors are to be laid again when it changes. */
export function floorsKey(chambers = []) {
  return chambers.map((c) => `${c.index}:${floorOfTell(c.tell)}`).sort().join();
}

/**
 * One hex's own floor, so a room is not flat: its `stone` and `accent` (sRGB, a little lighter or darker and warmer
 * or cooler than the kind's), and `stain`, 0 to 1: how much of the kind's own mark lies on it (moss on a court's
 * flags, soot in a camp, damp on slate…), most hexes little and a few a lot. By the hex and the site alone.
 */
export function floorAt(kind, h, site = { q: 0, r: 0 }) {
  const of = FLOOR_LOOKS[kind] ?? FLOOR_LOOKS.plain;
  const salt = 700 + (((site.q * 31 + site.r * 17) % 97) + 97) % 97;
  const j = (n) => hashCoords(h.q, h.r, salt + n);
  const value = 0.93 + 0.14 * j(1);
  const warm = (j(2) - 0.5) * 0.06;
  const cast = [1 + warm, 1, 1 - warm];
  const marked = j(3);
  return {
    stone: of.stone.map((v, i) => Math.min(255, v * value * cast[i])),
    accent: of.accent.map((v, i) => Math.min(255, v * (0.96 + 0.08 * j(4)) * cast[i])),
    stain: marked > 0.72 ? 0.55 + 0.45 * j(5) : 0.08 + 0.3 * j(5),
  };
}

/** A kind's floor as one colour, seen from far off: its stone with its accent's share (sRGB). */
export function floorColour(kind) {
  const of = FLOOR_LOOKS[kind] ?? FLOOR_LOOKS.plain;
  return of.stone.map((v, i) => v + (of.accent[i] - v) * of.share);
}

/** An sRGB colour (0 to 255) in CIE L*a*b* (D65): the measure the kinds are told apart by. */
export function labOf([r, g, b]) {
  const l = [r, g, b].map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  const xyz = [
    (0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047,
    0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2],
    (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883,
  ].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
}

/** How far apart two sRGB colours are to the eye: CIE76 delta E (about 2 is just seen; 10 and over is plainly another colour). */
export function colourGap(a, b) {
  const p = labOf(a);
  const q = labOf(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
