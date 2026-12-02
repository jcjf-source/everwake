/**
 * Relics in the game (W04; design: docs/EXPLORATION_REWORK.md §7.2).
 *
 *   game.player.relics = [{ id, slotted }]   the relics carried, in the order found
 *   game.progress.knownRelics = [id]         relics whose catch is known, in this world
 *
 * - **Carried and slotted.** A relic does something only while slotted, and
 *   at most RELIC_SLOTS are. A relic found goes into a free slot if there
 *   is one, else it is carried. Slotting and unslotting are the
 *   `slotRelic { index, relic, slotted }` action (core/actions.js; cost 0,
 *   like dropping a card: logged and saved, but not a turn). Each relic is
 *   carried at most once (reward picks never offer one you carry).
 * - **Endings** (systems/expedition.js): relics are expedition state like
 *   the pack. A return keeps them; a defeat loses them, slotted or not.
 * - **Unidentified.** A relic shows its upside only; its catch is "???"
 *   until one of its catch rules (data/relics.js `catchRules`) first
 *   applies (`noteRule` → a `relicRevealed` event), and from then on every
 *   copy of it in this world is known (`knownRelics`, which survives death).
 *   Studying a relic at the sanctuary (W13) will reveal it too.
 * - **Rules.** `relicRule(game, rule)` is what the slotted relics say about
 *   one rule (data/relics.js RELIC_RULES), for the systems that apply them:
 *   reward picks (systems/rewards.js), battles (systems/battleFlow.js and
 *   systems/battle.js), healing items (systems/items.js) and found cards
 *   (systems/pouch.js).
 *
 * Simulation only (no DOM).
 */
import { isRelicOpen } from './ledger.js';
import { RELICS, RELIC_IDS, RELIC_SLOTS, relicDef, RELIC_FLAGS } from '../data/relics.js';
import { researchEffect } from './tools.js';

const list = (game) => {
  if (!Array.isArray(game.player.relics)) game.player.relics = [];
  return game.player.relics;
};

/** A copy of the relics carried: `[{ id, slotted }]`. */
export const relicList = (game) => (game.player.relics ?? []).map((r) => ({ id: r.id, slotted: r.slotted }));

/** The ids of the slotted relics, in carried order. */
export const slottedRelics = (game) => (game.player.relics ?? []).filter((r) => r.slotted).map((r) => r.id);

/** Is relic `id` carried (slotted or not)? */
export const carriesRelic = (game, id) => (game.player.relics ?? []).some((r) => r.id === id);

/** How many relic slots the player has: RELIC_SLOTS, and one more per level of the Relic case (W13, systems/tools.js). */
export const relicSlotsOf = (game) => RELIC_SLOTS + researchEffect(game, 'relicSlots');

/** Is the catch of relic `id` known in this world? */
export const isRelicKnown = (game, id) => (game.progress?.knownRelics ?? []).includes(id);

/**
 * What the slotted relics say about `rule`: the sum for a number rule, true
 * for a flag any of them sets, the union for `halfHeal` (a list of item
 * ids). Absent: 0, false or [].
 */
export function relicRule(game, rule) {
  const ids = slottedRelics(game);
  let out = rule === 'halfHeal' ? [] : null;
  for (const id of ids) {
    const v = RELICS[id].rules[rule];
    if (v === undefined) continue;
    if (Array.isArray(v)) out = [...new Set([...out, ...v])];
    else if (typeof v === 'number') out = (out ?? 0) + v;
    else out = out || v;
  }
  if (out === null) return RELIC_FLAGS.includes(rule) ? false : 0;
  return out;
}

/** Is `rule` one of the slotted relic `id`'s catch rules? */
const isCatch = (id, rule) => RELICS[id].catchRules.includes(rule);

/**
 * A catch rule has just applied: every slotted relic whose catch it is
 * becomes known. Returns the `relicRevealed { relic }` events (none if they
 * were all known already).
 */
export function noteRule(game, rule) {
  const events = [];
  for (const id of slottedRelics(game)) {
    if (!isCatch(id, rule) || !Object.hasOwn(RELICS[id].rules, rule)) continue;
    const e = revealRelic(game, id);
    if (e) events.push(e);
  }
  return events;
}

/** Make relic `id`'s catch known: a `relicRevealed` event, or null if it already was. */
export function revealRelic(game, id) {
  if (!relicDef(id) || isRelicKnown(game, id)) return null;
  if (!Array.isArray(game.progress.knownRelics)) game.progress.knownRelics = [];
  game.progress.knownRelics.push(id);
  return { type: 'relicRevealed', relic: id };
}

/**
 * A relic found (a reward pick, a `relic` effect): carried, and slotted if
 * a slot is free. Returns the `relicFound { relic, slotted, …where }` event.
 * Finding one already carried is a bug (picks never offer it).
 */
export function gainRelic(game, id, where = {}) {
  if (!relicDef(id)) throw new Error(`gainRelic: unknown relic ${id}`);
  if (carriesRelic(game, id)) throw new Error(`gainRelic: ${id} is already carried`);
  const slotted = slottedRelics(game).length < relicSlotsOf(game);
  list(game).push({ id, slotted });
  if (slotted) applyRelicHealth(game, id, true);
  return { type: 'relicFound', relic: id, slotted, ...where };
}

/** Has the pass out of this land been opened (its guardian beaten)? It is spent like any site (world/worldChanges.js). */
export function isPassOpen(game) {
  const at = game.world?.pass?.at;
  return !!at && game.changes.poiUsesTaken(at) > 0;
}

/**
 * Relic ids not carried, in RELIC_IDS order (what a reward pick can still offer). Relics the Company's
 * Ledger holds back (data/ledger.js HELD_RELICS) only once it has opened them. A guardian's own relic
 * is among them only once its pass is open: until then it is found nowhere else.
 */
export const relicsNotCarried = (game) => RELIC_IDS.filter((id) => !carriesRelic(game, id) && (!RELICS[id].guardian || isPassOpen(game)) && isRelicOpen(game, id));

/**
 * May the relic at `index` be slotted (`slotted: true`) or unslotted
 * (`false`)? `relic`, if given, must be its id (a stale button names the
 * relic it showed). Refusals: `noRelic`, `badAction`, `already` (it is
 * already so), `slotsFull`.
 */
export function checkSlotRelic(game, index, relic, slotted) {
  const carried = game.player.relics ?? [];
  if (!Number.isInteger(index) || index < 0 || index >= carried.length) return { ok: false, reason: 'noRelic' };
  if (relic !== undefined && carried[index].id !== relic) return { ok: false, reason: 'noRelic' };
  if (typeof slotted !== 'boolean') return { ok: false, reason: 'badAction' };
  if (carried[index].slotted === slotted) return { ok: false, reason: 'already' };
  if (slotted && slottedRelics(game).length >= relicSlotsOf(game)) return { ok: false, reason: 'slotsFull' };
  return { ok: true };
}

/**
 * W10: a relic with `maxHealth` (the Iron Seed) slotted or unslotted
 * changes maximum health at once. Slotting doesn't heal; unslotting keeps
 * health within the new maximum (never below 1).
 */
function applyRelicHealth(game, id, slotted) {
  const n = RELICS[id].rules.maxHealth ?? 0;
  if (!n) return;
  const p = game.player;
  p.maxHealth = Math.max(1, p.maxHealth + (slotted ? n : -n));
  p.health = Math.max(1, Math.min(p.health, p.maxHealth));
}

/** The `slotRelic` action's effect (checked): `[{ type: 'relicSlotted', relic, slotted, index }]`. */
export function slotRelic(game, index, slotted) {
  const r = list(game)[index];
  r.slotted = slotted;
  applyRelicHealth(game, r.id, slotted);
  return [{ type: 'relicSlotted', relic: r.id, slotted, index }];
}

/** Lose every relic carried (a defeat). */
export function clearRelics(game) {
  game.player.relics = [];
}

/** Problem with saved relics (a list of `{ id, slotted }`), or null. */
export function relicsProblem(relics, slots = RELIC_SLOTS) {
  if (!Array.isArray(relics)) return 'the relics must be a list';
  const seen = new Set();
  let slotted = 0;
  for (const r of relics) {
    if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).length !== 2) return 'a relic must be { id, slotted }';
    if (!relicDef(r.id)) return `unknown relic ${r.id}`;
    if (typeof r.slotted !== 'boolean') return `relic ${r.id} must say whether it is slotted`;
    if (seen.has(r.id)) return `relic ${r.id} is carried twice`;
    seen.add(r.id);
    if (r.slotted) slotted++;
  }
  if (slotted > slots) return `more than ${slots} relics are slotted`;
  return null;
}

/** Problem with saved known relics (a list of relic ids, each once), or null. */
export function knownRelicsProblem(known) {
  if (!Array.isArray(known)) return 'the known relics must be a list';
  if (new Set(known).size !== known.length) return 'a known relic is listed twice';
  for (const id of known) if (!relicDef(id)) return `unknown relic ${id} is known`;
  return null;
}
