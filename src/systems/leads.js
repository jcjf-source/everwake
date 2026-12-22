/**
 * Leads, lore and remains (W12; design: docs/EXPLORATION_REWORK.md §9.1,
 * §9.3, §11). What the player learns and leaves behind that outlasts an
 * expedition. Lore travels with the wanderer in `game.progress`. Leads and
 * remains stay on their map in `game.zoneProgress`.
 *
 *   lore:    [id]   lore fragments read (data/lore.js), in the order found
 *   leads:   [{ id, at, centre, radius, found, revealed, done }]
 *   remains: [{ at, items, equipped, relics, insight, expedition, heart? }]   oldest first
 *
 * **Lore** (`learnLore`, an event's `lore` effect): a fragment is recorded
 * once; the journal keeps a `loreFound` entry. Lore ids count as knowledge
 * for event requirements (systems/events.js eventContextOf).
 *
 * **Leads** (`giveLead`, an event's `lead` effect): the lead's hidden site
 * (`at`) is placed by seed on dry, open ground in the lead's tier,
 * LEAD.distance hexes from where it was found (`placeLead`), and a search
 * circle of LEAD.radius is marked round `centre`, a point near the site
 * (so the circle, not the hex, is what the map shows). A lead already held
 * is not given again. When the player comes within LEAD.reveal of the site
 * it is revealed (`createLeadReaction`, a `leadRevealed` event), and from
 * beside it they can search it (the `searchLead` action, one turn): its
 * event opens as a scene (systems/sites.js openLeadScene) and the lead is
 * done. A lead's site is never a place on the map (`world.poiAt`): it
 * exists only in the progress.
 *
 * **Remains** (`leaveRemains`, from systems/expedition.js finishExpedition
 * on a defeat): where the player fell becomes a site holding the pack (what
 * was carried and worn), the relics they had and all of the expedition's
 * insight that was not yet safe (not secured at a waystone,
 * systems/waystones.js); not the pouch. On a later expedition, from beside
 * it, `recoverRemains` (one turn) restores the pack without doubling the starting kit:
 * worn things put on if their slot is free, relics carried (slotted while a
 * slot is free), and the insight, which is safe from then on and banked
 * when that expedition ends, whatever its end (systems/expedition.js).
 * **Every set is kept**: a newer defeat leaves its own remains and never
 * touches older ones, so falling on the way back to them loses nothing
 * they held. Sets on one hex are taken back together. A defeat with
 * nothing to leave leaves none. Remains in the sanctuary's ward are not
 * left (they would be home), so a fall there loses the pack and the
 * unsecured insight outright.
 *
 * Simulation only (no DOM).
 */
import { LEAD, LEADS, leadDef, LEAD_IDS } from '../data/leads.js';
import { loreDef } from '../data/lore.js';
import { hexDistance, hexEquals, hexesInRange } from '../world/hex.js';
import { tierOf } from '../world/tiers.js';
import { floodWalkable } from '../world/world.js';
import { hashInts } from '../core/rng.js';
import { inSanctuaryWard, SANCTUARY_WARD } from './enemies.js';
import { STARTING_KIT } from '../entities/player.js';
import { addItem, countOf, takeItems, packFullEvent, equip, equippedIn } from './inventory.js';
import { itemDef, slotOf } from '../data/items.js';
import { carriesRelic, gainRelic } from './relics.js';
import { relicDef } from '../data/relics.js';
import { openLeadScene } from './sites.js';
import { heartFromRemains, heartRecordProblem } from './heartfall.js';

const SALT = 0x1ead5eed;
const copy = (h) => ({ q: h.q, r: h.r });
const key = (h) => `${h.q},${h.r}`;
const isHex = (h) => !!h && Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The name the remains go by, in events and the journal. */
export const REMAINS_NAME = 'Your remains';

// ---------------------------------------------------------------- lore

/** Lore fragment ids read in this world, in the order found. */
export const loreKnown = (game) => [...(game.progress?.lore ?? [])];

/** Has fragment `id` been read? */
export const knowsLore = (game, id) => (game.progress?.lore ?? []).includes(id);

/**
 * Record fragment `id` (an event's `lore` effect) found at `place`
 * (`{ at, poi, name }`). Returns a `loreFound { at, poi, name, lore,
 * number, title }` event (kept by the journal), or none if it was known.
 */
export function learnLore(game, id, place) {
  const d = loreDef(id);
  if (!d || knowsLore(game, id)) return [];
  (game.progress.lore ??= []).push(id);
  return [{ type: 'loreFound', at: copy(place.at), poi: place.poi, name: place.name, lore: id, number: d.number, title: d.title }];
}

// ---------------------------------------------------------------- leads

/** The leads held, as saved (treat as read-only). */
export const leadsOf = (game) => game.zoneProgress?.leads ?? [];

/** Leads not yet searched, in the order found. */
export const openLeads = (game) => leadsOf(game).filter((l) => !l.done);

/** The held lead whose site is at `h`, or null. */
export const leadAt = (game, h) => leadsOf(game).find((l) => hexEquals(l.at, h)) ?? null;

/** Ground the sanctuary can walk to (cached per world); null for a world with no sanctuary (tests). */
const reachCache = new WeakMap();
export function reachable(world) {
  if (!world.sanctuary) return null;
  if (!reachCache.has(world)) {
    const walk = (h) => world.has(h) && world.isWalkable(h);
    reachCache.set(world, new Set(floodWalkable(world.sanctuary, walk).map(key)));
  }
  return reachCache.get(world);
}

/** Can a lead's site lie at `h`? Dry, open, reachable ground with no place, node, field, other site or remains on it, outside the ward. */
function siteFits(game, h) {
  const w = game.world;
  if (!w.has(h) || !w.isWalkable(h)) return false;
  if (w.sanctuary && hexDistance(h, w.sanctuary) <= SANCTUARY_WARD) return false;
  if (w.poiAt(h) || w.ruinRingAt?.(h) || w.resourceAt?.(h) || w.anomalyFieldAt?.(h)) return false;
  if (w.tileAt(h)?.terrain === 'shallowWater') return false;
  if (leadAt(game, h)) return false;
  if (remainsAt(game, h).length) return false;
  const reach = reachable(w);
  return !reach || reach.has(key(h));
}

/**
 * Where lead `id` found at `from` would put its site and circle, by seed:
 * `{ at, centre }`, or null if nowhere fits. Prefers the lead's tier
 * within LEAD.distance of `from`; then its tier anywhere; then anywhere in
 * the distance band.
 */
export function placeLead(game, id, from) {
  const d = leadDef(id);
  if (!d) return null;
  const w = game.world;
  const seed = ((w.seedNumber ?? 0) ^ SALT) >>> 0;
  const index = LEAD_IDS.indexOf(id);
  const [lo, hi] = LEAD.distance;
  const near = hexesInRange(from, hi).filter((h) => hexDistance(h, from) >= lo && siteFits(game, h));
  const inTier = (h) => tierOf(w, h) === d.tier;
  const everywhere = () => (w.cells ?? []).filter((h) => inTier(h) && siteFits(game, h))
    .sort((a, b) => hexDistance(a, from) - hexDistance(b, from)).slice(0, 24);
  let pool = near.filter(inTier);
  if (!pool.length) pool = everywhere();
  if (!pool.length) pool = near;
  if (!pool.length) return null;
  const at = pool[hashInts(seed, index, from.q, from.r) % pool.length];
  // The circle's centre: a hex on the map within radius − 1 of the site, so the site is well inside it.
  const round = hexesInRange(at, LEAD.radius - 1).filter((h) => w.has(h));
  const centre = round[hashInts(seed, index, at.q, at.r) % round.length];
  return { at: copy(at), centre: copy(centre) };
}

/**
 * Give lead `id` (an event's `lead` effect), found at `place` (`{ at, poi,
 * name }`) on expedition `number`. Returns `{ placed, already, events }`:
 * a `leadFound { at, poi, name, lead, centre, radius }` event (`at` where
 * it was found; kept by the journal) once placed.
 */
export function giveLead(game, id, place) {
  if (!leadDef(id)) return { placed: false, already: false, events: [] };
  if (leadsOf(game).some((l) => l.id === id)) return { placed: false, already: true, events: [] };
  const spot = placeLead(game, id, place.at);
  if (!spot) return { placed: false, already: false, events: [] };
  (game.zoneProgress.leads ??= []).push({
    id, at: spot.at, centre: spot.centre, radius: LEAD.radius, found: game.expedition?.number ?? 1, revealed: false, done: false,
  });
  return {
    placed: true, already: false,
    events: [{ type: 'leadFound', at: copy(place.at), poi: place.poi, name: place.name, lead: id, centre: copy(spot.centre), radius: LEAD.radius }],
  };
}

/** Reveal every unrevealed open lead site within LEAD.reveal of the player. Returns the `leadRevealed` events. */
export function revealNearLeads(game) {
  const here = game.player.position;
  const events = [];
  for (const l of leadsOf(game)) {
    if (l.revealed || l.done || hexDistance(l.at, here) > LEAD.reveal) continue;
    l.revealed = true;
    events.push({ type: 'leadRevealed', at: copy(l.at), poi: 'lead', name: leadDef(l.id).name, lead: l.id });
  }
  return events;
}

/**
 * Hot/cold wilderness tracking cues when stepping inside an unrevealed open
 * lead's search circle (beyond LEAD.reveal): returns `leadTrail` events.
 */
export function trackNearLeads(game) {
  const here = game.player.position;
  const events = [];
  for (const l of leadsOf(game)) {
    if (l.revealed || l.done) continue;
    if (hexDistance(here, l.centre) > l.radius) continue;
    const distance = hexDistance(here, l.at);
    if (distance <= LEAD.reveal) continue;
    events.push({ type: 'leadTrail', lead: l.id, distance, from: copy(here), to: copy(l.at) });
  }
  return events;
}

/**
 * The lead reaction for the turn pipeline (systems/battleFlow.js
 * createCombatReactions): after any turn of an active expedition, lead
 * sites near the player are revealed, and a walk stops there so the
 * player sees it. Stepping inside a search circle emits a non-interrupting
 * hot/cold directional tracking cue (`leadTrail`).
 */
export function createLeadReaction() {
  return function leads(game, { action } = {}) {
    if (game.expedition?.status !== 'active' || game.battle) return undefined;
    const revealed = revealNearLeads(game);
    if (revealed.length) return { events: revealed, interrupt: { reason: 'lead' } };
    if (action?.type === 'move') {
      const trails = trackNearLeads(game);
      if (trails.length) return { events: trails };
    }
    return undefined;
  };
}

/**
 * May the player search the lead site at `at`? Refusals: `badTarget`,
 * `notActive` (between expeditions), `noLead` (no open, revealed lead
 * site there), `tooFar` (more than 1 hex away).
 */
export function checkSearch(game, at) {
  if (!isHex(at)) return { ok: false, reason: 'badTarget' };
  if (game.expedition?.status !== 'active') return { ok: false, reason: 'notActive' };
  if (game.interior) return { ok: false, reason: 'inside' };
  const l = leadAt(game, at);
  if (!l || l.done || !l.revealed) return { ok: false, reason: 'noLead' };
  if (hexDistance(at, game.player.position) > 1) return { ok: false, reason: 'tooFar' };
  return { ok: true };
}

/**
 * Search the lead site at `at` (checked): the lead is done and its event
 * opens. Returns a `leadSearched { at, poi: 'lead', name, lead, event }` event.
 */
export function searchLead(game, at) {
  const l = leadAt(game, at);
  const d = leadDef(l.id);
  l.done = true;
  openLeadScene(game, l.id, d.event, l.at);
  return [{ type: 'leadSearched', at: copy(l.at), poi: 'lead', name: d.name, lead: l.id, event: d.event }];
}

/** Revealed, open lead sites the player can search now: `[{ at, lead, name }]`. */
export function searchOptions(game) {
  if (game.expedition?.status !== 'active' || game.scene || game.battle) return [];
  return leadsOf(game).filter((l) => checkSearch(game, l.at).ok).map((l) => ({ at: copy(l.at), lead: l.id, name: leadDef(l.id).name }));
}

// ---------------------------------------------------------------- remains

/** Every set of remains left and not yet taken back, oldest first (as saved). */
export const remainsOf = (game) => game.zoneProgress?.remains ?? [];

/** The sets of remains lying at `h` (none, or more than one after falls on the same hex). */
export const remainsAt = (game, h) => remainsOf(game).filter((r) => hexEquals(r.at, h));

/**
 * On a defeat at `at` (systems/expedition.js finishExpedition, before the
 * pack and relics are cleared): leave the pack, the relics and `insight`
 * (all of the expedition's that was not yet safe) there, beside any older
 * remains, which stay as they are. Nothing to leave, or a fall inside the
 * ward, leaves none. Returns the remains left, or null.
 */
export function leaveRemains(game, at, insight = 0, heart = null) {
  const inv = game.player.inventory;
  const items = Object.fromEntries(Object.entries(inv.items).filter(([, n]) => n > 0));
  const equipped = Object.fromEntries(Object.entries(inv.equipped).filter(([, id]) => id));
  const relics = (game.player.relics ?? []).map((r) => r.id);
  const w = game.world;
  const empty = !Object.keys(items).length && !Object.keys(equipped).length && !relics.length && !(insight > 0) && !heart;
  if (empty || !isHex(at) || !w.has(at) || (w.sanctuary && inSanctuaryWard(w, at))) return null;
  // Heartfall: a Heart carried lies with them (`heart: { kind, rank }`).
  const left = { at: copy(at), items, equipped, relics, insight, expedition: game.expedition?.number ?? 1, ...(heart ? { heart: { kind: heart.kind, rank: heart.rank } } : {}) };
  if (!Array.isArray(game.zoneProgress.remains)) game.zoneProgress.remains = [];
  game.zoneProgress.remains.push(left);
  return left;
}

/** The sets at `at` the player may take back now: those left on an earlier expedition. */
const recoverable = (game, at) => remainsAt(game, at).filter((r) => r.expedition < game.expedition.number);

/**
 * May the player recover the remains at `at`? Refusals: `badTarget`,
 * `notActive`, `noRemains` (none there, or left this expedition),
 * `tooFar` (more than 1 hex away).
 */
export function checkRecover(game, at) {
  if (!isHex(at)) return { ok: false, reason: 'badTarget' };
  if (game.expedition?.status !== 'active') return { ok: false, reason: 'notActive' };
  if (game.interior) return { ok: false, reason: 'inside' };
  if (!recoverable(game, at).length) return { ok: false, reason: 'noRemains' };
  if (hexDistance(at, game.player.position) > 1) return { ok: false, reason: 'tooFar' };
  return { ok: true };
}

/**
 * Recover the remains at `at` (checked): the pack comes back, and those remains
 * are gone; every set lying on that hex is taken, oldest first. Returns,
 * for each set, a `remainsRecovered { at, poi: 'remains', name, items,
 * equipped, relics, insight }` event (`equipped`: the worn things put back
 * on; `relics`: those taken, not already carried; `insight`: what they
 * held, counted in the expedition's tally and banked when it ends) and the
 * `relicFound` events.
 */
export function recoverRemains(game, at) {
  const sets = recoverable(game, at);
  const out = [];
  for (const r of sets) {
    const inv = game.player.inventory;
    const where = { at: copy(r.at), poi: 'remains', name: REMAINS_NAME };
    // Setting out after a fall replaces one of each basic piece. Discount
    // that copy per body, even if a gear swap put it in the pack. Extra
    // copies can be genuine loot. Work on copies so old saves work too.
    const pack = { ...r.items };
    const equipped = { ...r.equipped };
    for (const [slot, id] of Object.entries(STARTING_KIT.equipped)) {
      if (equippedIn(inv, slot) !== id && !countOf(inv, id)) continue;
      if (equipped[slot] === id) delete equipped[slot];
      else if (pack[id]) pack[id] -= 1;
    }
    // The sanctuary already replaced the basic supplies, even if spent on
    // the way here. Leave only the surplus, just as resupply tops up a return.
    for (const [id, n] of Object.entries(STARTING_KIT.items)) {
      if (pack[id]) pack[id] = Math.max(0, pack[id] - n);
    }
    // The healing items up to what the pack holds (data/items.js `carry`); the rest is left with the bones.
    const { taken, left } = takeItems(inv, pack);
    const items = { ...taken };
    const worn = [];
    for (const [slot, id] of Object.entries(equipped)) {
      addItem(inv, id, 1);
      items[id] = (items[id] ?? 0) + 1;
      if (!equippedIn(inv, slot)) { equip(inv, id); worn.push(id); }
    }
    const found = [];
    for (const id of r.relics) if (!carriesRelic(game, id)) found.push(gainRelic(game, id, where));
    // Heartfall: the Heart that fell with you is carried again (unless one already is: then it is left, and lost).
    const heart = r.heart && game.expedition && !game.expedition.heart ? r.heart : null;
    if (heart) game.expedition.heart = heartFromRemains(heart);
    const full = packFullEvent(left, r.at);
    out.push({ type: 'remainsRecovered', ...where, items, equipped: worn, relics: found.map((e) => e.relic), insight: r.insight, ...(heart ? { heart: heart.kind } : {}) }, ...(full ? [full] : []), ...found);
  }
  game.zoneProgress.remains = remainsOf(game).filter((r) => !sets.includes(r));
  return out;
}

/** The remains the player can recover now: `[{ at }]`, one for each hex in reach that holds any. */
export function recoverOptions(game) {
  if (game.scene || game.battle || game.expedition?.status !== 'active') return [];
  const seen = new Set();
  const out = [];
  for (const r of remainsOf(game)) {
    if (seen.has(key(r.at))) continue;
    seen.add(key(r.at));
    if (checkRecover(game, r.at).ok) out.push({ at: copy(r.at) });
  }
  return out;
}

// ---------------------------------------------------------------- saves

/**
 * Problem with saved lore, leads and remains for `world`, or null.
 */
export function leadsProblem(progress, zoneProgress, world) {
  const lore = progress.lore;
  if (!Array.isArray(lore) || new Set(lore).size !== lore.length || lore.some((id) => !loreDef(id) || loreDef(id).setPiece)) return 'lore must be distinct fragments';
  const leads = zoneProgress.leads;
  if (!Array.isArray(leads)) return 'leads must be a list';
  const seen = new Set();
  const sites = new Set();
  for (const l of leads) {
    if (!isPlain(l) || !leadDef(l.id)) return 'a lead is unknown';
    if (seen.has(l.id)) return 'a lead is held twice';
    seen.add(l.id);
    if (!isHex(l.at) || !world.has(l.at) || !world.isWalkable(l.at) || world.poiAt(l.at)) return 'a lead’s site is not open ground on the map';
    if (sites.has(key(l.at))) return 'two leads share a site';
    sites.add(key(l.at));
    if (!isHex(l.centre) || !world.has(l.centre) || l.radius !== LEAD.radius || hexDistance(l.centre, l.at) >= LEAD.radius) return 'a lead’s search circle is malformed';
    if (!Number.isSafeInteger(l.found) || l.found < 1) return 'a lead’s expedition is malformed';
    if (typeof l.revealed !== 'boolean' || typeof l.done !== 'boolean' || (l.done && !l.revealed)) return 'a lead’s state is malformed';
  }
  if (!Array.isArray(zoneProgress.remains)) return 'the remains must be a list';
  for (const r of zoneProgress.remains) {
    if (!isPlain(r) || !isHex(r.at) || !world.has(r.at)) return 'the remains are not on the map';
    if (!Number.isSafeInteger(r.expedition) || r.expedition < 1) return 'the remains’ expedition is malformed';
    if (!isPlain(r.items) || Object.entries(r.items).some(([id, n]) => !itemDef(id) || !Number.isSafeInteger(n) || n < 1)) return 'the remains hold impossible items';
    if (!isPlain(r.equipped) || Object.entries(r.equipped).some(([slot, id]) => !itemDef(id) || slotOf(id) !== slot)) return 'the remains hold impossible gear';
    if (!Array.isArray(r.relics) || new Set(r.relics).size !== r.relics.length || r.relics.some((id) => !relicDef(id))) return 'the remains hold impossible relics';
    if (!Number.isSafeInteger(r.insight) || r.insight < 0) return 'the remains’ insight is malformed';
    if (r.heart !== undefined && heartRecordProblem(r.heart)) return 'the remains hold an impossible Heart';
  }
  return null;
}

export { LEADS };
