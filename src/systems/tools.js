/**
 * Tools in the field (W13; design: docs/EXPLORATION_REWORK.md §10.2): what
 * research has opened, read from `game.progress.research` (`{ project: level }`,
 * systems/research.js). Nothing here is stored: tools, the Ward Charm's
 * level and the extra relic slots are all derived from the research done,
 * so there is one source of truth.
 *
 * **Ground** (`groundOf`): the world as the *player* may walk it. With the
 * Raft deep water is walkable, and with the Climbing Picks mountains are
 * (data/research.js TOOL_TERRAIN gives what they cost). Only the player's
 * movement reads it: route planning, single steps, the Wake of a step, the
 * travel event count, the HUD and the save check of where the player stands.
 * The world's rim wall (world.js isRim) is never opened.
 * A wanderer shut in with a keep (world/keepMoats.js) without its tool, as
 * one from an older save may be, can still cross what shuts them in to get out.
 * Enemies, spawns and placement keep the generated world's
 * walkability (`world.isWalkable`), so tools never change the world.
 *
 * Simulation only (no DOM).
 */
import { TERRAIN } from '../data/terrain.js';
import { TOOL_IDS, TOOL_TERRAIN, PROJECTS, PROJECT_IDS } from '../data/research.js';
import { floodWalkable } from '../world/world.js';
import { hexNeighbors } from '../world/hex.js';

/** The level done of project `id` (0 if none). */
export const researchLevelOf = (game, id) => {
  const r = game?.progress?.research;
  return r && Object.hasOwn(r, id) ? r[id] : 0;
};

/** The tools owned, in TOOL_IDS order. */
export function toolsOf(game) {
  const owned = new Set();
  for (const id of PROJECT_IDS) if (PROJECTS[id].tool && researchLevelOf(game, id) > 0) owned.add(PROJECTS[id].tool);
  return TOOL_IDS.filter((t) => owned.has(t));
}

/** Does the player own tool `id`? */
export const hasTool = (game, id) => toolsOf(game).includes(id);

/** The total level of every project with `effect` (Ward Charm's `ward`, Relic case's `relicSlots`). */
export function researchEffect(game, effect) {
  let n = 0;
  for (const id of PROJECT_IDS) if (PROJECTS[id].effect === effect) n += researchLevelOf(game, id);
  return n;
}

/**
 * The terrain definition the player meets on terrain `id` with `tools`:
 * the generated one, or, where a tool opens it, a copy that is walkable
 * at the tool's cost (with `tool` naming it).
 */
export function terrainWith(tools, id) {
  const base = TERRAIN[id];
  const gate = TOOL_TERRAIN[id];
  if (!base || !gate || !tools.includes(gate.tool)) return base ?? null;
  return { ...base, walkable: true, moveCost: gate.moveCost, tool: gate.tool };
}

const groundCache = new WeakMap();

/**
 * The world as the player may walk it: `world` itself with no terrain
 * tools, else an object that reads through to it with `isWalkable` and
 * `terrainAt` changed for the tools owned. Every player movement rule
 * takes this in place of the world (systems/movement.js, wake.js,
 * travelEvents.js, gathering.js, ui/moveIntent.js).
 */
export function groundOf(game) {
  const world = game.world;
  const tools = toolsOf(game).filter((t) => Object.values(TOOL_TERRAIN).some((g) => g.tool === t));
  const ring = world.moatAt?.(game.player?.position) ?? null;
  const out = ring && !tools.includes(ring.tool) ? ring : null;
  if (tools.length === 0 && !out) return world;
  const key = `${tools.join(',')}${out ? `;${out.keep.q},${out.keep.r}` : ''}`;
  let byTools = groundCache.get(world);
  if (!byTools) groundCache.set(world, (byTools = new Map()));
  let ground = byTools.get(key);
  if (!ground) {
    // The Reach defines its own water rules. The raft only opens inland
    // waters on the first land, and never its outer wall.
    const terrainAt = (h) => {
      if (world.terrainAt) return world.terrainAt(h);
      const t = world.tileAt(h);
      if (!t) return null;
      if (world.isRim?.(h)) return TERRAIN[t.terrain];
      if (out && t.terrain === out.terrain && world.moatAt(h) === out) return { ...TERRAIN[t.terrain], walkable: true, moveCost: TOOL_TERRAIN[out.terrain].moveCost };
      return terrainWith(tools, t.terrain);
    };
    ground = Object.freeze(Object.create(world, {
      terrainAt: { value: terrainAt },
      isWalkable: { value: (h) => !!terrainAt(h)?.walkable },
      tools: { value: Object.freeze([...tools]) },
    }));
    byTools.set(key, ground);
  }
  return ground;
}

/**
 * The terrain definition at `h` on `world` or a ground from `groundOf`
 * (null off the map). Plain worlds, test worlds included, have no
 * `terrainAt`, so it falls back to the generated terrain.
 */
export function terrainOn(world, h) {
  if (world.terrainAt) return world.terrainAt(h);
  const t = world.tileAt(h);
  return t ? TERRAIN[t.terrain] : null;
}

// ---------------------------------------------------------------- gated sites

const homeRegions = new WeakMap();

/**
 * Is `h` gated (design §6.4, §10.2): a place that can't be reached from
 * the sanctuary without a tool, because deep water or mountains cut it off
 * (world/poiPlacement.js places some there on purpose; a few others fall
 * on cut-off land)? Derived from the generated world (never stored), so nothing about
 * the world's layout changes. Sites there give richer rewards
 * (systems/sites.js rewardTierOf).
 */
export function isGated(world, h) {
  if (!world.sanctuary || !world.has(h)) return false;
  let region = homeRegions.get(world);
  if (!region) {
    region = new Set(floodWalkable(world.sanctuary, world.isWalkable).map((x) => `${x.q},${x.r}`));
    homeRegions.set(world, region);
  }
  // A site is used from its own hex or beside it (INTERACT_REACH 1), so it is gated when none of those is home ground.
  return ![h, ...hexNeighbors(h)].some((x) => region.has(`${x.q},${x.r}`));
}
