/**
 * Text for blueprints (G12): learning one, and the blueprint list in the
 * report; and for sanctuary crafting (G13): the Prepare list's rows and
 * buttons, a craft's outcome and its refusals. Pure; unit tested, and
 * mirrored by the browser check.
 */
import { battleCardDef } from '../data/battleCards.js';
import { itemNoun } from './itemText.js';
import { costChip } from './glyphs.js';

/** "Smoke Bombs" (a charged card's plural; its name if it has none). */
export const cardPlural = (id) => battleCardDef(id)?.plural ?? battleCardDef(id)?.name ?? id;

/** "a Fire Flask" (an article for a card's name). */
export function withArticle(name) {
  return `${/^[AEIOU]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/** "Smoke Bomb, Fire Flask" (blueprint ids as card names), or "". */
export const describeBlueprintList = (ids) => ids.map((id) => battleCardDef(id)?.name ?? id).join(', ');

const uses = (n) => `${n} ${n === 1 ? 'use' : 'uses'}`;

/** "1 wood and 2 herbs" (a craft cost or what is missing, `{ material: n }`, in the order given). */
export function describeMaterials(bundle) {
  const parts = Object.entries(bundle).map(([m, n]) => `${n} ${itemNoun(m, n)}`);
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** One blueprint or crafting event as a sentence, or null if it is not one. */
export function describeCraftEvent(e) {
  switch (e.type) {
    case 'blueprintLearned': return `You learn to make ${cardPlural(e.blueprint)}`;
    case 'techniqueMastered': return `You master ${battleCardDef(e.technique)?.name ?? e.technique}${e.cost ? ` for ${e.cost} insight` : ''}: it starts in your deck on every expedition from now on`;
    case 'techniqueProven': return `You have proven ${battleCardDef(e.technique)?.name ?? e.technique}: master it at the Insight stone${e.cost ? ` for ${e.cost} insight` : ''}, and it starts in your deck on every expedition`;
    case 'masteryRanked': return `${battleCardDef(e.technique)?.name ?? e.technique} rises to rank ${e.rank === 3 ? 'III, second nature' : 'II: it starts honed on every expedition'}`;
    case 'techniqueLearned': return `You learn ${battleCardDef(e.technique)?.name ?? e.technique}: it can turn up after your fights from now on`;
    case 'crafted': return `You craft ${withArticle(battleCardDef(e.card).name)} (${uses(e.charges)}) from ${describeMaterials(e.cost)} · it is in your pouch`;
    default: return null;
  }
}

/** Why crafting was refused (checkCraft's answer). */
export function describeCraftRefused(v) {
  switch (v.reason) {
    case 'noMaterials': return `Not enough in your pack: you need ${describeMaterials(v.missing)} more`;
    case 'pouchFull': return 'Your pouch is full: drop a card to make room';
    case 'notKnown': return 'You do not know how to make that yet';
    case 'onExpedition': return 'Cards are crafted at the sanctuary, between expeditions';
    case 'noCard': return 'That card is not in your pouch';
    default: return `Cannot craft that (${v.reason})`;
  }
}

/**
 * One row of the Prepare list (crafting.craftView): `{ name, about, cost,
 * note, button, label }`. `cost` shows what you hold against what it takes:
 * "1 / 1 wood · 0 / 2 herbs". `note` says why the button is off, if it is.
 */
export function craftRow(c) {
  const name = `${c.def.name} · ${uses(c.charges)}`;
  const cost = c.cost.map((p) => `${p.have} / ${p.need} ${itemNoun(p.item, p.need)}`).join(' · ');
  const need = Object.fromEntries(c.cost.map((p) => [p.item, p.need]));
  let note = '';
  if (!c.check.ok) {
    if (c.check.reason === 'noMaterials') note = `need ${describeMaterials(c.check.missing)}`;
    else if (c.check.reason === 'pouchFull') note = 'pouch full';
    else if (c.check.reason === 'onExpedition') note = 'at the sanctuary';
  }
  const chips = c.cost.map((p) => costChip({ item: p.item }, itemNoun(p.item, p.need), p.need, p.have));
  return {
    name, about: c.def.about, cost, chips, note, button: 'Craft',
    label: `Craft ${c.def.name} (${uses(c.charges)}) from ${describeMaterials(need)}${note ? `: ${note}` : ''}`,
  };
}
