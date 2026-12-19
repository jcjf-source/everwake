/**
 * One snapshot for the 3D figures and the canvas. Only a call is visible
 * across the fog. The puzzle starts on Listen, even on a return visit.
 */
import { hexDistance, hexEquals, hexNeighbor, hexNeighbors } from '../world/hex.js';
import { answered } from '../systems/wildsongs.js';
import { bellAnswer, biteOf, chainLength, echoArrival, glassPanes, heard, hindNext, lastEcho, mateNext, snowSeals } from '../systems/wonders.js';
import { WONDERS } from '../data/wildsongs.js';
import { SONG_MARKS } from './songMarks.js';
import { easeInOut } from './motion.js';

const MODELS = {
  emberwood: 'whiteHind', drownmoor: 'drownedBell', barrowdowns: 'pealStones',
  ashlands: 'fallenStar', palereach: 'snowArch', gloamwood: 'nightCaps',
};

/** The next hoofprint, the unnumbered glass and the tracks as the player left them. */
function board(w, s) {
  switch (w.country) {
    case 'emberwood': return {
      hind: hexNeighbor(w.at, s.hind), next: hexNeighbor(w.at, hindNext(w, s)),
      ...(s.second && { mate: hexNeighbor(w.at, s.mate), mateNext: hexNeighbor(w.at, mateNext(w, s)) }),
    };
    case 'drownmoor': return {
      raised: s.links / (s.second ? WONDERS.pairedLinks : chainLength(w)), teeth: s.teeth, bite: biteOf(s),
      ...(s.second && { right: s.right / WONDERS.pairedLinks }),
    };
    case 'barrowdowns': return { bells: bellAnswer(w, s.second), rung: s.rung };
    case 'ashlands': {
      const path = glassPanes(w);
      return {
        panes: path.map((at, i) => ({ at, lit: s.crossed.includes(i), spark: !!s.second && !s.crossed.length && i === path.length - 1 })),
        broken: !!s.broken, home: !!s.second && s.crossed.length === path.length,
      };
    }
    case 'palereach': return {
      seals: snowSeals(w, s.second), trail: s.tracks,
      twin: s.tracks.at(-WONDERS.lag - 1) ?? w.at, forming: s.tracks.length <= WONDERS.lag,
      ...(s.second && { elder: s.tracks[0], waking: s.tracks.length <= lastEcho(s) }),
      next: s.tracks.at(-WONDERS.lag), arrival: echoArrival(w, s),
    };
    case 'gloamwood': return { crossed: !!s.second, caps: hexNeighbors(w.at).map((at, i) => ({ at, lit: !!(s.caps & (1 << i)) })) };
  }
}

export function wonderView(game) {
  if (game.interior || game.expedition.status !== 'active') return null;
  const s = game.expedition.wonder;
  const player = game.player.position;
  const grounds = [];
  for (const w of game.world.wonders) {
    if (!heard(game, w)) continue;
    const known = game.memory.isKnown(w.at);
    const active = s?.id === w.id;
    const done = answered(game, w.id);
    const standing = hexEquals(player, w.at);
    grounds.push({
      ...w, known, active, done, standing, mark: SONG_MARKS[w.country],
      model: MODELS[w.country], ...(active ? board(w, s) : {}),
    });
  }
  const songs = game.expedition.songs;
  if (!grounds.length && !songs) return null;
  const effects = [];
  if (songs?.stride) effects.push('emberwood');
  if (songs?.veil) effects.push('drownmoor');
  if (songs?.guard) effects.push('barrowdowns');
  if (songs?.star) effects.push('ashlands');
  return { grounds, effects, print: songs?.print?.at, player };
}

/** Give the sculpt room on approach. On Listen the player and the playfield take precedence. */
export function wonderFigure(w, player) {
  const at = w.hind ?? w.at;
  const offset = hexEquals(at, player) || w.done;
  const scale = w.done ? 1.12 : w.right != null ? 1.62 : w.active
    ? (w.hind ? 1.55 : w.model === 'drownedBell' || w.model === 'pealStones' ? 2.15 : 1.24)
    : offset ? 1.65 : 2.65;
  const light = { y: 0.83, power: 2.6, color: Number.parseInt(w.mark.light.slice(1), 16), reach: 2.2 };
  return {
    at, key: w.model, scale, offset, lift: w.raised != null ? 0.78 * w.raised : 0,
    bright: w.done ? 0.84 : 1.1, lit: w.done ? 0.26 : 1, ghost: false,
    ...(!w.done && { light }),
  };
}

/** A bound belongs to a change of hex, never to an idle frame. An
 * inventory refresh while she's in flight does not repeat the leap.
 * A newly loaded game always starts at rest. */
export function hindLeap(previous, scene, ongoing, now) {
  const deer = scene?.grounds.find((w) => w.hind);
  if (!deer) return null;
  const before = previous?.grounds.find((w) => w.id === deer.id);
  if (!before) return null;
  const from = before.hind ?? before.at;
  const to = deer.hind;
  if (hexEquals(from, to)) return ongoing;
  const far = hexDistance(from, to) > 1;
  return {
    from, to, offset: hexEquals(from, previous.player), start: now, duration: far ? 410 : 320, hop: far ? 0.86 : 0.5,
    ...(deer.mate && { mateFrom: before.mate ?? before.at }),
  };
}

export function hindPose(leap, now) {
  if (!leap || now >= leap.start + leap.duration) return null;
  const t = Math.max(0, (now - leap.start) / leap.duration);
  return { ...leap, k: easeInOut(t), lift: leap.hop * 4 * t * (1 - t) };
}
