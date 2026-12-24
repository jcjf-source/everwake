/**
 * Text for relics (W04): their names, what they do (the catch "???" until
 * it is known), their rows in the Pack dialog, and their events. Pure;
 * unit tested.
 */
import { relicDef } from '../data/relics.js';

export const RELIC_RARITY = 'epic';
export const RELIC_LABEL = 'Epic relic';

/** A relic's name ("Hollow Coin"), or a readable form of an unknown id. */
export const relicName = (id) => relicDef(id)?.name ?? String(id);

/** The words for an unknown catch. */
export const UNKNOWN_CATCH = '???';

/** A relic's catch as the player knows it: its text once known, else "???". */
export const catchText = (id, known) => (known ? relicDef(id).catch : UNKNOWN_CATCH);

/** "Every find offers one more choice. Catch: ???" */
export const describeRelic = (id, known) => `${relicDef(id).upside} Catch: ${catchText(id, known)}`;

/** "Relics · 1/2 slotted". */
export const describeRelicHeading = (slotted, slots) => `Relics · ${slotted}/${slots} slotted`;

/**
 * The relic rows for the Pack dialog (systems/items.js inventoryView
 * `relics`): `[{ index, relic, name, detail, slotted, button: { text, label, action }, enabled, note }]`.
 */
export function relicRows(relics) {
  // Those slotted first, together, then the rest; each in the order it is carried (the sort is stable).
  return [...relics].sort((a, b) => Number(b.slotted) - Number(a.slotted)).map((r) => {
    const name = relicName(r.id);
    const verb = r.slotted ? 'Unslot' : 'Slot';
    const note = r.check.ok ? null : relicRefusalNote(r.check.reason);
    return {
      index: r.index, relic: r.id, slotted: r.slotted,
      name: r.slotted ? `${name} · slotted` : name,
      detail: describeRelic(r.id, r.known),
      enabled: r.check.ok, note,
      button: {
        text: verb,
        label: r.slotted ? `Unslot ${name}: carried, it does nothing` : `Slot ${name}: it works while slotted`,
        action: { type: 'slotRelic', index: r.index, relic: r.id, slotted: !r.slotted },
      },
    };
  });
}

/** Why a relic can't be slotted or unslotted now, as a short note. */
export function relicRefusalNote(reason) {
  switch (reason) {
    case 'slotsFull': return 'all slots are taken';
    case 'inBattle': return 'not during a battle';
    case 'noExpedition': return 'set out first';
    case 'notHere': return 'at home, a camp or an attuned waystone';
    case 'notDocked': return 'at a secure dock';
    default: return 'not now';
  }
}

/** Why slotting or unslotting a relic was refused (the Pack dialog's message line). */
export function describeRelicRefused(reason) {
  switch (reason) {
    case 'slotsFull': return 'All relic slots are full. Unslot one first.';
    case 'noRelic': return 'That relic is not in your pack';
    case 'inBattle': return 'Not during a battle';
    case 'inScene': return 'Not now: answer the scene first';
    case 'noExpedition': return 'Set out first';
    case 'notHere': return 'You can change relics at the sanctuary, a camp, an attuned waystone, a fallen keep or a lair.';
    case 'notDocked': return 'You can change relics beside your ship, at Lantern Isle or any island you have secured.';
    default: return `You cannot do that (${reason})`;
  }
}

/** How much a relic's health effect did: "+2 health", "−1 health". */
const signed = (n) => (n >= 0 ? `+${n}` : `−${-n}`);

/** One relic event as a sentence, or null if it is not one. */
export function describeRelicEvent(e) {
  switch (e.type) {
    case 'relicFound': return `You find the ${relicName(e.relic)}${e.slotted ? ' · equipped' : ' · inactive (all slots full)'}`;
    case 'relicRevealed': return `The ${relicName(e.relic)} shows its catch: ${relicDef(e.relic).catch}`;
    case 'relicSlotted': return e.slotted ? `You slot the ${relicName(e.relic)}` : `You unslot the ${relicName(e.relic)}`;
    case 'relicHealth':
      if (e.rule === 'healAfterBattle') return e.amount > 0 ? `The Weeping Stone eases you: ${signed(e.amount)} health · ${e.health}/${e.maxHealth}` : '';
      return e.amount < 0 ? `The Ember Tooth burns: ${signed(e.amount)} health · ${e.health}/${e.maxHealth}` : '';
    default: return null;
  }
}
