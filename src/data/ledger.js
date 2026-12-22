/**
 * The Company's Ledger: every scrap of insight the wanderer has ever brought
 * home, written down and never spent (systems/ledger.js counts it from the
 * expedition history). As it fills it passes these steps, each about one or
 * two expeditions apart, and each opens something for good:
 *  - `background`: a background to choose (data/wanderer.js; Hardy and
 *    Hunter are open from the start);
 *  - `blueprint`:  a charged card the sanctuary can craft (data/battleCards.js);
 *  - `relics`:     relics that can turn up in reward picks from then on
 *    (held back until then: `HELD_RELICS`);
 *  - `stores`:     items every expedition sets out with, on top of the kit
 *    (`say`: how the ledger names them).
 * `at` is the lifetime insight the step needs; `name` is what the ledger
 * calls it.
 *
 * Draft values (2026-12): the sim brings home roughly 40–75 insight an
 * expedition. Lowered by a fifth when travel began to raise the Wake twice as
 * fast; a step may move, since `passLedgerSteps` makes up any blueprint missed.
 */

export const LEDGER_STEPS = Object.freeze([
  { at: 30, name: 'A soldier signs on', unlock: { background: 'soldier' } },
  { at: 80, name: 'The surgeon’s notes', unlock: { blueprint: 'bandage' } },
  { at: 135, name: 'Talk of strange finds', unlock: { relics: ['twinFang', 'coalHeart'] } },
  { at: 200, name: 'A wayfinder signs on', unlock: { background: 'wayfinder' } },
  { at: 270, name: 'The quartermaster’s rations', unlock: { stores: { rations: 1 }, say: 'an extra day’s rations' } },
  { at: 350, name: 'The sapper’s notes', unlock: { blueprint: 'whirlwind' } },
  { at: 440, name: 'Rumours of the old wardens', unlock: { relics: ['redThread', 'crowFeather'] } },
  { at: 535, name: 'One of the wardens’ pupils signs on', unlock: { background: 'wardenTaught' } },
  { at: 640, name: 'The alchemist’s notes', unlock: { blueprint: 'fireFlask' } },
  { at: 750, name: 'The surgeon’s stores', unlock: { stores: { healingPotion: 1 }, say: 'an extra healing potion' } },
  { at: 880, name: 'Stories from the far edge', unlock: { relics: ['glassMoth', 'standingStone'] } },
  { at: 1015, name: 'The wardens’ own recipe', unlock: { blueprint: 'thunderstone' } },
].map((s) => Object.freeze({ ...s, unlock: Object.freeze({ ...s.unlock }) })));

/** Relics no reward pick offers until the ledger opens them. */
export const HELD_RELICS = Object.freeze(LEDGER_STEPS.flatMap((s) => s.unlock.relics ?? []));

/** Backgrounds the ledger opens (the rest are open from the start). */
export const HELD_BACKGROUNDS = Object.freeze(LEDGER_STEPS.map((s) => s.unlock.background).filter(Boolean));
