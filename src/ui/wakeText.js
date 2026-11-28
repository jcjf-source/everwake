/**
 * Text for the Wake (W06): the bar, route costs, the Home estimate, and the
 * Wake's own events. Pure; unit tested, and mirrored by the browser check.
 */
import { bandAt, BREAKING } from '../systems/wake.js';

const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

/** "Wake 32 · Stirring" */
export const describeWake = (wake) => `Wake ${wake} · ${bandAt(wake).name}`;

/** "Wake 32 of 100, Stirring" (the meter's spoken value; 100 is where Breaking begins). */
export const describeWakeLabel = (wake) => `Wake ${wake} of ${BREAKING}, ${bandAt(wake).name}`;

/** The health part of a cost past Breaking: "" below it, "· −9 health" or "· −14 health, more than you have". */
const healthPart = (e) => {
  if (!e.health) return '';
  return e.deadly ? ` · −${e.health} health, more than you have` : ` · −${e.health} health`;
};

/**
 * The route cost from systems/wake.js routeEstimate: "+6 Wake (to 38)",
 * "+6 Wake (to 108) · −9 health", or "no Wake" for a route on sanctuary ground.
 */
export function describeRouteWake(e) {
  if (e.wake === 0 && !e.health) return 'no Wake';
  return `${signed(e.wake)} Wake (to ${e.wakeAfter})${healthPart(e)}`;
}

/**
 * The Home estimate (systems/wake.js homeEstimate):
 * "Home +6 Wake", "Home +6 Wake · −9 health", "Home: free from here",
 * "Home: you are on sanctuary ground", "Home: no known route".
 */
export function describeHome(h) {
  if (h.status === 'home') return 'Home: you are on sanctuary ground';
  if (h.status !== 'ok') return 'Home: no known route';
  if (h.wake === 0 && !h.health) return 'Home: free from here';
  return `Home ${signed(h.wake)} Wake${healthPart(h)}`;
}

/** What crossing into each band says (W06, docs/EXPLORATION_REWORK.md §5.2). */
export const BAND_LINES = Object.freeze({
  stirring: 'The Wake stirs: the land has noticed you, and its creatures notice you sooner',
  restless: 'The Wake grows restless: more is moving out there, wolves run in pairs and skeletons leave their ruins',
  surging: 'The Wake surges: everything out here strikes harder',
  breaking: 'The Wake breaks: the land turns on you, every step now costs health, and what you find is doubled',
});

const SOURCES = Object.freeze({ site: 'the site', gather: 'gathering', battle: 'the fight', event: '' });

/** A Wake event as a short sentence, or null for any other event. */
export function describeWakeEvent(e) {
  switch (e.type) {
    case 'wake': {
      const from = SOURCES[e.source];
      return from ? `${signed(e.amount)} Wake from ${from}` : `${signed(e.amount)} Wake`;
    }
    case 'wakeBand': return BAND_LINES[e.band] ?? `The Wake reaches ${e.name}`;
    case 'wakeHurt': return `The land bites: −${e.damage} health (${e.health}/${e.maxHealth})`;
    default: return null;
  }
}
