/**
 * What a cave or a ruin holds that answers to the wanderer, beside its
 * rooms (docs/INTERIORS_IDEAS.md): in a ruin, barred **gates** and the
 * **winch** that raises them; in a cave, a beast **asleep** by something
 * worth having. Where they stand is the layout's (world/interiorGen.js:
 * fixed by the world's seed and the site); what has come of them is on
 * `game.interior`: `raised` (the gates are up), `woken` (the sleeper has
 * been fought, or is being), and the nook in `claimed` once what it holds
 * is taken, or fought for.
 *
 * **Gates and the winch.** A barred cell holds a strongbox, seen through
 * its bars; where a wing opens on the heart, the heart's own doorway is
 * barred too, and the way to it is round through that wing. The one winch
 * raises them all, for good (`turnWinch`, the `turnWinch` action: standing
 * on it or beside it, a turn and WINCH.wake Wake, which its button says).
 * No room of a ruin is ever behind a gate alone, so it can be walked to
 * its end with the winch never touched. Once up, the heart's gate is the
 * short way out, two steps nearer the door, and when the place comes down
 * (systems/collapse.js) the fall comes on no faster for it: whoever turned
 * the winch first has those steps in hand.
 *
 * **The sleeper** lies at the end of a den, past the first chamber: it is
 * in sight before it can be stood beside, and the turn's events say so
 * (`sleeperSeen`, which stops a walk). Stepping up to it opens a small
 * scene (data/events/inside.js): take what it lies on, at odds that are
 * said (it wakes one time in `wakes`), set on it while it sleeps, or let it
 * sleep, which steps back and can be thought better of. How taking it goes
 * is drawn from the world's seed, the site, the nook and the expedition,
 * and from nothing that a reload or a wait changes (systems/sites.js
 * sceneHash). Awake, it is fought as any beast a scene wakes, on the terms
 * of the hex (systems/battleFlow.js insideFightTerms). What is taken, or
 * fought for and fled from, is gone. When the place comes down the sleeper
 * is up and out before the wanderer (`sleeperFled`): what it lay on is
 * left, for whoever has the steps to spare.
 *
 * Both are only ever come to past a chamber, whose opening spends the
 * site, so neither can be had twice by going out and in again.
 *
 * Simulation only (no DOM).
 */
import { SCENE_NOOKS } from '../world/interiorGen.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { hashInts } from '../core/rng.js';
import { tierOf } from '../world/tiers.js';
import { SLEEPERS, SLEEPERS_BY_TIER } from '../data/events/inside.js';
import { raiseWake } from './wake.js';
import { insideLayout, interiorLayout, standInside } from './interior.js';

/** The winch: the Wake its chain raises (a site gone into is 3: data/expeditionTuning.js WAKE.site), and how near it is worked from. */
export const WINCH = Object.freeze({ wake: 2, reach: 1 });

const SALT = 0x51ee9e45;
const copy = (h) => ({ q: h.q, r: h.r });
const place = (game) => {
  const poi = game.world.poiAt(game.interior.at);
  return { at: copy(game.interior.at), poi: poi.type, name: poi.name };
};

// ---------------------------------------------------------------- the winch

/** May the wanderer turn the winch now? Refusals: `notInside`, `busy`, `noWinch`, `raised`, `buried`, `tooFar`. Changes nothing. */
export function checkWinch(game) {
  const inside = game.interior;
  if (!inside) return { ok: false, reason: 'notInside' };
  if (game.battle || game.scene) return { ok: false, reason: 'busy' };
  const layout = insideLayout(game);
  if (!layout.winch) return { ok: false, reason: 'noWinch' };
  if (inside.raised) return { ok: false, reason: 'raised' };
  if (!layout.isWalkable(layout.winch.at)) return { ok: false, reason: 'buried' }; // (systems/collapse.js)
  if (hexDistance(inside.position, layout.winch.at) > WINCH.reach) return { ok: false, reason: 'tooFar' };
  return { ok: true };
}

/** Turn the winch (checked): every gate of the place is up, for good. Returns `gateRaised { at, poi, name, gates, nave }` and the Wake's events. */
export function turnWinch(game) {
  const { gates } = interiorLayout(game, game.interior.at);
  game.interior.raised = true;
  return [
    { type: 'gateRaised', ...place(game), gates: gates.length, nave: gates.some((g) => g.kind === 'nave') },
    ...raiseWake(game, WINCH.wake, 'winch'),
  ];
}

// ---------------------------------------------------------------- the sleeper

/** Which beast sleeps in the cave at `at` (one of SLEEPERS): by its tier and the seed, and not the one its own scene is about. */
function beastAt(game, at) {
  const own = game.changes.siteEvent(at)?.id ?? null;
  const all = SLEEPERS_BY_TIER[tierOf(game.world, at)] ?? SLEEPERS_BY_TIER.mid;
  const fits = all.filter((b) => own === null || SLEEPERS[b].clash !== own);
  return fits[hashInts(((game.world.seedNumber ?? 0) ^ SALT) >>> 0, at.q, at.r, 1) % fits.length];
}

/**
 * The sleeper of the place the wanderer is in, or null:
 * `{ nook, at, from, beast, wakes, state, find }`. `state`:
 *  - 'asleep': it lies there (`find`: whether what it lies on is still there);
 *  - 'woken': it was fought, and is gone;
 *  - 'fled': the place is coming down, and it is gone.
 */
export function sleeperOf(game) {
  const inside = game.interior;
  const nook = inside ? insideLayout(game).nooks.find((n) => n.kind === 'sleeper') : null;
  if (!nook) return null;
  const beast = beastAt(game, inside.at);
  return {
    nook: nook.index, at: nook.at, from: nook.from, beast, wakes: SLEEPERS[beast].wakes,
    state: inside.woken ? 'woken' : inside.collapse ? 'fled' : 'asleep',
    find: !inside.claimed.includes(nook.index),
  };
}

/** The scene nook `nook` (a layout's, of a kind in SCENE_NOOKS) opens now. */
export function nookScene(game, nook) {
  if (nook.kind === 'strongbox') return 'ruinsStrongbox';
  const s = sleeperOf(game);
  return SLEEPERS[s.beast][s.state === 'asleep' ? 'scene' : 'left'];
}

/** Step up to nook `nook` (systems/interior.js interiorStep, not claimed): its scene opens. */
export function openNook(game, nook) {
  const id = nookScene(game, nook);
  game.scene = { at: copy(game.interior.at), nook: nook.index, id, step: 0, stage: 'choose', after: null, pick: null };
  return [{ type: 'nookOpened', ...place(game), nook: nook.index, kind: nook.kind, event: id }];
}

/** An option of nook scene `s` was taken, and comes to `effects` (systems/sites.js chooseOption): what the nook holds is taken or fought for, or (no effects) left. */
export function nookChosen(game, s, effects) {
  if (!effects.length) return;
  game.interior.claimed.push(s.nook);
  if (effects.some((e) => 'battle' in e)) game.interior.woken = true;
}

/** Nook scene `s` was left alone and is over: the wanderer steps back from a sleeper. */
export function nookLeft(game, s) {
  const sleeper = sleeperOf(game);
  if (sleeper?.nook === s.nook && sleeper.state === 'asleep') standInside(game, sleeper.from);
}

/** The place has begun to come down: a sleeper not yet woken is up and gone. Its event, if the wanderer knew of it. */
export function sleeperFlees(game) {
  const s = sleeperOf(game);
  if (!s || s.state !== 'fled' || !known(game, s.at)) return [];
  return [{ type: 'sleeperFled', ...place(game), beast: s.beast, find: s.find }];
}

// ---------------------------------------------------------------- what is seen

/** Is `h` a hex the wanderer knows of the place they are in? */
const known = (game, h) => game.interior.memory.isKnown(h);

/**
 * What of all this the wanderer sees now and did not before: run `look`
 * (what shows them more of the place) and return an event for each thing it
 * showed: `gateSeen { gates, nave, winch }` (`winch`: they know where it is),
 * `winchSeen`, `sleeperSeen { beast }`. None of what is done with.
 */
export function noticing(game, look) {
  const things = () => {
    const layout = insideLayout(game);
    const down = !game.interior.raised;
    const s = sleeperOf(game);
    return {
      gate: down && !!layout.gates?.some((g) => known(game, g.at)),
      winch: down && !!layout.winch && known(game, layout.winch.at),
      sleeper: !!s && s.state === 'asleep' && s.find && known(game, s.at),
    };
  };
  const before = things();
  look();
  const now = things();
  const out = [];
  if (now.gate && !before.gate) {
    const { gates } = insideLayout(game);
    out.push({ type: 'gateSeen', ...place(game), gates: gates.length, nave: gates.some((g) => g.kind === 'nave' && known(game, g.at)), winch: now.winch });
  }
  if (now.winch && !before.winch) out.push({ type: 'winchSeen', ...place(game) });
  if (now.sleeper && !before.sleeper) out.push({ type: 'sleeperSeen', ...place(game), beast: sleeperOf(game).beast });
  return out;
}

/**
 * The mechanisms of the place the wanderer is in, as they stand, for the
 * map, the words and the bots (null on the map):
 * `{ kind, gates: [{ at, dir, kind, cell }], winch: { at, dir, room } | null, raised, strongbox, strongboxTaken, sleeper }`
 * (`cell`: the hex behind a cell's gate, else null; `strongbox`: its hex, or null; `sleeper`: sleeperOf).
 */
export function mechanismsOf(game) {
  if (!game.interior) return null;
  const layout = insideLayout(game);
  const box = layout.nooks.find((n) => n.kind === 'strongbox') ?? null;
  return {
    kind: layout.kind,
    gates: (layout.gates ?? []).map((g) => ({ ...g, cell: g.kind === 'cell' ? box.at : null })),
    winch: layout.winch ?? null,
    raised: game.interior.raised,
    strongbox: box?.at ?? null,
    strongboxTaken: !!box && game.interior.claimed.includes(box.index),
    sleeper: sleeperOf(game),
  };
}

// ---------------------------------------------------------------- saves

/**
 * Do the mechanisms' parts of a restored inside fit it? A problem (string)
 * or null. `game`: the restored game, its scene and battle included, with
 * the inside that systems/interior.js restoreInterior has rebuilt.
 */
export function mechanismsProblem(game) {
  const inside = game.interior;
  const layout = interiorLayout(game, inside.at);
  if (inside.raised) {
    if (!layout.winch) return 'a gate is raised where there is none';
    const worked = inside.opened.some((o) => o.chamber === layout.winch.room)
      && inside.memory.walkedHexes().some((h) => hexDistance(h, layout.winch.at) <= WINCH.reach);
    if (!worked) return 'a gate is raised whose winch was never come to';
  }
  const sleeper = layout.nooks.find((n) => n.kind === 'sleeper');
  if (inside.woken && (!sleeper || !inside.claimed.includes(sleeper.index))) return 'a beast was woken that is not there';
  // What a scene nook holds is only ever taken by standing at it.
  if (layout.nooks.some((n) => SCENE_NOOKS.includes(n.kind) && inside.claimed.includes(n.index) && (!inside.memory.isWalked(n.at) || (n.kind === 'strongbox' && !inside.raised)))) return 'a find was taken that was never come to';
  const s = game.scene;
  if (!s || s.nook === undefined) return null;
  const nook = Number.isSafeInteger(s.nook) ? layout.nooks[s.nook] : null;
  if (!nook || !SCENE_NOOKS.includes(nook.kind) || s.delve !== undefined) return 'the scene is of a nook that is not there';
  if (!hexEquals(inside.position, nook.at)) return 'the scene is of a nook the wanderer does not stand at';
  // A choice that comes to nothing ends the scene: one past its first choice has been taken, or fought for.
  if (inside.claimed.includes(s.nook) !== (s.stage !== 'choose')) return 'the scene’s nook is claimed, or not, against it';
  if (s.stage === 'battle' && !inside.woken) return 'a beast is fought that was never woken';
  // (Which scene it is was settled as it opened, before anything woke.)
  if (s.id !== nookScene({ ...game, interior: { ...inside, woken: false } }, nook)) return 'the scene is not the nook’s own';
  return null;
}
