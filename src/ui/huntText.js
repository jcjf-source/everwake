/**
 * The hunts, in words: the lords of the countries as the Log lists them
 * (ui/logPanel.js), and the readout's lines for a country entered and a
 * lord slain (systems/lords.js). Pure; unit tested.
 */
import { COUNTRIES, countryDef } from '../data/countries.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { TROPHIES, LORD_INSIGHT, CALM } from '../data/trophies.js';
import { SEALED } from '../data/expeditionTuning.js';
import { countriesKnown, isCalm, lairOf } from '../systems/lords.js';
import { wayTo } from './bearings.js';

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];

/**
 * The hunts as the Log lists them: `{ hunts: [{ id, title, how, reward, insight, done, at }], note }`, the lords of every
 * country known (and of the green one, known from the first day). `at`: its lair, once that is on the map.
 */
export function huntLog(game) {
  if (!game.world.lairs?.length) return { hunts: [], note: '' };
  const known = countriesKnown(game);
  const listed = COUNTRIES.filter((c) => lairOf(game, c.id) && (known.includes(c.id) || c.tier === 'inner'));
  const hunts = listed.map((c) => {
    const lair = lairOf(game, c.id);
    const found = game.memory.isKnown(lair) || !!game.memory.isSighted?.(lair);
    const done = isCalm(game, c.id);
    const t = TROPHIES[c.lord];
    const where = found ? `${c.lair}, ${wayTo(game.player.position, lair)}.` : `Its lair is somewhere in ${inName(c.name)}. A lookout there would show you.`;
    return {
      id: c.lord, title: `${ENEMY_TYPES[c.lord].name} · ${c.name}`,
      how: done ? `${t.name}: ${t.about}` : `${where} Beat it for ${inName(t.name)}: ${lower(t.about)}`,
      reward: t.name, insight: LORD_INSIGHT[c.tier], done, at: found && !done ? { q: lair.q, r: lair.r } : null,
    };
  });
  const unseen = game.world.lairs.length - listed.length;
  const note = unseen > 0 ? `Every country has a lord. ${NUMBERS[unseen]} more ${unseen === 1 ? 'rules a country' : 'rule countries'} you have not seen.`
    : hunts.every((h) => h.done) ? 'Every lord has fallen. The land is as quiet as it will ever be.' : 'You have walked in every country. Each has a lord.';
  return { hunts, note };
}

/** "The Drownmoor" inside a sentence: "the Drownmoor". */
const inName = (name) => name.replace(/^The /, 'the ').replace(/^A /, 'a ');
/** A sentence going on after a colon: "+6 maximum health." stays, "Creatures notice…" drops its capital. */
const lower = (s) => s[0].toLowerCase() + s.slice(1);

/** Said on crossing into sealed ground (systems/keepers.js, data/expeditionTuning.js SEALED). */
export const SEALED_LINE = `Sealed ground. Beasts hit ${SEALED.damage} harder and gain ${SEALED.block} block each turn. Track a keeper in Atlas → Journey to break a seal.`;

/** What a hunts event says, or null for any other event. */
export function describeHuntEvent(e) {
  if (e.type === 'countryEntered') {
    const c = countryDef(e.country);
    const into = e.first ? `You come into ${inName(c.name)}. ${c.line}` : `You come back into ${inName(c.name)}`;
    return e.sealed ? `${into}${e.first ? '' : '.'} ${SEALED_LINE}` : into;
  }
  if (e.type === 'lordSlain') {
    const t = TROPHIES[e.enemy];
    return `${ENEMY_TYPES[e.enemy].name} has fallen. You take ${inName(t.name)}: ${lower(t.about)} Steps in ${inName(countryDef(e.country).name)} stir the land ${CALM}% less from now on. +${e.insight} insight, banked`;
  }
  return null;
}
