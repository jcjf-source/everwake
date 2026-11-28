/**
 * Text for nightfall, the camp screen and the night's events (G05). Pure;
 * unit tested, and mirrored by the browser check (tools/browser/check-world.mjs).
 */
import { describeBundle } from './itemText.js';

/** Food eaten, "1 ration", "1 food, 1 ration" (rations read as one ration each). */
const describeEaten = (eaten) => describeBundle(eaten).replace(/(^|\D)1 rations\b/, '$11 ration');

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const food = (n) => plural(n, 'food', 'food');
const weary = (n) => `${n} Weary`;

/** Where you camp (systems/night.js campSite). */
export const SITE_NAMES = Object.freeze({
  sanctuary: 'Sanctuary ground: safe from the wild',
  woods: 'In the woods: the trees give cover',
  open: 'Open ground',
  lair: 'Beside ruins or a cave: something may live there',
});

/** The hand bar's line and button at nightfall. */
export const nightPrompt = () => ({
  text: 'Night has fallen: nothing left to pay for today',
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
    ? `nothing to eat: you lose ${p.supper.damage} health and go hungry (one card fewer at dawn)`
    : `you eat 1 ${p.supper.item === 'rations' ? 'ration' : 'food'} (${food(p.foodAfter)} left after)`;
  const rows = [
    { key: 'site', label: 'Camp', value: SITE_NAMES[p.site] },
    { key: 'supper', label: 'Supper', value: supper },
    { key: 'food', label: 'Food', value: `${food(p.food)} in your pack` },
    { key: 'weary', label: 'Weary', value: `${weary(p.weary.after)} after tonight (${weary(p.weary.afterRest)} if you rest)` },
    { key: 'dawn', label: 'At dawn', value: `${plural(p.hand.plain, 'card', 'cards')} (${plural(p.hand.rest, 'card', 'cards')} if you rest) · unspent stride is lost` },
    { key: 'ambush', label: 'Ambush chance', value: p.ambush === null ? '—' : `${Math.round(p.ambush * 100)}%` },
  ];
  const rest = p.rest.ok
    ? { text: `Rest · ${food(p.rest.food)}`, label: `Rest and make camp: eat ${food(p.rest.food)} more and lose a Weary card, one card fewer at dawn`, enabled: true, note: '' }
    : { text: `Rest · ${food(p.rest.food)}`, label: `Rest needs ${food(p.rest.food)} besides supper`, enabled: false, note: `Rest needs ${food(p.rest.food)} besides supper.` };
  return {
    title: p.nightfall ? `Night ${p.night} falls` : `Make camp · night ${p.night}`,
    intro: p.nightfall
      ? 'Nothing is left to pay for today. Make camp here, or rest if you have the food.'
      : 'End the day here. Making camp takes a turn and no stride.',
    rows,
    rest,
    camp: { text: 'Make camp', label: 'Make camp and sleep until dawn' },
  };
}

/** One night event (systems/night.js makeCamp) as a short sentence, or null if it is not one. */
export function describeNightEvent(e) {
  switch (e.type) {
    case 'camped': return `Night ${e.night}${e.rest ? ' · you make camp and rest' : ' · you make camp'}`;
    case 'supper':
      if (e.hungry) return `Nothing to eat: −${e.damage} health, ${e.health}/${e.maxHealth} · you go hungry`;
      return `Supper: ${describeEaten(e.eaten)} (${food(e.left)} left)`;
    case 'weary': return `You grow wearier (${weary(e.count)})`;
    case 'rested': return `You rest: ${describeEaten(e.eaten)} eaten, a Weary card gone (${weary(e.count)}, ${food(e.left)} left)`;
    case 'threat': return null; // shown from G09
    case 'dawn': {
      const fewer = [e.hungry ? 'hungry' : null, e.rested ? 'rested' : null].filter(Boolean);
      return `Day ${e.day} dawns: ${plural(e.drawn, 'card', 'cards')}${fewer.length ? ` (${fewer.join(', ')})` : ''}${e.lost ? ` · ${e.lost} stride lost` : ''}`;
    }
    default: return undefined;
  }
}

/**
 * The dawn report: the night's events in one line,
 * "Night 3 · you make camp · Supper: 1 ration (1 food left) · You grow wearier (2 Weary) · Day 4 dawns: 5 cards".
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
