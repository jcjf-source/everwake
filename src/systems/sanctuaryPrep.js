/**
 * Sanctuary Armory, Forge & repeatable Insight Requisitions (Pass 3).
 *
 * All actions here run between expeditions (`expedition.status !== 'active'`),
 * cost no turn, mutate existing saveable state (`inventory`, `pouch`,
 * `relics`, `progress.insight`, `progress.honedMastery`), and require zero
 * save-format version changes.
 *
 * Simulation only (no DOM).
 */
import { ITEMS, SLOTS, itemDef, slotOf, gearKey, sortItems } from '../data/items.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS, MAX_AFFIXES, MAX_PREFIXES, MAX_SUFFIXES } from '../data/gearAffixes.js';
import { battleCardDef, canHone } from '../data/battleCards.js';
import { hashInts } from '../core/rng.js';
import { STARTING_KIT } from '../entities/player.js';
import { addItem, countOf, equip, equippedIn, removeItem, unequip } from './inventory.js';
import { checkEquip, checkUnequip, equipItem, unequipSlot } from './items.js';
import { addCard, checkAddCard, fullChargesOf } from './pouch.js';
import { checkSlotRelic, isRelicKnown, relicList, relicSlotsOf, slotRelic } from './relics.js';
import { sealsOf } from './keepers.js';
import { masteredTechniques, isMastered, isHonedForGood } from './deck.js';

const onExpedition = (game) => game.expedition?.status === 'active';

/** Affixes skipped when tempering a spell staff so it never gains dead blade affixes. */
const SKIP_TEMPER = Object.freeze({ ashStaff: Object.freeze(['keen', 'serrated']), wardensRod: Object.freeze(['keen', 'serrated']) });

export const TEMPER_COST = Object.freeze({ insight: 20, stone: 2, wood: 1 });

/**
 * Repeatable Sanctuary Insight Requisitions: perpetual Insight sinks that work
 * after both a return and a defeat.
 */
export const REQUISITIONS = Object.freeze([
  Object.freeze({
    id: 'materials',
    name: 'Requisition supplies',
    about: 'Take 3 wood, 3 stone and 2 herbs from the sanctuary stores.',
    cost: 15,
  }),
  Object.freeze({
    id: 'smokeBomb',
    name: 'Pack a Smoke Bomb',
    about: 'Put a fresh Smoke Bomb (1 use) onto your combat belt.',
    cost: 10,
    card: 'smokeBomb',
  }),
  Object.freeze({
    id: 'herbalSurge',
    name: 'Pack a Herbal Surge',
    about: 'Put a fresh Herbal Surge (2 uses) onto your combat belt.',
    cost: 15,
    card: 'herbalSurge',
  }),
  // The pouch's better cards, for insight: an answer packed for the fight you mean to pick (2026-12-18).
  Object.freeze({
    id: 'wardStone',
    name: 'Pack a Ward Stone',
    about: 'Put a fresh Ward Stone (2 uses: Ward 6, costs nothing) onto your combat belt.',
    cost: 25,
    card: 'wardStone',
  }),
  Object.freeze({
    id: 'keenOil',
    name: 'Pack a Keen Oil',
    about: 'Put a fresh Keen Oil (2 uses: 2 Might, costs nothing) onto your combat belt.',
    cost: 30,
    card: 'keenOil',
  }),
  Object.freeze({
    id: 'sleepDust',
    name: 'Pack a Sleep Dust',
    about: 'Put a fresh Sleep Dust (2 uses: an enemy sleeps through its next turn) onto your combat belt.',
    cost: 30,
    card: 'sleepDust',
  }),
  Object.freeze({
    id: 'honeMastery',
    name: 'Sharpen a mastered technique',
    about: 'Permanently hone your next un-honed mastered technique to rank II.',
    cost: 35,
  }),
]);

// ---------------------------------------------------------------- armory (equip / unequip / relics)

/** Equip carried gear `item` at the sanctuary (between expeditions). */
export function equipAtSanctuary(game, item) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  const v = checkEquip(game, item);
  if (!v.ok) return v;
  const [event] = equipItem(game, item);
  return { ok: true, event };
}

/** Unequip worn `slot` at the sanctuary (between expeditions). */
export function unequipAtSanctuary(game, slot) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  const v = checkUnequip(game, slot);
  if (!v.ok) return v;
  const [event] = unequipSlot(game, slot);
  return { ok: true, event };
}

/** Slot or unslot carried relic `index` (`id`) at the sanctuary (between expeditions). */
export function slotRelicAtSanctuary(game, index, id, slotted) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  const v = checkSlotRelic(game, index, id, slotted);
  if (!v.ok) return v;
  const [event] = slotRelic(game, index, slotted);
  return { ok: true, event };
}

// ---------------------------------------------------------------- forge (salvage & temper)

/** What salvaging carried gear `id` yields: `{ wood, stone, insight }`, or null if not gear. */
export function salvageYieldOf(id) {
  const def = itemDef(id);
  if (!def || !SLOTS.includes(def.kind)) return null;
  // (A legendary carries no affixes: it breaks down as richly as a piece with six levels; a piece the land made, four.)
  const levels = def.legendary ? 6 : def.wonder ? 4 : (def.affixes ?? []).reduce((n, a) => n + a.level, 0);
  return { wood: 1, stone: 1 + Math.min(2, levels), insight: 3 + levels * 3 };
}

/** The gear every wanderer is given again when they set out without it (systems/expedition.js resupply). */
const GIVEN = Object.values(STARTING_KIT.equipped);

/** Can carried gear `id` be salvaged now? Not the starting kit: it comes back for nothing, so it is worth nothing (`startingKit`). */
export function checkSalvage(game, id) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  const yieldOf = salvageYieldOf(id);
  if (!yieldOf) return { ok: false, reason: 'notEquipment' };
  if (GIVEN.includes(id)) return { ok: false, reason: 'startingKit' };
  if (countOf(game.player.inventory, id) < 1) return { ok: false, reason: 'noItem' };
  return { ok: true, yield: yieldOf };
}

/** Break down one carried spare gear piece into materials and Insight. */
export function salvageAtSanctuary(game, id) {
  const v = checkSalvage(game, id);
  if (!v.ok) return v;
  removeItem(game.player.inventory, id, 1);
  addItem(game.player.inventory, 'wood', v.yield.wood);
  addItem(game.player.inventory, 'stone', v.yield.stone);
  game.progress.insight += v.yield.insight;
  return { ok: true, event: { type: 'salvaged', item: id, ...v.yield, insightTotal: game.progress.insight } };
}

/** Compute the tempered next item id for worn piece `id`, or null if already maxed. */
export function nextTemperedId(id, seed = 1) {
  const def = itemDef(id);
  // (A legendary, or a piece the land made, carries nothing, so there is nothing to temper.)
  if (!def || !SLOTS.includes(def.kind) || def.legendary || def.wonder) return null;
  const base = def.base ?? def.id;
  const kind = ITEMS[base].kind;
  const affixes = (def.affixes ?? []).map((a) => ({ id: a.id, level: a.level }));

  // First, try upgrading the lowest-level existing affix that isn't maxed.
  const upgradable = affixes
    .filter((a) => a.level < GEAR_AFFIXES[a.id].levels.length)
    .sort((a, b) => a.level - b.level || GEAR_AFFIX_IDS.indexOf(a.id) - GEAR_AFFIX_IDS.indexOf(b.id));
  if (upgradable.length > 0) {
    upgradable[0].level += 1;
    return gearKey(base, affixes);
  }

  // Otherwise, try adding a new fitting affix if the piece has room.
  if (affixes.length >= MAX_AFFIXES) return null;
  const skip = SKIP_TEMPER[base] ?? [];
  const prefixCount = affixes.filter((a) => GEAR_AFFIXES[a.id].place === 'prefix').length;
  const suffixCount = affixes.filter((a) => GEAR_AFFIXES[a.id].place === 'suffix').length;
  const open = GEAR_AFFIX_IDS.filter((aid) => {
    const a = GEAR_AFFIXES[aid];
    // Tempering adds number affixes only: a rider or a link is found, never made.
    if (a.kind || !a.slots.includes(kind) || skip.includes(aid)) return false;
    if (affixes.some((x) => x.id === aid)) return false;
    return a.place === 'prefix' ? prefixCount < MAX_PREFIXES : suffixCount < MAX_SUFFIXES;
  });
  if (!open.length) return null;
  const pick = open[hashInts(seed >>> 0, affixes.length + 1, base.length) % open.length];
  affixes.push({ id: pick, level: 1 });
  return gearKey(base, affixes);
}

function temperPreview(game, item) {
  return nextTemperedId(item, (game.world?.seedNumber ?? 1) ^ ((game.expedition?.number ?? 1) * 31));
}

/** Can worn gear in `slot` be tempered right now? */
export function checkTemper(game, slot) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  if (!SLOTS.includes(slot)) return { ok: false, reason: 'badSlot' };
  const current = equippedIn(game.player.inventory, slot);
  if (!current) return { ok: false, reason: 'emptySlot' };
  const next = temperPreview(game, current);
  if (!next) return { ok: false, reason: 'maxed' };
  if ((game.progress?.insight ?? 0) < TEMPER_COST.insight) return { ok: false, reason: 'tooCostly', need: TEMPER_COST.insight };
  if (countOf(game.player.inventory, 'stone') < TEMPER_COST.stone || countOf(game.player.inventory, 'wood') < TEMPER_COST.wood) {
    return { ok: false, reason: 'noMaterials' };
  }
  return { ok: true, current, next, cost: TEMPER_COST };
}

/** Temper the worn piece in `slot` into its upgraded `gearKey`. */
export function temperAtSanctuary(game, slot) {
  const v = checkTemper(game, slot);
  if (!v.ok) return v;
  game.progress.insight -= v.cost.insight;
  removeItem(game.player.inventory, 'stone', v.cost.stone);
  removeItem(game.player.inventory, 'wood', v.cost.wood);
  game.player.inventory.equipped[slot] = v.next;
  return { ok: true, event: { type: 'tempered', slot, from: v.current, to: v.next, cost: v.cost } };
}

// ---------------------------------------------------------------- repeatable Insight requisitions

/** The next mastered technique eligible to be honed for good, or null. */
export function nextHonableMastery(game) {
  return masteredTechniques(game).find((id) => canHone(id) && !isHonedForGood(game, id)) ?? null;
}

/**
 * The Insight stone offers the first eligible technique. The Armoury names
 * one explicitly, so a stale choice must never spend insight on another.
 */
export function checkRequisition(game, id, target) {
  if (onExpedition(game)) return { ok: false, reason: 'onExpedition' };
  const def = REQUISITIONS.find((r) => r.id === id);
  if (!def) return { ok: false, reason: 'unknown' };
  let technique;
  if (def.id === 'honeMastery') {
    technique = target === undefined ? nextHonableMastery(game) : target;
    if (target === undefined && !technique) return { ok: false, reason: 'noneToHone' };
    if (!isMastered(game, technique)) return { ok: false, reason: 'notMastered' };
    if (!canHone(technique)) return { ok: false, reason: 'cannotHone' };
    if (isHonedForGood(game, technique)) return { ok: false, reason: 'alreadyHoned' };
    if (!sealsOf(game).won) return { ok: false, reason: 'keeperRequired' };
  }
  if ((game.progress?.insight ?? 0) < def.cost) return { ok: false, reason: 'tooCostly', cost: def.cost };
  if (def.card && !checkAddCard(game, def.card).ok) return { ok: false, reason: 'pouchFull' };
  return technique ? { ok: true, def, technique } : { ok: true, def };
}

/** Spend Insight on repeatable requisition `id`. */
export function buyRequisition(game, id, target) {
  const v = checkRequisition(game, id, target);
  if (!v.ok) return v;
  const { def } = v;
  game.progress.insight -= def.cost;
  if (def.id === 'materials') {
    addItem(game.player.inventory, 'wood', 3);
    addItem(game.player.inventory, 'stone', 3);
    addItem(game.player.inventory, 'herbs', 2);
    return { ok: true, event: { type: 'requisitioned', id, cost: def.cost, items: { wood: 3, stone: 3, herbs: 2 } } };
  }
  if (def.card) {
    addCard(game, def.card, fullChargesOf(game, def.card));
    game.progress.prepared = { ...(game.progress.prepared ?? {}), [def.card]: (game.progress.prepared?.[def.card] ?? 0) + 1 };
    return { ok: true, event: { type: 'requisitioned', id, cost: def.cost, card: def.card, charges: fullChargesOf(game, def.card) } };
  }
  if (def.id === 'honeMastery') {
    const { technique } = v;
    game.progress.honedMastery = [...(game.progress.honedMastery ?? []), technique];
    return { ok: true, event: { type: 'requisitioned', id, cost: def.cost, technique } };
  }
  return { ok: false, reason: 'unknown' };
}

// ---------------------------------------------------------------- views

/** A hone on one mastered technique, including when it costs more than we have. */
export function honeMasteryView(game, id) {
  if (id === undefined) return null;
  const check = checkRequisition(game, 'honeMastery', id);
  if (!check.ok && check.reason !== 'tooCostly') return null;
  const cost = check.ok ? check.def.cost : check.cost;
  return { cost, shortfall: Math.max(0, cost - game.progress.insight) };
}

/** View of repeatable Insight requisitions for the Sanctuary Insight tab. */
export function requisitionView(game) {
  return REQUISITIONS.map((def) => {
    const check = checkRequisition(game, def.id);
    const target = def.id === 'honeMastery' ? nextHonableMastery(game) : null;
    const detail = def.id === 'honeMastery' && target
      ? `Hone ${battleCardDef(target)?.name ?? target} for good.`
      : def.about;
    return { id: def.id, name: def.name, detail, cost: def.cost, target, check };
  });
}

/** View of Armory & Forge (worn slots, spare gear, carried relics) for the Sanctuary Prepare tab. */
export function armoryView(game) {
  const inv = game.player.inventory;
  const worn = SLOTS.map((slot) => {
    const item = equippedIn(inv, slot);
    return {
      slot, item, def: item ? itemDef(item) : null,
      temper: checkTemper(game, slot),
      preview: item ? temperPreview(game, item) : null,
      unequip: onExpedition(game) ? { ok: false, reason: 'onExpedition' } : checkUnequip(game, slot),
    };
  });
  const carried = sortItems(Object.keys(inv.items).filter((id) => countOf(inv, id) > 0 && !!slotOf(id))).map((id) => ({
    item: id, def: itemDef(id), count: countOf(inv, id),
    equip: onExpedition(game) ? { ok: false, reason: 'onExpedition' } : checkEquip(game, id),
    salvage: checkSalvage(game, id),
  }));
  const relics = relicList(game).map((r, index) => ({
    index, id: r.id, slotted: r.slotted, known: isRelicKnown(game, r.id),
    check: onExpedition(game) ? { ok: false, reason: 'onExpedition' } : checkSlotRelic(game, index, r.id, !r.slotted),
  }));
  return { worn, carried, relics, relicSlots: relicSlotsOf(game) };
}
