/**
 * These fields are optional extensions to save 50. A world saved before
 * Wildsongs already has the same terrain, encounters and creatures. Do
 * not map or pin anything on restore, even in a country visited before.
 */
import { WILDSONGS, WONDERS } from '../data/wildsongs.js';
import { hexDistance } from '../world/hex.js';
import { groundOf } from './tools.js';
import { answered, songRanks, voices, wonderById } from './wildsongs.js';
import { BLOOM, glassPanes, lastEcho, peal, chainLength, pulse } from './wonders.js';

const record = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const between = (x, lo, hi) => Number.isSafeInteger(x) && lo <= x && x <= hi;
const hex = (h) => record(h) && Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);

// A damaged mask can strand the player in an impossible garden. Each cap
// undoes its own pulse, so visit it at most once to find every live board.
function liveGardens(crossed) {
  const masks = new Set([BLOOM]);
  for (let i = 0; i < 6; i++) for (const m of [...masks]) masks.add(pulse(m, i, crossed));
  masks.delete(BLOOM);
  return masks;
}
const gardens = liveGardens(false);
const crossedGardens = liveGardens(true);

function fits(s, w) {
  switch (w.country) {
    case 'emberwood': return between(s.hind, 0, 5) && between(s.met, 0, WONDERS.catches - 1)
      && (!s.second || (between(s.mate, 0, 5) && (s.hind - s.mate) % 2 === 0));
    case 'drownmoor': {
      if (!between(s.teeth, 1, 3) || s.links % 2 !== 0) return false;
      if (!s.second) return between(s.links, 0, chainLength(w) - 1);
      const n = WONDERS.pairedLinks;
      return between(s.links, 0, n) && between(s.right, 0, n) && s.right % 3 === 0
        && Math.abs(s.links - s.right) <= WONDERS.slack && s.links + s.right < 2 * n;
    }
    case 'barrowdowns': return between(s.rung, 0, peal(w, s.second).length - 1);
    case 'ashlands': {
      const size = glassPanes(w).length;
      return Array.isArray(s.crossed) && s.crossed.length < size + (s.second ? 1 : 0) && new Set(s.crossed).size === s.crossed.length
        && s.crossed.every((i) => between(i, 0, size - 1)) && (s.broken === undefined || typeof s.broken === 'boolean')
        && (!s.crossed.length || (!s.broken && (!s.second || s.crossed[0] === size - 1)));
    }
    case 'palereach': return Array.isArray(s.tracks) && between(s.tracks.length, 1, lastEcho(s) + 1)
      && s.tracks.every((h) => hex(h) && hexDistance(w.at, h) <= 2);
    case 'gloamwood': return (s.second ? crossedGardens : gardens).has(s.caps);
    default: return false;
  }
}

export function wildsongProblem(game) {
  const ids = game.zoneProgress.wonders;
  if (ids !== undefined && (!Array.isArray(ids) || ids.length > game.world.wonders.length
      || new Set(ids).size !== ids.length || !ids.every((id) => wonderById(game, id)))) return 'unknown or repeated Wildsong ground';
  const { wonder, songs, status } = game.expedition;
  if (status !== 'active' && (wonder !== undefined || songs !== undefined)) return 'Wildsong outside an expedition';
  if (wonder !== undefined) {
    const w = record(wonder) && wonderById(game, wonder.id);
    if (!w || game.interior || answered(game, w.id) || wonder.second !== (songRanks(game)[w.country] ? true : undefined) || !fits(wonder, w)
        || hexDistance(game.player.position, w.at) > (['barrowdowns', 'drownmoor'].includes(w.country) ? 0 : 2)) return 'invalid wonder in progress';
  }
  if (songs === undefined) return null;
  if (!record(songs) || !between(songs.spent, 0, voices(game).max)) return 'invalid Wildsong voices';
  const ranks = songRanks(game);
  for (const [key, country] of [['stride', 'emberwood'], ['veil', 'drownmoor'], ['guard', 'barrowdowns'], ['star', 'ashlands']]) {
    if (songs[key] === undefined) continue;
    const steps = WILDSONGS[country].steps;
    const rank = ranks[country];
    if (!rank || !between(songs[key], steps ? 0 : 1, steps ? steps[rank - 1] : rank)) return 'invalid Wildsong effect';
  }
  if (songs.print !== undefined) {
    const p = songs.print;
    if (!record(p) || !hex(p.at) || !game.memory.isKnown(p.at) || !groundOf(game).isWalkable(p.at)
        || !WILDSONGS.palereach.distance.slice(0, ranks.palereach ?? 0).includes(p.range)) return 'invalid snowprint';
  }
  return null;
}
