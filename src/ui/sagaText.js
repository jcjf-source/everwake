/**
 * The words of the sanctuary's ring of stones (systems/saga.js) and of coming
 * home: each stone's name and what lights it, the strip that counts them,
 * the gate's "road ahead", the line the place says as you arrive, and the
 * one thing worth doing next (the station the guide light stands on).
 *
 * Pure; unit tested.
 */
import { sagaCount, nextStone, sealOf } from '../systems/saga.js';
import { QUESTS } from '../systems/quests.js';

/**
 * Each stone: its `name`, `deed` (what lights it, as an order), `lit` (what it says once lit) and `how`
 * (a line of advice while it is dark).
 */
export const STONES = Object.freeze({
  home: Object.freeze({
    name: 'The Hearth-stone',
    deed: 'Come home before the Wake breaks',
    lit: 'You walked out, and you walked back.',
    how: 'Every step, gather and fight wakes the land. Turn for home while it still lets you.',
  }),
  guard: Object.freeze({
    name: 'The Blade-stone',
    deed: 'Beat the guard of a site',
    lit: 'Something that held its ground no longer does.',
    how: 'Beat a guard to prove a technique from your deck. Master it at the Insight stone to start every expedition with it.',
  }),
  seal1: Object.freeze({
    name: 'The First Seal',
    deed: 'Fell a keeper of the stair’s seals',
    lit: 'One seal of the stair is broken.',
    how: 'Three keepers each hold a fallen keep, marked on the Map. Each falls fastest to one kind of harm.',
  }),
  seal2: Object.freeze({
    name: 'The Second Seal',
    deed: 'Fell a second keeper',
    lit: 'Two seals are broken. The stair can be gone down.',
    how: 'Two seals open the stair. A deck built round one kind of harm can break two.',
  }),
  seal3: Object.freeze({
    name: 'The Third Seal',
    deed: 'Fell the last keeper',
    lit: 'Every seal is broken. The Stair-warden stands weaker for it.',
    how: 'The stair does not need it, but the Stair-warden comes to its fight a fifth short with all three broken.',
  }),
  warden: Object.freeze({
    name: 'The Way Down',
    deed: 'Defeat the Stair-warden',
    lit: 'The stair is open. The way down is yours.',
    how: 'It holds the cliff stair, straight across the wilds from this fire.',
  }),
});

/** A stone's name ("The Blade-stone"). */
export const stoneName = (id) => STONES[id]?.name ?? id;

/** The insight paid for the matching quest, or zero for a stone without one. */
export function stoneInsight(id) {
  if (id === 'seal2') return QUESTS.seals.insight;
  if (id === 'seal3') return QUESTS.finalSeal.insight;
  return sealOf(id) ? 0 : QUESTS[id]?.insight ?? 0;
}

/** The strip over the scene: "2 of 6 stones lit", and what a screen reader hears for each pip. */
export function sagaStrip(stones) {
  const { lit, of } = sagaCount(stones);
  return {
    text: lit === of ? 'Every stone is lit' : lit === 0 ? 'No stone lit yet' : `${lit} of ${of} stones lit`,
    pips: stones.map((s) => ({ id: s.id, lit: s.lit, label: `${stoneName(s.id)}: ${s.lit ? 'lit' : 'dark'}` })),
  };
}

/** What is said as a stone is lit, on the arrival: `{ kicker, title, line }`. */
export function kindleCard(id) {
  const s = STONES[id];
  return s ? { kicker: 'A stone is lit', title: s.name, line: s.lit } : null;
}
/** Several stones lit at once (an old save opened for the first time): one card for them all. */
export const kindleMany = (n) => ({ kicker: 'The stones remember', title: `${n} stones are lit`, line: 'What you have done out there is written here.' });

/** What is said as a lord's candle is lit: `{ kicker, title, line }` (`lord`: its name; `land`: its country's). */
export const candleCard = (lord, land) => ({ kicker: 'A candle is lit', title: lord, line: `${land} lies calmer now. Steps there wake the land less.` });
/** Several at once. */
export const candleMany = (n) => ({ kicker: 'Candles are lit', title: `${n} lords have fallen`, line: 'One flame at the foot of the stone for each, in its country’s colour.' });
/** What a candle says when pointed at. */
export const candleTip = (lord, land) => `${lord}, lord of ${land.replace(/^The /, 'the ')}: fallen`;
/** The line under the stones' count on the card, once any lord has fallen ("2 lords fallen"), or ''. */
export const candleCount = (n) => (n > 0 ? `${n} ${n === 1 ? 'lord' : 'lords'} fallen` : '');

/**
 * The gate's road ahead: the next stone to light first, in full, then the rest, each `{ id, name, text,
 * state: 'next' | 'dark' | 'lit', insight }`. `keeps`: the keeps still held, `[{ name, where }]`, told under
 * the next seal's stone.
 * @param {{ id: string, lit: boolean }[]} stones
 * @param {{ keeps?: { name: string, where: string }[], pass?: string | null }} [ctx] `pass`: the way to the stair, in words
 */
export function roadAhead(stones, { keeps = [], pass = null } = {}) {
  const next = nextStone(stones);
  return stones.map((s) => {
    const def = STONES[s.id];
    const state = s.lit ? 'lit' : s === next ? 'next' : 'dark';
    let text = s.lit ? def.lit : state === 'next' ? def.how : def.deed;
    const where = [];
    if (state === 'next' && sealOf(s.id) && keeps.length) where.push(...keeps.map((k) => `${k.name}: ${k.where}`));
    if (state === 'next' && s.id === 'warden' && pass) where.push(`The stair: ${pass}`);
    if (!s.lit && state !== 'next') text = `${def.deed}.`;
    return { id: s.id, name: def.name, deed: def.deed, text, where, state, insight: s.lit ? 0 : stoneInsight(s.id) };
  });
}

/** The heading over the road ahead, and the line under it. */
export function roadHeading(stones) {
  const { lit, of } = sagaCount(stones);
  const next = nextStone(stones);
  return {
    title: 'The road ahead',
    note: next ? `${lit} of ${of} stones lit. Next: ${STONES[next.id].deed.toLowerCase()}.` : 'Every stone of the ring is lit. The way down is open.',
  };
}

/**
 * What the dark says as an expedition sets out (ui/crossingVeil.js): which expedition it is, and the next
 * stone to light, so every expedition leaves with an aim.
 * @param {number} number the expedition setting out
 * @param {{ id: string, lit: boolean }[]} stones
 */
export function departure(number, stones) {
  const next = nextStone(stones);
  return {
    kicker: `Expedition ${number}`,
    sub: next ? `${STONES[next.id].name} is dark. ${STONES[next.id].deed}.` : 'Every stone is lit. The way down is open.',
  };
}

// ---------------------------------------------------------------- the voice of the place

const pick = (list, n) => list[((n % list.length) + list.length) % list.length];

const VOICE = Object.freeze({
  firstHome: 'The fire is still burning. Sit a while: what you learned out there is yours to keep.',
  firstFall: 'You fell out there, and woke here by the fire. It seems the stones are not done with you.',
  fall: Object.freeze([
    'The stones took you back. What you carried lies where you fell.',
    'You wake by the fire with the taste of ash. The land keeps what you dropped, for now.',
    'Not every road ends where it was meant to. The fire is still here, and so are you.',
  ]),
  breaking: 'You came in with the land breaking at your heels. The ward held.',
  farthest: 'You have never been further from this fire, and you still found your way back to it.',
  wide: 'You walked a long way round and saw a great deal. The stone will want to hear of it.',
  home: Object.freeze([
    'The fire has been kept. Set down what you carried.',
    'Home, with the dust of the wilds still on you.',
    'The ring is quiet tonight. What you found out there is safe here.',
    'Another road walked and written down. The gate will still be there in the morning.',
  ]),
});

/**
 * The line the place says as you arrive: one sentence, chosen by how the expedition went.
 * @param {{ number?: number, outcome: string, peakWake?: number }} r the report
 * @param {{ first?: boolean, bests?: Set<string> }} [ctx] `first`: the first report of the world; `bests`: the report's new bests (expeditionText.reportBests)
 */
export function arrivalVoice(r, { first = false, bests = new Set() } = {}) {
  const n = r.number ?? 0;
  if (r.outcome === 'defeated') return first ? VOICE.firstFall : pick(VOICE.fall, n);
  if (first) return VOICE.firstHome;
  if ((r.peakWake ?? 0) >= 100) return VOICE.breaking;
  if (bests.has('farthest')) return VOICE.farthest;
  if (bests.has('explored') || bests.has('places')) return VOICE.wide;
  return pick(VOICE.home, n);
}

// ---------------------------------------------------------------- the one thing to do next

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The one thing worth doing next at the sanctuary, so a wanderer home with a full pack is shown one place to
 * go, not six: `{ station, text }`. In order: a station opened this visit, insight to spend, something to
 * research or craft, something to temper, and with nothing left, the gate.
 * @param {{ learn?: number, research?: number, build?: number, craft?: number, temper?: number, hone?: number }} ready what can be done now
 * @param {{ shown: string[], fresh?: string | null, next?: number }} ctx `shown`: the stations open; `fresh`: one opened this visit; `next`: the expedition to come
 */
export function nextStep(ready, { shown = [], fresh = null, next = 1 } = {}) {
  const has = (id) => shown.includes(id);
  const make = (ready.research ?? 0) + (ready.craft ?? 0);
  if (ready.build && has('workbench') && (!fresh || fresh === 'workbench')) {
    return { station: 'workbench', text: 'Build at the workbench to earn more on safe returns.' };
  }
  if (fresh && has(fresh)) {
    if (fresh === 'workbench') return { station: fresh, text: make > 0 ? 'The workbench stands ready. See what can be made.' : 'The workbench is uncovered. See what it could make of what you bring home.' };
    return { station: fresh, text: 'The armoury is open. See to your gear.' };
  }
  // What the road proved comes first: a technique to master (or one to hone for good) is the stone's best use of insight.
  if ((ready.hone ?? 0) > 0 && has('stone')) return { station: 'stone', text: 'The stone will keep what you proved: a technique can be mastered or honed.' };
  if ((ready.learn ?? 0) > 0 && has('stone')) return { station: 'stone', text: `The stone will teach you: ${plural(ready.learn, 'thing', 'things')} within reach.` };
  if (make > 0 && has('workbench')) return { station: 'workbench', text: `${plural(make, 'thing', 'things')} can be made at the workbench.` };
  if ((ready.temper ?? 0) > 0 && has('armoury')) return { station: 'armoury', text: 'Your gear can be tempered at the armoury.' };
  if (next === 1 && has('tent')) return { station: 'tent', text: 'Choose your background and colours at the tent.' };
  return { station: 'gate', text: `Nothing more to do here. Expedition ${next} waits at the gate.` };
}
