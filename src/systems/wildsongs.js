/**
 * What the wanderer carries away from the singing places. This module
 * has no dependencies on the turn pipeline: enemies, combat, the Wake
 * and shelter previews all read the same small set of rules.
 *
 * Only the answered grounds persist. Which songs are known, their rank
 * and the number of voices follow from that list, even after a fall.
 */
import { WILDSONGS, SONG_COUNTRIES } from '../data/wildsongs.js';
import { countryDef } from '../data/countries.js';
import { hexDistance, hexKey } from '../world/hex.js';
import { SLOTS, itemDef } from '../data/items.js';

export const wonderById = (game, id) => game.world.wonders?.find((w) => w.id === id) ?? null;
export const answered = (game, id) => game.zoneProgress?.wonders?.includes(id) ?? false;
export const songShelter = (game, at) => !!game.zoneProgress?.wonders?.length && answered(game, hexKey(at));

export function songRanks(game) {
  const ranks = {};
  for (const id of game.zoneProgress?.wonders ?? []) {
    const w = wonderById(game, id);
    if (!w) continue;
    ranks[w.country] = Math.min(2, (ranks[w.country] ?? 0) + 1);
  }
  return ranks;
}

/** One voice at first, another with the first deep song, a third for the full choir. */
export function voices(game, ranks = songRanks(game)) {
  const songs = Object.keys(ranks);
  const deep = songs.some((id) => countryDef(id).tier === 'deep');
  const max = songs.length === SONG_COUNTRIES.length ? 3 : deep ? 2 : songs.length ? 1 : 0;
  return { max, left: max - (game.expedition?.songs?.spent ?? 0) };
}

/** Only on an outdoor step. Count down AFTER enemies have had their chance to notice. */
export const stridesLeft = (game) => game.expedition?.songs?.stride ?? 0;
export const veiled = (game) => (game.expedition?.songs?.veil ?? 0) > 0;
export function spendSongStep(game) {
  const s = game.expedition?.songs;
  if (!s) return [];
  const events = [];
  for (const [key, country] of [['stride', 'emberwood'], ['veil', 'drownmoor']]) {
    if (s[key] && --s[key] === 0) events.push({ type: 'songEnded', country });
  }
  return events;
}

/**
 * The piece worn that carries another verse of fight song `country`
 * (data/items/landmade.js `verse`), the first in slot order, or null.
 */
export function verseWorn(game, country) {
  const worn = game.player?.inventory?.equipped ?? {};
  for (const slot of SLOTS) {
    const d = itemDef(worn[slot]);
    if (d?.verse?.song === country) return d;
  }
  return null;
}

/** What fight song `country` gives at `rank`: a worn piece's verse, or the song's own. */
export const songRulesOf = (game, country, rank) => verseWorn(game, country)?.verse.ranks[rank - 1] ?? WILDSONGS[country].battle[rank - 1];

/**
 * Hold the rank at which the song was sung, through the whole of the next
 * fight, including a saved hold. A verse is read from what is worn as the
 * fight begins (gear cannot be changed in a fight).
 */
export function songBattleRules(game) {
  const s = game.expedition?.songs;
  if (!s?.guard && !s?.star) return {};
  const out = {};
  for (const [country, rank] of [['barrowdowns', s.guard], ['ashlands', s.star]]) {
    if (!rank) continue;
    for (const [k, n] of Object.entries(songRulesOf(game, country, rank))) out[k] = (out[k] ?? 0) + n;
  }
  return out;
}

export function endBattleSongs(game) {
  const s = game.expedition?.songs;
  if (s) { delete s.guard; delete s.star; }
}

/** A song cannot overwrite another verse of itself. Calling back to an existing snowprint costs no second voice. */
export function checkSong(game, { country, recall = false }) {
  if (typeof country !== 'string' || !Object.hasOwn(WILDSONGS, country) || typeof recall !== 'boolean') return { ok: false, reason: 'badSong' };
  const ranks = songRanks(game);
  if (!ranks[country]) return { ok: false, reason: 'unknownSong' };
  const s = game.expedition.songs;
  if (recall) {
    const print = s?.print;
    if (country !== 'palereach' || !print) return { ok: false, reason: 'noPrint' };
    const distance = hexDistance(game.player.position, print.at);
    if (!distance) return { ok: false, reason: 'atPrint' };
    if (distance > print.range) return { ok: false, reason: 'outOfReach' };
    if (game.expedition.heart) return { ok: false, reason: 'carryingHeart' };
    if (game.enemies.at(print.at)) return { ok: false, reason: 'printBlocked' };
    return { ok: true };
  }
  const held = { emberwood: s?.stride, drownmoor: s?.veil, barrowdowns: s?.guard, ashlands: s?.star, palereach: s?.print };
  if (held[country]) return { ok: false, reason: 'alreadySung' };
  if (voices(game, ranks).left <= 0) return { ok: false, reason: 'noVoice' };
  return { ok: true };
}

/** Core/actions handles the map changes on a return or a Nightbloom. */
export function sing(game, { country, recall = false }) {
  const song = WILDSONGS[country];
  const rank = songRanks(game)[country];
  const s = (game.expedition.songs ??= { spent: 0 });
  const at = { ...game.player.position };
  const e = { type: 'songSung', country, rank, at };
  if (recall) {
    game.player.position = { ...s.print.at };
    delete s.print;
    return { ...e, recall: true, to: { ...game.player.position } };
  }
  s.spent++;
  switch (country) {
    case 'emberwood': s.stride = song.steps[rank - 1]; break;
    case 'drownmoor': s.veil = song.steps[rank - 1]; break;
    case 'barrowdowns': s.guard = rank; break;
    case 'ashlands': s.star = rank; break;
    case 'palereach': s.print = { at, range: song.distance[rank - 1] }; break;
  }
  return e;
}
