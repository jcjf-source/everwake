/**
 * Open-air encounters. No private arena or scene: your marker really
 * crosses the ground. A step is still a step, Wait a turn, and the
 * weather, beasts and Wake stay in play. Walking away costs no song.
 */
import { WILDSONGS, WONDERS } from '../data/wildsongs.js';
import { countryDef } from '../data/countries.js';
import { TIERS } from '../data/expeditionTuning.js';
import { hashInts } from '../core/rng.js';
import { hexDistance, hexEquals, hexNeighbor, hexNeighbors, hexKey } from '../world/hex.js';
import { answered, songRanks, voices, wonderById } from './wildsongs.js';
import { raiseWake } from './wake.js';
import { addItem } from './inventory.js';
import { LANDMADE_IDS } from '../data/items.js';

const copy = (h) => ({ q: h.q, r: h.r });
const mod6 = (n) => (n + 6) % 6;
export const heard = (game, w) => game.memory.isSighted(w.at) || game.memory.isKnown(w.at);
export const activeWonder = (game) => game.expedition?.wonder ? wonderById(game, game.expedition.wonder.id) : null;
export const wonderAt = (game, h) => h ? wonderById(game, hexKey(h)) : null;

/**
 * Hearing pins just the singer, never the ground or an enemy. A first
 * call shortly before each ring, the nearest voice in a new country,
 * then others within earshot. Answering one points on to the next.
 */
export function hearWonders(game) {
  const { world, player, memory } = game;
  if (!world.wonders?.length || game.interior || game.battle || game.scene || player.health <= 0) return [];
  const here = player.position;
  const far = hexDistance(here, world.sanctuary);
  if (far + WONDERS.hear < TIERS[1].from) return [];
  const country = world.countryAt(here);
  const events = [];
  const open = world.wonders.filter((w) => !answered(game, w.id));
  const distance = (w) => hexDistance(here, w.at);
  const pin = (w) => {
    if (!memory.markSighted(w.at)) return;
    const first = !world.wonders.some((other) => other !== w && other.country === w.country && memory.isSighted(other.at));
    events.push({ type: 'songHeard', first, country: w.country, poi: 'wonder', name: WILDSONGS[w.country].wonder, at: copy(w.at), from: copy(here) });
  };
  const nearest = (list) => {
    if (!list.length || list.some((w) => memory.isSighted(w.at))) return;
    pin(list.reduce((a, b) => distance(a) <= distance(b) ? a : b));
  };
  if (songRanks(game)[country] !== 2) nearest(open.filter((w) => w.country === country));
  for (const w of open) if (distance(w) <= WONDERS.hear) pin(w);
  for (const [i, t] of TIERS.entries()) {
    if (!i || far + WONDERS.hear < t.from || far >= (TIERS[i + 1]?.from ?? Infinity)) continue;
    const tier = world.wonders.filter((w) => countryDef(w.country).tier === t.id);
    if (!tier.some((w) => memory.isSighted(w.at))) nearest(tier);
  }
  return events;
}

// A tune can always be read as shapes, even with the sound off.
export function peal(w, second = false) {
  const notes = [w.seed % 3];
  // An even length and no repeated neighbours make a reversed peal
  // different from the one heard, whatever the seed.
  const count = second ? 6 : 4 + (w.seed % 2);
  for (let i = 1; i < count; i++) notes.push((notes[i - 1] + 1 + hashInts(w.seed, i) % 2) % 3);
  return notes;
}
export const bellAnswer = (w, second) => second ? peal(w, true).reverse() : peal(w);

/** Six caps, each one joined to the cap on either side. Generate a puzzle by undoing a solution. */
export const BLOOM = 63;
export const litCount = (caps) => caps.toString(2).split('1').length - 1;
export function pulse(mask, i, crossed = false) {
  if (crossed) return mask ^ BLOOM ^ (1 << mod6(i + 3));
  return mask ^ (1 << i) ^ (1 << mod6(i + 1)) ^ (1 << mod6(i - 1));
}
export function capsAtStart(w, crossed = false) {
  const a = w.seed % 6;
  if (crossed) {
    const steps = [a, mod6(a + 1 + hashInts(w.seed, 0) % 2), mod6(a + 3 + hashInts(w.seed, 1) % 3)];
    return steps.reduce((mask, i) => pulse(mask, i, true), BLOOM);
  }
  const start = pulse(BLOOM, a);
  // Alternating caps take three pulses. Combining opposite caps with a
  // third would leave a board that one accidental step could finish.
  if (w.seed & 8) return pulse(pulse(start, mod6(a + 2)), mod6(a + 4));
  return pulse(start, mod6(a + 1 + hashInts(w.seed, 0) % 2));
}

// The strings are walks, one direction per step (E, NE, NW, W, SW, SE).
// Only the set of panes is shown, never the order. Every rotation and
// reflection therefore has a solution from the middle.
const PATHS = ['002234', '002323', '0022344', '0022432', '00223354', '00223444'];
export function glassPanes(w) {
  const path = PATHS[hashInts(w.seed, 1) % PATHS.length];
  const turn = w.seed % 6;
  const sign = w.seed & 8 ? 1 : -1;
  let at = w.at;
  return [...path].map((d) => (at = hexNeighbor(at, turn + sign * Number(d))));
}

export function snowSeals(w, second = false) {
  const a = w.seed % 6;
  if (second) return [a, a + 2, a + 4].map((i) => hexNeighbor(w.at, i));
  return [hexNeighbor(w.at, a), hexNeighbor(w.at, a + (w.seed & 8 ? 2 : 3))];
}

export const lastEcho = (s) => WONDERS.lag * (s.second ? 2 : 1);

/** Which seal the echo will reach first, counting each step or Wait as
 * one beat. The trace includes the player's present position. */
export function echoArrival(w, s) {
  const seals = snowSeals(w, s.second);
  for (let beats = 1; beats <= WONDERS.lag; beats++) {
    const h = s.tracks.at(beats - WONDERS.lag - 1);
    if (h && seals.some((at) => hexEquals(h, at))) return { at: h, beats };
  }
  return null;
}

/** Her next step is shown before you take yours. She turns at the first meeting. */
const direction = (w) => w.seed & 8 ? 1 : -1;
export const hindNext = (w, s) => mod6(s.hind + direction(w) * (s.met && !s.second ? -2 : 1));
export const mateNext = (w, s) => mod6(s.mate - direction(w));

export const chainLength = (w) => 6 + 2 * (w.seed % 2);
export const biteOf = (s) => s.teeth === 1 ? WONDERS.bite : 0;

function begin(w, second) {
  const s = { id: w.id, ...(second && { second }) };
  switch (w.country) {
    case 'emberwood': {
      const hind = w.seed % 6;
      return { ...s, hind, met: 0, ...(second && { mate: mod6(hind + 4 * direction(w)) }) };
    }
    case 'drownmoor': return { ...s, teeth: 3, links: 0, ...(second && { right: 0 }) };
    case 'barrowdowns': return { ...s, rung: 0 };
    case 'ashlands': return { ...s, crossed: [] };
    case 'palereach': return { ...s, tracks: [copy(w.at)] };
    case 'gloamwood': return { ...s, caps: capsAtStart(w, second) };
  }
}

export function checkWonder(game, { id, act, note }) {
  const w = wonderById(game, id);
  if (!w || answered(game, id) || !hexEquals(game.player.position, w.at)) return { ok: false, reason: 'notHere' };
  const s = game.expedition.wonder;
  if (!s) return act === 'listen' ? { ok: true } : { ok: false, reason: 'notListening' };
  if (s.id !== id) return { ok: false, reason: 'notHere' };
  if (w.country === 'drownmoor') {
    if (act === 'haul' || (s.second && act === 'haulRight')) {
      if (s.second && (act === 'haul' ? s.links : s.right) >= WONDERS.pairedLinks) return { ok: false, reason: 'bellUp' };
      return game.player.health > biteOf(s) ? { ok: true } : { ok: false, reason: 'fatalBite' };
    }
    if (act === 'toll' && s.teeth < 3) return { ok: true };
  }
  if (w.country === 'barrowdowns' && act === 'ring' && Number.isInteger(note) && note >= 0 && note < 3) return { ok: true };
  return { ok: false, reason: 'badWonderAction' };
}

/**
 * What answering a wonder in `country` leaves, once its song is raised: the
 * next of the country's pieces the land made (data/items/landmade.js), by
 * how many of its wonders were answered before; null for none. Counted from
 * the answered grounds alone, so nothing more is saved.
 */
export function wonderGift(game, country) {
  const before = (game.zoneProgress?.wonders ?? []).filter((id) => wonderById(game, id)?.country === country).length;
  return LANDMADE_IDS[country]?.[before - 2] ?? null;
}

function answer(game, w) {
  const before = songRanks(game);
  const rank = before[w.country] ?? 0;
  const gift = wonderGift(game, w.country);
  (game.zoneProgress.wonders ??= []).push(w.id);
  if (gift) addItem(game.player.inventory, gift, 1);
  delete game.expedition.wonder;
  const songs = game.expedition.songs;
  const restored = !!songs?.spent;
  if (restored) songs.spent--;
  const max = voices(game).max;
  const extra = max > voices(game, before).max;
  return {
    type: 'wonderAnswered', country: w.country, at: copy(w.at), poi: 'wonder', name: WILDSONGS[w.country].wonder,
    rank: Math.min(2, rank + 1), gained: rank < 2, restored, voices: max, extra, choir: extra && max === 3,
    ...(gift ? { gift } : {}),
  };
}

/** Actions taken while standing in the middle. Other challenges are played by walking. */
export function playWonder(game, { id, act, note }) {
  const w = wonderById(game, id);
  const x = game.expedition;
  const s = x.wonder;
  const country = w.country;
  if (act === 'listen') {
    const second = !!songRanks(game)[country];
    x.wonder = begin(w, second);
    return [{ type: 'wonderBegan', country, second, at: copy(w.at), ...(country === 'barrowdowns' ? { tune: peal(w, second) } : {}) }];
  }
  if (act === 'toll') {
    s.teeth = 3;
    return [{ type: 'bellTolled', country }, ...raiseWake(game, WONDERS.tollWake, 'bell')];
  }
  if (act === 'haul' || act === 'haulRight') {
    const damage = biteOf(s);
    game.player.health -= damage;
    s.teeth = damage ? 3 : s.teeth - 1;
    const key = act === 'haul' ? 'links' : 'right';
    const pulled = key === 'links' ? 2 : 3;
    s[key] += pulled;
    const slipped = !!s.second && Math.abs(s.links - s.right) > WONDERS.slack;
    if (slipped) s[key] = 0;
    const events = [{ type: 'bellHauled', country, damage, pulled, slipped, links: s.links, ...(s.second && { right: s.right }) }];
    const up = s.second ? s.links === WONDERS.pairedLinks && s.right === WONDERS.pairedLinks : s.links === chainLength(w);
    if (up) events.push(answer(game, w));
    return events;
  }
  const tune = bellAnswer(w, s.second);
  const right = tune[s.rung] === note;
  s.rung = right ? s.rung + 1 : 0;
  const events = [{ type: 'stoneRung', country, note, right }];
  if (s.rung === tune.length) events.push(answer(game, w));
  return events;
}

/**
 * Read where a move actually ended. The twins and the hind count Wait
 * too. No checking inventory to advance a puzzle, and no timer while
 * thinking, indoors or fighting.
 */
export function walkWonder(game, action) {
  const w = activeWonder(game);
  if (!w) return [];
  const s = game.expedition.wonder;
  const here = game.player.position;
  const { at, country } = w;
  const distance = hexDistance(at, here);
  const middle = country === 'drownmoor' || country === 'barrowdowns';
  if (distance > (middle ? 0 : 2) || game.interior || (action.type === 'sing' && action.recall)) {
    delete game.expedition.wonder;
    return [{ type: 'wonderLeft', country }];
  }
  if (game.player.health <= 0 || (action.type !== 'move' && action.type !== 'wait')) return [];
  switch (country) {
    case 'emberwood': {
      s.hind = hindNext(w, s);
      if (s.second) {
        s.mate = mateNext(w, s);
        if (s.mate !== s.hind) return [];
      }
      if (!hexEquals(here, hexNeighbor(at, s.hind))) return [];
      if (++s.met === WONDERS.catches) return [answer(game, w)];
      return [{ type: 'hindTurned', country, second: !!s.second, at: copy(here) }];
    }
    case 'palereach': {
      s.tracks.push(copy(here));
      if (s.tracks.length > lastEcho(s) + 1) s.tracks.shift();
      const seals = snowSeals(w, s.second);
      const feet = s.tracks.filter((_, i) => i % WONDERS.lag === 0);
      if (s.tracks.length > lastEcho(s) && seals.every((seal) => feet.some((h) => hexEquals(h, seal)))) return [answer(game, w)];
      return [];
    }
    case 'ashlands': {
      if (action.type !== 'move') return [];
      const panes = glassPanes(w);
      const i = panes.findIndex((p) => hexEquals(here, p));
      if (s.second) {
        if (distance === 0 && s.crossed.length === panes.length) return [answer(game, w)];
        if (!s.crossed.length && i !== panes.length - 1) return [];
      }
      if (i < 0 || s.crossed.includes(i)) {
        s.crossed = [];
        s.broken = s.second || distance !== 0;
        return [{ type: 'glassReset', country, broken: s.broken }];
      }
      if (s.second) s.broken = false;
      if (s.broken) return [];
      s.crossed.push(i);
      if (!s.second && s.crossed.length === panes.length) return [answer(game, w)];
      return [{ type: 'glassLit', country, at: copy(here), count: s.crossed.length }];
    }
    case 'gloamwood': {
      if (distance !== 1 || action.type !== 'move') return [];
      const i = hexNeighbors(at).findIndex((h) => hexEquals(h, here));
      s.caps = pulse(s.caps, i, s.second);
      if (s.caps === BLOOM) return [answer(game, w)];
      return [{ type: 'capsChanged', country, at: copy(here), caps: s.caps }];
    }
    default: return [];
  }
}
