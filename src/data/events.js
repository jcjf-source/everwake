/**
 * Site events (W01; design: docs/EXPLORATION_REWORK.md §6). Gameplay data
 * and its rules of shape only: drawing and resolving events is in
 * src/systems/events.js, and their text on screen in W02's event panel.
 *
 * An event is a short scene at a site. It has:
 *  - `id`, `title`, `text` (the scene) and `hint` (one line shown when the
 *    site is sighted, true but incomplete);
 *  - `sites`: the site kinds it can appear at (EVENT_SITES);
 *  - `tiers`: the distance tiers it can appear in (world/tiers.js TIER_IDS);
 *  - `countries` (optional): the countries it can happen in (data/countries.js
 *    ids); without it, any. An event that names its country is drawn there
 *    COUNTRY_WEIGHT times as often as one that could be anywhere
 *    (systems/events.js), so a country tells its own stories first;
 *  - `minWake` / `maxWake` (optional): the Wake it needs (§5; inclusive);
 *  - `unique` (optional): appears at most once per world (lore, set pieces);
 *  - `noLeave` (optional): offer only the written options, without the
 *    usual way to forgo a site's reward and settle the Wake;
 *  - `minExpedition` (optional): appears only from that expedition on, so
 *    later expeditions meet scenes the first ones never did (data/events/later.js);
 *  - `followUp` (optional): never drawn for a site, only reached by a
 *    `chain` effect from another event;
 *  - `heart` (optional, ruins and caves): the heart of a place. Never a
 *    site's first scene: it is what the last room of a site with rooms
 *    offers (systems/sites.js roomChoices), so going all the way in leads
 *    somewhere;
 *  - `weight` (optional, default 1): how often it is drawn among the events
 *    that fit;
 *  - `anomaly` (optional, W11, `anomaly` sites only): the anomaly kind
 *    whose field it can appear at (data/anomalies.js);
 *  - `options`: what the player can do, 1–4 of them.
 *
 * An option has a `label`, optional `requires` (REQUIREMENT_KINDS: what it
 * needs; an unmet option is shown greyed, with what it needs; `seals: n`:
 * that many of the stair's keepers fallen, systems/keepers.js), optional
 * `risk` (words, never odds) and `outcomes`: `[{ weight, text?, effects }]`,
 * one of which happens, weighted. An option with more than one outcome is a
 * gamble and must say so in `risk`. Every event has at least one option with
 * no requirements, so a player is never stuck in a scene.
 *
 * An effect is an object with exactly one key (EFFECT_KINDS):
 *  - `reward: pool`: a pick of 1 of 3 from a reward pool (W04, data/rewards.js);
 *  - `items: { id: n }`: n > 0 gives, n < 0 takes. An option may only take
 *    what its `requires.items` guarantees is carried;
 *  - `heal: n`, `damage: n`: health (n ≥ 1);
 *  - `wake: n`: the Wake, up or down (n ≠ 0);
 *  - `battle: { enemies: [id], modifiers?: [id] }`: a battle scene, then
 *    the event goes on. `modifiers`: the terms the place sets on the fight
 *    (data/battleModifiers.js: in the dark, cornered, caught sleeping…);
 *  - `card: id`: a charged battle card at full charges;
 *  - `blueprint: true`: a blueprint not yet known (systems/blueprints.js);
 *  - `relic: id`: that relic (data/relics.js, W04), carried, and slotted if
 *    a slot is free;
 *  - `lead: id`: a lead (W12, data/leads.js): its hidden site is placed and
 *    its search circle marked on the map;
 *  - `lore: id`: a lore fragment (W12, data/lore.js), kept for good;
 *  - `study: kind`: the anomaly kind is studied (W11, systems/anomalies.js);
 *  - `reveal: radius`: maps the land around the site;
 *  - `spawn: enemyId`: an enemy appears on the map near the site;
 *  - `pass: true`: the pass here is opened for good (`pass` sites only,
 *    after its guardian's battle: data/events/pass.js);
 *  - `home: true`: leave the open stair and end the expedition safely;
 *  - `chain: eventId`: the scene goes on to a follow-up event at the same
 *    site. At most one per outcome, and the last effect (W04). Chains never loop.
 *
 * Applying effects to the game is the job of the tasks that connect events
 * to sites (W03 onwards). This module only describes and checks them.
 */
import { POI_TYPE_IDS } from './pois.js';
import { toolDef } from './research.js';
import { TIERS } from './expeditionTuning.js';
import { itemDef } from './items.js';
import { isChargedCard } from './battleCards.js';
import { ENEMY_TYPES } from './enemies.js';
import { BATTLE_MODIFIER_IDS } from './battleModifiers.js';
import { RUINS_EVENTS } from './events/ruins.js';
import { TRAVEL_EVENTS } from './events/travel.js';
import { CAMP_EVENTS } from './events/camp.js';
import { CHEST_EVENTS } from './events/chest.js';
import { SHRINE_EVENTS } from './events/shrine.js';
import { CAVE_EVENTS } from './events/cave.js';
import { ANOMALY_EVENTS } from './events/anomaly.js';
import { anomalyDef } from './anomalies.js';
import { PICK_POOL_IDS } from './rewards.js';
import { relicDef } from './relics.js';
import { leadDef } from './leads.js';
import { loreDef } from './lore.js';
import { LORE_EVENTS } from './events/lore.js';
import { LEAD_EVENTS } from './events/lead.js';
import { SCRIPT_EVENTS } from './events/script.js';
import { DOOR_CHOICES } from './glyphs.js';
import { COUNTRY_IDS } from './countries.js';
import { LAIR_EVENTS } from './events/lairs.js';
import { LOOKOUT_EVENTS } from './events/lookouts.js';
import { COUNTRY_EVENTS } from './events/countries.js';
import { PASS_EVENTS } from './events/pass.js';
import { LATER_EVENTS } from './events/later.js';
import { INSIDE_EVENTS } from './events/inside.js';

/**
 * Where an event can happen: every POI type, `travel` (travel events, §5.6)
 * and `lead` (W12: a lead's hidden site, data/leads.js; never drawn).
 */
export const EVENT_SITES = Object.freeze([...POI_TYPE_IDS, 'travel', 'lead']);

/** The distance tier ids an event may name. */
export const EVENT_TIERS = Object.freeze(TIERS.map((t) => t.id));

/** What an option can require. */
export const REQUIREMENT_KINDS = Object.freeze(['tool', 'items', 'relic', 'knowledge', 'minHealth', 'minWake', 'noHeart', 'seals']);

/** What an outcome can do. */
export const EFFECT_KINDS = Object.freeze([
  'reward', 'items', 'heal', 'damage', 'wake', 'battle', 'card', 'blueprint', 'teach', 'glyph', 'inscription',
  'relic', 'lead', 'lore', 'study', 'lift', 'reveal', 'spawn', 'pass', 'home', 'chain',
]);

/**
 * The reward pools a `reward` effect may name (§7.1): a pick of 1 of 3 from
 * the pool's tables for the site's tier (W04: data/rewards.js, drawn by
 * systems/rewards.js).
 */
export const REWARD_POOLS = PICK_POOL_IDS;

/** Most options an event may offer. */
export const MAX_OPTIONS = 4;

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isId = (v) => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9]*$/.test(v);
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const intAtLeast = (v, min) => Number.isInteger(v) && v >= min;

/** Problems with an option's `requires` (empty if valid). */
function requirementProblems(requires, label) {
  if (requires === undefined) return [];
  if (!isPlainObject(requires) || Object.keys(requires).length === 0) return [`${label}: requires must be an object naming at least one need`];
  const problems = [];
  for (const [kind, value] of Object.entries(requires)) {
    if (!REQUIREMENT_KINDS.includes(kind)) { problems.push(`${label}: unknown requirement ${kind}`); continue; }
    if (kind === 'items') {
      if (!isPlainObject(value) || Object.keys(value).length === 0) { problems.push(`${label}: requires.items must name at least one item`); continue; }
      for (const [id, n] of Object.entries(value)) {
        if (!itemDef(id)) problems.push(`${label}: requires unknown item ${id}`);
        if (!intAtLeast(n, 1)) problems.push(`${label}: requires.items ${id} must be an integer >= 1`);
      }
    } else if (kind === 'minHealth' || kind === 'minWake' || kind === 'seals') {
      if (!intAtLeast(value, 1)) problems.push(`${label}: requires.${kind} must be an integer >= 1`);
    } else if (kind === 'noHeart') {
      if (value !== true) problems.push(`${label}: requires.noHeart must be true`);
    } else if (!isId(value)) {
      problems.push(`${label}: requires.${kind} must be an id`);
    } else if (kind === 'tool' && !toolDef(value)) {
      problems.push(`${label}: requires unknown tool ${value}`); // W13: data/research.js
    }
  }
  return problems;
}

/** Problems with one effect (empty if valid). `chains` collects chain targets. */
function effectProblems(effect, label, chains) {
  if (!isPlainObject(effect)) return [`${label}: an effect must be an object`];
  const keys = Object.keys(effect);
  if (keys.length !== 1) return [`${label}: an effect has exactly one key, got ${keys.length}`];
  const [kind] = keys;
  const v = effect[kind];
  switch (kind) {
    case 'items': {
      if (!isPlainObject(v) || Object.keys(v).length === 0) return [`${label}: items must name at least one item`];
      const problems = [];
      for (const [id, n] of Object.entries(v)) {
        if (!itemDef(id)) problems.push(`${label}: unknown item ${id}`);
        if (!Number.isInteger(n) || n === 0) problems.push(`${label}: items ${id} must be a non-zero integer`);
      }
      return problems;
    }
    case 'heal': case 'damage': case 'reveal':
      return intAtLeast(v, 1) ? [] : [`${label}: ${kind} must be an integer >= 1`];
    case 'wake':
      return Number.isInteger(v) && v !== 0 ? [] : [`${label}: wake must be a non-zero integer`];
    case 'battle': {
      if (!isPlainObject(v) || !Array.isArray(v.enemies) || v.enemies.length === 0) return [`${label}: battle needs a non-empty enemies list`];
      const problems = [];
      for (const id of v.enemies) if (!Object.hasOwn(ENEMY_TYPES, id)) problems.push(`${label}: battle has unknown enemy ${id}`);
      if (v.modifiers !== undefined && (!Array.isArray(v.modifiers) || v.modifiers.length === 0 || !v.modifiers.every((m) => BATTLE_MODIFIER_IDS.includes(m)) || new Set(v.modifiers).size !== v.modifiers.length)) problems.push(`${label}: battle modifiers must be terms of a fight (data/battleModifiers.js), each once`);
      for (const k of Object.keys(v)) if (k !== 'enemies' && k !== 'modifiers') problems.push(`${label}: battle has unknown field ${k}`);
      return problems;
    }
    case 'card':
      return isChargedCard(v) ? [] : [`${label}: unknown charged card ${v}`];
    case 'blueprint':
      return v === true ? [] : [`${label}: blueprint must be true`];
    case 'teach':
      return v === true ? [] : [`${label}: teach must be true`];
    case 'glyph': case 'inscription': case 'pass': case 'lift': case 'home':
      return v === true ? [] : [`${label}: ${kind} must be true`];
    case 'spawn':
      return Object.hasOwn(ENEMY_TYPES, v) ? [] : [`${label}: spawn has unknown enemy ${v}`];
    case 'chain':
      if (!isId(v)) return [`${label}: chain must be an event id`];
      chains.push(v);
      return [];
    case 'reward':
      return REWARD_POOLS.includes(v) ? [] : [`${label}: unknown reward pool ${v}`];
    case 'relic':
      return relicDef(v) ? [] : [`${label}: unknown relic ${v}`];
    case 'study':
      return anomalyDef(v) ? [] : [`${label}: study must name an anomaly kind`];
    case 'lead':
      return leadDef(v) ? [] : [`${label}: unknown lead ${v}`];
    case 'lore':
      return loreDef(v) && !loreDef(v).setPiece ? [] : [`${label}: unknown lore fragment ${v}`];
    default:
      return [`${label}: unknown effect ${kind}`];
  }
}

/** Problems with one outcome (empty if valid). */
function outcomeProblems(outcome, label, requires, chains) {
  if (!isPlainObject(outcome)) return [`${label}: an outcome must be an object`];
  const problems = [];
  if (!intAtLeast(outcome.weight, 1)) problems.push(`${label}: weight must be an integer >= 1`);
  if (outcome.text !== undefined && !isText(outcome.text)) problems.push(`${label}: text must be non-empty when given`);
  if (!Array.isArray(outcome.effects)) return [...problems, `${label}: effects must be a list (empty for nothing)`];
  const before = chains.length;
  const taken = {};
  outcome.effects.forEach((e, i) => {
    problems.push(...effectProblems(e, `${label} effect ${i + 1}`, chains));
    if (isPlainObject(e) && isPlainObject(e.items)) {
      for (const [id, n] of Object.entries(e.items)) if (Number.isInteger(n) && n < 0) taken[id] = (taken[id] ?? 0) - n;
    }
  });
  if (chains.length - before > 1) problems.push(`${label}: at most one chain per outcome`);
  // W04: a battle or a pick pauses the effects part-way, so a chain must come last to be kept.
  const chainAt = outcome.effects.findIndex((e) => isPlainObject(e) && Object.hasOwn(e, 'chain'));
  if (chainAt >= 0 && chainAt !== outcome.effects.length - 1) problems.push(`${label}: a chain must be the last effect`);
  for (const [id, n] of Object.entries(taken)) {
    const need = requires?.items?.[id] ?? 0;
    if (need < n) problems.push(`${label}: takes ${n} ${id}, but the option only requires ${need}`);
  }
  return problems;
}

/**
 * Problems with one event definition (empty if valid). Checks references
 * to other events (chains) only by shape; validateEventSet checks them
 * against the set.
 */
export function validateEvent(d) {
  return eventProblems(d, []);
}

function eventProblems(d, chains) {
  if (!isPlainObject(d)) return ['an event must be an object'];
  const id = isId(d.id) ? d.id : '(no id)';
  const problems = [];
  if (!isId(d.id)) problems.push('missing or malformed id');
  for (const k of ['title', 'text', 'hint']) if (!isText(d[k])) problems.push(`${id}: missing ${k}`);
  if (!Array.isArray(d.sites) || d.sites.length === 0) problems.push(`${id}: sites must be a non-empty list`);
  else for (const s of d.sites) if (!EVENT_SITES.includes(s)) problems.push(`${id}: unknown site ${s}`);
  if (!Array.isArray(d.tiers) || d.tiers.length === 0) problems.push(`${id}: tiers must be a non-empty list`);
  else for (const t of d.tiers) if (!EVENT_TIERS.includes(t)) problems.push(`${id}: unknown tier ${t}`);
  if (d.countries !== undefined && (!Array.isArray(d.countries) || d.countries.length === 0 || d.countries.some((c) => !COUNTRY_IDS.includes(c)))) problems.push(`${id}: countries must be a non-empty list of countries`);
  if (d.minWake !== undefined && !intAtLeast(d.minWake, 0)) problems.push(`${id}: minWake must be an integer >= 0`);
  if (d.maxWake !== undefined && !intAtLeast(d.maxWake, 0)) problems.push(`${id}: maxWake must be an integer >= 0`);
  if (intAtLeast(d.minWake, 0) && intAtLeast(d.maxWake, 0) && d.maxWake < d.minWake) problems.push(`${id}: maxWake is below minWake`);
  if (d.minExpedition !== undefined && !intAtLeast(d.minExpedition, 2)) problems.push(`${id}: minExpedition must be an integer >= 2`);
  for (const k of ['unique', 'followUp', 'manual', 'heart', 'noLeave']) if (d[k] !== undefined && typeof d[k] !== 'boolean') problems.push(`${id}: ${k} must be true or false`);
  // A heart is a last room: at a site with rooms, and drawn like any room (never unique, a follow-up, manual or a door).
  if (d.heart === true && (d.unique || d.followUp || d.manual || d.puzzle !== undefined || !Array.isArray(d.sites) || d.sites.some((s) => s !== 'ruins' && s !== 'cave'))) problems.push(`${id}: a heart is a plain room of ruins or a cave`);
  // A warden door (systems/script.js): four options that each speak a watchword, the right one first of two outcomes.
  if (d.puzzle !== undefined && d.puzzle !== 'door') problems.push(`${id}: unknown puzzle ${d.puzzle}`);
  if (Array.isArray(d.options)) {
    const spoken = d.options.filter((o) => isPlainObject(o) && o.speak !== undefined);
    if (d.puzzle !== 'door' && spoken.length) problems.push(`${id}: only a door's options speak`);
    if (d.puzzle === 'door') {
      if (d.unique || d.followUp) problems.push(`${id}: a door is neither unique nor a follow-up`);
      if (spoken.map((o) => o.speak).sort().join() !== [...Array(DOOR_CHOICES).keys()].join()) problems.push(`${id}: a door needs one option for each of its ${DOOR_CHOICES} watchwords`);
      if (spoken.some((o) => !Array.isArray(o.outcomes) || o.outcomes.length !== 2 || o.requires !== undefined)) problems.push(`${id}: a speaking option has two outcomes (right, wrong) and no requirements`);
      if (typeof d.text !== 'string' || !d.text.includes('{ring}')) problems.push(`${id}: a door's text must show its {ring}`);
    }
  }
  // W11: an anomaly event names its kind, and only anomaly events do.
  if (d.anomaly !== undefined && !(anomalyDef(d.anomaly) && Array.isArray(d.sites) && d.sites.every((s) => s === 'anomaly'))) problems.push(`${id}: anomaly must name a kind, at anomaly sites only`);
  if (d.anomaly === undefined && Array.isArray(d.sites) && d.sites.includes('anomaly')) problems.push(`${id}: an anomaly event must name its kind`);
  // W07: which travel events a world has met is not recorded, so none can be unique yet.
  if (d.unique === true && Array.isArray(d.sites) && d.sites.includes('travel')) problems.push(`${id}: a travel event cannot be unique yet`);
  // A pass is opened at a pass, and only after a fight for it.
  if (Array.isArray(d.options)) {
    for (const o of d.options) for (const out of (isPlainObject(o) && Array.isArray(o.outcomes) ? o.outcomes : [])) {
      const fx = isPlainObject(out) && Array.isArray(out.effects) ? out.effects : [];
      const at = fx.findIndex((e) => isPlainObject(e) && Object.hasOwn(e, 'pass'));
      if (fx.some(e => isPlainObject(e) && Object.hasOwn(e, 'home')) &&
          (fx.length !== 1 || !['stairOpen', 'stairDescent'].includes(id))) {
        problems.push(`${id}: home must stand alone at the open stair`);
      }
      if (at < 0) continue;
      if (!Array.isArray(d.sites) || d.sites.length !== 1 || d.sites[0] !== 'pass') problems.push(`${id}: only a pass event opens a pass`);
      if (!fx.slice(0, at).some((e) => isPlainObject(e) && Object.hasOwn(e, 'battle'))) problems.push(`${id}: a pass opens after a battle`);
    }
  }
  // Heartfall: a Heart is lifted at a field's heart, by an option that asks for the Wake that opens it and a free hand.
  for (const o of Array.isArray(d.options) ? d.options : []) {
    const lifts = (isPlainObject(o) && Array.isArray(o.outcomes) ? o.outcomes : []).filter((out) => isPlainObject(out) && Array.isArray(out.effects) && out.effects.some((e) => isPlainObject(e) && Object.hasOwn(e, 'lift')));
    if (!lifts.length) continue;
    if (d.anomaly === undefined) problems.push(`${id}: only an anomaly event lifts a Heart`);
    if (lifts.length !== o.outcomes.length || lifts.some((out) => !Object.hasOwn(out.effects[0], 'lift'))) problems.push(`${id}: a lift is the first effect of every outcome of its option`);
    if (!isPlainObject(o.requires) || !intAtLeast(o.requires.minWake, 1) || o.requires.noHeart !== true) problems.push(`${id}: a lift requires minWake and noHeart`);
  }
  // W12: a lead's site is only ever its own place.
  if (Array.isArray(d.sites) && d.sites.includes('lead') && d.sites.length !== 1) problems.push(`${id}: a lead event is at a lead site only`);
  if (d.weight !== undefined && !intAtLeast(d.weight, 1)) problems.push(`${id}: weight must be an integer >= 1`);
  if (!Array.isArray(d.options) || d.options.length === 0 || d.options.length > (d.puzzle === 'door' ? DOOR_CHOICES + 1 : MAX_OPTIONS)) {
    problems.push(`${id}: options must be a list of 1-${MAX_OPTIONS}`);
    return problems;
  }
  let open = 0;
  d.options.forEach((o, i) => {
    const label = `${id} option ${i + 1}`;
    if (!isPlainObject(o)) { problems.push(`${label}: must be an object`); return; }
    if (!isText(o.label)) problems.push(`${label}: missing label`);
    problems.push(...requirementProblems(o.requires, label));
    if (o.requires === undefined) open++;
    if (o.risk !== undefined && !isText(o.risk)) problems.push(`${label}: risk must be non-empty when given`);
    if (!Array.isArray(o.outcomes) || o.outcomes.length === 0) { problems.push(`${label}: outcomes must be a non-empty list`); return; }
    if (o.outcomes.length > 1 && o.risk === undefined) problems.push(`${label}: a gamble (more than one outcome) must say its risk`);
    o.outcomes.forEach((out, j) => problems.push(...outcomeProblems(out, `${label} outcome ${j + 1}`, isPlainObject(o.requires) ? o.requires : undefined, chains)));
  });
  if (open === 0) problems.push(`${id}: needs at least one option with no requirements`);
  return problems;
}

/** The chain targets an event names, in order. */
export function chainsOf(d) {
  const chains = [];
  eventProblems(d, chains);
  return chains;
}

/**
 * Problems with a whole set of events (empty if valid): each event, unique
 * ids, every chain names an event in the set that is a follow-up, every
 * follow-up is reached by some chain, and no chain loops.
 */
export function validateEventSet(defs) {
  if (!Array.isArray(defs)) return ['an event set must be a list'];
  const problems = [];
  const byId = new Map();
  for (const d of defs) {
    problems.push(...validateEvent(d));
    if (isPlainObject(d) && isId(d.id)) {
      if (byId.has(d.id)) problems.push(`${d.id}: duplicate id`);
      byId.set(d.id, d);
    }
  }
  const edges = new Map();
  const reached = new Set();
  for (const [id, d] of byId) {
    const targets = chainsOf(d);
    edges.set(id, targets);
    for (const t of targets) {
      reached.add(t);
      const target = byId.get(t);
      if (!target) problems.push(`${id}: chains to unknown event ${t}`);
      else if (target.followUp !== true) problems.push(`${id}: chains to ${t}, which is not a follow-up`);
    }
  }
  for (const [id, d] of byId) if (d.followUp === true && !reached.has(id)) problems.push(`${id}: follow-up that no event chains to`);
  // Loops: depth-first search over chain edges.
  const state = new Map(); // id -> 1 visiting, 2 done
  const visit = (id, path) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) { problems.push(`chain loop: ${[...path, id].join(' -> ')}`); return; }
    state.set(id, 1);
    for (const t of edges.get(id) ?? []) if (byId.has(t)) visit(t, [...path, id]);
    state.set(id, 2);
  };
  for (const id of byId.keys()) visit(id, []);
  return problems;
}

/** Deep-freeze an event definition in place and return it. */
function deepFreeze(v) {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const x of Object.values(v)) deepFreeze(x);
  }
  return v;
}

/**
 * Build a frozen event set from definitions, refusing an invalid one.
 * @returns {{ list: readonly object[], byId: Readonly<Record<string, object>> }}
 */
export function createEventSet(defs) {
  const problems = validateEventSet(defs);
  if (problems.length) throw new RangeError(`invalid event set:\n  ${problems.join('\n  ')}`);
  const list = Object.freeze(defs.map(deepFreeze));
  return Object.freeze({ list, byId: Object.freeze(Object.fromEntries(list.map((d) => [d.id, d]))) });
}

/**
 * The game's events, one file per site kind under data/events/: the ruins
 * (W03, deep ruins W08), travel events (W07, filled out by W08), and
 * camps, chests, shrines and caves (W08), anomaly hearts (W11), and the
 * lore events and lead sites (W12). Every task adds to this one set.
 */
export const EVENTS = createEventSet([
  ...RUINS_EVENTS, ...CAMP_EVENTS, ...CHEST_EVENTS, ...SHRINE_EVENTS, ...CAVE_EVENTS, ...ANOMALY_EVENTS, ...LORE_EVENTS, ...LEAD_EVENTS, ...TRAVEL_EVENTS, ...SCRIPT_EVENTS, ...PASS_EVENTS, ...LATER_EVENTS, ...INSIDE_EVENTS, ...LAIR_EVENTS, ...LOOKOUT_EVENTS, ...COUNTRY_EVENTS,
]);
