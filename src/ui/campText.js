/**
 * Text for nightfall, the camp screen and the night's events. Pure;
 * unit tested, and mirrored by the browser check.
 */
import { describeBundle } from './itemText.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { THREAT } from '../data/expeditionTuning.js';

/** Food eaten, "1 ration", "1 food, 1 ration" (rations read as one ration each). */
const describeEaten = (eaten) => describeBundle(eaten).replace(/(^|\D)1 rations\b/, '$11 ration');

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const food = (n) => plural(n, 'food', 'food');

/** Where you camp (systems/night.js campSite). */
export const SITE_NAMES = Object.freeze({
  sanctuary: 'Sanctuary ground: safe from the wild',
  woods: 'In the woods: the trees give cover',
  open: 'Open ground',
  lair: 'Beside ruins or a cave: something may live there',
});

/** The ambush risk of a camp site (systems/night.js CAMP_RISK) in words. */
export const RISK_WORDS = Object.freeze({ none: 'none', low: 'low', normal: 'normal', high: 'high' });

/**
 * What threat `level` brings (G09, systems/threat.js), as the dawn report
 * and the camp screen say it: "wolves now hunt in pairs, and boars charge
 * from further". Level 0 brings nothing.
 */
export function threatEffect(level) {
  if (level <= 0) return 'the wild is quiet';
  if (level > THREAT.damageAbove) return `enemies now strike harder (+${level - THREAT.damageAbove} damage)`;
  if (level >= THREAT.skeletonsRoamFrom) return 'skeletons now leave their ruins';
  if (level >= THREAT.packsFrom) return 'wolves now hunt in pairs, and boars charge from further';
  if (level >= THREAT.extraSpawnsFrom) return 'more beasts now roam beyond your sight';
  return 'enemies now notice you from further away';
}

/** Tonight's ambush chance: "low (15%)", or "none" on sanctuary ground. */
export const describeAmbushChance = (risk, chance) => (chance > 0 ? `${RISK_WORDS[risk]} (${Math.round(chance * 100)}%)` : RISK_WORDS.none);

/** The stamina bar's line and button at nightfall. */
export const nightPrompt = () => ({
  text: 'Night has fallen: too tired to go on today',
  button: { text: 'Make camp', label: 'Make camp: see what the night will bring' },
});

/** The Camp button beside the clock. */
export const CAMP_BUTTON = Object.freeze({ text: 'Camp', label: 'Make camp: end the day here' });

/**
 * The camp screen (systems/night.js campPreview): its title, intro and rows
 * `[{ key, label, value }]`, and the Rest button's text and state.
 */
export function campView(p) {
  const supper = p.supper.hungry
    ? `nothing to eat: you lose ${p.supper.damage} health and go hungry`
    : `you eat 1 ${p.supper.item === 'rations' ? 'ration' : 'food'} (${food(p.foodAfter)} left after)`;
  const rows = [
    { key: 'site', label: 'Camp', value: SITE_NAMES[p.site] },
    { key: 'supper', label: 'Supper', value: supper },
    { key: 'food', label: 'Food', value: `${food(p.food)} in your pack` },
    { key: 'fatigue', label: 'Fatigue', value: `${p.fatigue.after} after tonight (${p.fatigue.afterRest} if you rest)` },
    { key: 'dawn', label: 'At dawn', value: `${p.stamina.plain} stamina (${p.stamina.rest} if you rest) · unspent stamina is lost` },
    { key: 'threat', label: 'Threat', value: `${p.threat.after} after tonight: ${threatEffect(p.threat.after)}` },
    { key: 'ambush', label: 'Ambush chance', value: describeAmbushChance(p.risk, p.ambush) },
  ];
  const rest = p.rest.ok
    ? { text: `Rest · ${food(p.rest.food)}`, label: `Rest and make camp: eat ${food(p.rest.food)} more to clear fatigue for dawn`, enabled: true, note: '' }
    : { text: `Rest · ${food(p.rest.food)}`, label: `Rest needs ${food(p.rest.food)} besides supper`, enabled: false, note: `Rest needs ${food(p.rest.food)} besides supper.` };
  return {
    title: p.nightfall ? `Night ${p.night} falls` : `Make camp · night ${p.night}`,
    intro: p.nightfall
      ? 'You are out of stamina for today. Make camp here, or rest if you have the food.'
      : 'End the day here. Making camp takes a turn and no stamina.',
    rows,
    rest,
    camp: { text: 'Make camp', label: 'Make camp and sleep until dawn' },
  };
}

/** One night event (systems/night.js makeCamp) as a short sentence, or null if silent. */
export function describeNightEvent(e) {
  switch (e.type) {
    case 'camped': return `Night ${e.night}${e.rest ? ' · you make camp and rest' : ' · you make camp'}`;
    case 'supper':
      if (e.hungry) return `Nothing to eat: −${e.damage} health, ${e.health}/${e.maxHealth} · you go hungry`;
      return `Supper: ${describeEaten(e.eaten)} (${food(e.left)} left)`;
    case 'fatigue': return `Fatigue grows (${e.total})`;
    case 'rested': return `You rest: ${describeEaten(e.eaten)} eaten, fatigue eased (${e.fatigue}, ${food(e.left)} left)`;
    case 'threat': return `Threat ${e.level}: ${threatEffect(e.level)}`;
    case 'ambush': return e.hit ? `Ambush! A ${ENEMY_TYPES[e.enemy].name.toLowerCase()} finds your camp in the night` : null;
    case 'enemySpawned': return null; // beyond your sight: you do not see it arrive
    case 'dawn': {
      const notes = [e.hungry ? 'hungry' : null, e.rested ? 'rested' : null].filter(Boolean);
      return `Day ${e.day} dawns: ${e.stamina} stamina${notes.length ? ` (${notes.join(', ')})` : ''}${e.lost ? ` · ${e.lost} stamina lost` : ''}`;
    }
    default: return undefined;
  }
}

/**
 * The dawn report: the night's events in one line.
 */
export function describeDawnReport(events) {
  return events.map(describeNightEvent).filter((t) => typeof t === 'string').join(' · ');
}

/** Why making camp was refused (no turn passes). */
export function describeCampRefused(reason) {
  switch (reason) {
    case 'noFood': return 'Not enough food to rest: you need supper and 2 more';
    case 'noExpedition': return 'Set out on an expedition first';
    default: return `Cannot make camp (${reason})`;
  }
}

/** Why waiting was refused. */
export const describeWaitRefused = (reason) => (reason === 'nightfall'
  ? 'Night has fallen: make camp to see the dawn'
  : `Cannot wait (${reason})`);
