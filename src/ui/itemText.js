/**
 * Text for items: names, the HUD inventory line, item events (use, equip,
 * unequip), refusals, and the inventory panel's lines and buttons. Pure;
 * unit tested, and mirrored by the browser check
 * (tools/browser/check-world.mjs).
 */
import { ITEMS, SLOTS, itemDef, sortItems, attackVerbOf, skillOf, rarityOf } from '../data/items.js';
import { battleCardDef } from '../data/battleCards.js';
import { GEAR_RULES, GEAR_AFFIXES, affixKind } from '../data/gearAffixes.js';
import { RESOURCE_KINDS } from '../data/resources.js';
import { WILDSONGS } from '../data/wildsongs.js';
import { countOf } from '../systems/inventory.js';

const lower = (s) => s[0].toLowerCase() + s.slice(1);

/** The item's name in running text, for `n` of it: "herbs", "healing potion", "2 healing potions" (without the number). */
export function itemNoun(id, n = 1) {
  const d = itemDef(id);
  if (!d) return id;
  return lower(n === 1 ? d.name : d.plural ?? d.name);
}

/** "3 stone, 1 healing potion" in item order (POI finds, enemy loot). */
export function describeBundle(bundle) {
  return sortItems(Object.keys(bundle).filter((id) => bundle[id] > 0 && itemDef(id))).map((id) => `${bundle[id]} ${itemNoun(id, bundle[id])}`).join(', ');
}

/**
 * The riders', links' and legendaries' rules (data/gearAffixes.js ONCE_RULES) as full lines, by rule, for a
 * button's toast and aria-label, the Pack, the Armory and loot popups (docs/COMBAT_OVERHAUL.md §7).
 */
const RULE_LINES_DEF = {
  attackBleed: (n) => `Attack past block adds Bleed ${n} to an enemy that isn’t bleeding.`,
  attackBurn: (n) => `Attack past block adds Burn ${n}.`,
  attackExpose: (n) => `Attack Exposes the enemy for ${n} ${n === 1 ? 'turn' : 'turns'}.`,
  attackReach: () => 'Attack can’t be countered.',
  attackStagger: (n) => `Attack deals ${n} more to a Staggered enemy.`,
  guardFirst: (n) => `Guard gives ${n} more block if you hold none.`,
  guardWard: (n) => `Guard also gives Ward ${n}.`,
  guardGlow: (n) => `Guard gives ${n} more Glow.`,
  glowStart: (n) => `Start each fight with ${n} more Glow.`,
  skillKillGlow: (n) => `Skill gives back ${n} Glow if it kills.`,
  guardSpend: (n) => `Guard spends 2 Glow, if you have it, for ${n} more block.`,
  attackSpend: (n) => `Attack spends 2 Glow, if you have it, to deal ${n} more.`,
  skillWard: (n) => `Your Skill also gives Ward ${n}.`,
  guardCharge: (n) => `Guard gives ${n} more block while an enemy shows a charge or a heavy blow.`,
  skillCheap: (n) => `Your Skill costs ${n} less Glow.`,
  skillEdge: (n) => `Your Skill deals ${n} more on its first hit.`,
  skillDraw: (n) => `Your Skill draws ${n === 1 ? 'a card' : `${n} cards`}.`,
  guardFree: (n) => `After you Guard, your next card this turn costs ${n} less and doesn’t count.`,
  attackEdge: (n) => `After you Attack, your next striking card this turn deals ${n} more on its first hit.`,
  secondGlow: (n) => `Your second card each turn gives ${n} Glow if it cost 2 or more.`,
  skillBrace: (n) => `After your Skill, your next block card this turn gives ${n} more block.`,
  skillWick: (n) => `After your Skill, your next striking card this turn deals ${n === 1 ? '1' : n} more for each Glow you hold (up to 4).`,
  guardParry: () => 'After you Guard, the next blow back at you this turn misses.',
  secondEdge: (n) => `Your second card each turn deals ${n} more on its first hit, if it strikes.`,
  guardSpare: () => 'After you Guard, your next card this turn doesn’t count towards your two.',
  bothHands: () => 'Use Attack and Guard in one turn, but neither gives Glow.',
  steadyGlow: () => 'You don’t lose Glow when hurt.',
  cardsMore: (n) => `Play ${2 + n} cards a turn.`,
  drawLess: (n) => `Draw ${n === 1 ? 'one' : n} fewer.`,
  keepMore: () => 'Keep two cards; the second doesn’t cost a draw.',
  spellAttack: (n) => `Your Attack is a spell of ${n} power (Focus adds; armour and counters don’t apply).`,
};
export const RULE_LINES = Object.freeze(RULE_LINES_DEF);

/**
 * The riders and links on a piece (data/gearAffixes.js `kind`), in id order: `[{ id, kind, name, short, rule, line }]`
 * (`rule`: the number rule it gives; `line`: the full sentence). `[]` for none, or for what is not gear.
 */
export function ridersOf(id) {
  return (itemDef(id)?.affixes ?? []).filter((a) => affixKind(a.id) !== 'number').map((a) => {
    const d = GEAR_AFFIXES[a.id];
    const [rule, n] = Object.entries(d.levels[0].rules)[0];
    return { id: a.id, kind: d.kind, name: d.name, short: d.short, rule, line: RULE_LINES[rule](n) };
  });
}

/** How rare a piece of gear is, as a word for a row ("Rare", "Legendary"), or '' for a common piece or what is not gear. */
export const rarityWord = (id) => { const r = rarityOf(id); return r && r !== 'common' ? r[0].toUpperCase() + r.slice(1) : ''; };

/** A passive effect of gear in words, by rule (data/gearAffixes.js GEAR_RULES). */
const RULE_TEXT = Object.freeze({
  energy: (n) => `+${n} energy each turn`,
  firstQuick: (n) => (n === 1 ? 'your first card each fight doesn’t count' : `your first ${n} cards each fight don’t count`),
  draw: (n) => `+${n} ${n === 1 ? 'card' : 'cards'} each turn`,
  blockPlus: (n) => `+${n} block from block cards and Guard`,
  guardPlus: (n) => `+${n} block from Guard`,
  startFocus: (n) => `start each fight with Focus ${n}`,
  startWard: (n) => `start each fight with Ward ${n}`,
  thorns: (n) => `an enemy that strikes you takes ${n}`,
  bleedPlus: (n) => `+${n} to Bleed you apply`,
  exposePlus: (n) => `+${n} damage to Exposed enemies`,
  burnPlus: (n) => `+${n} to Burn you apply`,
  spellHush: (n) => `spells wake the land ${n} less`,
  // Costs (the pieces the land made).
  slowStart: (n) => `${n} less energy on your first turn`,
  blockLess: (n) => `−${n} block from block cards and Guard`,
  enemyDamage: (n) => `enemies deal ${n} more`,
  startBleed: (n) => `start each fight bleeding ${n}`,
  loudMore: (n) => (n === 1 ? 'loud cards are twice as loud' : `loud cards are ${n + 1} times as loud`),
  // Riders, links and legendaries: their line (RULE_LINES) as a phrase.
  ...Object.fromEntries(Object.keys(RULE_LINES_DEF).map((k) => [k, (n) => lower(RULE_LINES_DEF[k](n)).replace(/\.$/, '')])),
});

/** Passive effects `{ rule: n }` as a list of phrases, in GEAR_RULES order. */
export const describeRules = (rules) => GEAR_RULES.filter((k) => rules?.[k] > 0).map((k) => RULE_TEXT[k](rules[k]));

/**
 * A worn piece's verse (data/items/landmade.js) in words: "Starfire, sung while worn: start with Focus 3, … (II: …), in place of its own lines",
 * or '' for none.
 */
export function verseText(id) {
  const v = itemDef(id)?.verse;
  if (!v) return '';
  const [one, two] = v.ranks.map((r) => describeRules(r).join(', ').replaceAll('start each fight with', 'start with'));
  return `${WILDSONGS[v.song].song}, sung while worn: ${one} (II: ${two}), in place of its own lines`;
}

/** Phrases in a line: "a, b", or "a; b, with more to say; c" where one has a comma of its own (a rider's or a link's line). */
const inList = (said) => said.join(said.some((s) => s.includes(', ')) ? '; ' : ', ');

/** What a worn item adds: "+2 attack", "+1 defence", "+3 attack, start each fight with Ward 2" (or "" for nothing, or for what cannot be worn). */
export function bonusText(id) {
  const d = itemDef(id);
  if (!d || !SLOTS.includes(d.kind)) return '';
  const said = inList([d.attack ? `+${d.attack} attack` : '', d.defense ? `+${d.defense} defence` : '', ...describeRules(d.rules)].filter(Boolean));
  const verse = verseText(id);
  return said && verse ? `${said}. ${verse}` : said || verse;
}

/**
 * What a weapon gives the bar in a fight (systems/battle.js): `{ verb, skill, glow, about, text }`, its plain
 * Attack by name, and its skill with the Glow that costs and what it does; `text` is both in a line,
 * "Attack: Cut · Skill: Double Cut (2 Glow): Strike twice." Null for what is no weapon.
 */
export function weaponBar(id) {
  const s = skillOf(id);
  if (itemDef(id)?.kind !== 'weapon') return null;
  const card = s ? battleCardDef(s.card) : null;
  const verb = attackVerbOf(id);
  return {
    verb, skill: card?.name ?? null, glow: s?.glow ?? null, about: card?.about ?? '',
    text: `Attack: ${verb}${card ? ` · Skill: ${card.name} (${s.glow} Glow): ${card.about}` : ''}`,
  };
}

/** What an item does, for the panel: "+12 health", "+2 attack", or "material". */
export function effectText(id) {
  const d = itemDef(id);
  if (d.kind === 'consumable') return `+${d.heal} health${d.fieldOnly ? ', not in a fight' : ''}${d.carry ? `, carry up to ${d.carry}` : ''}`;
  if (d.kind === 'material') return 'material';
  if (d.kind === 'sample') return 'research sample';
  return bonusText(id);
}

export const SLOT_NAMES = Object.freeze({ weapon: 'Weapon', offhand: 'Off-hand', armor: 'Armour', charm: 'Charm' });

/** What the gear worn changes in a fight, as one line: "In a fight: +1 energy on the first turn, +2 block from block cards" (or "" for nothing). */
export const describePassives = (rules) => { const said = describeRules(rules); return said.length ? `In a fight: ${inList(said)}` : ''; };

/** "Attack 4 · Defence 1" */
/** "Attack 6 · Defence 1", and "· Focus 2" (what spells add) when `s.focus` is known. */
export const describeStats = (s) => `Attack ${s.attack} · Defence ${s.defense}${s.focus === undefined ? '' : ` · Focus ${s.focus}`}`;

/**
 * The HUD inventory line, `[{ id, name, count, cap }]` (`cap`: the most the pack holds, or null): the four gathered
 * resources, always (so an empty one reads "0"). It stays this short so it
 * never covers the map on small screens; supplies, loot and gear are listed
 * in the Pack dialog beside it, and consumables also appear as Use buttons
 * when hurt.
 */
export const inventoryEntries = (inventory) =>
  RESOURCE_KINDS.map((id) => ({ id, name: ITEMS[id].name, count: countOf(inventory, id), cap: ITEMS[id].carry ?? null }));

/** "Wood 2 · Stone 0 · Herbs 1 · Food 0" (the inventory line's text). */
export const describeInventory = (inventory) =>
  inventoryEntries(inventory).map((e) => `${e.name} ${e.count}`).join(' · ');

/** One item event as a short sentence, or null if it is not one. */
export function describeItemEvent(e) {
  switch (e.type) {
    case 'used':
      return `You ${lower(ITEMS[e.item].verb)} ${e.item === 'healingPotion' ? 'a ' : ''}${itemNoun(e.item)}: +${e.healed} health${e.halved ? ' (halved)' : ''} · ${e.health}/${e.maxHealth}`;
    case 'equipped': {
      const was = e.replaced ? ` (${itemNoun(e.replaced)} put away)` : '';
      return `You equip the ${itemNoun(e.item)}${was} · ${describeStats(e)}`;
    }
    case 'unequipped':
      return `You take off the ${itemNoun(e.item)} · ${describeStats(e)}`;
    case 'packFull': {
      const what = Object.entries(e.left).map(([id, n]) => `${n} ${lower(n === 1 ? ITEMS[id].name : ITEMS[id].plural ?? ITEMS[id].name)}`).join(', ');
      return `No room in your pack: ${what} left behind`;
    }
    default:
      return null;
  }
}

/** Why an item action was refused (no turn passes). */
export function describeItemRefused(kind, reason) {
  switch (`${kind}:${reason}`) {
    case 'use:noItem': return 'You have none left';
    case 'use:fullHealth': return 'You are already at full health';
    case 'use:notUsable': return 'That cannot be used';
    case 'equip:noItem': return 'You are not carrying that';
    case 'equip:notEquipment': return 'That cannot be worn';
    case 'equip:alreadyEquipped': return 'You are already wearing that';
    case 'unequip:emptySlot': return 'Nothing is worn there';
    case 'unequip:badSlot': return 'There is no such slot';
    default: return `Cannot ${kind} (${reason})`;
  }
}

/** Short note beside a disabled panel button: why it cannot be done now. */
export function refusalNote(reason) {
  switch (reason) {
    case 'fullHealth': return 'full health';
    case 'alreadyEquipped': return 'worn';
    case 'noItem': return 'none left';
    default: return reason;
  }
}

/**
 * The panel's button for a carried item (systems/items.js inventoryView
 * `action`): `{ text, label }`.
 */
export function itemButton(entry) {
  const name = itemNoun(entry.item);
  const { type } = entry.action;
  if (type === 'use') {
    const verb = ITEMS[entry.item].verb;
    return { text: verb, label: `${verb} ${name}: ${effectText(entry.item)} (${entry.count} carried, one turn)` };
  }
  const bonus = bonusText(entry.item);
  return { text: 'Equip', label: `Equip ${name}${bonus ? `: ${bonus}` : ''} (one turn)` };
}

/** The panel's Unequip button for a slot. */
export const unequipButton = (slot, id) => ({ text: 'Take off', label: `Take off the ${itemNoun(id)} (${SLOT_NAMES[slot].toLowerCase()}, one turn)` });

/** A worn slot as text: "Weapon: Hunting knife (+2 attack)" or "Armor: none". */
export function describeSlot(slot, id) {
  if (!id) return `${SLOT_NAMES[slot]}: none`;
  const bonus = bonusText(id);
  return `${SLOT_NAMES[slot]}: ${itemDef(id).name}${bonus ? ` (${bonus})` : ''}`;
}

export { SLOTS };
