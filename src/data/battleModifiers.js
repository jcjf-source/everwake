/**
 * The terms of a fight: what the place it is fought in does to it. A site's
 * scene names them on its `battle` effect (data/events.js `modifiers`), and
 * the fight with a site's guard takes its kind of site's (`SITE_TERMS`).
 * They are told before the fight where the player chooses it (the place
 * card, a scene option that always fights) and as it starts.
 *
 * **A fight inside a cave or a ruin** (systems/interior.js) also takes terms
 * from the hex it is fought on (`insideTerms`, systems/battleFlow.js
 * fightTermsOf), all read from what the save keeps (where the wanderer
 * stands, the lights they have lit, the Lantern), so a fight reloaded
 * reads the same:
 *  - a cave is dark (`dark`): the Lantern undoes it, as ever;
 *  - on a hex of floor with at most NARROW_FLOOR floor round it, against
 *    two enemies or more: `narrow`, only the foremost can reach you;
 *  - in the heart of a ruin: `vault`, loud cards are twice as loud;
 *  - within the light of a lamp the wanderer has lit there (a `light`
 *    nook claimed): `lit`, no dark at all, and Glow to start.
 *
 * A term has a `name`, an `about` line, and what it does:
 *  - `rules`: battle rules added for the fight (data/relics.js
 *    BATTLE_RULE_DEFAULTS; numbers add up, flags switch on), beside what
 *    relics, gear, disciplines and the ground give (systems/battleFlow.js
 *    battleRulesOf);
 *  - `asleep: true`: every enemy that can sleep is asleep for the first turn;
 *  - `unlessTool` (optional): a researched tool (data/research.js) that
 *    undoes the term: the Lantern in the dark.
 *
 * Gameplay data only.
 */
import { BATTLE_RULE_DEFAULTS } from './relics.js';
import { toolDef } from './research.js';

const term = (d) => Object.freeze({ ...d, rules: Object.freeze({ ...(d.rules ?? {}) }) });

export const BATTLE_MODIFIERS = Object.freeze({
  dark: term({ id: 'dark', name: 'In the dark', about: 'You draw 1 card fewer each turn. A Lantern undoes it.', rules: { drawLess: 1 }, unlessTool: 'lantern' }),
  cornered: term({ id: 'cornered', name: 'Cornered', about: 'There is no way out: you can’t flee.', rules: { noFlee: true } }),
  ambush: term({ id: 'ambush', name: 'Ambushed', about: 'It is on you first: 1 less energy on your first turn.', rules: { slowStart: 1 } }),
  asleep: term({ id: 'asleep', name: 'Caught sleeping', about: 'Enemies that can sleep miss their first turn.', asleep: true }),
  readied: term({ id: 'readied', name: 'Ready for it', about: 'One extra play this fight. Your next card uses it at its usual energy cost. Quick cards don’t use the bonus.', rules: { firstQuick: 1 } }),
  rubble: term({ id: 'rubble', name: 'Broken walls', about: 'There is cover everywhere: your block cards and Guard give 1 more.', rules: { blockPlus: 1 } }),
  narrow: term({ id: 'narrow', name: 'In the narrows', about: 'Only one can reach you here: only the foremost enemy acts each turn, and the rest are held back behind it.', rules: { heldBack: 1 } }),
  vault: term({ id: 'vault', name: 'Under the vault', about: 'The stone carries every sound: loud cards are twice as loud.', rules: { loudMore: 1 } }),
  lit: term({ id: 'lit', name: 'Lit hall', about: 'The lamp cancels darkness and gives you 1 extra Glow at the start of the fight.', rules: { glowStart: 1 } }),
  hallowed: term({ id: 'hallowed', name: 'Hallowed ground', about: 'Start with 2 extra Focus. Each loud spell makes 1 less noise.', rules: { startFocus: 2, spellHush: 1 } }),
});

export const BATTLE_MODIFIER_IDS = Object.freeze(Object.keys(BATTLE_MODIFIERS));

/**
 * The terms of the fight with the guard of each kind of site (data/guards.js):
 * a cave is dark, a camp's keeper is caught sleeping, what watches a chest
 * is on you first, a shrine's ground is hallowed, and ruins give cover.
 */
export const SITE_TERMS = Object.freeze({
  ruins: Object.freeze(['rubble']),
  cave: Object.freeze(['dark']),
  camp: Object.freeze(['asleep']),
  shrine: Object.freeze(['hallowed']),
  chest: Object.freeze(['ambush']),
});

/** A hex of floor with at most this many hexes of floor round it is narrow (`narrow`). */
export const NARROW_FLOOR = 3;

/**
 * The terms the hex a fight inside is fought on sets (see the header), as
 * ids, before a tool undoes any: `kind` 'cave' or 'ruin'; `floorRound`, how
 * many of the hex's six neighbours are floor; `heart`, the hex is in the
 * heart; `lit`, a lamp the wanderer lit shines on it; `foes`, how many
 * enemies the fight holds. A lit hex takes `dark` away, whoever set it
 * (the scene's own included: systems/battleFlow.js fightTermsOf).
 */
export function insideTerms({ kind, floorRound = 6, heart = false, lit = false, foes = 1 }) {
  const ids = [];
  if (kind === 'cave' && !lit) ids.push('dark');
  if (lit) ids.push('lit');
  if (foes >= 2 && floorRound <= NARROW_FLOOR) ids.push('narrow');
  if (kind === 'ruin' && heart) ids.push('vault');
  return ids;
}

/** The terms `ids` that are in force for someone with `tools` researched (a Lantern undoes the dark), in the order given, each once. */
export const termsInForce = (ids, tools = []) => [...new Set(ids ?? [])].filter((id) => BATTLE_MODIFIERS[id] && !tools.includes(BATTLE_MODIFIERS[id].unlessTool));

/** The battle rules terms `ids` add: `{ rule: number | true }` (numbers summed). */
export function termRules(ids) {
  const out = {};
  for (const id of ids) {
    for (const [k, v] of Object.entries(BATTLE_MODIFIERS[id]?.rules ?? {})) out[k] = typeof v === 'number' ? (out[k] ?? 0) + v : v;
  }
  return out;
}

/** "In the dark: You draw 1 card fewer each turn. A Lantern undoes it." */
export const termText = (id) => `${BATTLE_MODIFIERS[id].name}: ${BATTLE_MODIFIERS[id].about}`;

/** Problems with the tables (a list; empty if valid). */
export function validateBattleModifiers() {
  const p = [];
  for (const [id, d] of Object.entries(BATTLE_MODIFIERS)) {
    if (d.id !== id || !d.name || !d.about) p.push(`${id}: needs an id, a name and an about line`);
    if (!d.asleep && Object.keys(d.rules).length === 0) p.push(`${id}: does nothing`);
    for (const [k, v] of Object.entries(d.rules)) {
      const def = BATTLE_RULE_DEFAULTS[k];
      if (def === undefined || k === 'halfHeal') p.push(`${id}: unknown rule ${k}`);
      else if (typeof def === 'boolean' ? v !== true : !(Number.isInteger(v) && v >= 1)) p.push(`${id}: rule ${k} is malformed`);
    }
    if (d.unlessTool !== undefined && !toolDef(d.unlessTool)) p.push(`${id}: unknown tool ${d.unlessTool}`);
  }
  for (const [site, ids] of Object.entries(SITE_TERMS)) for (const id of ids) if (!BATTLE_MODIFIERS[id]) p.push(`${site}: unknown term ${id}`);
  return p;
}
