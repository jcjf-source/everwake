/**
 * Fitting a save to the lake and the mountains round two of the keeps (world/keepMoats.js). Terrain 6
 * is terrain 5 with those laid over it and nothing else
 * changed, so a save made on 5 keeps its map, its expedition and everything
 * it holds. Only what lay on one of them, or was shut in by it, is moved to the
 * nearest open ground outside:
 *
 *  - beasts (a keeper stays in its keep, fallen or not);
 *  - a lead's site, still inside its search circle where it can be, or else with its circle;
 *  - remains, unless the tool that reaches them is owned;
 *  - gathers from nodes that are gone, a Snowprint in the lake or the mountains and a Wildsong
 *    under way on ground that moved are let go.
 *
 * The wanderer is not moved: systems/tools.js `groundOf` lets one who is
 * inside without the tool cross out.
 *
 * Simulation only (no DOM).
 */
import { FIRST_LAND } from '../data/zones.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { PROJECTS, PROJECT_IDS } from '../data/research.js';
import { LEAD } from '../data/leads.js';
import { GENERATOR_VERSION } from '../world/worldGen.js';
import { hexDistance, hexEquals, hexKey } from '../world/hex.js';
import { nearestFit } from '../world/keepMoats.js';
import { reachable } from './leads.js';
import { clone, isPlain, isHex } from './saveValues.js';
import { enemyMaxHealth } from './bands.js';

/** The terrain version before them. */
const UNRINGED = 5;
/** How far a lead's site or remains may be moved to open ground. */
const FAR = 40;

const list = (x) => (Array.isArray(x) ? x : []);

/**
 * Return the adjusted campaign, the regenerated world and whether a fight
 * touches the new barriers. Leave the original save untouched. Return null
 * when the ordinary restore checks should handle the save as supplied.
 */
export function fitToMoats(save, makeWorld, radius) {
  const land = save.zones[FIRST_LAND.id];
  const w = land.world;
  if (GENERATOR_VERSION !== UNRINGED + 1 || w?.versions?.terrain !== UNRINGED || w.radius !== radius) return null;
  const active = save.activeZone === FIRST_LAND.id;
  if (w.seed !== save.seed || !isHex(land.position) ||
      ![land.changes, land.enemies, land.progress, active ? save.expedition : land.paused].every(isPlain)) return null;
  const world = makeWorld(w.seed);
  // While sailing, only the first land's paused effects belong to this migration.
  const zone = clone(land);
  const expedition = active ? clone(save.expedition) : zone.paused;
  const data = { ...save, zones: { ...save.zones, [FIRST_LAND.id]: zone }, expedition: active ? expedition : save.expedition };
  zone.world.versions.terrain = GENERATOR_VERSION;
  const { changes, enemies, progress, position } = zone;

  const shut = (h) => isHex(h) && !!world.moatAt(h);
  const open = (h) => world.has(h) && world.isWalkable(h) && !shut(h) && !world.poiAt(h);

  /** Open ground that can be walked to from the sanctuary. */
  const home = (h) => open(h) && (reachable(world)?.has(hexKey(h)) ?? true);

  if (Array.isArray(changes.gathered)) changes.gathered = changes.gathered.filter((g) => !Array.isArray(g) || !shut({ q: g[0], r: g[1] }));

  // Beasts, each to a hex of its own.
  const spawns = new Map(world.enemySpawns.map((s) => [s.id, s]));
  const taken = new Set([hexKey(position)]);
  const roster = list(enemies.list).filter(Array.isArray);
  const extra = list(enemies.transient).filter(Array.isArray);
  for (const [, q, r, health] of roster) if (health > 0) taken.add(hexKey({ q, r }));
  for (const [, , , , q, r, health] of extra) if (health > 0) taken.add(hexKey({ q, r }));
  const move = (row, i, own) => {
    const at = { q: row[i], r: row[i + 1] };
    if (!shut(at)) return;
    const to = nearestFit(at, (h) => open(h) && !(own && taken.has(hexKey(h))));
    if (!to) return;
    if (own) taken.add(hexKey(to));
    row[i] = to.q;
    row[i + 1] = to.r;
  };
  for (const row of roster) {
    const spawn = spawns.get(row[0]);
    if (!spawn || ENEMY_TYPES[spawn.type].keeper) continue;
    move(row, 1, true);
    // (A beast whose home moved may be of another strength there.)
    if (shut({ q: row[1], r: row[2] })) continue;
    row[3] = Math.min(row[3], enemyMaxHealth(world, { type: spawn.type, home: spawn, site: spawn.site, pack: spawn.pack }));
  }
  for (const row of extra) {
    move(row, 2, false);
    move(row, 4, true);
    // (As above: hunters weaker where they are now said to come from.)
    if (Object.hasOwn(ENEMY_TYPES, row[1])) row[6] = Math.min(row[6], enemyMaxHealth(world, { type: row[1], home: { q: row[2], r: row[3] }, transient: true }));
  }

  for (const l of list(progress.leads)) {
    if (!shut(l?.at)) continue;
    const fits = (h) => home(h) && !world.resourceAt(h) && !progress.leads.some((o) => o !== l && isHex(o?.at) && hexEquals(o.at, h));
    const inside = nearestFit(l.at, (h) => fits(h) && hexDistance(h, l.centre) < LEAD.radius);
    const to = inside ?? nearestFit(l.at, fits, FAR);
    if (!to) continue;
    l.at = to;
    if (!inside) l.centre = { ...to };
  }
  const owned = new Set(PROJECT_IDS.filter((id) => save.progress.research?.[id] > 0).map((id) => PROJECTS[id].tool));
  for (const r of list(progress.remains)) {
    if (!shut(r?.at) || owned.has(world.moatAt(r.at).tool)) continue;
    r.at = nearestFit(r.at, home, FAR) ?? r.at;
  }

  const wonder = expedition.wonder && world.wonders.find((x) => x.id === expedition.wonder.id);
  if (wonder && wonder.id !== hexKey(wonder.at)) delete expedition.wonder;
  if (shut(expedition.songs?.print?.at)) delete expedition.songs.print;
  const battle = active && save.battle;
  const battleDisplaced = !!battle && (shut(position) || list(battle.enemies).some(e => shut(e?.home))
    || list(battle.hold?.reserve).some(e => shut(e?.home)));
  return { data, world, battleDisplaced };
}
