/**
 * Where the 3D figures stand (glFigures.js): the player, enemies, sites and
 * the sanctuary, worked out from the same frame the 2D overlays take. Pure,
 * so it can be tested without WebGL.
 *
 * Scene space is in hex sizes, y up, as glTerrain.js: a hex's centre is
 * `hexWorld(h)`, and a world pixel (hexToPixel at BASE_HEX_SIZE) divided by
 * BASE_HEX_SIZE. Every model faces +x when its `turn` is 0 (creatures) or
 * shows its front to +z, the near edge of an unturned map (sites).
 *
 * A figure is a model only while hexes are large enough for the 2D art to
 * draw it in detail: the same sizes (`*_FIGURE_SIZE`) decide both, so below
 * them the 2D tokens that keep things findable are drawn as before.
 */
import { hashCoords } from '../core/hash.js';
import { FOG } from '../world/mapMemory.js';
import { BASE_HEX_SIZE } from './camera.js';
import { coastFeature } from './coastStyle.js';
import { project } from './tiltView.js';
import { easeInOut, HOP } from './motion.js';
import { GRAVE_OFFSET } from './leadArt.js';
import { PLAYER_FIGURE_SIZE } from './entityArt.js';
import { ENEMY_FIGURE_SIZE } from './enemyArt.js';
import { POI_GLYPH_SIZE } from './poiArt.js';
import { DETAIL_MIN_SIZE } from './terrainArt.js';
import { NODE_GLYPH_SIZE } from './resourceArt.js';
import { RUIN_SETS } from './ruinSets.js';
import { encounterFigures, ROOM_KINDS, ruinArenaFigures, ruinFigures } from './interiorRuins.js';
import { caveBackdrop, caveFigures } from './interiorCaves.js';
import { eyeOf } from './caveRock.js';
import { mechanismFigures } from './interiorMechanisms.js';
import { STAND_INS } from './modelStandIns.js';
import { HEART, LANDMARKS, LANDMARK_CLEARING, landmarkModel, WAYSTONE_SHAPE, waystoneCorner } from './landmarkSites.js';
import { dressAt } from './siteDressing.js';
import { COUNTRY_BATTLE_STANCES, COUNTRY_BLOWS, COUNTRY_TOP } from './countryModels.js';
import { wonderFigure } from './wonderView.js';
import { hexEquals } from '../world/hex.js';
import { RAFT_BOB, RAFT_DECK } from './carvedRaft.js';
import { clamp01, mix, smooth } from './sculpt.js';

/** How far the map's remembered ground is veiled (tiltRenderer.js REMEMBERED_MIX). */
const REMEMBERED_VEIL = 0.58;

/** An eye far off on the near side of an unturned map, where a frame gives none. */
const SOUTH = Object.freeze({ x: 0, z: 100 });

/** Where a site's model stands in its hex: towards the back left, clear of a player in the middle. */
export const SITE_OFFSET = Object.freeze({ x: -0.34, z: -0.26 });
const NEIGHBOURS = Object.freeze([[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]);
/** Trees and rocks keep this far from a site's model (hex sizes). */
export const SITE_CLEARING = 0.45;
/** Where a great ruin's keep stands in its hex: further back than a site's model, as it is larger. */
export const KEEP_OFFSET = Object.freeze({ x: -0.56, z: -0.5 });
/**
 * A ruin's walls (its `ring`, world/poiPlacement.js: one to six of the hexes round it): a length of
 * wall across the far side of each, `wall` hex sizes from the ruin's middle, and a column at some of the
 * corners where two lengths met, `column` out. Both leave the middle of each of those hexes clear for
 * whoever stands there. A ring of fewer than `gaps` hexes has no gap in it, so each of its hexes shows a wall.
 */
export const RUIN_RING = Object.freeze({ wall: 2.3, column: 2.35, clearing: 0.5, gaps: 4 });
/**
 * The sanctuary's outer ring, over the six hexes round it (7 hexes total, as a great ruin):
 * three monumental trilithon gateways alternating with three standing-stone arcs at `wall`,
 * and six lit ward-brazier pillars at the corners (`brazier`), leaving each neighbour hex's middle clear.
 */
export const SANCTUARY_RING = Object.freeze({ wall: 2.28, brazier: 2.34, clearing: 0.55 });

/**
 * A site or gathering spot the player can use from where they stand (the frame's `usable` and
 * `gatherable`, main.js) is lit a little: its model's colours are multiplied by `bright` and
 * warmed by `tint`. It is the only mark of being in reach; the place card's button says the rest.
 */
export const IN_REACH = Object.freeze({ bright: 1.32, tint: Object.freeze([1, 0.97, 0.86]) });

/**
 * A site sighted from afar whose ground is still unknown (W05; the frame's `sighted`): its model
 * stands in the fog where it will stand once the ground is seen, sunk `sink` hex sizes into the fog's
 * slab so that it rises out of it, `veil`ed towards the dark and dimmed to `bright`: a shape on the
 * skyline, with banks of fog over all but its top (fogArt.js drawFogOverSites). A camp's fire or a shrine's rune still glows. Nothing of the ground round it is shown (no
 * ruin's walls, no guardian), so nothing hidden can be read from it.
 */
export const SIGHTED = Object.freeze({ sink: 0.16, veil: 0.6, bright: 0.72, scale: 1 });
/** A landmark sighted from afar (landmarkSites.js): it stands clear of the fog that drowns other sites, so it is less veiled. */
export const SIGHTED_LANDMARK = Object.freeze({ ...SIGHTED, veil: 0.36, bright: 0.9 });

const RUIN_SET_IDS = Object.freeze(Object.keys(RUIN_SETS));
/**
 * Which set of sculpted ruins (ruinSets.js) the ruin at hex `at` is built of, by hash: one of
 * them, and the whole ruin (what stands in its own hex, its walls and its columns) is of that set alone.
 */
export function ruinSet(at) {
  return RUIN_SET_IDS[Math.min(RUIN_SET_IDS.length - 1, Math.floor(hashCoords(at.q, at.r, 405) * RUIN_SET_IDS.length))];
}
/** One of `keys`, by `roll` (0…1). */
const pick = (keys, roll) => keys[Math.min(keys.length - 1, Math.floor(roll * keys.length))];

/**
 * The pieces of ruin `poi`'s walls (figure keys and scene places), by hash: per hex of its ring
 * a standing wall, a tumbled one or (in a long ring) a gap, and a column at about half the corners,
 * each a piece of the ruin's set (`set`: for a ruin drawn away from its own hex, as a fight's backdrop is).
 * @returns {Array<{ key: string, at: {q:number,r:number}, x: number, z: number, turn: number }>}
 */
export function ruinPieces(poi, set = ruinSet(poi)) {
  const pieces = RUIN_SETS[set];
  const c = hexWorld(poi);
  const out = [];
  const ring = poi.ring ?? [];
  NEIGHBOURS.forEach(([dq, dr], i) => {
    const at = { q: poi.q + dq, r: poi.r + dr };
    if (!ring.some((h) => h.q === at.q && h.r === at.r)) return;
    const n = hexWorld(at);
    const a = Math.atan2(n.z - c.z, n.x - c.x);
    const roll = hashCoords(poi.q * 7 + i, poi.r, 401);
    if (roll < 0.8 || ring.length < RUIN_RING.gaps) {
      const twist = (hashCoords(poi.q, poi.r * 7 + i, 402) - 0.5) * 0.3;
      const ux = Math.cos(a + twist * 0.3);
      const uz = Math.sin(a + twist * 0.3);
      // Along the ring, its front (+z) outwards.
      out.push({ key: pick(roll < 0.5 ? pieces.wall : pieces.low, hashCoords(poi.q * 7 + i, poi.r, 406)), at, x: c.x + ux * RUIN_RING.wall, z: c.z + uz * RUIN_RING.wall, turn: Math.atan2(ux, uz) + twist });
    }
    if (hashCoords(poi.q, poi.r * 7 + i, 403) < 0.5) {
      const b = a + Math.PI / 6;
      out.push({ key: pick(pieces.column, hashCoords(poi.q + i, poi.r * 7, 407)), at, x: c.x + Math.cos(b) * RUIN_RING.column, z: c.z + Math.sin(b) * RUIN_RING.column, turn: hashCoords(poi.q + i, poi.r, 404) * Math.PI * 2 });
    }
  });
  return out;
}

/**
 * The pieces of the sanctuary's outer ring (figure keys and scene places), over its six neighbour hexes:
 * three trilithon arches (including the north-east gate facing the pass) alternating with three
 * standing-stone arcs, and a lit ward-brazier pillar at each of the six corners.
 * @returns {Array<{ key: string, at: {q:number,r:number}, x: number, z: number, turn: number }>}
 */
export function sanctuaryPieces(sanctuary) {
  const c = hexWorld(sanctuary);
  const out = [];
  NEIGHBOURS.forEach(([dq, dr], i) => {
    const at = { q: sanctuary.q + dq, r: sanctuary.r + dr };
    const n = hexWorld(at);
    const a = Math.atan2(n.z - c.z, n.x - c.x);
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    // Along the ring, front (+z) facing outward; odd indices (1 is NE toward the pass) are gateways.
    out.push({ key: i % 2 === 1 ? 'sanctuaryArch' : 'sanctuaryStones', at, x: c.x + ux * SANCTUARY_RING.wall, z: c.z + uz * SANCTUARY_RING.wall, turn: Math.atan2(ux, uz) });
    const b = a + Math.PI / 6;
    out.push({ key: 'sanctuaryBrazier', at, x: c.x + Math.cos(b) * SANCTUARY_RING.brazier, z: c.z + Math.sin(b) * SANCTUARY_RING.brazier, turn: Math.atan2(Math.cos(b), Math.sin(b)) });
  });
  return out;
}

/**
 * How tall each enemy's model stands on the map (hex sizes; figureModels.js, checked by
 * tests/figures.test.js), so its health bar can sit just above it.
 */
const MODEL_TOP = {
  wolf: 0.74, hound: 1.28, boar: 0.71, skeleton: 1.12, adder: 0.52, crows: 0.97, bear: 0.84, wisp: 1.11, husk: 1.2, stairWarden: 1.84,
  ironKeeper: 1.48, stoneKeeper: 1.48, thornKeeper: 1.87,
  ...COUNTRY_TOP,
};
export const ENEMY_MODEL_TOP = Object.freeze({ ...MODEL_TOP, ...Object.fromEntries(Object.entries(STAND_INS).filter(([, as]) => as in MODEL_TOP).map(([key, as]) => [key, MODEL_TOP[as]])) });

/** The scene position of a hex's centre (hex sizes). */
export function hexWorld(h) {
  return { x: Math.sqrt(3) * (h.q + h.r / 2), z: 1.5 * h.r };
}

/** The turn that faces a creature model (built facing +x) along (dx, dz). */
export const facingTurn = (dx, dz) => Math.atan2(-dz, dx);
/** The turn `share` (0…1) of the way from `a` round to `b`, the short way. */
export function turnBetween(a, b, share) {
  if (!(share > 0)) return a;
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * Math.min(1, share);
}

/** Whether the hexes are large enough for each kind of model (see the module note). */
export const modelsAt = (size) => ({
  player: size >= PLAYER_FIGURE_SIZE,
  enemies: size >= ENEMY_FIGURE_SIZE,
  sites: size >= POI_GLYPH_SIZE,
  sanctuary: size >= DETAIL_MIN_SIZE,
  nodes: size >= NODE_GLYPH_SIZE,
});

/**
 * Where a gathering spot's model stands in its hex: towards the front right, where its 2D
 * glyph was (resourceArt.js), clear of a player in the middle and of a site at the back left.
 */
export const NODE_OFFSET = Object.freeze({ x: 0.36, z: 0.3 });
/** Trees keep this far from a gathering spot's model (hex sizes). */
export const NODE_CLEARING = 0.3;

const NODE_VARIANTS = Object.freeze({
  looseStone: ['looseStone', 'looseStoneB', 'looseStoneC'],
  herbPatch: ['herbPatch', 'herbPatchB', 'herbPatchC'],
  berryBushes: ['berryBushes', 'berryBushesB', 'berryBushesC'],
  deadfall: ['deadfall', 'deadfallB', 'deadfallC'],
  fishShoal: ['fishShoal', 'fishShoalB', 'fishShoalC'],
});
const NODE_SPENT = Object.freeze({
  looseStone: 'looseStoneTaken',
  herbPatch: 'herbPatchCut',
  berryBushes: 'berryBushesBare',
  deadfall: 'deadfallCleared',
  fishShoal: 'fishShoalStill',
});

/**
 * A gathering spot's model, by its state (systems/gathering.js nodeState).
 * Live spots pick one of three silhouette variants deterministically from
 * their hex coordinates; spent spots show what was taken.
 */
export function nodeModel(n) {
  const variants = NODE_VARIANTS[n.node.kind];
  if (!variants) return null;
  if (n.left <= 0) return { key: NODE_SPENT[n.node.kind], dim: true };
  const roll = n.at ? Math.floor(hashCoords(n.at.q, n.at.r, 311) * variants.length) : 0;
  return { key: variants[roll % variants.length], dim: false };
}

/** The scene point of a gathering spot's model in hex `h` (its foot). */
export function nodeWorld(view, h) {
  const c = hexWorld(h);
  return { x: c.x + NODE_OFFSET.x, y: view.heightAt(h) / BASE_HEX_SIZE, z: c.z + NODE_OFFSET.z };
}

/** The front left of the hex leaves its centre, site and gathering spot free. */
function remainsWorld(view, h) {
  const c = hexWorld(h);
  return { x: c.x + GRAVE_OFFSET.x, y: view.heightAt(h) / BASE_HEX_SIZE, z: c.z + GRAVE_OFFSET.z };
}

/** The foot and perspective scale of the grave, for its light on the map. */
export function remainsAnchor(view, h) {
  const w = remainsWorld(view, h);
  return project(view, w.x * BASE_HEX_SIZE, w.z * BASE_HEX_SIZE, w.y * BASE_HEX_SIZE);
}

/**
 * A site's model, by its state (systems/pois.js poiState): `key` picks the
 * model and `lit` whether its light is on (a camp's fire, a shrine's rune, an
 * attuned waystone, a field's Heart). A site with nothing
 * left is drawn dimmer (`dim`).
 */
const ANOMALY_MODELS = Object.freeze({ drift: 'anomalyDrift', stillwater: 'anomalyStillwater', hollowLight: 'anomalyHollowLight', mirefog: 'anomalyMirefog' });
const HEART_LIT = Object.freeze({ sleeping: 0.3, lit: 1, blazing: 1 });

export function siteModel(p) {
  const live = p.left > 0;
  switch (p.poi.type) {
    case 'chest': return { key: live ? 'chest' : 'chestOpen', lit: 0, dim: !live };
    // The doors part at the required count. Which sockets are dark depends on the actual keepers defeated.
    case 'pass': {
      const state = !live ? 'open' : p.seals && p.seals.won >= p.seals.needed ? 'ajar' : 'sealed';
      return { key: ['gate', 'stair', state, ...p.cracked ?? []].join(':'), lit: live ? 1 : 0, dim: false, centred: true, face: p.foot ?? null };
    }
    // A piece of the ruin's set (`ruinSet`), by hash. Its walls stand over the hexes of its ring (`ruinPieces`).
    // A great ruin: a keep in its own hex, set further back.
    case 'ruins': {
      if (p.hall) return { key: `gate:${p.hall}:${p.keeper ? 'sealed' : 'open'}`, lit: p.keeper ? 1 : 0, dim: !live, centred: true };
      const at = p.at ?? p.poi;
      const pieces = RUIN_SETS[ruinSet(at)];
      const roll = hashCoords(at.q, at.r, 408);
      return p.poi.great ? { key: pick(pieces.keep, roll), lit: 0, dim: !live, great: true, ring: true } : { key: pick(pieces.site, roll), lit: 0, dim: !live, ring: true };
    }
    // A lord's lair or a lookout: its country's own (landmarkSites.js).
    case 'lair':
    case 'lookout':
    case 'waystone':
      return landmarkModel(p);
    case 'camp':
    case 'shrine':
      return { key: p.poi.type, lit: live ? 1 : 0, dim: !live };
    // A field's heart, by its kind: its Heart glows faintly asleep, fully once lit, and brighter still when it blazes
    // (systems/heartfall.js). Lifted, only the cracked crater is left.
    case 'anomaly': {
      if (!live || !ANOMALY_MODELS[p.kind]) return { key: 'anomaly', lit: 0, dim: !live };
      return { key: ANOMALY_MODELS[p.kind], lit: HEART_LIT[p.heart] ?? 1, dim: false, glow: p.heart === 'blazing' ? 1.25 : 1 };
    }
    default: return { key: p.poi.type, lit: 0, dim: !live };
  }
}

/**
 * The scene point of a site's model in hex `h` (its foot), `lift` hex sizes above the ground. `centred`:
 * the model fills its hex (the pass, which nobody stands in) instead of keeping to the back left.
 */
export function siteWorld(view, h, lift = 0, centred = false) {
  const c = hexWorld(h);
  return { x: c.x + (centred ? 0 : SITE_OFFSET.x), y: view.heightAt(h) / BASE_HEX_SIZE + lift, z: c.z + (centred ? 0 : SITE_OFFSET.z) };
}

/** Keep the same silhouette and footing when a sighted site comes out of the fog. */
function sitePlacement(view, h, m) {
  const w = siteWorld(view, h, 0, m.centred || m.great);
  if (m.great) { w.x += KEEP_OFFSET.x; w.z += KEEP_OFFSET.z; }
  const to = m.face ? hexWorld(m.face) : null;
  const turn = to ? Math.atan2(to.x - w.x, to.z - w.z) : 0;
  const gate = m.key.startsWith('gate:');
  const stair = m.key.startsWith('gate:stair:');
  if (gate) {
    // The cliff door faces the foot of the stair. A keep leaves room to stand on its steps.
    const back = stair ? 0.72 : 1.16;
    w.x -= Math.sin(turn) * back;
    w.z -= Math.cos(turn) * back;
  }
  return { ...w, turn, gate, scale: stair ? 1.14 : 1 };
}

/** Where a site's model in hex `h` shows on screen, `lift` hex sizes above its foot (for its marks). `great`: a great ruin's keep; `centred`: fills its hex. */
export function siteAnchor(view, h, lift = 0, great = false, centred = false) {
  const w = siteWorld(view, h, lift, centred);
  if (great) { w.x += KEEP_OFFSET.x - SITE_OFFSET.x; w.z += KEEP_OFFSET.z - SITE_OFFSET.z; }
  const p = project(view, w.x * BASE_HEX_SIZE, w.z * BASE_HEX_SIZE, w.y * BASE_HEX_SIZE);
  return { x: p.x, y: p.y };
}

/** Just over the top of the landmark in hex `h` (`p`: the site there), on screen; null where there is none. */
export function landmarkTop(view, h, p) {
  if (p?.hall || p?.poi?.type === 'pass') {
    const w = sitePlacement(view, h, siteModel(p));
    const lift = (p.hall ? 3 : 3.3) * w.scale;
    return project(view, w.x * BASE_HEX_SIZE, w.z * BASE_HEX_SIZE, (w.y + lift) * BASE_HEX_SIZE);
  }
  if (!(p?.poi?.type in LANDMARK_CLEARING)) return null;
  const c = hexWorld(h);
  const y = view.heightAt(h) / BASE_HEX_SIZE + LANDMARKS[landmarkModel(p).key].top + 0.2;
  const at = project(view, (c.x + HEART.x) * BASE_HEX_SIZE, (c.z + HEART.z) * BASE_HEX_SIZE, y * BASE_HEX_SIZE);
  return { x: at.x, y: at.y };
}

/** Every point of a waystone's stone that can be on its outline, from the middle of its hex. */
const WAYSTONE_POINTS = Object.freeze([...WAYSTONE_SHAPE.rows.flatMap((_, row) => (row ? WAYSTONE_SHAPE.corners.map((_c, i) => waystoneCorner(row, i)) : [])), WAYSTONE_SHAPE.peak]);

/**
 * The outline on screen (points, in order round it) of the giant stone in hex `h` (`p`: the site there), or null where there is
 * none. The banks of fog are drawn over the whole scene, but one stands far above them (tiltRenderer.js).
 */
export function landmarkBody(view, h, p) {
  if (p?.poi?.type !== 'waystone') return null;
  const c = hexWorld(h);
  const ground = view.heightAt(h) / BASE_HEX_SIZE;
  const pts = WAYSTONE_POINTS.map(([x, y, z]) => project(view, (c.x + x) * BASE_HEX_SIZE, (c.z + z) * BASE_HEX_SIZE, (ground + y) * BASE_HEX_SIZE)).sort((a, b) => a.x - b.x || a.y - b.y);
  // (Its hull: along one side of the points and back along the other.)
  const side = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && (out.at(-1).x - out.at(-2).x) * (q.y - out.at(-2).y) - (out.at(-1).y - out.at(-2).y) * (q.x - out.at(-2).x) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...side(pts), ...side(pts.reverse())].map(({ x, y }) => ({ x, y }));
}

/**
 * Where on a step between land and water the Raft waits: its middle, as a share of the step from the bank, clear of
 * the shore; and how much of the step's ends it takes to come into view or be hauled out of it, from `under` the water.
 */
export const RAFT_LANDING = Object.freeze({ wait: 0.76, step: 0.48, haul: 0.2, under: 0.3 });

/** Whether the wanderer crosses hex `h` on the Raft: deep water always (nothing else opens it), and the shallows once they own it (`frame.raft`). */
function afloat(frame, h) {
  if (frame.harbour || frame.inside || !frame.tileAt) return false;
  const terrain = frame.tileAt(h)?.terrain;
  return terrain === 'deepWater' || (!!frame.raft && terrain === 'shallowWater');
}

/**
 * The Raft under the wanderer: its place (hex sizes, at the waterline) and how far they are aboard, `ride` (0 on foot,
 * 1 standing on it); null away from water. From water to water it carries them. Leaving the bank it waits just off it
 * until they step on, and at the far bank it stops short and they walk ashore.
 */
export function raftUnder(frame) {
  const { view, player } = frame;
  const level = (h) => view.heightAt(h) / BASE_HEX_SIZE;
  const m = frame.playerMotion;
  if (!m) return afloat(frame, player) ? { ...hexWorld(player), y: level(player), ride: 1 } : null;
  const out = afloat(frame, m.from);
  const on = afloat(frame, m.to);
  if (!out && !on) return null;
  const k = clamp01(m.k ?? easeInOut(m.t));
  const a = hexWorld(m.from);
  const b = hexWorld(m.to);
  const { wait, step, haul, under } = RAFT_LANDING;
  let share = k;
  let ride = 1;
  let sunk = 0;
  if (!out) { share = Math.max(k, wait); ride = smooth(step, wait, k); sunk = 1 - smooth(0, haul, k); }
  if (!on) { share = Math.min(k, 1 - wait); ride = 1 - smooth(1 - wait, 1 - step, k); sunk = smooth(1 - haul, 1, k); }
  return { x: mix(a.x, b.x, share), y: level(on ? m.to : m.from) - sunk * under, z: mix(a.z, b.z, share), ride };
}

/** The scene point of the player's feet (hex sizes): its hex's centre, or along its glide and hop while `frame.playerMotion` is set. */
function playerWorld(frame) {
  const { view, player } = frame;
  function foot(h) {
    const p = hexWorld(h);
    p.y = view.heightAt(h) / BASE_HEX_SIZE;
    if (frame.harbour) {
      const feature = frame.tileAt(h)?.feature;
      if (feature === 'quay') p.y += 0.06;
      if (feature === 'pier') p.y += 0.275;
      if (feature === 'lighthouse' || feature === 'cottages') p.z += 0.48;
    }
    return p;
  }
  const m = frame.playerMotion;
  const raft = raftUnder(frame);
  const ride = raft?.ride ?? 0;
  if (!m) { const p = foot(player); return ride ? { ...p, y: raft.y + RAFT_DECK } : p; }
  const a = foot(m.from);
  const b = foot(m.to);
  const k = m.k ?? easeInOut(m.t);
  // (Stepping on or off the Raft: level along the bank, then down to its deck or up from it.)
  const bank = raft && ride < 1 ? (afloat(frame, m.to) ? a.y : b.y) : 0;
  return {
    x: a.x + (b.x - a.x) * k,
    y: (raft ? mix(bank, raft.y + RAFT_DECK, ride) : a.y + (b.y - a.y) * k) + playerHop(m) * (1 - ride),
    z: a.z + (b.z - a.z) * k,
  };
}

/** How high a plain step lifts the wanderer at this moment of its glide. */
const playerHop = (m) => (m ? Math.sin(Math.PI * Math.min(1, Math.max(0, m.t))) * (m.hop ?? HOP) : 0);

/** The wanderer's walk for its model (figureModels.js `STANCES.player`), from its carriage's stride (render/gait.js: the phase in radians). */
export function playerWalk(stride) {
  return stride && stride.amount > 0 ? { phase: stride.phase / (2 * Math.PI), amount: stride.amount, run: stride.run ?? 0 } : null;
}

/** How tall and how wide (half) the wanderer's model shows on the map (hex sizes), a little generous: PLAYER_SHAPE. */
const PLAYER_SHAPE = Object.freeze({ top: 1.3, half: 0.3 });

/**
 * Where the wanderer's model shows on screen, as an upright ellipse `{ x, y, rx, ry }` round it: the
 * marks drawn over the map (tiltRenderer.js) keep out of it, so no line shows through the figure.
 */
export function playerShape(frame) {
  const { view } = frame;
  const w = playerWorld(frame);
  const at = (lift) => project(view, w.x * BASE_HEX_SIZE, w.z * BASE_HEX_SIZE, (w.y + lift) * BASE_HEX_SIZE);
  const foot = at(0);
  const top = at(PLAYER_SHAPE.top);
  return { x: (foot.x + top.x) / 2, y: (foot.y + top.y) / 2, rx: PLAYER_SHAPE.half * view.size, ry: Math.abs(foot.y - top.y) / 2 };
}

/**
 * @typedef {{ key: string, x: number, y: number, z: number, turn: number,
 *   veil: number, lit: number, bright: number, ghost: boolean, lamp?: boolean, scale?: number,
 *   trail?: { back: number, side: number }, rest?: number, stance?: number, fall?: number,
 *   walk?: { phase: number, amount: number, run?: number } }} Figure
 *   `walk` (a model with a walk of its own, figureModels.js `STANCES`: the Hound, render/enemyWalk.js; the
 *   wanderer, render/gait.js): where it is in its walk (0…1, once round), how much it walks, and (the
 *   wanderer) how much of that is a run;
 *   `stance` (a model with poses, figureModels.js `STANCES`): the place on its track it should stand at;
 *   `fall` (the wanderer, defeated: render/fall.js): how far through its fall it is (0…1). A model with a fall of its
 *   own goes down in its poses; one without is tipped and squashed by the figure's `lean` and `sy` (glFigures.js);
 *   `trail`, `rest` (the wanderer only; render/gait.js): how far its cloak's hem hangs behind, and how
 *   still it stands (1: it sways and looks about, glFigures.js; 0: walking or fallen);
 *   `bright` multiplies the model's colours (dim sites below 1, a struck figure above);
 *   `scale` multiplies the model's own size (figureModels.js MODEL_SCALE; the battle's are larger);
 *   `bob`: it rides on something that lifts and settles this far (hex sizes: the Raft);
 *   `ghost`: an outline shows where it is hidden behind trees or hills; `lamp`: the
 *   player's lantern light follows it.
 */

/**
 * The figures on the main map, from the frame drawTiltOverlays takes
 * (main.js): the sanctuary, sites and graves on known ground, the
 * enemies in sight (one that walks between two hexes while it has a `motion`,
 * render/enemyWalk.js) and the player (gliding while `frame.playerMotion` is
 * set, facing the way it last stepped, `frame.playerCameFrom`). Also the
 * clearings round the sites' models, where glTerrain.js plants nothing.
 * A site or gathering spot in reach (`frame.usable`, `frame.gatherable`) is lit: IN_REACH.
 * A site sighted from afar (`frame.sighted`) stands in the fog: SIGHTED.
 * @returns {{ figures: Figure[], clearings: Array<{ at: {q:number,r:number}, x: number, z: number, radius: number }> }}
 */
/**
 * 3D props and local lights inside a cave or a ruin (`frame.interiorScene`:
 * `{ layout, chambers, nooks }`): the doorway at the mouth, court braziers,
 * each chamber's visual tell, alcove/cell nooks, and a cave's dressing
 * (interiorCaves.js; `eye`: where the eye stands over the map, caveRock.js eyeOf, so what is near it stands low).
 * Only hexes already seen (`stateAt(h) !== FOG.UNKNOWN`) are populated.
 */
export function interiorFigures(scene, { groundY, stateAt, angle = 0, eye = SOUTH }) {
  const out = [];
  if (!scene?.layout) return out;
  const { layout, chambers = [], nooks = [] } = scene;
  const isRuin = layout.kind === 'ruin';
  const veilOf = (h) => (stateAt(h) === FOG.REMEMBERED ? REMEMBERED_VEIL : 0);
  const seen = (h) => stateAt(h) !== FOG.UNKNOWN;

  // A ruin: its walls, doorways and pillars, the way out, and what its rooms hold (interiorRuins.js), built of the set that stands outside.
  if (isRuin) out.push(...ruinFigures(scene, { groundY, stateAt, angle, set: ruinSet(scene.site ?? layout.mouth) }));

  // The way out of a cave: a stone arch at the foot of the mouth hex with a soft pale threshold light.
  if (!isRuin && seen(layout.mouth)) {
    const c = hexWorld(layout.mouth);
    out.push({
      key: 'interiorArch', x: c.x, y: groundY(layout.mouth), z: c.z + 0.66, turn: 0,
      veil: veilOf(layout.mouth), lit: 0.9, bright: 1, ghost: false,
      light: { color: 0xcce2ee, power: 1.1, reach: 1.9, y: 0.5, pulse: 'steady' },
    });
  }

  // Ruin court: a pair of warm flickering braziers flanking the open court.
  if (isRuin && layout.court && seen(layout.court)) {
    const c = hexWorld(layout.court);
    const y = groundY(layout.court);
    const veil = veilOf(layout.court);
    for (const s of [-1, 1]) {
      out.push({
        key: 'ruinBrazier', x: c.x + s * 0.62, y, z: c.z - 0.12, turn: 0,
        veil, lit: 1, bright: 1, ghost: false, scale: 0.92,
        light: { color: 0xffae54, power: 1.7, reach: 2.5, y: 0.55 },
      });
    }
  }

  // Chambers: each chamber displays a 3D tell prop matching its previewed event (and dims once opened).
  for (const ch of chambers) {
    if (!seen(ch.at)) continue;
    const c = hexWorld(ch.at);
    const y = groundY(ch.at);
    const veil = veilOf(ch.at);
    const open = !!ch.opened;
    // How its light lives (glFigures.js): a heart not yet opened beats; fires flicker, crystals and stones breathe.
    const beat = (pulse) => (ch.heart && !open ? 'heart' : pulse);
    const tell = ch.tell ?? (isRuin ? 'brazier' : 'crystal');
    const x = c.x;
    const z = c.z - 0.34;
    if (isRuin && ROOM_KINDS[tell]?.model) {
      out.push(...encounterFigures(ch, c, y, veil, beat));
    } else if (tell === 'bones') {
      out.push({ key: 'bonePile', x, y, z, turn: hashCoords(ch.at.q, ch.at.r, 501) * Math.PI * 2, veil, lit: 0, bright: open ? 0.55 : 1, ghost: false });
    } else if (tell === 'chest') {
      out.push({
        key: open ? 'chestOpen' : 'chest', x, y, z, turn: 0, veil, lit: open ? 0 : 0.75, bright: open ? 0.6 : 1, ghost: false, scale: 0.9,
        ...(open ? {} : { light: { color: 0xf0c870, power: ch.heart ? 1.8 : 1.1, reach: ch.heart ? 2.4 : 1.7, y: 0.3, pulse: beat('breathe') } }),
      });
    } else if (tell === 'camp') {
      out.push({
        key: 'camp', x, y, z, turn: 0, veil, lit: open ? 0.2 : 0.85, bright: open ? 0.65 : 1, ghost: false, scale: 0.85,
        ...(open ? {} : { light: { color: 0xffa652, power: 1.2, reach: 2.0, y: 0.35, pulse: beat('fire') } }),
      });
    } else if (tell === 'altar' && isRuin && ch.heart) {
      // A ruin's heart: a great altar at the far side of its middle hex, across from the court's doorway.
      const c0 = hexWorld(layout.court);
      const far = Math.hypot(c.x - c0.x, c.z - c0.z) || 1;
      const ux = (c.x - c0.x) / far;
      const uz = (c.z - c0.z) / far;
      out.push({
        key: 'heartAltar', x: c.x + ux * 0.56, y, z: c.z + uz * 0.56, turn: Math.atan2(-ux, -uz), veil, lit: open ? 0.12 : 1, bright: open ? 0.7 : 1, ghost: false,
        ...(open ? {} : { light: { color: 0xf2d07c, power: 2.1, reach: 2.8, y: 0.6, pulse: beat('breathe') } }),
      });
    } else if (tell === 'altar') {
      out.push({
        key: 'interiorAltar', x, y, z, turn: 0, veil, lit: open ? 0.15 : 1, bright: open ? 0.65 : 1, ghost: false, scale: ch.heart ? 1.12 : 0.92,
        ...(open ? {} : { light: { color: ch.heart ? 0xf2d07c : 0xaadcd4, power: ch.heart ? 2.1 : 1.4, reach: ch.heart ? 2.8 : 2.1, y: 0.5, pulse: beat('breathe') } }),
      });
    } else if (tell === 'brazier') {
      out.push({
        key: 'ruinBrazier', x, y, z, turn: 0, veil, lit: open ? 0.15 : 1, bright: open ? 0.65 : 1, ghost: false, scale: ch.heart ? 1.08 : 0.92,
        ...(open ? {} : { light: { color: 0xffae54, power: 1.6, reach: 2.3, y: 0.55, pulse: beat('fire') } }),
      });
    } else {
      out.push({
        key: 'caveCrystal', x, y, z, turn: hashCoords(ch.at.q, ch.at.r, 502) * Math.PI * 2, veil, lit: open ? 0.2 : 1, bright: open ? 0.65 : 1, ghost: false, scale: ch.heart ? 1.15 : 0.92,
        ...(open ? {} : { light: { color: 0x76e4dc, power: ch.heart ? 2.2 : 1.5, reach: ch.heart ? 2.8 : 2.2, y: 0.42, pulse: beat('breathe') } }),
      });
    }
  }

  // Gates, the winch, a beast asleep, and what they keep (a nook of theirs draws nothing of its own below).
  out.push(...mechanismFigures(scene, { groundY, seen, veilOf }));

  // Alcoves and ruin side cells (nooks): caches, Company notes, Picks-gated seams and kindleable lights.
  for (const n of nooks) {
    if (!seen(n.at)) continue;
    const c = hexWorld(n.at);
    const y = groundY(n.at);
    const veil = veilOf(n.at);
    const x = c.x;
    const z = c.z - 0.22;
    if (n.kind === 'light') {
      const key = isRuin ? 'ruinBrazier' : 'caveCrystal';
      out.push({
        key, x, y, z, turn: hashCoords(n.at.q, n.at.r, 503) * Math.PI * 2, veil,
        lit: n.claimed ? 1 : 0.12, bright: n.claimed ? 1 : 0.65, ghost: false, scale: 0.9,
        ...(n.claimed ? { light: { color: isRuin ? 0xffae54 : 0x76e4dc, power: 2.1, reach: 3.0, y: 0.5, pulse: isRuin ? 'fire' : 'breathe' } } : {}),
      });
    } else if (n.kind === 'note') {
      out.push({ key: 'companyNote', x, y, z, turn: hashCoords(n.at.q, n.at.r, 504) * Math.PI * 2, veil, lit: n.claimed ? 0.1 : 0.75, bright: n.claimed ? 0.65 : 1, ghost: false });
    } else if (n.kind === 'seam' && !n.claimed) {
      out.push({
        key: 'crackedSeam', x, y, z, turn: hashCoords(n.at.q, n.at.r, 505) * Math.PI * 2, veil, lit: 0.9, bright: 1, ghost: false,
        light: { color: 0xeeb858, power: 0.95, reach: 1.5, y: 0.3 },
      });
    } else if (n.kind === 'cache' && !n.claimed) {
      out.push({ key: 'salvageStash', x, y, z, turn: hashCoords(n.at.q, n.at.r, 506) * Math.PI * 2, veil, lit: 0.9, bright: 1, ghost: false });
    }
  }

  // A cave's own rock, crystal and bone, along the foot of its walls.
  if (!isRuin) out.push(...caveFigures(scene, { groundY, stateAt, veilOf, eye }));
  return out;
}

/** The hexes within `n` of `h`, but not `h`. */
function around(h, n) {
  const out = [];
  for (let dq = -n; dq <= n; dq++) for (let dr = Math.max(-n, -dq - n); dr <= Math.min(n, -dq + n); dr++) if (dq || dr) out.push({ q: h.q + dq, r: h.r + dr });
  return out;
}

/** A landmark's own light, as a figure carries one (landmarkSites.js). */
const landmarkLight = (m) => ({ light: LANDMARKS[m.key].light });

export function mapFigures(frame, candidates = frame.cells) {
  const { view, cells } = frame;
  const at = modelsAt(view.size);
  const stateAt = frame.fog ? frame.fog.stateAt : () => FOG.VISIBLE;
  const groundY = (h) => view.heightAt(h) / BASE_HEX_SIZE;
  const figures = [];
  const clearings = [];
  const key = (h) => h.q * 65536 + h.r;
  const keys = (list) => new Set((list ?? []).map(key));
  const gatherable = keys(frame.gatherable);
  const usable = keys(frame.usable);
  const graves = at.sites && frame.leads?.remains?.length ? keys(frame.leads.remains) : null;
  /** `figure`, lit if it is in reach. */
  const reach = (figure, on) => (on ? { ...figure, bright: figure.bright * IN_REACH.bright, tint: IN_REACH.tint } : figure);

  for (const h of candidates) {
    const st = stateAt(h);
    if (st === FOG.UNKNOWN) continue;
    const veil = st === FOG.REMEMBERED ? REMEMBERED_VEIL : 0;
    if (graves?.has(key(h))) {
      const w = remainsWorld(view, h);
      figures.push({ key: 'remains', ...w, turn: 0, veil, lit: 1, bright: 1.08, ghost: true });
      clearings.push({ at: h, x: w.x, z: w.z, radius: 0.36 });
    }
    const coast=frame.harbour && at.sanctuary && frame.tileAt(h);
    const outpost=coast && frame.outpost?.(h,veil,coast);
    if (outpost) {
      figures.push(...outpost);
      clearings.push({at:h,...hexWorld(h),radius:.96});
      continue;
    }
    const feature = coast && coastFeature(coast,frame.boat);
    if (feature) {
      const c = hexWorld(h);
      const scatter = feature === 'palms' || feature === 'coral' || feature === 'kelp';
      if (feature === 'lighthouse') c.z -= 0.32;
      const turn = scatter ? hashCoords(h.q, h.r, 501) * Math.PI * 2 : feature === 'skiff' ? -0.38 : 0;
      figures.push({ key: `coast:${feature}`, x: c.x, y: groundY(h), z: c.z, turn, veil, lit: 1, bright: 1, ghost: false });
      clearings.push({ at: h, x: c.x, z: c.z, radius: 0.85 });
      continue;
    }
    if (at.sanctuary && frame.sanctuary && h.q === frame.sanctuary.q && h.r === frame.sanctuary.r) {
      const c = hexWorld(h);
      figures.push({ key: 'sanctuary', x: c.x, y: groundY(h), z: c.z, turn: 0, veil, lit: 1, bright: 1, ghost: false });
      clearings.push({ at: h, x: c.x, z: c.z, radius: 1 });
      for (const [dq, dr] of NEIGHBOURS) clearings.push({ at: { q: h.q + dq, r: h.r + dr }, x: c.x, z: c.z, radius: 1 });
      for (const r of sanctuaryPieces(frame.sanctuary)) {
        const rs = stateAt(r.at);
        if (rs === FOG.UNKNOWN) continue;
        figures.push({ key: r.key, x: r.x, y: groundY(r.at), z: r.z, turn: r.turn, veil: rs === FOG.REMEMBERED ? REMEMBERED_VEIL : 0, lit: 1, bright: 1, ghost: false });
        clearings.push({ at: r.at, x: r.x, z: r.z, radius: SANCTUARY_RING.clearing });
        const out = { q: 2 * r.at.q - h.q, r: 2 * r.at.r - h.r };
        clearings.push({ at: out, x: r.x, z: r.z, radius: SANCTUARY_RING.clearing });
      }
      continue;
    }
    // A gathering spot (stone, herbs, berries) stands in the front right of its hex, turned its own way.
    const n = at.nodes && frame.nodeAt ? frame.nodeAt(h) : null;
    const nm = n ? nodeModel(n) : null;
    if (nm) {
      const w = nodeWorld(view, h);
      figures.push(reach({ key: nm.key, x: w.x, y: w.y, z: w.z, turn: hashCoords(h.q, h.r, 307) * Math.PI * 2, veil, lit: 1, bright: nm.dim ? 0.6 : 1, ghost: false }, gatherable.has(key(h))));
      clearings.push({ at: h, x: w.x, z: w.z, radius: NODE_CLEARING });
    }
    const p = at.sites && frame.poiAt ? frame.poiAt(h) : null;
    if (!p) continue;
    const m = siteModel(p);
    const w = sitePlacement(view, h, m);
    const { turn, gate, scale: size } = w;
    // What its country lays on it (siteDressing.js). A landmark has its own light instead (landmarkSites.js); a waystone, both.
    const worn = { ...(m.landmark ? landmarkLight(m) : null), ...(!m.landmark || m.dressed ? dressAt(frame.tileAt?.(h)?.country, h, p.poi.type) : null) };
    if (gate) {
      for (const side of [-1, 1]) {
        const x = size * side * 1.065, z = size * 0.79;
        figures.push({
          key: 'ruinBrazier', x: w.x + Math.cos(turn) * x + Math.sin(turn) * z, y: w.y + 0.05,
          z: w.z + Math.cos(turn) * z - Math.sin(turn) * x, turn, veil, lit: m.lit, bright: 1, ghost: false,
          scale: 0.81 * size, light: { color: 0xffac57, power: m.lit * 1.16, y: 0.55, reach: 1.38 },
        });
      }
    }
    figures.push(reach({ key: m.key, x: w.x, y: w.y, z: w.z, turn, veil, lit: m.lit, bright: m.dim ? 0.62 : m.glow ?? 1, ghost: false, ...worn, ...(gate ? { scale: size } : {}) }, usable.has(key(h))));
    clearings.push({ at: h, x: w.x, z: w.z, radius: m.centred ? 1 : m.great ? SITE_CLEARING * 1.4 : SITE_CLEARING });
    if (m.landmark) {
      // It is to be seen: nothing tall grows about it, for a way out on every side.
      for (const at of around(h, 2)) clearings.push({ at, x: w.x, z: w.z, radius: LANDMARK_CLEARING[m.landmark] });
    }
    if (m.ring) {
      // Its walls, over the hexes of its ring: each as veiled as the hex it stands in, and none on ground not yet seen.
      for (const r of ruinPieces(p.poi)) {
        const rs = stateAt(r.at);
        if (rs === FOG.UNKNOWN) continue;
        figures.push({ key: r.key, x: r.x, y: groundY(r.at), z: r.z, turn: r.turn, veil: rs === FOG.REMEMBERED ? REMEMBERED_VEIL : 0, lit: 0, bright: m.dim ? 0.62 : 1, ghost: false, ...worn });
        clearings.push({ at: r.at, x: r.x, z: r.z, radius: RUIN_RING.clearing });
        // (It stands near the hex's far edge: the hex beyond keeps its trees off it too.)
        const out = { q: 2 * r.at.q - p.poi.q, r: 2 * r.at.r - p.poi.r };
        clearings.push({ at: out, x: r.x, z: r.z, radius: RUIN_RING.clearing });
      }
    }
    if (m.centred && !m.landmark) {
      // Nothing of the hexes round it leans in over it either (a range's peaks stand on the edges between its hexes).
      for (const [dq, dr] of NEIGHBOURS) clearings.push({ at: { q: h.q + dq, r: h.r + dr }, x: w.x, z: w.z, radius: gate ? 2.05 : 1 });
    }
  }

  if (at.sites && frame.wonders?.grounds.length) {
    const angle = view.angle ?? 0;
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    for (const w of frame.wonders.grounds) {
      // There are only a few wonders. Avoid creating a string and a Set entry for every tile.
      if (!w.known || !cells.some((h) => hexEquals(h, w.at))) continue;
      const origin = hexWorld(w.at);
      const n = w.panes ? 2 : 1;
      for (const h of [w.at, ...around(w.at, n)]) {
        clearings.push({ at: h, ...origin, radius: n === 1 ? 2.46 : 4.05 });
      }
      function stand(part, other = false) {
        const { at: base, offset, lift, ...fig } = wonderFigure(part, frame.wonders.player);
        const p = hexWorld(base);
        const leap = part.hind && frame.hind;
        const from = leap ? (other ? leap.mateFrom : leap.from) : base;
        const start = hexWorld(from);
        const k = leap ? leap.k : 1;
        const side = (leap?.offset ? 1 - k : 0) + (offset ? k : 0);
        // Leave the centre clear even on a turned map. The bells always
        // stand on the same sides as the keys that raise them.
        const dx = part.right != null ? (other ? 1.1 : -1.1) : -side * 0.58;
        const dz = part.right != null ? -0.35 : -side * 0.54;
        const x = start.x + (p.x - start.x) * k + dx * cs + dz * sn;
        const z = start.z + (p.z - start.z) * k + dz * cs - dx * sn;
        const y = groundY(base) + lift + (leap ? leap.lift + (1 - k) * (groundY(from) - groundY(base)) : 0);
        const veil = stateAt(base) === FOG.REMEMBERED ? REMEMBERED_VEIL : 0;
        let turn = angle + (part.hind || fig.key === 'whiteHind' ? -0.27 : 0);
        if (part.hind) {
          const aim = leap ? p : hexWorld(part.next);
          if ((aim.x - start.x) * cs - (aim.z - start.z) * sn < 0) turn = angle + Math.PI + 0.27;
        }
        figures.push({ ...fig, x, z, y, turn, veil });
      }
      stand(w);
      if (w.mate && (frame.hind || !hexEquals(w.hind, w.mate))) {
        stand({ ...w, model: 'silverHind', mark: { light: '#8bd1ff' }, hind: w.mate, next: w.mateNext }, true);
      }
      if (w.right != null) stand({ ...w, raised: w.right }, true);
    }
  }
  if (frame.interiorScene) figures.push(...interiorFigures(frame.interiorScene, { groundY, stateAt, angle: view.angle ?? 0, eye: eyeOf(view) }));

  const player = frame.player;
  // Sites sighted from afar, on ground not yet seen: shapes rising out of the fog.
  for (const p of at.sites ? frame.sighted ?? [] : []) {
    if (stateAt(p.at) !== FOG.UNKNOWN) continue;
    const m = siteModel(p);
    const w = sitePlacement(view, p.at, m);
    const far = m.landmark ? SIGHTED_LANDMARK : SIGHTED;
    figures.push({
      key: m.key, x: w.x, y: w.y - far.sink, z: w.z, turn: w.turn,
      veil: far.veil, lit: m.lit, bright: far.bright, scale: far.scale * w.scale, ghost: false,
    });
  }

  if (at.enemies) {
    for (const e of frame.enemies ?? []) {
      const c = hexWorld(e.position);
      // A creature that has noticed you faces you; one that hasn't faces a way of its own.
      let turn = hashCoords(e.position.q, e.position.r, 211) * Math.PI * 2;
      // One that walks (`e.motion`, render/enemyWalk.js) is between two hexes, facing the way it goes.
      const m = e.motion;
      if (player && e.intent && e.intent !== 'idle') {
        // (One still on its way there looks at you from where it is drawn.)
        const p = hexWorld(player);
        const o = m ? hexWorld(m.k < 0.5 ? m.from : m.to) : c;
        if (p.x !== o.x || p.z !== o.z) turn = facingTurn(p.x - o.x, p.z - o.z);
      }
      if (m) {
        const a = hexWorld(m.from);
        const b = hexWorld(m.to);
        // (`face`, render/chase.js: how far it has turned from its way towards you, as it sets off after you and as it stops.)
        if (a.x !== b.x || a.z !== b.z) turn = turnBetween(facingTurn(b.x - a.x, b.z - a.z), turn, m.face ?? 0);
        figures.push({ key: e.type, x: a.x + (b.x - a.x) * m.k, y: groundY(m.from) + (groundY(m.to) - groundY(m.from)) * Math.min(1, m.k), z: a.z + (b.z - a.z) * m.k, turn, veil: 0, lit: 1, bright: 1, ghost: true, walk: { phase: m.phase, amount: m.amount }, ...(m.lean ? { lean: m.lean } : {}), ...(m.sy ? { sy: m.sy } : {}) });
        continue;
      }
      figures.push({ key: e.type, x: c.x, y: groundY(e.position), z: c.z, turn, veil: 0, lit: 1, bright: 1, ghost: true });
    }
  }

  if (frame.boat) {
    const {key,x,z,turn,scale,damaged,aboard}=frame.boat;
    // The bow lantern lights the water ahead of the helm after dark.
    const lamp=key.startsWith('coast:boat') && {light:{x:1.41*scale*Math.cos(turn),y:.6*scale,z:-1.41*scale*Math.sin(turn),color:0xffa848,reach:1.7,power:2,byDay:.15}};
    figures.push({key,x,y:0,z,turn,scale,boat:true,damaged,veil:0,lit:1,bright:1.14,ghost:aboard,...lamp});
  }
  if (at.player && player) {
    const m = frame.playerMotion;
    const { x, y, z } = playerWorld(frame);
    const from = m ? m.from : frame.playerCameFrom;
    const to = m ? m.to : player;
    let turn = -Math.PI / 2; // towards the near edge of an unturned map
    if (from && (from.q !== to.q || from.r !== to.r)) {
      const a = hexWorld(from);
      const b = hexWorld(to);
      turn = facingTurn(b.x - a.x, b.z - a.z);
    }
    // On water it stands on the Raft: no step, lift or lean while it is carried, and the two lift and settle together.
    const raft = raftUnder(frame);
    const ride = raft?.ride ?? 0;
    const foot = 1 - ride;
    const aboard = ride === 1 ? { bob: RAFT_BOB } : null;
    const carry = (facing) => { if (raft) figures.push({ key: 'raft', x: raft.x, y: raft.y, z: raft.z, turn: facing, veil: 0, lit: 0, bright: 1, ghost: false }); };
    // A fall (render/fall.js): going down the way it faced, dimming, the lantern going out. (`lean`, `sy`: the topple of a stand-in with no fall of its own.)
    const f = frame.playerFall;
    // (No outline through the trees: lying down, it would show as a pale lump over the figure.)
    if (f) { carry(turn); figures.push({ key: 'player', x, y, z, turn, veil: 0, lit: f.lamp ? 1 : 0, bright: f.bright, ghost: false, lamp: f.lamp, lean: f.lean, sy: f.sy, rest: 0, fall: f.t, ...aboard }); } else {
      // A carriage (render/gait.js, `?move=`): replaces the plain hop with its own lift, and adds a lean, a squash, an eased turn and the lantern's swing.
      const g = frame.playerPose?.(m, turn) ?? null;
      if (g) {
        carry(g.turn);
        const walk = playerWalk(g.stride);
        figures.push({ key: 'player', x, y: y + (g.lift - playerHop(m)) * foot, z, turn: g.turn, veil: 0, lit: 1, bright: 1, ghost: true, lamp: true, lean: g.lean * foot, sx: mix(g.sx, 1, ride), sy: mix(g.sy, 1, ride), swing: g.swing, trail: g.trail, rest: Math.max(g.rest, ride), walk: walk && foot > 0 ? { ...walk, amount: walk.amount * foot } : null, ...aboard });
      } else { carry(turn); figures.push({ key: 'player', x, y, z, turn, veil: 0, lit: 1, bright: 1, ghost: true, lamp: true, rest: m ? ride : 1, ...aboard }); }
    }
  }
  return { figures, clearings };
}

/** Player and enemies face each other across the battle line. */
const BATTLE_FACING = Object.freeze({ player: 0, enemy: Math.PI });
/** How much of its idle life the wanderer keeps in a fight (`Figure.rest`). */
export const BATTLE_REST = 0.35;
/** The battle is a stage: its figures stand larger than on the map. */
export const BATTLE_SCALE = 1.5;

/**
 * How an enemy carries itself for what it means to do (ui/battleText.js
 * gives each enemy its `pose`), so an intent is seen in the body before it
 * is read. Each pose is where it stands and how, at rest (`fwd`: towards
 * you, in hex sizes; `side`: out of the line, towards the viewer; `lean`: tipped towards you; `sx`/`sy`: stretched along
 * and up; `turn`: turned aside; `tint`), and how it moves while motion is
 * allowed (see `poseAt`).
 *  - attack: a step towards you and out of the line, feinting;
 *  - heavy: further out and towards you, larger, reddened, and still;
 *    (neither tips towards you: a whole sculpt tipped over its feet looked silly);
 *  - windUp: drawn back and low, trembling: the spring before the blow;
 *  - channel: swelling and brightening as it draws in light;
 *  - circle: pacing a loop, side on, its flank to you;
 *  - open: rocked back on its heels, turned half away;
 *  - counter: square, side on and dead still, cold;
 *  - guard: back a little and low, cold;
 *  - roar: reared up, swelling;
 *  - asleep: sunk low and dim, and still.
 */
export const BATTLE_POSES = Object.freeze({
  idle: {},
  attack: { fwd: 0.16, side: 0.1, tint: [1.1, 0.97, 0.95] },
  heavy: { fwd: 0.24, side: 0.24, sx: 1.1, sy: 1.1, tint: [1.3, 0.86, 0.82] },
  windUp: { fwd: -0.28, lean: -0.1, sx: 1.1, sy: 0.86 },
  channel: { tint: [1.1, 1.05, 0.9] },
  circle: { fwd: -0.05, lean: -0.06, turn: 0.9 },
  open: { fwd: -0.12, lean: -0.24, turn: 0.6 },
  counter: { fwd: -0.06, sy: 0.96, turn: 0.5, tint: [0.84, 0.96, 1.2] },
  guard: { fwd: -0.16, sy: 0.93, tint: [0.88, 0.97, 1.14] },
  roar: { lean: -0.12, sy: 1.12, tint: [1.15, 1.0, 0.85] },
  asleep: { fwd: -0.1, lean: -0.16, sx: 1.06, sy: 0.74, tint: [0.72, 0.76, 0.9] },
});

/**
 * Models with stances of their own (figureModels.js `STANCES`: the model itself changes pose), and the
 * stance each battle pose asks of them (a place on the model's track; any other pose: 0, standing).
 * The Stair-warden: −1, stepped forward behind its shield, when it guards; 1, drawn back with the
 * hammer lifted, when it means to strike (the blow itself: `ENEMY_BLOWS`; what else it holds: wardenStage.js). The Thorn-keeper: −1, a step forward with its shield before
 * it, when it guards (its "knit"); 1, its spear raised and levelled at the wanderer, when it means to
 * strike. The Iron-keeper: −1, down behind its planted shield, when it parries or guards; 1, its hammer
 * lifted over the shoulder, when it means to strike (the blow itself: `ENEMY_BLOWS`). The Hound: −1, a short
 * step back with its forearms crossed before its face, when its hackles are up (its counter) or it guards; 1, its
 * left arm drawn out wide and back, when it means to strike (the swipe itself: `ENEMY_BLOWS`). The wolf, the boar and the bear
 * (they have no weapon: bake_beast.py): −1, fallen back (the wolf onto its haunches, the boar a step with its tusks down, the bear
 * sunk on all fours with its head turned aside), when they guard; 1, the wolf gathered to spring, the boar pawing the ground with
 * its head low (its wind-up before a charge, too), the bear reared up with a paw raised, when they mean to strike. The skeleton: −1, a
 * step forward and low behind its round shield, when it guards; 1, its sword lifted over the right shoulder, when it means to strike
 * (the cut itself: `ENEMY_BLOWS`). The adder: −1, its neck drawn back and down over its coils, when it guards; 1, reared up and back,
 * when it means to bite. The Stone-keeper: −1, its slab held out in front at arm's length, when it guards; 1, the slab lifted high, its point down, above
 * its head, when it means to strike. The husk: −1, sunk down behind its planted shield with its hands on its top, when it guards; 1, its
 * arms opened out wide, when it means to strike (the chest thrust forward: `ENEMY_BLOWS`). In such a stance the model does the stepping and the
 * leaning, so the figure is not also moved, tipped or squashed for the pose (`battleFigures`): it
 * keeps the pose's tint and its swelling.
 */
export const BATTLE_STANCES = Object.freeze({
  stairWarden: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  thornKeeper: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  ironKeeper: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  hound: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  // (A wolf that circles is still moved round its loop as a figure: it has no stance for that.)
  wolf: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  boar: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  bear: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  skeleton: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  adder: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  stoneKeeper: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  husk: Object.freeze({ guard: -1, counter: -1, attack: 1, heavy: 1, windUp: 1 }),
  ...COUNTRY_BATTLE_STANCES, // (the countries' beasts and lords: countryModels.js)
});
/**
 * Enemies whose model has a blow of its own (a track that goes round: figureModels.js `STANCES`, `wrap`):
 * as one lunges it is asked for `stance`, the strike, and the model goes on through it and back to
 * standing of itself (glFigures.js `tick`), as the wanderer's does. `lunge`: how much of the lunge's
 * surge forward the figure keeps, now that the model itself steps into the blow.
 */
export const ENEMY_BLOWS = Object.freeze({
  stairWarden: Object.freeze({ stance: 2, lunge: 0.5 }),
  ironKeeper: Object.freeze({ stance: 2, lunge: 0.4 }),
  hound: Object.freeze({ stance: 2, lunge: 0.5 }),
  wolf: Object.freeze({ stance: 2, lunge: 0.6 }),
  boar: Object.freeze({ stance: 2, lunge: 0.6 }),
  bear: Object.freeze({ stance: 2, lunge: 0.4 }),
  skeleton: Object.freeze({ stance: 2, lunge: 0.5 }),
  adder: Object.freeze({ stance: 2, lunge: 0.6 }),
  stoneKeeper: Object.freeze({ stance: 2, lunge: 0.3 }), // (it stands on a pillar: the slab does the reaching)
  husk: Object.freeze({ stance: 2, lunge: 0.4 }),
  ...COUNTRY_BLOWS,
});
/**
 * The wanderer's stances in a fight (places on its model's track, figureModels.js `STANCES.player`):
 * `guard` while it holds block (low, the staff across the body); `blow` as it lunges (the staff lifted and
 * brought down: the model goes on through the blow and back to standing of itself, glFigures.js `tick`).
 * `lunge`, `lean`: how much of the lunge's surge forward and of its tip the figure keeps, now that the
 * model itself steps into the blow.
 */
export const PLAYER_STANCE = Object.freeze({ guard: -1, blow: 1, lunge: 0.6, lean: 0.25 });

/**
 * A pose at time `t` (seconds), `motion` allowed or not: the offsets a
 * battle figure takes, `{ fwd, side, up, lean, sx, sy, turn, tint, lit }`.
 * `progress` (0…1) is how far a channel has come. `phase` sets figures
 * out of step with each other.
 */
export function poseAt(name, t = 0, motion = false, { progress = 0, phase = 0 } = {}) {
  const p = BATTLE_POSES[name] ?? BATTLE_POSES.idle;
  const o = { fwd: p.fwd ?? 0, side: p.side ?? 0, up: 0, lean: p.lean ?? 0, sx: p.sx ?? 1, sy: p.sy ?? 1, turn: p.turn ?? 0, tint: p.tint ?? null, lit: 1 };
  const w = (rate) => Math.sin(t * rate + phase);
  if (name === 'channel') {
    const k = 1 + 0.22 * progress;
    o.sx *= k; o.sy *= k; o.lit = 1 + 1.4 * progress;
    o.tint = [1 + 0.5 * progress, 1 + 0.4 * progress, 0.9 + 0.2 * progress];
  }
  if (!motion) return o;
  switch (name) {
    case 'attack': o.fwd += 0.05 * Math.max(0, w(3)); break;
    case 'windUp': o.side += 0.022 * w(26); o.sy *= 1 + 0.03 * w(4); o.fwd -= 0.03 * (1 + w(4)); break;
    case 'channel': { const k = 1 + 0.05 * (0.5 + progress) * w(5 + 6 * progress); o.sx *= k; o.sy *= k; o.up += 0.04 * progress * (1 + w(3)); break; }
    case 'circle': {
      // A loop in front of its place; it faces along the loop, so its flank comes round to you.
      const a = t * 1.5 + phase;
      o.fwd = 0.05 + 0.2 * Math.cos(a);
      o.side = 0.22 * Math.sin(a);
      o.turn = a + Math.PI / 2;
      break;
    }
    case 'open': o.lean += 0.07 * w(2.2); o.side += 0.04 * w(1.1); break;
    case 'roar': o.sy *= 1 + 0.06 * Math.max(0, w(7)); o.lean += 0.03 * w(7); break;
    default: break; // a counter and a guard are still: that is the point of them; a heavy blow holds its place too
  }
  return o;
}

/**
 * The figures in the battle scene (battleArt.js): the player at `player` and
 * each enemy at its place, facing each other, each enemy carrying itself
 * for what it means to do (`pose`, see BATTLE_POSES). `struck`: who was
 * just hit ('player' or an enemy id) → how far the flash has run (0…1): the
 * figure is lit and knocked back a little.
 * @param {(h: {q:number,r:number}) => number} groundY the ground's height, hex sizes
 * @param {{q:number,r:number}} player
 * An enemy whose model has stances (`BATTLE_STANCES`) is given its `stance`, and its blow as it lunges if
 * the model has one (`ENEMY_BLOWS`); the wanderer its own (`PLAYER_STANCE`): the blow as it lunges, its
 * guard while `live.guard` (it holds block).
 * @param {Array<{ id: number, type: string, at: {q:number,r:number}, pose?: string, progress?: number }>} enemies
 * @param {Map<number | 'player', number>} [struck]
 * @param {{ t?: number, motion?: boolean, guard?: boolean }} [live] the time (seconds), whether anything may move, whether the wanderer holds block
 */
export function battleFigures(groundY, player, enemies, struck = new Map(), { t = 0, motion = false, lunges = new Map(), falls = new Map(), guard = false } = {}) {
  const playerW = hexWorld(player);
  const aimEnemy = enemies.length ? hexWorld(enemies[0].at) : null;
  const playerTurn = aimEnemy ? facingTurn(aimEnemy.x - playerW.x, aimEnemy.z - playerW.z) : BATTLE_FACING.player;

  const one = (key, who, h, toward, turn, lamp, pose = null, poseName = 'idle') => {
    const c = hexWorld(h);
    const p = struck.get(who);
    const kick = p === undefined ? 0 : Math.sin(Math.PI * Math.min(1, p)) * 0.14;
    const lp = lunges.get(who);
    const fp = falls.get(who);
    const blow = key !== 'player' && lp !== undefined && fp === undefined ? ENEMY_BLOWS[key] ?? null : null;
    const surge = lp === undefined ? 0 : Math.sin(Math.PI * Math.min(1, lp)) * 0.34 * (key === 'player' ? PLAYER_STANCE.lunge : blow ? blow.lunge : 1);
    const sink = fp === undefined ? 0 : fp * fp;
    // Unit vector pointing toward the opposing side; perpendicular moves "side" out of the line.
    const dx = toward ? toward.x - c.x : Math.cos(turn);
    const dz = toward ? toward.z - c.z : -Math.sin(turn);
    const dist = Math.hypot(dx, dz) || 1;
    const ux = dx / dist;
    const uz = dz / dist;
    let o = pose ?? poseAt('idle');
    // A model that takes the stance itself is not also moved or tipped for it; it may still swell.
    const stance = key === 'player'
      ? (fp !== undefined ? 0 : lp !== undefined ? PLAYER_STANCE.blow : guard ? PLAYER_STANCE.guard : 0)
      : blow ? blow.stance : BATTLE_STANCES[key] ? BATTLE_STANCES[key][poseName] ?? 0 : null;
    if (stance && key !== 'player') o = { ...o, fwd: 0, side: 0, up: 0, lean: 0, turn: 0, sx: Math.max(1, o.sx), sy: Math.max(1, o.sy) };
    const fwd = o.fwd + surge - kick;
    return {
      key,
      x: c.x + ux * fwd + uz * o.side,
      y: groundY(h) + o.up - sink * 0.42,
      z: c.z + uz * fwd - ux * o.side,
      turn: turn + o.turn,
      veil: sink * 0.7,
      lit: o.lit * (1 - sink * 0.5),
      bright: (p === undefined ? 1 : 1 + 0.9 * (1 - p)) * (1 - sink * 0.55),
      ghost: false,
      lamp,
      scale: BATTLE_SCALE,
      sx: o.sx,
      sy: o.sy * (1 - sink * 0.55),
      // (Only the wanderer tips into its own blow, a little: an enemy surges forward upright.)
      lean: o.lean + (key === 'player' ? surge * PLAYER_STANCE.lean : 0) - sink * 0.65,
      tint: o.tint,
      // In a fight the wanderer stands readier than on the road: it barely looks aside (glFigures.js), and not at all as it strikes, guards or falls.
      ...(key === 'player' ? { rest: fp === undefined && !stance ? BATTLE_REST : 0 } : null),
      ...(stance === null ? null : { stance }),
    };
  };
  return [
    one('player', 'player', player, aimEnemy, playerTurn, true),
    ...enemies.map((e, i) => {
      const ew = hexWorld(e.at);
      const turn = facingTurn(playerW.x - ew.x, playerW.z - ew.z);
      return one(e.type, e.id, e.at, playerW, turn, false, poseAt(e.pose ?? 'idle', t, motion, { progress: e.progress ?? 0, phase: i * 1.9 }), e.pose ?? 'idle');
    }),
  ];
}

/** Where a site standing directly on the fight's own hex is staged behind the enemy wedge. */
const STAGE_BACKDROP_HEX = Object.freeze({ q: 3, r: -2 });

/**
 * 3D landmark models standing around a battle (ruins, shrines, camps, passes,
 * anomalies, waystones, sanctuary), sampled from the real world around `origin`.
 * A site on the encounter's own clearing is staged just behind the wedge so it
 * frames the clash without clipping the fighters. Pure, so it can be tested
 * without WebGL.
 */
export function battleBackdropFigures(tiles, groundY, { origin = null, poiAt = null, sanctuary = null, bare = () => false, ground = null, tileAt = null, eye = SOUTH } = {}) {
  const figures = [];
  const clearings = [];
  // A fight in a cave: its rock, dripstone and crystal, and nothing of the land (interiorCaves.js).
  if (tileAt?.({ q: 0, r: 0 })?.terrain === 'caveFloor') return { figures: caveBackdrop(tiles, groundY, { tileAt, eye, salt: origin ? origin.q * 31 + origin.r : 0 }), clearings };
  // Inside a ruin (`ground`: the tile the fight is on) it is that ruin's hall that stands round the fight.
  if (ground?.terrain === 'ruinFloor') return { figures: ruinArenaFigures(groundY, { site: ground.site, set: ruinSet(ground.site ?? { q: 0, r: 0 }) }), clearings };
  if (!origin) return { figures, clearings };

  let stagedUsed = false;
  const placedKeys = new Set();

  const addSite = (h, p, staged = false) => {
    const m = siteModel(p);
    const c = hexWorld(h);
    const ox = staged ? 0 : m.centred ? 0 : m.great ? KEEP_OFFSET.x : SITE_OFFSET.x;
    const oz = staged ? 0 : m.centred ? 0 : m.great ? KEEP_OFFSET.z : SITE_OFFSET.z;
    const x = c.x + ox;
    const z = c.z + oz;
    const y = groundY(h);
    const bright = m.dim ? 0.65 : 1;
    const scale = staged ? 1.3 : 1.15;
    figures.push({
      key: m.key,
      x,
      y,
      z,
      turn: 0,
      veil: 0,
      lit: m.lit,
      bright: bright * (m.glow ?? 1),
      ghost: false,
      lamp: m.lit > 0,
      scale,
      ...(m.landmark ? landmarkLight(m) : null),
    });
    clearings.push({ at: h, x, z, radius: SITE_CLEARING * 1.35 });
    if (m.landmark) for (const at of around(h, 2)) if (!bare(at)) clearings.push({ at, x, z, radius: LANDMARK_CLEARING[m.landmark] });

    // If it's a ruin, also place its surrounding wall & column pieces where they don't intrude on the fighting clearing.
    if (m.ring && p.poi?.ring?.length) {
      const shiftedPoi = { ...p.poi, q: h.q, r: h.r, ring: p.poi.ring.map((rh) => ({ q: h.q + (rh.q - p.poi.q), r: h.r + (rh.r - p.poi.r) })) };
      for (const piece of ruinPieces(shiftedPoi, ruinSet(p.at ?? p.poi))) {
        if (bare(piece.at)) continue;
        figures.push({
          key: piece.key,
          x: piece.x,
          y: groundY(piece.at),
          z: piece.z,
          turn: piece.turn,
          veil: 0,
          lit: 0,
          bright,
          ghost: false,
          lamp: false,
          scale: 1.15,
        });
        clearings.push({ at: piece.at, x: piece.x, z: piece.z, radius: RUIN_RING.clearing });
      }
    }
  };

  for (const h of tiles) {
    // Keep landmark checks within a sensible scenic radius of the arena.
    const dist = Math.max(Math.abs(h.q), Math.abs(h.r), Math.abs(h.q + h.r));
    if (dist > 6) continue;
    const w = { q: origin.q + h.q, r: origin.r + h.r };

    if (sanctuary && w.q === sanctuary.q && w.r === sanctuary.r && !bare(h)) {
      const c = hexWorld(h);
      figures.push({ key: 'sanctuary', x: c.x, y: groundY(h), z: c.z, turn: 0, veil: 0, lit: 1, bright: 1, ghost: false, lamp: true, scale: 1.15 });
      clearings.push({ at: h, x: c.x, z: c.z, radius: 0.9 });
      for (const piece of sanctuaryPieces(h)) {
        if (bare(piece.at)) continue;
        figures.push({ key: piece.key, x: piece.x, y: groundY(piece.at), z: piece.z, turn: piece.turn, veil: 0, lit: piece.key === 'sanctuaryBrazier' ? 1 : 0, bright: 1, ghost: false, lamp: piece.key === 'sanctuaryBrazier', scale: 1.15 });
        clearings.push({ at: piece.at, x: piece.x, z: piece.z, radius: SANCTUARY_RING.clearing });
      }
      continue;
    }

    const p = poiAt?.(w) ?? null;
    if (!p) continue;
    const pk = `${w.q},${w.r}`;
    if (placedKeys.has(pk)) continue;
    placedKeys.add(pk);

    if (bare(h)) {
      // Stage the encounter's own landmark right behind the enemy wedge.
      if (!stagedUsed) {
        stagedUsed = true;
        addSite(STAGE_BACKDROP_HEX, p, true);
      }
    } else {
      addSite(h, p, false);
    }
  }

  return { figures, clearings };
}
