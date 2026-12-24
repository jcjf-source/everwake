/**
 * Text for the Wake (W06): the bar, route costs, the Home estimate, and the
 * Wake's own events. Pure; unit tested, and mirrored by the browser check.
 *
 * The Wake is not shown as a number. The player sees which band the land
 * is in, whether it is leaning towards the next, and how much a route or
 * an act wakes it in words ("a little", "a good deal"). The count is still
 * kept exactly (systems/wake.js); `setWakeExact(true)` shows it, for
 * debugging and tuning (`?debug=wake`). What costs health past Breaking is
 * always given in full, because that is life and death.
 */
import { bandAt } from '../systems/wake.js';
import { WAKE_BANDS, INSIGHT_RULES } from '../data/expeditionTuning.js';

let exact = false;

/** Show the Wake as exact numbers (true) or in words (false, the default). */
export const setWakeExact = (v) => { exact = Boolean(v); };

const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

/** What a band says when the Wake is in its last third. */
const LEAN = Object.freeze({
  quiet: 'beginning to stir', stirring: 'growing restless', restless: 'close to surging', surging: 'close to breaking',
});

/** The band after `band`, or null for the last. */
const nextBand = (band) => WAKE_BANDS[WAKE_BANDS.findIndex((b) => b.id === band.id) + 1] ?? null;

/** Which third of its band the Wake is in: 0, 1 or 2 (always 0 in the last band). */
function thirdOf(wake) {
  const band = bandAt(wake);
  const next = nextBand(band);
  if (!next) return 0;
  return Math.min(2, Math.floor(((wake - band.from) * 3) / (next.from - band.from)));
}

/**
 * The Wake as the bar shows it: the exact count when exact, else the start
 * of the third of its band it is in, so the bar moves in steps and can't
 * be read off as a number.
 */
export function wakeShown(wake) {
  if (exact) return wake;
  const band = bandAt(wake);
  const next = nextBand(band);
  if (!next) return band.from;
  return band.from + Math.round((thirdOf(wake) * (next.from - band.from)) / 3);
}

/** "Quiet", or "Quiet · beginning to stir" in the last third of a band. (Exact: "Wake 32 · Stirring".) */
export function describeWake(wake) {
  const band = bandAt(wake);
  if (exact) return `Wake ${wake} · ${band.name}`;
  return thirdOf(wake) === 2 ? `${band.name} · ${LEAN[band.id]}` : band.name;
}

/** The meter's spoken value: "The Wake: Quiet, beginning to stir". */
export const describeWakeLabel = (wake) => `The Wake: ${describeWake(wake).replace(' · ', ', ')}`;

/** How much Wake `n` is, in words. */
export function wakeAmount(n) {
  if (n <= 0) return 'no Wake';
  if (n <= 2) return 'a little Wake';
  if (n <= 6) return 'some Wake';
  if (n <= 14) return 'a good deal of Wake';
  return 'a great deal of Wake';
}

/** " · into Stirring" when a cost of `wake` ending at `after` crosses into a new band, else "". */
function crossing(wake, after) {
  if (!Number.isFinite(after)) return '';
  const to = bandAt(after);
  return to.id !== bandAt(after - wake).id ? ` · into ${to.name}` : '';
}

/** The health part of a cost past Breaking: "" below it, "· −9 health" or "· −14 health, more than you have". */
const healthPart = (e) => {
  if (!e.health) return '';
  return e.deadly ? ` · −${e.health} health, more than you have` : ` · −${e.health} health`;
};

/**
 * The route cost from systems/wake.js routeEstimate: "some Wake",
 * "a good deal of Wake · into Restless", "some Wake · −9 health", or "no
 * Wake" for a route on sanctuary ground. (Exact: "+6 Wake (to 38)".)
 */
export function describeRouteWake(e) {
  if (e.wake === 0 && !e.health) return 'no Wake';
  if (exact) return `${signed(e.wake)} Wake (to ${e.wakeAfter})${healthPart(e)}`;
  return `${wakeAmount(e.wake)}${crossing(e.wake, e.wakeAfter)}${healthPart(e)}`;
}

/**
 * The Home estimate (systems/wake.js homeEstimate): "Home: some Wake",
 * "Home: a good deal of Wake · into Restless", "Home: free from here",
 * "Home: you are here" (on sanctuary ground), "Home: no known route".
 */
export function describeHome(h) {
  if (h.status === 'home') return 'Home: you are here';
  if (h.status !== 'ok') return 'Home: no known route';
  if (h.wake === 0 && !h.health) return 'Home: free from here';
  if (exact) return `Home ${signed(h.wake)} Wake${healthPart(h)}`;
  return `Home: ${wakeAmount(h.wake)}${crossing(h.wake, h.wakeAfter)}${healthPart(h)}`;
}

/** What crossing into each band says (W06, docs/EXPLORATION_REWORK.md §5.2). */
export const BAND_LINES = Object.freeze({
  stirring: 'The Wake stirs: the land has noticed you, and its creatures notice you sooner',
  restless: 'The Wake grows restless: more is moving out there, wolves run in pairs, skeletons leave their ruins and every beast strikes harder. The Hearts of the fields are lit, and can be lifted',
  surging: 'The Wake surges: everything out here strikes much harder, and what lies in the sites grows richer',
  breaking: 'The Wake breaks: the land turns on you, every step now costs health, finds are doubled with an extra choice, and the Hearts of the fields blaze',
});

const SOURCES = Object.freeze({ site: 'the site', gather: 'gathering', battle: 'the fight', slain: 'the beasts slain', leave: 'leaving it be', camp: 'your fire', deeper: 'going deeper', winch: 'the winch', wakestorm: 'the Wakestorm', heart: 'the Heart you carry', relic: 'the relic’s catch', event: '' });

/** How the land takes a change of `amount` Wake, in words. */
function stirText(amount) {
  if (amount < 0) return amount <= -4 ? 'The land settles' : 'The land settles a little';
  if (amount <= 2) return 'The land stirs';
  if (amount <= 5) return 'The land wakes a little';
  return 'The land wakes';
}

/** A Wake event as a short sentence, or null for any other event. */
export function describeWakeEvent(e) {
  switch (e.type) {
    case 'wake': {
      const from = SOURCES[e.source];
      if (exact) return from ? `${signed(e.amount)} Wake from ${from}` : `${signed(e.amount)} Wake`;
      return from ? `${stirText(e.amount)} (${from})` : stirText(e.amount);
    }
    case 'wakeBand': {
      // What a find is worth from here on (the Wake boost: INSIGHT_RULES.boostByBand).
      const boost = INSIGHT_RULES.boostByBand[e.index] ?? 0;
      return `${BAND_LINES[e.band] ?? `The Wake reaches ${e.name}`}${boost > 0 ? `. Finds are now worth +${boost}% insight` : ''}`;
    }
    case 'wakeHurt': return `The land bites: −${e.damage} health (${e.health}/${e.maxHealth})`;
    default: return null;
  }
}
