/**
 * A traveller's atlas. Build the same list for the chart, its accessible
 * directory and the compass. A bearing is in hexes, never a cost estimate.
 */
import { COUNTRIES, countryDef } from '../data/countries.js';
import { SHATTERED_COAST } from '../data/reach.js';
import { WILDSONGS } from '../data/wildsongs.js';
import { answered } from '../systems/wildsongs.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { leadDef } from '../data/leads.js';
import { ANOMALIES } from '../data/anomalies.js';
import { openBearings } from '../systems/fieldBearings.js';
import { hexDistance, hexKey } from '../world/hex.js';
import { keepersOf, sealsOf, sealsRemaining } from '../systems/keepers.js';
import { openLeads, remainsOf, REMAINS_NAME } from '../systems/leads.js';
import { isCalm, countriesKnown } from '../systems/lords.js';
import { isPassOpen } from '../systems/relics.js';
import { doorsToTry } from '../systems/script.js';
import { attunedOf } from '../systems/waystones.js';
import { needsOf } from '../systems/pois.js';
import { reachAccess } from '../world/zones.js';
import { TOOLS } from '../data/research.js';
import { bearingOf } from './bearings.js';

export const coastRegion = Object.freeze({
  name: 'The Drowned Reach', kicker: SHATTERED_COAST.name,
  image: new URL('../../assets/descent/4.webp', import.meta.url).href,
});

const TYPES = Object.freeze({
  keep: 'Seal keeper', pass: 'Cliff stair', sanctuary: 'Home', lair: 'Country lord',
  waystone: 'Waystone', door: 'Warden door', lookout: 'Lookout', lead: 'Lead',
  remains: 'Recovery', ruins: 'Ruins', camp: 'Camp', cave: 'Cave', chest: 'Chest',
  shrine: 'Shrine', anomaly: 'Anomaly',
});

const SEARCH = 'Search area';

/**
 * Keepers, the sanctuary and the pass are public from the first day.
 * Every landmark gets its entry, even two on one hex (remains on a waystone).
 * A site gets one unless it is one of those landmarks under another name.
 * A lead with no revealed site points only to the centre of its circle.
 * Skip spent sites and don't name hidden countries, creatures or sites.
 */
export function atlasPlaces(game) {
  const { world, memory, player } = game;
  const places = [];
  const marked = new Set();
  const add = (h, kind, label, group = 'journey', type = TYPES[kind], id = hexKey(h)) => {
    // Remains and the middle of a search circle only happen to be on their hex.
    if (kind !== 'remains' && kind !== 'print' && type !== SEARCH) marked.add(hexKey(h));
    const at = { q: h.q, r: h.r };
    places.push({
      id: `${kind}/${id}`, at, kind, label, type, group, mapped: memory.isKnown(at),
      distance: hexDistance(player.position, at), direction: bearingOf(player.position, at),
    });
  };
  for (const r of remainsOf(game)) add(r.at, 'remains', REMAINS_NAME, 'journey', `Expedition ${r.expedition}`);
  // The optional final seal can still be tracked after opening the pass.
  for (const k of keepersOf(game)) if (k.health > 0) {
    const { needs } = needsOf(game, k.site);
    add(k.site, 'keep', ENEMY_TYPES[k.type].name, 'journey', needs ? `${TYPES.keep} · needs ${TOOLS[needs].short}` : TYPES.keep);
  }
  // Keep the same bearing when the Warden falls. Its destination is a
  // discovery, so only name it once the player can take the stair.
  if (world.pass) add(world.pass.at, 'pass', isPassOpen(game) ? 'The Drowned Reach' : 'The pass');
  add(world.sanctuary, 'sanctuary', world.harbour ? 'Harbour' : 'Sanctuary');
  for (const site of world.landmarks ?? []) {
    if (!memory.isKnown(site.at)) continue;
    const kind = { lighthouse: 'lookout', skiff: 'skiff', cottages: 'sanctuary', arch: 'door' }[site.id];
    const { name } = game.ship ? reachAccess().shore.isleSight(game.ship, site) : site;
    add(site.at, kind, name, 'sites', 'Coastal landmark');
  }
  const known = (h) => memory.isKnown(h) || memory.isSighted(h);
  for (const w of world.wonders ?? []) {
    if (!known(w.at)) continue;
    const name = WILDSONGS[w.country].wonder;
    if (answered(game, w.id)) add(w.at, 'refuge', name, 'sites', 'Wakestorm shelter');
    else add(w.at, 'wonder', name, 'journey', 'Wildsong');
  }
  const print = game.expedition?.songs?.print;
  if (print) add(print.at, 'print', 'Snowprint', 'journey', 'Return mark');
  for (const l of world.lairs) {
    if (known(l) && !isCalm(game, l.country)) add(l, 'lair', ENEMY_TYPES[countryDef(l.country).lord].name);
  }
  for (const l of openLeads(game)) {
    // A bearing follows its lead when the search circle becomes an exact site.
    add(l.revealed ? l.at : l.centre, 'lead', leadDef(l.id).name, 'journey', l.revealed ? 'Revealed' : SEARCH, l.id);
  }
  for (const b of openBearings(game)) add(b.heart ?? b.centre, 'lead', `${ANOMALIES[b.kind].name} field`, 'journey', b.found ? 'Revealed' : SEARCH, `bearing-${b.kind}`);
  for (const at of attunedOf(game)) add(at, 'waystone', world.poiAt(at)?.name ?? TYPES.waystone, 'journey', 'Attuned');
  for (const d of doorsToTry(game)) add(d, 'door', d.shut ? 'Shut until next expedition' : 'Unopened door');
  for (const p of world.pois) {
    if (!known(p) || marked.has(hexKey(p)) || ['pass', 'lair'].includes(p.type)) continue;
    if (game.changes.poiUsesTaken(p) >= p.uses) continue;
    add(p, p.type, p.name, 'sites');
  }
  return places.sort((a, b) => a.distance - b.distance);
}

/** The places one tab lists. An attuned waystone is a landmark and a site: it is in both. */
export const placesIn = (places, tab) => places.filter((p) => p.group === tab || (tab === 'sites' && p.kind === 'waystone'));

export function atlasLands(game) {
  if (game.world.harbour) {
    const counts = new Map();
    for (const h of game.memory.knownHexes()) {
      const id = game.world.tileAt(h).island;
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const here = game.world.islandAt(game.player.position)?.id;
    return game.world.islands.filter(i => counts.has(i.id)).map(i => ({
      id: i.id, name: i.name, line: i.line, image: coastRegion.image, mapped: counts.get(i.id), here: here === i.id,
    }));
  }
  const remaining = sealsRemaining(game);
  const visits = new Set(countriesKnown(game));
  const here = game.world.countryAt(game.player.position);
  visits.add(here);
  const counts = new Map();
  for (const h of game.memory.knownHexes()) {
    const id = game.world.countryAt(h);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return COUNTRIES.map(({ id, name, line, kicker, lord }) => visits.has(id)
    ? { id, name, line, kicker, remaining: remaining.get(id), mapped: counts.get(id) ?? 0, here: here === id, trophy: isCalm(game, id) ? ENEMY_TYPES[lord].name : null }
    : null);
}

/** The directory is distance sorted. Prefer a keep on open ground, then one the player has the tool for, even if another is closer. */
export function sealGuide(game, places, lands) {
  const remaining = lands.find((c) => c?.here)?.remaining;
  if (!remaining) return null;
  const sealed = sealsRemaining(game);
  const keeps = places.filter((p) => p.kind === 'keep');
  const open = (p) => !sealed.get(game.world.countryAt(p.at));
  const reachable = (p) => !needsOf(game, p.at).needs;
  const next = keeps.find((p) => open(p) && reachable(p)) ?? keeps.find(reachable) ?? keeps.find(open) ?? keeps[0];
  if (!next) return null;
  const count = remaining === 1 ? '1 keeper' : `${remaining} keepers`;
  return { next, text: `Defeat ${count} to lift the seal here. Any keeper counts.` };
}

export function atlasBrief(game) {
  if (game.world.harbour) return 'Explore Lantern Isle on foot. Choose Back to the pass to climb the stair.';
  const { won, needed, of } = sealsOf(game);
  if (isPassOpen(game)) return 'The pass is open. Descend the cliff stair to the Drowned Reach.';
  if (!of || !game.world.pass) return 'Explore beyond the sanctuary.';
  if (won >= needed) return won < of
    ? 'The stair is unsealed. Defeat the last keeper to weaken its warden.'
    : 'Every seal is broken. The warden of the stair is weakened.';
  return `Break ${needed} seals to reach the warden. Each keeper guards one.`;
}

/** One optional UI preference. An imported or damaged key cannot add a
 * place to the atlas. It must match a current entry in this exact world. */
export function createTrail(storage = null) {
  const slot = 'everwake.bearing';
  let target;
  try { target = JSON.parse(storage?.getItem(slot) ?? 'null'); } catch { target = null; }
  function set(game, place) {
    target = place?.distance ? { seed: game.world.seed, id: place.id } : null;
    try {
      if (target) storage?.setItem(slot, JSON.stringify(target));
      else storage?.removeItem(slot);
    } catch { /* Private mode or full storage. It still works for this session. */ }
  }
  function resolve(game) {
    if (!target || target.seed !== game.world.seed) return null;
    const place = atlasPlaces(game).find((p) => p.id === target.id);
    if (place?.distance) return place;
    set(game, null);
    return null;
  }
  return { set, resolve };
}
